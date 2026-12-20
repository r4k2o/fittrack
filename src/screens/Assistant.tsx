// Talk to the app. Tap the glowing dot and say what you want: log food or weight, move a
// workout, set when you train. The model answers in a sentence and asks for actions; each
// one runs here, shows as a line with "Rückgängig", and changes to workout times go to the
// iPhone calendar through the user's Shortcut. With the voice on, the answer is read out
// and the dot listens again, so it works like a conversation.

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { aiConfig } from '../adapters/vision'
import { useSetting } from '../hooks'
import type { CalendarOp, ChatTurn } from '../lib/assistant'
import { askAssistant, runAction, syncCalendar } from '../store/assistant'
import { IconAlert, IconCheck, IconKeyboard, IconMic, IconSend, IconSpeaker, IconSpeakerOff } from '../ui/icons'
import { cx, IconButton, Notice, Screen, Spinner } from '../ui/kit'
import { haptic } from '../ui/motion'
import { Orb, type OrbState } from '../ui/Orb'
import { canSpeak, speak, speechApi, stopSpeaking, unlockSpeech, type Recognition } from '../ui/speech'

interface Result {
  ok: boolean
  label: string
  undone?: boolean
  /** An undo is held in memory for it (gone after a reload). */
  undoable?: boolean
}

interface Message {
  id: string
  role: 'user' | 'assistant'
  text: string
  results?: Result[]
}

const EXAMPLES = ['Zum Frühstück zwei Eier und ein Vollkornbrot', 'Ich trainiere morgen um 18 Uhr', 'Mach mir Samstag ein Armtraining, 45 Minuten', 'Ab nächster Woche nur noch Montag, Mittwoch und Freitag', 'Tausch die Kniebeugen gegen etwas Knieschonendes']

/** What the user may do now, in one line above the dot. */
const TALK: Record<OrbState, string> = {
  idle: 'Tippe auf den Punkt, um zu sprechen',
  listening: 'Ich höre zu, sprich jetzt',
  busy: 'Ich denke nach …',
  speaking: 'Ich antworte, tippen zum Unterbrechen',
}

// The chat survives a trip to the Shortcuts app and back, but not a closed app.
const CHAT_KEY = 'balance-assistant-chat'
const VOICE_KEY = 'balance-assistant-voice'

function loadChat(): Message[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(CHAT_KEY) ?? '[]') as Message[]
    return saved.map((m) => ({ ...m, results: m.results?.map((r) => ({ ...r, undoable: false })) }))
  } catch {
    return []
  }
}

/** The conversation as the model reads it, with what was done and undone. */
function historyOf(messages: readonly Message[]): ChatTurn[] {
  return messages.map((m) => ({
    role: m.role,
    text: m.results?.length ? `${m.text} [${m.results.map((r) => `${r.ok ? 'erledigt' : 'fehlgeschlagen'}: ${r.label}${r.undone ? ' (rückgängig gemacht)' : ''}`).join('; ')}]` : m.text,
  }))
}

let nextId = Date.now()
const newId = () => String(nextId++)

