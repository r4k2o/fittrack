// The assistant lives on top of the app, not on a page of its own. One tap on the glowing
// dot and it listens, with the screen's edge glowing for as long as the microphone is
// open; the answer appears over whatever is on screen, each thing it did with its
// "Rückgängig". It listens again only when it asked something back.

import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { aiConfig, transcribe } from '../../adapters/vision'
import { TRANSCRIBES } from '../../lib/ai'
import type { ChatTurn } from '../../lib/assistant'
import { IconAlert, IconCheck, IconKeyboard, IconSend, IconSpeaker, IconSpeakerOff, IconX } from '../../ui/icons'
import { Button, cx, IconButton, useVisibleArea } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { Orb, type OrbState } from '../../ui/Orb'
import { canHear, canSpeak, hear, speak, stopSpeaking, unlockSpeech, type Ear } from '../../ui/speech'

// The planner and the exercise library come with it: loaded after the first paint.
const brain = () => import('../../store/assistant')

type Phase = 'closed' | 'opening' | 'listening' | 'busy' | 'speaking' | 'idle'

interface Result {
  ok: boolean
  label: string
  undo?: () => Promise<void>
  undone?: boolean
}

interface Answer {
  text: string
  results: Result[]
}

const VOICE_KEY = 'balance-assistant-voice'
const EXAMPLES = ['Zum Frühstück zwei Eier und ein Vollkornbrot', 'Verschieb mein Training auf morgen', 'Wie viel Eiweiß fehlt mir heute noch?', 'Ich habe diese Woche nur Mittwoch und Samstag Zeit', 'Trag 81,4 Kilo ein']
/** What was said longer ago than this belongs to another conversation. */
const FORGET_MS = 5 * 60_000
/** An answer that only confirms goes away by itself. */
const CLOSE_MS = 10_000

const ORB: Record<Phase, OrbState> = { closed: 'idle', opening: 'busy', listening: 'listening', busy: 'busy', speaking: 'speaking', idle: 'idle' }
const LABEL: Record<Phase, string> = { closed: '', opening: 'Mikrofon startet …', listening: 'Ich höre zu', busy: 'Einen Moment …', speaking: 'Balance', idle: 'Balance' }

