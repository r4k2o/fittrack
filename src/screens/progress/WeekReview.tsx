// The weekly summary as one flow in four steps: how the week went, with its words, figures
// and photos, then the next week, which carries on as planned unless there is less time, a
// few dishes for it if the user likes, and a backup to finish.
// Earlier weeks can be looked at with the arrows.

import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useToday } from '../../hooks'
import { addDays, formatDayMonth, isoWeek, weekStart } from '../../lib/dates'
import { WEEKDAY_SHORT } from '../../lib/volume'
import { planWeekFor, reviewWeekFor, weekdayOf, type WeekSlot } from '../../lib/weekplan'
import { listPhotos, POSE_LABEL, POSES } from '../../store/photos'
import { reviewForWeek } from '../../store/progress'
import { getCheckin, saveCheckin } from '../../store/weekplan'
import { weekTraining } from '../../store/weektext'
import { IconCamera, IconCheck, IconChevronLeft, IconChevronRight, IconTrain } from '../../ui/icons'
import { Button, CardTitle, cx, IconButton, Screen, Spinner, StickyFooter } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'
import { WeeklyReviewCard } from '../shared/WeeklyReviewCard'
import { BackupStep } from './BackupStep'
import { FoodAhead } from './FoodAhead'
import { PhotoCell, photoOf } from './photos/PhotoCell'
import { WeekAhead } from './WeekAhead'
import { WeekWords } from './WeekWords'

/** A 1–5 answer as five large buttons with the words at both ends. */
function Scale({ label, value, onChange, low, high }: { label: string; value: number | null; onChange: (v: number | null) => void; low: string; high: string }) {
  return (
    <div className="card mt-3 p-5">
      <p className="text-headline">{label}</p>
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
              'press flex h-12 items-center justify-center rounded-full text-headline tabular-nums',
              value === n ? 'bg-ink text-page' : 'bg-fill text-ink',
            )}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-footnote text-ink-2">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  )
}

/** `open`: how many of the steps can be opened from here. */
function StepHeader({ steps, step, open, onStep }: { steps: string[]; step: number; open: number; onStep: (n: number) => void }) {
  return (
    <div className="mb-4 flex gap-2">
      {steps.map((s, i) => (
        <button
          key={s}
          type="button"
          disabled={i >= open}
          onClick={() => onStep(i)}
          className={cx('press flex min-w-0 flex-1 flex-col items-start gap-1.5 rounded-2xl px-1 pt-1 text-left')}
          aria-current={i === step ? 'step' : undefined}
        >
          <span className={cx('h-1.5 w-full rounded-full transition-colors', i <= step ? 'bg-ink' : 'bg-fill-strong')} />
          <span className={cx('text-footnote font-semibold', i === step ? 'text-ink' : 'text-ink-3')}>
            {i + 1}. {s}
          </span>
        </button>
      ))}
    </div>
  )
}

