// The weekly review as a short guided flow, due on Sunday: 1. how the week went (the
// numbers), 2. what the user enters (weight, how it felt, energy, hunger, a note),
// 3. the coming week planned by days and minutes. Each step can be skipped.

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { db } from '../../db'
import { useToday } from '../../hooks'
import { addDays, formatDayShort, weekStart } from '../../lib/dates'
import { fmt1 } from '../../lib/format'
import { WEEKDAY_SHORT } from '../../lib/volume'
import { planWeekFor, reviewWeekFor, weekdayOf, type WeekSlot } from '../../lib/weekplan'
import { latestMetric, upsertMetric } from '../../store/metrics'
import { reviewForWeek } from '../../store/progress'
import { activePlan } from '../../store/plans'
import { getCheckin, saveCheckin } from '../../store/weekplan'
import { IconCalendar, IconCheck, IconChevronLeft, IconChevronRight, IconEdit, IconScale, IconTrain } from '../../ui/icons'
import { Button, cx, IconButton, NumberInput, Screen, Spinner, StickyFooter } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'
import { WeeklyReviewCard } from '../shared/WeeklyReviewCard'
import { WeekPlanner } from '../shared/WeekPlanner'

const STEPS = ['Rückblick', 'Eintragen', 'Planen'] as const

