// Say what you ate: "Ich habe 2 Toastscheiben mit 30 g Nutella gegessen". One glowing
// button records; when speaking stops the text goes to the model, which turns it into
// foods and grams, each matched to what is logged often first. The meal is chosen last;
// nothing is logged until "Eintragen".

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { aiConfig } from '../../adapters/vision'
import type { Food, Meal } from '../../db'
import { useToday } from '../../hooks'
import type { MatchedItem } from '../../lib/ai'
import { relativeDay } from '../../lib/dates'
import { count, fmtInt } from '../../lib/format'
import { deleteEntries, logFood, MEAL_LABEL, MEALS, mealForNow } from '../../store/diary'
import { readSpoken } from '../../store/spoken'
import { IconMic, IconTrash } from '../../ui/icons'
import { Button, cx, IconButton, Notice, NumberInput, Screen, Segmented, Spinner, StickyFooter } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { speechApi, type Recognition } from '../../ui/speech'
import { useToast } from '../../ui/toast'
import { FoodSearchSheet } from './FoodSearchSheet'

interface Row {
  key: number
  name: string
  food: Food | null
  grams: number
}

type Phase = 'idle' | 'listening' | 'busy' | 'done'

/** The record button: colours drift inside it, rings spread while it listens, a spinner while the model reads. */
function MicButton({ phase, onClick, disabled, small }: { phase: Phase; onClick: () => void; disabled?: boolean; small?: boolean }) {
  const listening = phase === 'listening'
  return (
    <div className={cx('relative flex items-center justify-center transition-all duration-500', small ? 'size-28' : 'size-56')}>
      {listening && [0, 600, 1200].map((d) => <span key={d} aria-hidden className="mic-ring siri-ring absolute size-36 rounded-full" style={{ animationDelay: `${d}ms` }} />)}
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={listening}
        aria-label={listening ? 'Zuhören beenden' : phase === 'done' ? 'Nochmal sprechen' : 'Sprechen'}
        className={cx('siri siri-glow press relative flex items-center justify-center rounded-full text-white transition-all duration-500', disabled && phase !== 'busy' && 'opacity-50', small ? 'size-20' : 'size-36', listening && 'siri-fast scale-105')}
      >
        <span className="relative">
          {phase === 'busy' ? <Spinner className="size-10 text-white" /> : listening ? <span className="block size-10 rounded-[12px] bg-white" /> : <IconMic size={small ? 32 : 58} strokeWidth={2.1} />}
        </span>
      </button>
    </div>
  )
}

const LEVEL_COLORS = ['#32ade6', '#3f8cf0', '#5e6cf0', '#7d5ff2', '#9d57f2', '#bf52e8', '#db50cf', '#ee56ad', '#f8648c']

/** Level bars that bounce while listening. */
function Levels() {
  return (
    <div aria-hidden className="flex h-12 items-center gap-1.5">
      {[0.2, 0.5, 0.1, 0.7, 0.3, 0.6, 0.15, 0.45, 0.25].map((d, i) => (
        <span key={i} className="level-bar h-12 w-[7px] rounded-full" style={{ background: LEVEL_COLORS[i], animationDelay: `${-d}s`, animationDuration: `${700 + ((i * 137) % 500)}ms` }} />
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
      // No speech recognition in this browser: the keyboard's microphone dictates into the field below.
      if (textRef.current.trim()) void read()
      else field.current?.focus()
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
      if (e.error === 'not-allowed') setError('Mikrofon nicht erlaubt. Erlaube es, wenn das iPhone danach fragt.')
      else if (e.error === 'no-speech') setError('Nichts gehört. Tippe auf den Knopf und sprich gleich los.')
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

  const found = !!rows?.length

  return (
    <Screen back title="Sprechen" subtitle={date !== today ? relativeDay(date, today) : undefined} large={false} bottomPad={false} className="pb-44">
      {cfg === null && (
        <Notice tone="warn" className="mt-2">
          Zum Erkennen braucht die App einen KI-Zugang.{' '}
          <button type="button" className="font-semibold underline" onClick={() => navigate('/more/ai')}>
            KI einrichten
          </button>
        </Notice>
      )}

      <section className={cx('flex flex-col items-center transition-all duration-500', found ? 'pt-1' : 'min-h-[68dvh] justify-center')}>
        <MicButton phase={phase} onClick={listen} disabled={busy || cfg === null} small={found} />
        <div className={cx('mt-4 flex h-12 items-center', phase !== 'listening' && 'hidden')}>
          <Levels />
        </div>
        {text && Api && (
          <p className={cx('mt-4 max-w-sm px-4 text-center font-semibold leading-snug', found ? 'text-[17px] text-ink-2' : 'text-[22px]')} aria-live="polite">
            „{text}“
          </p>
        )}
        {!Api && !found && (
          <textarea
            ref={field}
            aria-label="Was hast du gegessen?"
            value={text}
            onChange={(e) => changeText(e.target.value)}
            rows={2}
            placeholder="Mit dem Mikrofon der Tastatur diktieren"
            className="card mt-6 w-full resize-none p-4 text-[17px] leading-snug outline-none placeholder:text-ink-3"
          />
        )}
      </section>

      {error && (
        <Notice tone="danger" className="mt-3">
          {error}
        </Notice>
      )}

      {rows && rows.length > 0 && (
        <>
          <div className="mt-3 flex items-baseline justify-between px-1">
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
