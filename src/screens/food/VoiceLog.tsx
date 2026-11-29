// Say or type what you ate: "Ich habe 2 Toastscheiben mit 30 g Nutella gegessen".
// The model turns it into foods and grams; each is matched to the pantry first, so
// "Toast" is the toast at home. Nothing is logged until "Eintragen".

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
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
  const Api = speechApi()
  const back = `/food${date !== today ? `?d=${date}` : ''}`

  useEffect(() => () => rec.current?.stop(), [])

  const listen = () => {
    if (!Api) return
    if (listening) {
      rec.current?.stop()
      return
    }
    const r = new Api()
    r.lang = 'de-AT'
    r.interimResults = true
    r.continuous = false
    r.onresult = (e) => setText(Array.from(e.results, (res) => res[0]?.transcript ?? '').join(' '))
    r.onend = () => setListening(false)
    r.onerror = (e) => {
      setListening(false)
      if (e.error === 'not-allowed') setError('Mikrofon nicht erlaubt. Tippe stattdessen oder nutze das Mikrofon der Tastatur.')
    }
    rec.current = r
    setError(null)
    setListening(true)
    haptic()
    r.start()
  }

  const read = async () => {
    if (!cfg || !text.trim()) return
    rec.current?.stop()
    setBusy(true)
    setError(null)
    try {
      const items: MatchedItem[] = await readSpoken(cfg, text)
      setRows(items.map((m, i) => ({ key: i, name: m.seen.name, food: m.food, grams: m.seen.grams })))
      if (!items.length) setError('Darin wurde kein Essen erkannt.')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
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

  return (
    <Screen back title="Sprechen" subtitle={date !== today ? relativeDay(date, today) : undefined} bottomPad={false} className="pb-44">
      {cfg === null && (
        <Notice tone="warn" className="mt-2">
          Zum Erkennen braucht die App einen KI-Zugang.{' '}
          <button type="button" className="font-semibold underline" onClick={() => navigate('/more/ai')}>
            KI einrichten
          </button>
        </Notice>
      )}
      <div className="card mt-2 p-4">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          placeholder="z. B. Ich habe 2 Toastscheiben mit 30 g Nutella gegessen"
          aria-label="Was hast du gegessen?"
          className="w-full resize-none bg-transparent text-[19px] leading-snug outline-none placeholder:text-ink-3"
        />
        <div className="mt-2 flex items-center gap-2">
          {Api && (
            <button
              type="button"
              onClick={listen}
              aria-pressed={listening}
              className={cx('press flex min-h-11 items-center gap-2 rounded-full px-4 text-[17px] font-semibold', listening ? 'bg-danger text-white' : 'bg-fill text-ink')}
            >
              <IconMic size={20} /> {listening ? 'Hört zu …' : 'Sprechen'}
            </button>
          )}
          <Button className="ml-auto" disabled={!cfg || !text.trim() || busy} onClick={() => void read()}>
            {busy ? <Spinner className="size-5" /> : 'Erkennen'}
          </Button>
        </div>
        {!Api && <p className="mt-2 text-[15px] text-ink-2">Tipp: Das Mikrofon auf der iPhone-Tastatur diktiert direkt ins Feld.</p>}
      </div>

      {error && (
        <Notice tone="danger" className="mt-4">
          {error}
        </Notice>
      )}

      {rows && rows.length > 0 && (
        <div className="card mt-4 divide-y divide-line overflow-hidden !p-0">
          {rows.map((r) => (
            <div key={r.key} className="flex items-center gap-3 px-4 py-2.5">
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setPick(r.key)}>
                <span className={cx('block truncate text-[17px]', !r.food && 'text-warn-ink')}>{r.food?.name ?? r.name}</span>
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