export function AssistantLayer({ button }: { button: boolean }) {
  const navigate = useNavigate()
  const cfg = useLiveQuery(async () => (await aiConfig()) ?? null, [])
  const [phase, setPhase] = useState<Phase>('closed')
  const [heard, setHeard] = useState('')
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [typing, setTyping] = useState(false)
  const [draft, setDraft] = useState('')
  const [example, setExample] = useState(0)
  const [voice, setVoice] = useState(() => localStorage.getItem(VOICE_KEY) !== 'off' && canSpeak())
  const ear = useRef<Ear | null>(null)
  const edge = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const talk = useRef<{ at: number; turns: ChatTurn[]; undos: Result[] }>({ at: 0, turns: [], undos: [] })
  // Each question has a number: what belongs to an older one no longer counts.
  const turn = useRef(0)

  const close = useCallback(() => {
    turn.current++
    ear.current?.cancel()
    ear.current = null
    stopSpeaking()
    setPhase('closed')
    setTyping(false)
    setDraft('')
    setHeard('')
    setError(null)
  }, [])

  useEffect(() => {
    // in the browser's idle time, so the first answer does not wait for it
    const t = window.setTimeout(() => void brain(), 3000)
    return () => window.clearTimeout(t)
  }, [])

  // Full-screen flows (a workout, the camera) have the screen to themselves.
  useEffect(() => {
    if (!button) close()
  }, [button, close])

  // Leaving the app closes the microphone.
  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === 'hidden' && ear.current) close()
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      ear.current?.cancel()
      stopSpeaking()
    }
  }, [close])

  const confirmed = phase === 'idle' && !typing && !error && !!answer?.results.length && answer.results.every((r) => r.ok && !r.undone) && !answer.text.trim().endsWith('?')
  useEffect(() => {
    if (!confirmed) return
    const t = window.setTimeout(close, CLOSE_MS)
    return () => window.clearTimeout(t)
  }, [confirmed, close])

  const send = async (message: string, spoken: boolean) => {
    const text = message.trim()
    if (!cfg || !text) return
    const my = ++turn.current
    const mine = () => turn.current === my
    const mem = talk.current
    if (Date.now() - mem.at > FORGET_MS) talk.current = { at: 0, turns: [], undos: [] }
    setHeard(text)
    setDraft('')
    setAnswer(null)
    setError(null)
    setPhase('busy')
    try {
      const { askAssistant, runAction } = await brain()
      const reply = await askAssistant(cfg, talk.current.turns, text)
      // closed while it was thinking: nothing is changed any more
      if (!mine()) return
      const results: Result[] = []
      for (const action of reply.actions) {
        if (action.type === 'undo') {
          const last = talk.current.undos
          talk.current.undos = []
          for (const r of [...last].reverse()) await r.undo?.()
          results.push(last.length ? { ok: true, label: `Rückgängig: ${last.map((r) => r.label).join(', ')}` } : { ok: false, label: 'Es gibt nichts mehr zum Rückgängigmachen.' })
          continue
        }
        results.push(await runAction(action))
      }
      if (reply.unread) results.push({ ok: false, label: 'Einen Teil davon konnte ich nicht ausführen. Sag es bitte anders.' })
      const failed = results.filter((r) => !r.ok)
      const undoable = results.filter((r) => r.undo)
      if (undoable.length) talk.current.undos = undoable
      if (results.length) haptic(failed.length ? undefined : 'success')
      // When nothing worked the model's sentence would claim otherwise: the reasons replace it.
      const nothing = results.length > 0 && failed.length === results.length
      const say = nothing ? failed.map((r) => r.label).join(' ') : reply.reply
      const log = results.map((r) => `${r.ok ? 'erledigt' : 'fehlgeschlagen'}: ${r.label}`).join('; ')
      talk.current.at = Date.now()
      talk.current.turns = [...talk.current.turns, { role: 'user' as const, text }, { role: 'assistant' as const, text: log ? `${say} [${log}]` : say }].slice(-10)
      if (!mine()) return
      setAnswer({ text: say, results: nothing ? [] : results })
      const after = () => {
        if (!mine()) return
        setPhase('idle')
        // iOS needs a moment to hand the sound from the speaker back to the microphone.
        if (spoken && say.trim().endsWith('?')) window.setTimeout(() => mine() && listen(), 600)
      }
      if (voice) {
        setPhase('speaking')
        speak([say, ...(nothing ? [] : failed.map((r) => r.label))].join(' '), after)
      } else after()
    } catch (e) {
      if (!mine()) return
      setError(e instanceof Error ? e.message : String(e))
      setPhase('idle')
    }
  }

  const listen = () => {
    if (!cfg) return
    const my = ++turn.current
    const mine = () => turn.current === my
    stopSpeaking()
    ear.current?.cancel()
    setTyping(false)
    setHeard('')
    setError(null)
    setAnswer(null)
    setExample((n) => (n + 1) % EXAMPLES.length)
    setPhase('opening')
    ear.current = hear({
      transcribe: TRANSCRIBES[cfg.provider] ? (wav) => transcribe(cfg, wav) : null,
      onLive: () => {
        if (!mine()) return
        haptic()
        setPhase('listening')
      },
      onText: (t) => mine() && setHeard(t),
      onLevel: (n) => edge.current?.style.setProperty('--level', String(n)),
      onReading: () => mine() && setPhase('busy'),
      onDone: (t) => {
        if (!mine()) return
        ear.current = null
        if (t) return void send(t, true)
        setError('Ich habe nichts verstanden. Tippe auf den Punkt und sprich noch einmal.')
        setPhase('idle')
      },
      onError: (m) => {
        if (!mine()) return
        ear.current = null
        setError(m)
        setPhase('idle')
      },
    })
  }

  const type = () => {
    turn.current++
    ear.current?.cancel()
    ear.current = null
    stopSpeaking()
    setTyping(true)
    setHeard('')
    setPhase('idle')
    window.setTimeout(() => field.current?.focus(), 50)
  }

  const tap = () => {
    haptic()
    if (phase === 'busy') return
    if (phase === 'listening' || phase === 'opening') return ear.current?.finish()
    if (!cfg) {
      setAnswer(null)
      return setPhase('idle')
    }
    // no way to listen here: the keyboard has a microphone of its own
    if (!canHear(TRANSCRIBES[cfg.provider])) return type()
    if (voice) unlockSpeech()
    listen()
  }

  const undo = async (r: Result) => {
    haptic()
    await r.undo?.()
    talk.current.undos = talk.current.undos.filter((x) => x.label !== r.label)
    talk.current.turns.push({ role: 'user', text: `[Ich habe rückgängig gemacht: ${r.label}]` })
    setAnswer((a) => a && { ...a, results: a.results.map((x) => (x === r ? { ...x, undone: true } : x)) })
  }

  const toggleVoice = () => {
    const on = !voice
    setVoice(on)
    localStorage.setItem(VOICE_KEY, on ? 'on' : 'off')
    if (on) unlockSpeech()
    else if (phase === 'speaking') {
      turn.current++
      stopSpeaking()
      setPhase('idle')
    }
  }

  const area = useVisibleArea(typing)
  if (!button || cfg === undefined) return null
  // above the keyboard instead of the tab bar while it is open
  const lift = (gap: number) => (area ? { bottom: document.documentElement.clientHeight - area.top - area.height + gap } : undefined)
  const open = phase !== 'closed'
  const listening = phase === 'listening'

  return (
    <>
      <div ref={edge} aria-hidden className={cx('talk-edge pointer-events-none fixed inset-0 z-50 transition-opacity duration-500', listening ? 'opacity-100' : 'opacity-0')}>
        {listening && <span />}
      </div>

      {open && (
        <section role="dialog" aria-label="Assistent" style={lift(8)} className="animate-rise fixed inset-x-3 bottom-[calc(max(env(safe-area-inset-bottom),0.75rem)+4.25rem)] z-30 mx-auto max-w-xl rounded-card bg-surface p-5 shadow-float">
          <div className="-mr-2 -mt-2 flex items-center">
            <p aria-live="polite" className="min-w-0 flex-1 text-subhead font-semibold text-ink-2">
              {LABEL[phase]}
            </p>
            {canSpeak() && (
              <IconButton label={voice ? 'Vorlesen aus' : 'Vorlesen an'} onClick={toggleVoice}>
                {voice ? <IconSpeaker size={20} className="text-ink-2" /> : <IconSpeakerOff size={20} className="text-ink-3" />}
              </IconButton>
            )}
            <IconButton label="Assistent schließen" onClick={close}>
              <IconX size={20} className="text-ink-2" />
            </IconButton>
          </div>

          <div className="max-h-[45dvh] overflow-y-auto">
            {!cfg ? (
              <>
                <p className="text-base">Der Assistent braucht einen kostenlosen KI-Zugang.</p>
                <Button
                  className="mt-3"
                  onClick={() => {
                    close()
                    navigate('/more/ai')
                  }}
                >
                  KI einrichten
                </Button>
              </>
            ) : answer ? (
              <div aria-live="polite">
                <p className="text-headline [overflow-wrap:anywhere]">{answer.text}</p>
                {answer.results.map((r, i) => (
                  <div key={i} className={cx('mt-2.5 flex items-start gap-2.5 rounded-2xl px-3 py-2.5', r.ok ? 'bg-fill' : 'bg-warn-soft')}>
                    <span className={cx('flex size-6 shrink-0 items-center justify-center rounded-full text-white', !r.ok ? 'bg-warn' : r.undone ? 'bg-ink-3' : 'bg-brand')}>{r.ok ? <IconCheck size={14} /> : <IconAlert size={14} />}</span>
                    <span className="min-w-0 flex-1 pt-0.5">
                      <span className={cx('block text-subhead', !r.ok && 'text-warn-ink', r.undone && 'text-ink-3 line-through')}>{r.label}</span>
                      {r.undo && !r.undone && (
                        <button type="button" onClick={() => void undo(r)} className="press -mb-1.5 -ml-2 rounded-full px-2 py-2 text-subhead font-semibold">
                          Rückgängig
                        </button>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            ) : error ? (
              <p className="text-base">{error}</p>
            ) : (
              (heard || phase !== 'busy') && <p className={cx('text-title3', !heard && 'text-ink-3')}>„{heard || EXAMPLES[example]}“</p>
            )}
          </div>

          {/* the dot floats over the right end of this row */}
          <div className="mt-3 flex h-14 items-center pr-[4.5rem]">
            {typing ? (
              <form
                className="flex min-w-0 flex-1 items-center rounded-full bg-fill py-1 pl-4 pr-1"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (voice) unlockSpeech()
                  field.current?.blur()
                  setTyping(false)
                  void send(draft, false)
                }}
              >
                <input ref={field} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Was soll ich tun?" enterKeyHint="send" aria-label="Nachricht" className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none placeholder:text-ink-3" />
                <button type="submit" aria-label="Senden" disabled={!draft.trim()} className="press flex size-10 shrink-0 items-center justify-center rounded-full bg-ink text-page disabled:opacity-30">
                  <IconSend size={20} />
                </button>
              </form>
            ) : (
              cfg &&
              phase !== 'busy' && (
                <IconButton label="Tippen" variant="fill" onClick={type}>
                  <IconKeyboard size={20} />
                </IconButton>
              )
            )}
          </div>
        </section>
      )}

      <button
        type="button"
        aria-label={listening || phase === 'opening' ? 'Fertig gesprochen' : phase === 'busy' ? 'Assistent denkt nach' : 'Assistent'}
        aria-pressed={listening}
        onClick={tap}
        style={lift(20)}
        className={cx('press orb-halo fixed z-40 rounded-full bottom-[calc(max(env(safe-area-inset-bottom),0.75rem)+5rem)] right-[max(1.25rem,calc(50vw-17rem))]', !open && 'animate-pop')}
      >
        <Orb size={56} state={ORB[phase]} />
      </button>
    </>
  )
}
