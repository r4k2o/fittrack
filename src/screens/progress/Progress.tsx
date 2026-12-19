// Progress: the weekly review card on top, then segments for training, body, food and
// sleep, one chart per metric with its unit and averaging window in the title. Past
// reviews and the compare view open from the header. No chart presents a single noisy day as progress.

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useToday } from '../../hooks'
import { addDays, formatDayShort, weekStart } from '../../lib/dates'
import { reviewForWeek } from '../../store/progress'
import { planAnswers, upcomingPlan } from '../../store/plans'
import { getCheckin } from '../../store/weekplan'
import { WEEKDAY_LONG, WEEKDAY_SHORT } from '../../lib/volume'
import { REVIEW_WEEKDAY, reviewWeekFor, slotsFromPlan, weekdayOf } from '../../lib/weekplan'
import { IconArrowRight, IconCalendar, IconCheckCircle, IconChevronLeft, IconChevronRight, IconEdit, IconPlus, IconProgress } from '../../ui/icons'
import { Button, IconButton, Screen, Segmented, Sheet, Spinner } from '../../ui/kit'
import { WeeklyReviewCard } from '../shared/WeeklyReviewCard'
import { WeightSheet } from '../shared/WeightSheet'
import BodyTab from './BodyTab'
import NutritionTab from './NutritionTab'
import SleepTab from './SleepTab'
import TrainingTab from './TrainingTab'

const TABS = ['training', 'body', 'food', 'sleep'] as const
type Tab = (typeof TABS)[number]
const LABEL: Record<Tab, string> = { training: 'Training', body: 'Körper', food: 'Essen', sleep: 'Schlaf' }
const LAST_TAB = 'fittrack.progressTab'

function lastTab(): Tab {
  try {
    const t = localStorage.getItem(LAST_TAB) as Tab | null
    return t && TABS.includes(t) ? t : 'training'
  } catch {
    return 'training'
  }
}

const REVIEW_DAY_NAME = WEEKDAY_LONG[REVIEW_WEEKDAY]

/**
 * The weekly review, always in view: due (Sunday and Monday) it is a bright card with
 * one button; done it shows the week that was planned; on other days it waits quietly
 * and the coming week can still be planned.
 */