function TrainingWeek({ week }: { week: string }) {
  const data = useLiveQuery(() => weekTraining(week), [week])
  if (!data) return null
  const days = new Set(data.sessions.map((s) => weekdayOf(s.date)))
  return (
    <div className="grad-card grad-violet animate-rise mb-3 p-5">
      <CardTitle onColor icon={<IconTrain size={18} />}>Training</CardTitle>
      <p className="mt-1 text-title1">
        {data.sessions.length} {data.planned ? `von ${data.planned} ` : ''}Einheiten
      </p>
      <div className="mt-4 flex justify-between gap-1">
        {WEEKDAY_SHORT.map((d, i) => (
          <span key={d} className="flex flex-1 flex-col items-center gap-1">
            <span className={cx('flex size-9 items-center justify-center rounded-full text-subhead font-semibold', days.has(i) ? 'bg-white text-[var(--violet-ink)]' : 'glass-on-color text-white/85')}>
              {days.has(i) ? <IconCheck size={18} /> : d.slice(0, 1)}
            </span>
            <span className="text-caption font-semibold text-white/85">{d}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

/** This week's progress photos; they are the same ones as under "Fotos". */
function PhotoWeek({ today, back }: { today: string; back: string }) {
  const photos = useLiveQuery(() => listPhotos(), [])
  if (!photos) return null
  return (
    <section className="card mt-3 p-5">
      <CardTitle icon={<IconCamera size={18} />}>Fortschrittsfotos</CardTitle>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {POSES.map((p) => (
          <div key={p}>
            <PhotoCell pose={p} photo={photoOf(photos, isoWeek(today), p)} back={back} />
            <p className="mt-1.5 text-center text-footnote text-ink-2">{POSE_LABEL[p]}</p>
          </div>
        ))}
      </div>
    </section>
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
  const at = params.get('step')
  const step = week !== current ? 0 : at === '1' ? 1 : at === '2' ? 2 : at === '3' ? 3 : 0
  const setStep = (n: number) => {
    haptic()
    put({ step: String(n) })
    window.scrollTo({ top: 0 })
  }

  const review = useLiveQuery(() => reviewForWeek(week), [week])
  const saved = useLiveQuery(() => getCheckin(current), [current])
  // kept in the address, so it is still there after a trip to the camera
  const feeling = params.has('f') ? Number(params.get('f')) || null : (saved?.feeling ?? null)
  const put = (changes: Record<string, string>) => setParams({ ...Object.fromEntries(params), ...changes }, { replace: true })

  /** Saves the summary, so it is kept (and in the backup) whatever happens in the steps after. */
  const finish = async (plan?: { week: string; slots: WeekSlot[] }, next = 2) => {
    await saveCheckin({
      week: current,
      feeling,
      energy: saved?.energy ?? null,
      hunger: saved?.hunger ?? null,
      note: saved?.note ?? '',
      plannedWeek: plan?.week ?? saved?.plannedWeek ?? null,
      slots: plan?.slots ?? saved?.slots ?? null,
    })
    setStep(next)
  }

  const leave = (backedUp: boolean) => {
    // the backup says so itself
    if (!backedUp) toast({ message: 'Weekly Summary gespeichert' })
    navigate('/progress', { replace: true })
  }

  const shift = (days: number) => {
    const to = addDays(week, days)
    setParams(to === current ? {} : { week: to }, { replace: true })
  }

  return (
    <Screen back="/progress" title="Weekly Summary" large={false} bottomPad={false} className="pb-36">
      {week === current && <StepHeader steps={['Rückblick', 'Planung', 'Essen', 'Backup']} step={step} open={saved ? 4 : 2} onStep={(n) => (n >= 2 && step < 2 ? void finish(undefined, n) : setStep(n))} />}

      {step === 0 && (
        <>
          <div className="mb-3 flex items-center justify-between">
            <IconButton label="Woche davor" onClick={() => shift(-7)}>
              <IconChevronLeft size={20} />
            </IconButton>
            <span className="text-headline">
              {formatDayMonth(week)} bis {formatDayMonth(addDays(week, 6))}
            </span>
            <IconButton label="Woche danach" className="disabled:opacity-30" disabled={week >= current} onClick={() => shift(7)}>
              <IconChevronRight size={20} />
            </IconButton>
          </div>
          <TrainingWeek week={week} />
          {review ? (
            <>
              <WeekWords week={week} today={today} ask={week === current} />
              <WeeklyReviewCard review={review} />
            </>
          ) : (
            <div className="flex justify-center py-8 text-ink-2">
              <Spinner />
            </div>
          )}
          {week === current && (
            <>
              <PhotoWeek today={today} back={`/progress/review?${params}`} />
              <Scale label="Wie lief die Woche?" value={feeling} onChange={(v) => put({ f: String(v ?? 0) })} low="Schlecht" high="Sehr gut" />
              <StickyFooter>
                <Button block size="lg" onClick={() => setStep(1)}>
                  {planLabel}
                </Button>
              </StickyFooter>
            </>
          )}
        </>
      )}

      {step === 1 && <WeekAhead week={planFor} today={today} onDone={(plan) => finish(plan)} />}
      {step === 2 && <FoodAhead today={today} onDone={() => setStep(3)} />}
      {step === 3 && <BackupStep onDone={leave} />}
    </Screen>
  )
}
