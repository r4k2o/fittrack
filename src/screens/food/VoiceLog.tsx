// Say or type what you ate: "Ich habe 2 Toastscheiben mit 30 g Nutella gegessen".
// One big red button records; when speaking stops the text goes to the model, which
// turns it into foods and grams, each matched to the pantry first, so "Toast" is the
// toast at home. Nothing is logged until "Eintragen".

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { aiConfig } from '../../adapters/vision'
import type { Food, Meal } from '../../db'
import { useToday } from '../../hooks'
import type { MatchedItem } from '../../lib/ai'
import { relativeDay } from '../../lib/dates'
import { count, fmtInt } from '../../lib/format'
import { readSpoken } from '../../store/cooking'
import { deleteEntries, logFood, MEAL_LABEL, MEALS, mealForNow } from '../../store/diary'
import { IconMic, IconTrash } from '../../ui/icons'
import { Button, cx, IconButton, Notice, NumberInput, Screen, Segmented, Spinner, StickyFooter } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'
import { FoodSearchSheet } from './FoodSearchSheet'

type Recognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  start: () => void
  stop: () => void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
}

function speechApi(): (new () => Recognition) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

interface Row {
  key: number
  name: string
  food: Food | null
  grams: number
}

const EXAMPLES = ['2 Semmeln mit Butter und Schinken', 'Eine Schüssel Haferflocken mit Milch und Banane', '200 g Topfen mit Beeren']

type Phase = 'idle' | 'listening' | 'busy' | 'done'

/** The big red record button: rings spread while it listens, a spinner while the model reads. */
function MicButton({ phase, onClick, disabled }: { phase: Phase; onClick: () => void; disabled?: boolean }) {
  const listening = phase === 'listening'
  return (
    <div className="relative flex size-44 items-center justify-center">
      {listening && (
        <>
          <span aria-hidden className="mic-ring absolute size-28 rounded-full [background:var(--red-base)]" />
          <span aria-hidden className="mic-ring absolute size-28 rounded-full [background:var(--red-base)] [animation-delay:600ms]" />
          <span aria-hidden className="mic-ring absolute size-28 rounded-full [background:var(--red-base)] [animation-delay:1200ms]" />
        </>
      )}
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={listening}
        aria-label={listening ? 'Zuhören beenden' : 'Sprechen'}
        className={cx(
          'press relative flex size-28 items-center justify-center rounded-full text-white transition-transform duration-300 [background:var(--red-base)] disabled:opacity-60',
          'shadow-[inset_0_2px_0_rgba(255,255,255,0.35),0_18px_36px_-12px_var(--red-shadow)]',
          listening && 'scale-110',
        )}
      >
        {phase === 'busy' ? (
          <Spinner className="size-9 text-white" />
        ) : listening ? (
          <span className="size-9 rounded-[10px] bg-white" />
        ) : (
          <IconMic size={48} strokeWidth={2.2} />
        )}
      </button>
    </div>
  )
}

/** Level bars that bounce while listening. */
function Levels() {
  return (
    <div aria-hidden className="flex h-8 items-center gap-1">
      {[0.2, 0.5, 0.1, 0.7, 0.3, 0.6, 0.15, 0.45, 0.25].map((d, i) => (
        <span key={i} className="level-bar h-8 w-1.5 rounded-full [background:var(--red-base)]" style={{ animationDelay: `${-d}s`, animationDuration: `${700 + ((i * 137) % 500)}ms` }} />
      ))}
    </div>
  )
}

