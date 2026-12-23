// The weekly summary as one flow in two steps: how the week went, then the next week
// planned by days and minutes. A plan put together by hand is not rebuilt; it is only
// shown. Earlier weeks can be looked at with the arrows.

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { db } from '../../db'
import { useToday } from '../../hooks'
import { addDays, formatDayMonth, weekStart } from '../../lib/dates'
import { count } from '../../lib/format'
import { WEEKDAY_LONG, WEEKDAY_SHORT } from '../../lib/volume'
import { planWeekFor, reviewWeekFor, weekdayOf, type WeekSlot } from '../../lib/weekplan'
import { reviewForWeek } from '../../store/progress'
import { isOwnPlan } from '../../store/ownplan'
import { activePlan, type PlanBundle } from '../../store/plans'
import { getCheckin, planForWeek, saveCheckin } from '../../store/weekplan'
import { IconCheck, IconChevronLeft, IconChevronRight, IconEdit, IconRepeat, IconTrain } from '../../ui/icons'
import { Button, cx, Group, IconButton, ListRow, Screen, Spinner, StickyFooter } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'
import { WeeklyReviewCard } from '../shared/WeeklyReviewCard'
import { WeekPlanner } from '../shared/WeekPlanner'

/** A 1–5 answer as five large buttons with the words at both ends. */
function Scale({ label, value, onChange, low, high }: { label: string; value: number | null; onChange: (v: number | null) => void; low: string; high: string }) {
  return (
    <div className="card mt-4 !p-4">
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
              value === n ? 'scale-105 text-white shadow-[0_8px_18px_-8px_rgba(0,0,0,0.4)] [background:var(--coral-base)]' : value != null && n < value ? 'bg-fill-strong text-ink' : 'bg-fill text-ink-2',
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

function StepHeader({ steps, step, onStep }: { steps: string[]; step: number; onStep: (n: number) => void }) {
  return (
    <div className="mb-4 flex gap-2">
      {steps.map((s, i) => (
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

/** The coming week of a plan by hand: it stays as it is unless the user says otherwise. */
function OwnWeek({ bundle, onEdit, onGenerate, onDone }: { bundle: PlanBundle; onEdit: () => void; onGenerate: () => void; onDone: () => void }) {
  const days = [...bundle.days].sort((a, b) => (a.weekday ?? 7) - (b.weekday ?? 7))
  return (
    <>
      <div className="grad-card grad-violet animate-rise p-5">
        <p className="flex items-center gap-1.5 text-[15px] font-semibold text-white/80">
          <IconTrain size={17} /> Dein eigener Plan
        </p>
        <p className="mt-1 text-title1">{bundle.plan.name}</p>
        <ul className="mt-3 divide-y divide-white/20">
          {days.map((d) => (
            <li key={d.id} className="flex items-baseline justify-between gap-3 py-2.5">
              <span className="min-w-0 truncate text-[17px] font-semibold">{d.name}</span>
              <span className="shrink-0 text-[15px] text-white/80">
                {d.weekday != null ? WEEKDAY_LONG[d.weekday] : 'Flexibel'} · {count(d.exercises.length, 'Übung', 'Übungen')}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <Group className="mt-3">
        <ListRow icon={<IconEdit size={18} />} iconTone="train" title="Plan bearbeiten" onClick={onEdit} />
        <ListRow icon={<IconRepeat size={18} />} iconTone="slate" title="Woche automatisch planen" subtitle="Ersetzt deinen eigenen Plan" onClick={onGenerate} />
      </Group>
      <StickyFooter>
        <Button block size="lg" onClick={onDone}>
          So lassen
        </Button>
      </StickyFooter>
    </>
  )
}

export default function WeekReview() {
  const navigate = useNavigate()
  const toast = useToast()
  const today = useToday()
  const [params, setParams] = useSearchParams()
  const current = reviewWeekFor(today)
  const week = params.get('week') ?? current
  const planFor = planWeekFor(today)
  const planLabel = planFor === weekStart(today) ? 'Diese Woche planen' : 'Nächste Woche planen'
  // only the current review leads on to planning; earlier weeks are there to look back
  const step = week === current && params.get('step') === '1' ? 1 : 0
  const setStep = (n: number) => {
    haptic()
    setParams({ step: String(n) }, { replace: true })
    window.scrollTo({ top: 0 })
  }

  const review = useLiveQuery(() => reviewForWeek(week), [week])
  const saved = useLiveQuery(() => getCheckin(current), [current])
  const own = useLiveQuery(async () => {
    const bundle = await planForWeek(planFor, today)
    return bundle && isOwnPlan(bundle.plan) ? bundle : null
  }, [planFor, today])
  const [generate, setGenerate] = useState(false)
  const [feeling, setFeeling] = useState<number | null>(null)
  useEffect(() => {
    if (saved) setFeeling(saved.feeling)
  }, [saved])

  const finish = async (plan?: { week: string; slots: WeekSlot[] }) => {
    await saveCheckin({
      week: current,
      feeling,
      energy: saved?.energy ?? null,
      hunger: saved?.hunger ?? null,
      note: saved?.note ?? '',
      plannedWeek: plan?.week ?? saved?.plannedWeek ?? null,
      slots: plan?.slots ?? saved?.slots ?? null,
    })
    haptic('success')
    if (!plan) toast({ message: 'Weekly Summary gespeichert' })
    navigate('/progress', { replace: true })
  }

  const shift = (days: number) => {
    const to = addDays(week, days)
    setParams(to === current ? {} : { week: to }, { replace: true })
  }

  return (
    <Screen back="/progress" title="Weekly Summary" large={false} bottomPad={false} className="pb-36">
      {week === current && <StepHeader steps={['Rückblick', planLabel]} step={step} onStep={setStep} />}

      {step === 0 && (
        <>
          <div className="mb-3 flex items-center justify-between">
            <IconButton label="Woche davor" className="size-10" onClick={() => shift(-7)}>
              <IconChevronLeft size={20} />
            </IconButton>
            <span className="text-[17px] font-semibold">
              {formatDayMonth(week)} bis {formatDayMonth(addDays(week, 6))}
            </span>
            <IconButton label="Woche danach" className="size-10 disabled:opacity-30" disabled={week >= current} onClick={() => shift(7)}>
              <IconChevronRight size={20} />
            </IconButton>
          </div>
          <TrainingWeek week={week} today={today} />
          {review ? (
            <WeeklyReviewCard review={review} />
          ) : (
            <div className="flex justify-center py-8 text-ink-2">
              <Spinner />
            </div>
          )}
          {week === current && (
            <>
              <Scale label="Wie lief die Woche?" value={feeling} onChange={setFeeling} low="Schlecht" high="Sehr gut" />
              <StickyFooter>
                <Button block size="lg" onClick={() => setStep(1)}>
                  {planLabel}
                </Button>
              </StickyFooter>
            </>
          )}
        </>
      )}

      {step === 1 && own && !generate && (
        <OwnWeek bundle={own} onEdit={() => navigate('/train/plan')} onGenerate={() => setGenerate(true)} onDone={() => void finish()} />
      )}
      {step === 1 && own !== undefined && (!own || generate) && (
        <>
          <WeekPlanner today={today} week={planFor} onAdopted={(w, slots) => void finish({ week: w, slots })} />
          <Button block variant="ghost" className="mt-2" onClick={() => void finish()}>
            Ohne Planung abschließen
          </Button>
        </>
      )}
    </Screen>
  )
}