/** A 1–5 answer as five large buttons with the words at both ends. */
function Scale({ label, value, onChange, low, high, tone }: { label: string; value: number | null; onChange: (v: number | null) => void; low: string; high: string; tone: string }) {
  return (
    <div className="card !p-4">
      <p className="text-[17px] font-semibold">{label}</p>
      <div className="mt-3 grid grid-cols-5 gap-2" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            onClick={() => {
              haptic()
              onChange(value === n ? null : n)
            }}
            className={cx(
              'press flex h-12 items-center justify-center rounded-[14px] text-[19px] font-bold tabular-nums transition-all',
              value === n ? `scale-105 text-white shadow-[0_8px_18px_-8px_rgba(0,0,0,0.4)] ${tone}` : value != null && n < value ? 'bg-fill-strong text-ink' : 'bg-fill text-ink-2',
            )}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[13px] text-ink-3">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  )
}

function StepHeader({ step, onStep }: { step: number; onStep: (n: number) => void }) {
  return (
    <div className="mb-4 flex gap-2">
      {STEPS.map((s, i) => (
        <button
          key={s}
          type="button"
          onClick={() => onStep(i)}
          className={cx('press flex min-w-0 flex-1 flex-col items-start gap-1.5 rounded-[14px] px-1 pt-1 text-left')}
          aria-current={i === step ? 'step' : undefined}
        >
          <span className={cx('h-1.5 w-full rounded-full transition-colors', i <= step ? '[background:var(--coral-base)]' : 'bg-fill-strong')} />
          <span className={cx('text-[13px] font-semibold', i === step ? 'text-ink' : 'text-ink-3')}>
            {i + 1}. {s}
          </span>
        </button>
      ))}
    </div>
  )
}

function TrainingWeek({ week, today }: { week: string; today: string }) {
  const data = useLiveQuery(async () => {
    const sessions = (await db.sessions.where('date').between(week, addDays(week, 6), true, true).toArray()).filter((s) => !!s.endedAt)
    const plan = await activePlan(today)
    return { sessions, planned: plan?.days.length ?? null }
  }, [week, today])
  if (!data) return null
  const days = new Set(data.sessions.map((s) => weekdayOf(s.date)))
  return (
    <div className="grad-card grad-violet animate-rise mb-4 p-5">
      <p className="flex items-center gap-1.5 text-[15px] font-semibold text-white/80">
        <IconTrain size={17} /> Training
      </p>
      <p className="mt-1 text-title1">
        {data.sessions.length} {data.planned ? `von ${data.planned} ` : ''}Einheiten
      </p>
      <div className="mt-4 flex justify-between gap-1">
        {WEEKDAY_SHORT.map((d, i) => (
          <span key={d} className="flex flex-1 flex-col items-center gap-1">
            <span className={cx('flex size-9 items-center justify-center rounded-full text-[14px] font-bold', days.has(i) ? 'bg-white text-[var(--violet-ink)]' : 'glass-on-color text-white/80')}>
              {days.has(i) ? <IconCheck size={17} strokeWidth={3} /> : d.slice(0, 1)}
            </span>
            <span className="text-[12px] font-semibold text-white/75">{d}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

export default function WeekReview() {
  const navigate = useNavigate()
  const toast = useToast()
  const today = useToday()
  const [params, setParams] = useSearchParams()
  const week = params.get('week') ?? reviewWeekFor(today)
  const planFor = planWeekFor(today)
  const step = Math.min(2, Math.max(0, Number(params.get('step') ?? 0) || 0))
  const setStep = (n: number) => {
    haptic()
    setParams({ week, step: String(n) }, { replace: true })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const review = useLiveQuery(() => reviewForWeek(week), [week])
  const saved = useLiveQuery(async () => (await getCheckin(week)) ?? null, [week])
  const lastWeight = useLiveQuery(async () => (await latestMetric('weight')) ?? null, [])

  const [feeling, setFeeling] = useState<number | null>(null)
  const [energy, setEnergy] = useState<number | null>(null)
  const [hunger, setHunger] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const [weight, setWeight] = useState<number | null>(null)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    if (saved === undefined || lastWeight === undefined || loaded) return
    setFeeling(saved?.feeling ?? null)
    setEnergy(saved?.energy ?? null)
    setHunger(saved?.hunger ?? null)
    setNote(saved?.note ?? '')
    setWeight(lastWeight?.date === today ? lastWeight.value : null)
    setLoaded(true)
  }, [saved, lastWeight, loaded, today])

  const persist = async (plan?: { week: string; slots: WeekSlot[] }) => {
    if (weight != null && weight >= 30 && weight <= 300) await upsertMetric('weight', today, weight, 'manual')
    await saveCheckin({
      week,
      feeling,
      energy,
      hunger,
      note: note.trim(),
      plannedWeek: plan?.week ?? saved?.plannedWeek ?? null,
      slots: plan?.slots ?? saved?.slots ?? null,
    })
  }

  const finish = async (plan?: { week: string; slots: WeekSlot[] }) => {
    await persist(plan)
    haptic('success')
    if (!plan) toast({ message: 'Wochenrückblick gespeichert' })
    navigate('/progress', { replace: true })
  }

  return (
    <Screen back="/progress" title="Wochenrückblick" subtitle={`${formatDayShort(week)} bis ${formatDayShort(addDays(week, 6))}`} large={false} bottomPad={false} className={step < 2 ? 'pb-36' : 'pb-12'}>
      <div className={cx('mb-2 flex items-center justify-between', step === 2 && 'hidden')}>
        <IconButton label="Woche davor" className="size-10" onClick={() => setParams({ week: addDays(week, -7), step: String(step) }, { replace: true })}>
          <IconChevronLeft size={20} />
        </IconButton>
        <span className="text-[15px] font-semibold text-ink-2">{week === weekStart(today) ? 'Diese Woche' : week === addDays(weekStart(today), -7) ? 'Letzte Woche' : `Woche ab ${formatDayShort(week)}`}</span>
        <IconButton label="Woche danach" className="size-10" disabled={week >= reviewWeekFor(today)} onClick={() => setParams({ week: addDays(week, 7), step: String(step) }, { replace: true })}>
          <IconChevronRight size={20} />
        </IconButton>
      </div>
      <StepHeader step={step} onStep={setStep} />

      {step === 0 && (
        <div className="animate-fade">
          <TrainingWeek week={week} today={today} />
          {review ? <WeeklyReviewCard review={review} /> : <div className="flex justify-center py-8 text-ink-2"><Spinner /></div>}
        </div>
      )}

      {step === 1 && (
        <div className="animate-fade space-y-3">
          <div className="card !p-4">
            <p className="flex items-center gap-2 text-[17px] font-semibold">
              <IconScale size={19} className="text-body" /> Gewicht heute
            </p>
            <div className="mt-3 flex items-center gap-3">
              <NumberInput className="w-36" value={weight} unit="kg" ariaLabel="Gewicht heute in kg" onChange={setWeight} />
              <span className="text-[15px] text-ink-2">{lastWeight && lastWeight.date !== today ? `Zuletzt ${fmt1(lastWeight.value)} kg am ${formatDayShort(lastWeight.date)}` : !lastWeight ? 'Noch keine Messung' : 'Heute schon gemessen'}</span>
            </div>
            <p className="mt-2 text-[13px] text-ink-3">Morgens, nach dem WC, vor dem Frühstück: so sind die Wochen vergleichbar.</p>
          </div>
          <Scale label="Wie lief die Woche?" value={feeling} onChange={setFeeling} low="Schlecht" high="Sehr gut" tone="[background:var(--coral-base)]" />
          <Scale label="Energie im Training und im Alltag" value={energy} onChange={setEnergy} low="Erschöpft" high="Voller Energie" tone="[background:var(--blue-base)]" />
          <Scale label="Hunger mit deinem Kalorienziel" value={hunger} onChange={setHunger} low="Kaum" high="Ständig" tone="[background:var(--green-base)]" />
          <div className="card !p-4">
            <p className="flex items-center gap-2 text-[17px] font-semibold">
              <IconEdit size={18} className="text-ink-2" /> Notiz
            </p>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              placeholder="Was war los? Stress, Krankheit, Urlaub, ein neuer Rekord …"
              className="mt-2 w-full resize-none rounded-[14px] bg-fill p-3 text-[17px] outline-none placeholder:text-ink-3"
            />
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="animate-fade">
          <div className="mb-4 flex items-start gap-3 rounded-[20px] bg-fill p-4">
            <IconCalendar size={22} className="mt-0.5 shrink-0 text-train" />
            <p className="text-[15px] leading-snug">
              <b>Wie viel Zeit hast du nächste Woche?</b> Wähle die Tage und wie lange. Dein Trainingsplan und der Kalender passen sich daran an.
            </p>
          </div>
          <WeekPlanner today={today} week={planFor} submitLabel="Plan übernehmen und abschließen" onAdopted={(w, slots) => void finish({ week: w, slots })} />
          <Button block variant="ghost" className="mt-2" onClick={() => void finish()}>
            Ohne neue Planung abschließen
          </Button>
        </div>
      )}

      {step < 2 && (
        <StickyFooter>
          <div className="flex w-full gap-2">
            {step > 0 && (
              <Button size="lg" variant="secondary" onClick={() => setStep(step - 1)}>
                Zurück
              </Button>
            )}
            <Button
              block
              size="lg"
              onClick={async () => {
                if (step === 1) await persist()
                setStep(step + 1)
              }}
            >
              {step === 0 ? 'Weiter: Eintragen' : 'Weiter: Woche planen'}
            </Button>
          </div>
        </StickyFooter>
      )}
    </Screen>
  )
}