export default function VoiceLog() {
  const navigate = useNavigate()
  const toast = useToast()
  const today = useToday()
  const [params] = useSearchParams()
  const date = params.get('d') ?? today
  const [meal, setMeal] = useState<Meal>((params.get('meal') as Meal | null) ?? mealForNow())
  const cfg = useLiveQuery(async () => (await aiConfig()) ?? null, [])
  const [text, setText] = useState('')
  const [listening, setListening] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [pick, setPick] = useState<number | null>(null)
  const rec = useRef<Recognition | null>(null)
  const textRef = useRef('')
  const field = useRef<HTMLTextAreaElement>(null)
  const Api = speechApi()
  const back = `/food${date !== today ? `?d=${date}` : ''}`
  const phase: Phase = busy ? 'busy' : listening ? 'listening' : rows ? 'done' : 'idle'

  useEffect(() => () => rec.current?.stop(), [])

  const changeText = (t: string) => {
    textRef.current = t
    setText(t)
  }

  const read = async (spoken = textRef.current) => {
    if (!cfg || !spoken.trim()) return
    rec.current?.stop()
    setBusy(true)
    setError(null)
    try {
      const items: MatchedItem[] = await readSpoken(cfg, spoken)
      setRows(items.map((m, i) => ({ key: i, name: m.seen.name, food: m.food, grams: m.seen.grams })))
      if (!items.length) setError('Darin wurde kein Essen erkannt. Sag es noch einmal mit Mengen, zum Beispiel „2 Eier und eine Scheibe Brot“.')
      else haptic('success')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const listen = () => {
    if (!Api) {
      // No speech recognition here (e.g. some home-screen apps): the keyboard's microphone dictates into the field.
      field.current?.focus()
      setError(null)
      return
    }
    if (listening) {
      rec.current?.stop()
      return
    }
    const r = new Api()
    r.lang = 'de-AT'
    r.interimResults = true
    r.continuous = false
    r.onresult = (e) => changeText(Array.from(e.results, (res) => res[0]?.transcript ?? '').join(' '))
    r.onend = () => {
      setListening(false)
      // Spoken and finished: read it right away; the result can still be corrected.
      if (textRef.current.trim()) void read(textRef.current)
    }
    r.onerror = (e) => {
      setListening(false)
      if (e.error === 'not-allowed') setError('Mikrofon nicht erlaubt. Tippe stattdessen oder nutze das Mikrofon der Tastatur.')
      else if (e.error === 'no-speech') setError('Nichts gehört. Tippe auf den roten Knopf und sprich gleich los.')
    }
    rec.current = r
    changeText('')
    setRows(null)
    setError(null)
    setListening(true)
    haptic()
    r.start()
  }

  const ready = (rows ?? []).filter((r) => r.food && r.grams > 0)
  const unmatched = (rows ?? []).filter((r) => !r.food).length
  const kcal = ready.reduce((n, r) => n + (r.food!.per100.kcal * r.grams) / 100, 0)

  const log = async () => {
    if (!ready.length || unmatched) return
    const ids: string[] = []
    for (const r of ready) ids.push((await logFood(r.food!, { grams: r.grams }, meal, date, 'search')).id)
    haptic('success')
    toast({ message: `${count(ids.length, 'Eintrag', 'Einträge')} · ${fmtInt(kcal)} kcal eingetragen`, action: { label: 'Rückgängig', onClick: () => void deleteEntries(ids) } })
    navigate(back, { replace: true })
  }

  const status =
    phase === 'listening' ? 'Ich höre zu …' : phase === 'busy' ? 'Erkenne dein Essen …' : phase === 'done' ? 'Nochmal sprechen?' : Api ? 'Tippen und sagen, was du gegessen hast' : 'Tippen, dann mit dem Mikrofon der Tastatur diktieren'

  return (
    <Screen back title="Sprechen" subtitle={date !== today ? relativeDay(date, today) : `${MEAL_LABEL[meal]}`} large={false} bottomPad={false} className="pb-44">
      {cfg === null && (
        <Notice tone="warn" className="mt-2">
          Zum Erkennen braucht die App einen KI-Zugang.{' '}
          <button type="button" className="font-semibold underline" onClick={() => navigate('/more/ai')}>
            KI einrichten
          </button>
        </Notice>
      )}

      <section
        className={cx(
          'relative mt-2 flex flex-col items-center overflow-hidden rounded-[30px] px-5 pb-6 pt-4 transition-colors duration-500',
          phase === 'listening' ? 'bg-[var(--red-soft)]' : 'bg-surface shadow-[var(--shadow-card)]',
        )}
      >
        <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 size-72 -translate-x-1/2 rounded-full opacity-25 blur-3xl [background:var(--red-base)]" />
        <MicButton phase={phase} onClick={listen} disabled={busy || cfg === null} />
        <p className={cx('mt-1 text-center text-[19px] font-semibold', phase === 'listening' && 'text-[var(--red-ink)]')} aria-live="polite">
          {status}
        </p>
        <div className="mt-2 h-8">{phase === 'listening' && <Levels />}</div>
        {phase === 'listening' && text && <p className="mt-1 text-center text-[22px] font-semibold leading-snug">„{text}“</p>}
        {phase === 'idle' && !text && (
          <div className="mt-2 flex w-full flex-col gap-1.5">
            <p className="text-center text-[13px] font-semibold uppercase tracking-wide text-ink-3">Zum Beispiel</p>
            {EXAMPLES.map((ex) => (
              <button key={ex} type="button" onClick={() => changeText(ex)} className="press rounded-full bg-fill px-4 py-2 text-[15px] text-ink-2">
                „{ex}“
              </button>
            ))}
          </div>
        )}
      </section>

      {phase !== 'listening' && (
        <div className="card mt-3 p-4">
          <label htmlFor="voice-text" className="text-[13px] font-semibold uppercase tracking-wide text-ink-3">
            {text ? 'Erkannter Text, bei Bedarf korrigieren' : 'Oder tippen'}
          </label>
          <textarea
            id="voice-text"
            ref={field}
            value={text}
            onChange={(e) => changeText(e.target.value)}
            rows={2}
            placeholder="z. B. Ich habe 2 Toastscheiben mit 30 g Nutella gegessen"
            className="mt-1 w-full resize-none bg-transparent text-[19px] leading-snug outline-none placeholder:text-ink-3"
          />
          <div className="mt-1 flex justify-end">
            <Button size="sm" disabled={!cfg || !text.trim() || busy} onClick={() => void read()}>
              {busy ? <Spinner className="size-4" /> : rows ? 'Neu erkennen' : 'Erkennen'}
            </Button>
          </div>
        </div>
      )}

      {error && (
        <Notice tone="danger" className="mt-3">
          {error}
        </Notice>
      )}

      {rows && rows.length > 0 && (
        <>
          <div className="mt-5 flex items-baseline justify-between px-1">
            <h2 className="text-[18px] font-semibold">Erkannt</h2>
            <span className="text-[15px] font-semibold tabular-nums text-ink-2">{fmtInt(kcal)} kcal</span>
          </div>
          <div className="card mt-2 divide-y divide-line overflow-hidden !p-0">
            {rows.map((r, i) => (
              <div key={r.key} style={{ '--i': i } as CSSProperties} className={cx('animate-rise flex items-center gap-3 px-4 py-3', !r.food && 'bg-warn-soft')}>
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setPick(r.key)}>
                  <span className={cx('block truncate text-[17px] font-medium', !r.food && 'text-warn-ink')}>{r.food?.name ?? r.name}</span>
                  <span className="block truncate text-[15px] text-ink-2">
                    {r.food ? [r.food.brand, `${fmtInt((r.food.per100.kcal * r.grams) / 100)} kcal`].filter(Boolean).join(' · ') : 'Nicht gefunden – tippen zum Suchen'}
                  </span>
                </button>
                <NumberInput
                  className="w-28"
                  value={r.grams}
                  unit="g"
                  ariaLabel={`${r.name} Gramm`}
                  onChange={(g) => setRows((cur) => (cur ?? []).map((x) => (x.key === r.key ? { ...x, grams: g ?? 0 } : x)))}
                />
                <IconButton label={`${r.name} entfernen`} className="size-10 text-ink-3" onClick={() => setRows((cur) => (cur ?? []).filter((x) => x.key !== r.key))}>
                  <IconTrash size={18} />
                </IconButton>
              </div>
            ))}
          </div>
        </>
      )}

      {rows && rows.length > 0 && (
        <StickyFooter>
          <div className="flex w-full flex-col gap-2">
            <Segmented size="sm" value={meal} onChange={setMeal} options={MEALS.map((m) => ({ value: m, label: MEAL_LABEL[m] }))} />
            <Button block size="lg" disabled={!ready.length || !!unmatched} onClick={() => void log()}>
              {unmatched ? `${count(unmatched, 'Eintrag', 'Einträge')} ohne Lebensmittel` : `Eintragen · ${fmtInt(kcal)} kcal`}
            </Button>
          </div>
        </StickyFooter>
      )}

      <FoodSearchSheet
        open={pick != null}
        title="Lebensmittel wählen"
        onClose={() => setPick(null)}
        onPick={(f) => {
          setRows((cur) => (cur ?? []).map((x) => (x.key === pick ? { ...x, food: f } : x)))
          setPick(null)
        }}
      />
    </Screen>
  )
}