function ReviewHero() {
  const navigate = useNavigate()
  const today = useToday()
  const week = reviewWeekFor(today)
  const data = useLiveQuery(async () => ({ checkin: await getCheckin(week), upcoming: await upcomingPlan(today) }), [week, today])
  if (!data) return <div className="grad-card grad-coral mb-4 h-40 opacity-50" />
  const dow = weekdayOf(today)
  const due = dow === REVIEW_WEEKDAY || dow === 0
  const range = `${formatDayShort(week)} bis ${formatDayShort(addDays(week, 6))}`
  const open = (step?: number) => navigate(`/progress/review${step != null ? `?step=${step}` : ''}`)
  const planned = data.checkin?.slots ?? (data.upcoming ? slotsFromPlan(data.upcoming.days, planAnswers(data.upcoming.plan)) : null)
  const plannedText = planned?.length ? `${planned.map((p) => `${WEEKDAY_SHORT[p.weekday]} ${p.minutes}`).join(' · ')} Min` : null

  if (data.checkin)
    return (
      <section className="grad-card grad-green animate-rise mb-4 p-5">
        <p className="flex items-center gap-1.5 text-[15px] font-semibold text-white/85">
          <IconCheckCircle size={17} /> Wochenrückblick erledigt
        </p>
        <p className="mt-1 text-title2">{range}</p>
        {plannedText && (
          <p className="mt-2 flex items-center gap-2 text-[15px] text-white/90">
            <IconCalendar size={16} /> Geplant: {plannedText}
          </p>
        )}
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={() => open(0)} className="btn-on-color press min-h-11 flex-1 rounded-full text-[16px] font-semibold">
            Ansehen
          </button>
          <button type="button" onClick={() => open(2)} className="glass-on-color press min-h-11 flex-1 rounded-full text-[16px] font-semibold text-white">
            Woche ändern
          </button>
        </div>
      </section>
    )

  if (due)
    return (
      <section className="grad-card grad-coral animate-rise mb-4 p-5">
        <p className="flex items-center gap-1.5 text-[15px] font-semibold text-white/85">
          <span className="relative mr-0.5 flex size-2.5">
            <span className="absolute inset-0 animate-ping rounded-full bg-white opacity-70" />
            <span className="relative size-2.5 rounded-full bg-white" />
          </span>
          {dow === REVIEW_WEEKDAY ? 'Heute ist Rückblickstag' : 'Rückblick noch offen'}
        </p>
        <p className="mt-1 text-title1">Dein Wochenrückblick</p>
        <p className="mt-1 text-[15px] text-white/90">{range}</p>
        <ol className="mt-4 space-y-2 text-[15px]">
          {[
            [<IconProgress key="i" size={16} />, 'Woche ansehen: Gewicht, Essen, Training'],
            [<IconEdit key="i" size={16} />, 'Eintragen: Gewicht, Gefühl, Energie'],
            [<IconCalendar key="i" size={16} />, 'Nächste Woche planen: Tage und Zeit'],
          ].map(([icon, text], i) => (
            <li key={i} className="flex items-center gap-2.5">
              <span className="glass-on-color flex size-7 shrink-0 items-center justify-center rounded-full">{icon}</span>
              {text}
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => open()} className="btn-on-color press mt-5 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full text-[17px] font-semibold shadow-[0_10px_24px_-12px_rgba(0,0,0,0.35)]">
          Rückblick starten <IconArrowRight size={18} />
        </button>
      </section>
    )

  return (
    <section className="card animate-rise mb-4 !p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px] text-white [background:var(--coral-base)]">
          <IconCalendar size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[17px] font-semibold">Wochenrückblick am {REVIEW_DAY_NAME}</p>
          <p className="text-[15px] text-ink-2">{plannedText ? `Nächste Woche geplant: ${plannedText}` : 'Dann trägst du die Woche ein und planst die nächste.'}</p>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <Button size="sm" variant="secondary" className="flex-1" onClick={() => navigate('/train/week')}>
          Woche planen
        </Button>
        <Button size="sm" variant="secondary" className="flex-1" onClick={() => open()}>
          Jetzt Rückblick
        </Button>
      </div>
    </section>
  )
}

export default function Progress() {
  const navigate = useNavigate()
  const today = useToday()
  const [params, setParams] = useSearchParams()
  const tab: Tab = TABS.includes(params.get('tab') as Tab) ? (params.get('tab') as Tab) : lastTab()
  const [logOpen, setLogOpen] = useState(false)
  const lastMonday = addDays(weekStart(today), -7)
  const [reviewWeek, setReviewWeek] = useState<string | null>(null)
  const review = useLiveQuery(async () => (reviewWeek ? reviewForWeek(reviewWeek) : null), [reviewWeek])

  // photos moved to their own screen; old links still land there
  if (params.get('tab') === 'photos') return <Navigate to="/progress/photos" replace />

  return (
    <Screen
      title="Fortschritt"
      actions={
        <>
          <Button size="sm" variant="glass" onClick={() => setReviewWeek(lastMonday)}>
            Verlauf
          </Button>
          <Button size="sm" variant="glass" onClick={() => navigate('/progress/compare')}>
            Vergleich
          </Button>
          {tab === 'body' && (
            <IconButton label="Gewicht eintragen" variant="glass" className="size-9" onClick={() => setLogOpen(true)}>
              <IconPlus size={18} strokeWidth={2.6} />
            </IconButton>
          )}
        </>
      }
    >
      <ReviewHero />
      <Segmented
        tone="strong"
        className="mb-4"
        value={tab}
        options={TABS.map((t) => ({ value: t, label: LABEL[t] }))}
        onChange={(t) => {
          try {
            localStorage.setItem(LAST_TAB, t)
          } catch {
            // private mode: the tab is simply not remembered
          }
          setParams({ tab: t }, { replace: true })
        }}
      />
      {tab === 'body' && <BodyTab onLog={() => setLogOpen(true)} />}
      {tab === 'training' && <TrainingTab />}
      {tab === 'food' && <NutritionTab />}
      {tab === 'sleep' && <SleepTab />}

      <WeightSheet open={logOpen} onClose={() => setLogOpen(false)} />
      <Sheet open={!!reviewWeek} onClose={() => setReviewWeek(null)} title="Wochenrückblick">
        {reviewWeek && (
          <div className="pb-2">
            <div className="mb-2 flex items-center justify-between">
              <IconButton label="Woche davor" className="size-10" onClick={() => setReviewWeek(addDays(reviewWeek, -7))}>
                <IconChevronLeft size={20} />
              </IconButton>
              <span className="text-[15px] font-semibold text-ink-2">{reviewWeek === lastMonday ? 'Letzte Woche' : reviewWeek === weekStart(today) ? 'Diese Woche bisher' : `Woche ab ${formatDayShort(reviewWeek)}`}</span>
              <IconButton label="Woche danach" className="size-10" disabled={reviewWeek >= weekStart(today)} onClick={() => setReviewWeek(addDays(reviewWeek, 7))}>
                <IconChevronRight size={20} />
              </IconButton>
            </div>
            {review ? (
              <WeeklyReviewCard review={review} />
            ) : (
              <div className="flex justify-center py-8 text-ink-2">
                <Spinner />
              </div>
            )}
          </div>
        )}
      </Sheet>
    </Screen>
  )
}