export default function Assistant() {
  const navigate = useNavigate()
  const cfg = useLiveQuery(async () => (await aiConfig()) ?? null, [])
  const calendarOn = !!useSetting('calendarShortcut')?.on
  const [messages, setMessages] = useState<Message[]>(loadChat)
  const [phase, setPhase] = useState<OrbState>('idle')
  const [heard, setHeard] = useState('')
  const [typing, setTyping] = useState(false)
  const [draft, setDraft] = useState('')
  const [voice, setVoice] = useState(() => localStorage.getItem(VOICE_KEY) !== 'off' && canSpeak())
  const [error, setError] = useState<string | null>(null)
  const [hint, setHint] = useState<string | null>(null)
  /** The microphone really delivers audio: only then the screen turns green. */
  const [recording, setRecording] = useState(false)
  /** The microphone opens again once the spoken answer ends. */
  const [followUp, setFollowUp] = useState<'listen' | 'calendar' | null>(null)
  const rec = useRef<Recognition | null>(null)
  const heardRef = useRef('')
  const undos = useRef(new Map<string, () => Promise<CalendarOp[]>>())
  const messagesRef = useRef(messages)
  const end = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const alive = useRef(true)
  // Calendar changes waiting for the spoken answer to finish, and which answer is speaking.
  const pendingOps = useRef<CalendarOp[]>([])
  const turn = useRef(0)
  const Api = speechApi()

  useEffect(() => {
    messagesRef.current = messages
    sessionStorage.setItem(CHAT_KEY, JSON.stringify(messages))
  }, [messages])

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, phase, heard])

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      rec.current?.abort?.()
      rec.current?.stop()
      stopSpeaking()
    }
  }, [])

  const toggleVoice = () => {
    const on = !voice
    setVoice(on)
    localStorage.setItem(VOICE_KEY, on ? 'on' : 'off')
    if (on) unlockSpeech()
    else if (phase === 'speaking') {
      turn.current++
      stopSpeaking()
      setPhase('idle')
      flushCalendar()
    }
  }

  const send = async (message: string, spoken: boolean) => {
    const text = message.trim()
    if (!cfg || !text) return
    const history = historyOf(messagesRef.current)
    setMessages((m) => [...m, { id: newId(), role: 'user', text }])
    setDraft('')
    setError(null)
    setPhase('busy')
    let ops: CalendarOp[] = []
    let say = ''
    try {
      const reply = await askAssistant(cfg, history, text)
      const id = newId()
      const results: Result[] = []
      for (const [i, action] of reply.actions.entries()) {
        const r = await runAction(action)
        results.push({ ok: r.ok, label: r.label, undoable: !!r.undo })
        if (r.ok) ops = [...ops, ...r.ops]
        if (r.undo) undos.current.set(`${id}:${i}`, r.undo)
      }
      const failed = results.filter((r) => !r.ok)
      if (results.length && !failed.length) haptic('success')
      // When nothing worked the model's sentence would claim otherwise: the reasons replace it.
      const allFailed = results.length > 0 && failed.length === results.length
      const shown = allFailed ? failed.map((r) => r.label).join(' ') : reply.reply || (results.length ? 'Erledigt.' : '…')
      say = allFailed ? shown : [reply.reply, ...failed.map((r) => r.label)].join(' ')
      setMessages((m) => [...m, { id, role: 'assistant', text: shown, results: allFailed ? [] : results }])
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setPhase('idle')
      return
    }
    if (!alive.current) return
    // Without the calendar on, the changes only live in the app.
    if (!calendarOn) ops = []
    pendingOps.current = ops
    const my = ++turn.current
    const after = () => {
      if (!alive.current || turn.current !== my) return
      setPhase('idle')
      if (flushCalendar() || !spoken || !voice) return
      // iOS needs a moment to hand the audio from the speaker back to the microphone.
      setTimeout(() => {
        if (alive.current && turn.current === my) listen(true)
      }, 600)
    }
    if (voice && say) {
      setFollowUp(ops.length ? 'calendar' : spoken ? 'listen' : null)
      setPhase('speaking')
      speak(say, after)
    } else after()
  }

  /** The Shortcut takes the user out of the app, so it runs last and ends the conversation. */
  const flushCalendar = () => {
    const ops = pendingOps.current
    pendingOps.current = []
    if (!ops.length) return false
    void syncCalendar(ops)
    return true
  }

  const listen = (auto = false) => {
    if (!Api) {
      // No speech recognition here: the keyboard's microphone dictates into the field.
      setTyping(true)
      setTimeout(() => field.current?.focus(), 50)
      return
    }
    stopSpeaking()
    const r = new Api()
    r.lang = 'de-AT'
    r.interimResults = true
    r.continuous = false
    let gotAudio = false
    let timer = 0
    const watch = (ms: number, then: () => void) => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => rec.current === r && then(), ms)
    }
    const live = () => {
      if (rec.current !== r || gotAudio) return
      gotAudio = true
      setRecording(true)
      haptic()
      // Silence after the microphone opened: stop instead of waiting forever.
      watch(8000, () => r.stop())
    }
    // Without an audiostart event, the start event is the best sign there is.
    if ('onaudiostart' in r) r.onaudiostart = live
    else r.onstart = live
    r.onresult = (e) => {
      heardRef.current = Array.from(e.results, (res) => res[0]?.transcript ?? '').join(' ')
      setHeard(heardRef.current)
      live()
      watch(4000, () => r.stop())
    }
    r.onend = () => {
      window.clearTimeout(timer)
      if (rec.current !== r) return
      rec.current = null
      setRecording(false)
      if (!alive.current) return
      const said = heardRef.current
      heardRef.current = ''
      setHeard('')
      if (said.trim()) void send(said, true)
      else {
        setHint(gotAudio ? 'Nichts verstanden. Tippe auf den Punkt und sprich los.' : auto ? 'Tippe auf den Punkt, um weiterzusprechen.' : 'Das Mikrofon ist nicht angesprungen. Tippe nochmal auf den Punkt.')
        setPhase((p) => (p === 'listening' ? 'idle' : p))
      }
    }
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setError('Mikrofon nicht erlaubt. Erlaube es in den Einstellungen oder tippe stattdessen.')
    }
    rec.current = r
    heardRef.current = ''
    setHeard('')
    setError(null)
    setHint(null)
    setRecording(false)
    setPhase('listening')
    // Started right inside the tap: iOS refuses the microphone a moment later.
    try {
      r.start()
    } catch {
      rec.current = null
      setPhase('idle')
      return
    }
    // No audio within three seconds: the microphone never really started.
    watch(3000, () => (r.abort ?? r.stop).call(r))
  }

  const tapOrb = () => {
    if (!cfg) return
    if (phase === 'busy') return
    if (phase === 'listening') {
      rec.current?.stop()
      return
    }
    if (phase === 'speaking') {
      turn.current++
      stopSpeaking()
      setPhase('idle')
      if (flushCalendar()) return
    }
    listen()
  }

  const undo = async (msgId: string, i: number) => {
    const fn = undos.current.get(`${msgId}:${i}`)
    if (!fn) return
    undos.current.delete(`${msgId}:${i}`)
    const ops = await fn()
    haptic()
    setMessages((m) => m.map((x) => (x.id === msgId ? { ...x, results: x.results?.map((r, j) => (j === i ? { ...r, undone: true } : r)) } : x)))
    if (ops.length) void syncCalendar(ops)
  }

  const clear = () => {
    const r = rec.current
    rec.current = null
    r?.abort?.()
    turn.current++
    flushCalendar()
    stopSpeaking()
    undos.current.clear()
    setMessages([])
    setPhase('idle')
    setRecording(false)
    setError(null)
  }

  const talk = phase === 'listening' && !recording ? 'Mikrofon startet …' : TALK[phase]

  return (
    <Screen
      back
      title="Assistent"
      large={false}
      bottomPad={false}
      className="pb-[calc(env(safe-area-inset-bottom)+15rem)]"
      actions={
        <>
          {messages.length > 0 && (
            <button type="button" onClick={clear} className="press rounded-full px-3 py-2 text-[15px] font-semibold text-ink-2">
              Neu
            </button>
          )}
          {canSpeak() && (
            <IconButton label={voice ? 'Vorlesen aus' : 'Vorlesen an'} onClick={toggleVoice}>
              {voice ? <IconSpeaker /> : <IconSpeakerOff className="text-ink-3" />}
            </IconButton>
          )}
        </>
      }
    >
      {cfg === null && (
        <Notice tone="warn" className="mt-2">
          Der Assistent braucht einen KI-Zugang.{' '}
          <button type="button" className="font-semibold underline" onClick={() => navigate('/more/ai')}>
            KI einrichten
          </button>
        </Notice>
      )}

      {messages.length === 0 && (
        <section className="flex flex-col items-center pt-10 text-center">
          <Orb size={112} state={phase} className="orb-halo rounded-full" />
          <h1 className="mt-6 text-[26px] font-semibold leading-tight">Was soll ich tun?</h1>
          <p className="mt-1.5 max-w-xs text-[16px] text-ink-2">Essen und Gewicht eintragen, Trainings anlegen, verschieben oder den Plan umbauen, Übungen tauschen und Uhrzeiten in deinen Kalender legen.</p>
          <div className="mt-6 flex w-full flex-col gap-2">
            {EXAMPLES.map((ex) => (
              <button key={ex} type="button" disabled={!cfg} onClick={() => {
                  if (voice) unlockSpeech()
                  void send(ex, false)
                }} className="press rounded-full bg-fill px-4 py-2.5 text-[15px] text-ink-2 disabled:opacity-50">
                „{ex}“
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-col gap-3 pt-2">
        {messages.map((m) =>
          m.role === 'user' ? (
            <p key={m.id} className="animate-rise ml-auto max-w-[85%] rounded-[22px] rounded-br-md bg-ink px-4 py-2.5 text-[17px] leading-snug text-page">
              {m.text}
            </p>
          ) : (
            <div key={m.id} className="animate-rise max-w-[90%]">
              <p className="rounded-[22px] rounded-bl-md bg-surface px-4 py-2.5 text-[17px] leading-snug shadow-[var(--shadow-card)]">{m.text}</p>
              {m.results?.map((r, i) => (
                <div key={i} className={cx('mt-1.5 flex items-center gap-2.5 rounded-[16px] px-3 py-2', r.ok ? 'bg-fill' : 'bg-warn-soft')}>
                  <span className={cx('flex size-6 shrink-0 items-center justify-center rounded-full text-white', r.ok ? (r.undone ? 'bg-ink-3' : 'bg-good') : 'bg-warn')}>
                    {r.ok ? <IconCheck size={14} strokeWidth={3} /> : <IconAlert size={14} strokeWidth={2.6} />}
                  </span>
                  <span className={cx('min-w-0 flex-1 text-[14px] leading-snug', !r.ok && 'text-warn-ink', r.undone && 'text-ink-3 line-through')}>{r.label}</span>
                  {r.ok && !r.undone && r.undoable && (
                    <button type="button" onClick={() => void undo(m.id, i)} className="press shrink-0 rounded-full px-2 py-1 text-[14px] font-semibold text-brand-ink">
                      Rückgängig
                    </button>
                  )}
                  {r.undone && <span className="shrink-0 text-[13px] text-ink-3">Rückgängig gemacht</span>}
                </div>
              ))}
            </div>
          ),
        )}
        {phase === 'listening' && heard && <p className="ml-auto max-w-[85%] rounded-[22px] rounded-br-md bg-ink/60 px-4 py-2.5 text-[17px] leading-snug text-page">{heard}</p>}
        {phase === 'busy' && (
          <div className="flex w-16 items-center justify-center rounded-[22px] rounded-bl-md bg-surface py-3 shadow-[var(--shadow-card)]">
            <Spinner className="size-5 text-ink-3" />
          </div>
        )}
        {error && <Notice tone="danger">{error}</Notice>}
        <div ref={end} />
      </div>

      {/* While the microphone records, the screen's edge glows green; it goes as soon as it stops. */}
      <div aria-hidden className={cx('talk-glow pointer-events-none fixed inset-0 z-10 transition-opacity duration-300', recording ? 'opacity-100' : 'opacity-0')} />
      <div className="fixed inset-x-0 bottom-0 z-20 px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-8" style={{ background: 'linear-gradient(to top, var(--page) 62%, transparent)' }}>
        <div className="mx-auto max-w-xl">
          {typing ? (
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (voice) unlockSpeech()
                void send(draft, false)
              }}
            >
              <div className="flex min-w-0 flex-1 items-center rounded-full bg-surface py-1 pl-4 pr-1 shadow-[var(--shadow-card)]">
                <input
                  ref={field}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Schreib, was ich tun soll"
                  enterKeyHint="send"
                  aria-label="Nachricht"
                  className="min-w-0 flex-1 bg-transparent py-2 text-[17px] outline-none placeholder:text-ink-3"
                />
                <button type="submit" aria-label="Senden" disabled={!cfg || !draft.trim() || phase === 'busy'} className="press flex size-10 shrink-0 items-center justify-center rounded-full bg-ink text-page disabled:opacity-30">
                  <IconSend size={20} strokeWidth={2.4} />
                </button>
              </div>
              {Api && (
                <button type="button" aria-label="Sprechen" onClick={() => setTyping(false)} className="press shrink-0 rounded-full">
                  <Orb size={48} className="orb-halo rounded-full" />
                </button>
              )}
            </form>
          ) : (
            <div className="flex flex-col items-center">
              <p
                aria-live="polite"
                className={cx(
                  'mb-4 flex items-center gap-2 rounded-full px-4 py-2 text-[15px] font-semibold transition-colors duration-300',
                  recording ? 'bg-[var(--carbs)] text-white shadow-[0_8px_24px_-8px_var(--carbs)]' : 'bg-surface text-ink-2 shadow-[var(--shadow-card)]',
                )}
              >
                {recording ? (
                  <span className="relative flex size-2.5">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-white opacity-75" />
                    <span className="relative inline-flex size-2.5 rounded-full bg-white" />
                  </span>
                ) : phase === 'busy' || phase === 'listening' ? (
                  <Spinner className="size-4" />
                ) : phase === 'speaking' ? (
                  <IconSpeaker size={18} />
                ) : (
                  <IconMic size={18} />
                )}
                {phase === 'idle' && hint ? hint : Api || phase !== 'idle' ? talk : 'Tippe auf den Punkt und diktiere'}
              </p>
              <div className="flex w-full items-center justify-between px-6">
                <IconButton label="Tippen" variant="fill" onClick={() => setTyping(true)}>
                  <IconKeyboard size={20} />
                </IconButton>
                <div className="relative flex items-center justify-center">
                  {recording && (
                    <>
                      <span aria-hidden className="talk-ring absolute size-[84px] rounded-full" />
                      <span aria-hidden className="talk-ring absolute size-[84px] rounded-full [animation-delay:700ms]" />
                    </>
                  )}
                  <button
                    type="button"
                    onClick={tapOrb}
                    disabled={!cfg || phase === 'busy'}
                    aria-pressed={phase === 'listening'}
                    aria-label={phase === 'listening' ? 'Fertig gesprochen' : phase === 'speaking' ? 'Unterbrechen' : 'Sprechen'}
                    className={cx('press relative rounded-full transition-transform duration-300 disabled:opacity-60', recording && 'scale-110')}
                  >
                    <Orb size={84} state={phase} className="orb-halo rounded-full" />
                  </button>
                </div>
                <span className="size-11" />
              </div>
              <p className="mt-2 h-4 text-[13px] text-ink-3">{recording ? 'Tippen, wenn du fertig bist' : phase === 'speaking' && followUp === 'listen' ? 'Danach höre ich wieder zu' : phase === 'speaking' && followUp === 'calendar' ? 'Danach öffne ich den Kalender' : ''}</p>
            </div>
          )}
        </div>
      </div>
    </Screen>
  )
}
