// One exercise over time: the record, a line through the best set of each workout, and the
// last workouts with their sets. Opened by a tap on the exercise in the workout, the
// summary, the library and the strength card.

import { useLiveQuery } from 'dexie-react-hooks'
import { lazy, Suspense, useMemo, type ReactNode } from 'react'
import type { Exercise } from '../../db'
import { useToday } from '../../hooks'
import { addDays, formatDate, formatDayShort } from '../../lib/dates'
import { count, fmt1, fmt2, fmtInt } from '../../lib/format'
import { historyOf, type Measure } from '../../lib/history'
import type { SetTarget } from '../../lib/progression'
import { bodyWeightKg } from '../../store/cardio'
import { exerciseHistory } from '../../store/training'
import { IconTrophy } from '../../ui/icons'
import { EmptyState, Group, Sheet, Spinner } from '../../ui/kit'

// the chart library only loads with the first line
const TimeChart = lazy(async () => ({ default: (await import('../progress/charts')).TimeChart }))

const LISTED = 12

const TITLE: Record<Measure, string> = {
  strength: 'Geschätztes 1RM',
  reps: 'Wiederholungen im besten Satz',
  seconds: 'Längster Satz',
  help: 'Unterstützung',
}

const FORMAT: Record<Measure, (n: number) => string> = {
  strength: (n) => `${fmt1(n)} kg`,
  reps: (n) => `${fmtInt(n)} Wdh.`,
  seconds: (n) => `${fmtInt(n)} s`,
  help: (n) => `${fmt2(n)} kg`,
}

function setText(s: SetTarget, seconds: boolean): string {
  const reps = `${s.reps}${seconds ? ' s' : ''}`
  return s.weightKg > 0 ? `${fmt2(s.weightKg)} kg × ${reps}` : seconds ? reps : `${reps} Wdh.`
}

/** "75 kg × 8, 7", or every set on its own where the weight changed. */
function setsText(sets: readonly SetTarget[], seconds: boolean): string {
  const kg = sets[0].weightKg
  if (sets.some((s) => s.weightKg !== kg)) return sets.map((s) => setText(s, seconds)).join(', ')
  const reps = sets.map((s) => `${s.reps}${seconds ? ' s' : ''}`).join(', ')
  return kg > 0 ? `${fmt2(kg)} kg × ${reps}` : seconds ? reps : `${reps} Wdh.`
}

function Figure({ label, value, sub }: { label: string; value: ReactNode; sub: ReactNode }) {
  return (
    <div className="min-w-0 flex-1 rounded-2xl bg-fill px-4 py-3">
      <p className="text-footnote font-semibold text-ink-2">{label}</p>
      <p className="mt-0.5 truncate text-title3 tabular-nums">{value}</p>
      <p className="truncate text-footnote text-ink-2">{sub}</p>
    </div>
  )
}

export function ExerciseHistory({ ex, excludeSessionId, onOpenSession }: { ex: Exercise; excludeSessionId?: string; onOpenSession?: (sessionId: string) => void }) {
  const today = useToday()
  const data = useLiveQuery(async () => {
    const [past, weight] = await Promise.all([exerciseHistory(ex.id, excludeSessionId, Infinity), bodyWeightKg()])
    return historyOf(ex, past, weight ?? 75)
  }, [ex, excludeSessionId])
  const points = useMemo(() => data?.workouts.flatMap((w) => (w.value != null ? [{ date: w.date, value: w.value }] : [])) ?? [], [data])
  const series = useMemo(() => [{ label: data ? TITLE[data.measure] : '', colorVar: '--train', points, mode: 'area' as const, endDot: true }], [data, points])

  if (!data)
    return (
      <div className="flex justify-center py-10 text-ink-2">
        <Spinner />
      </div>
    )
  const { measure, workouts, top } = data
  const last = workouts.at(-1)
  if (!last) return <EmptyState title="Noch kein Verlauf">Nach dem ersten Training mit dieser Übung stehen hier dein Rekord, die Kurve und die letzten Trainings.</EmptyState>

  const seconds = ex.unit === 'seconds'
  const format = FORMAT[measure]
  const from = points[0] && points[0].date < addDays(today, -13) ? points[0].date : addDays(today, -13)
  return (
    <div className="pb-2">
      <div className="flex gap-2">
        {top?.best && <Figure label="Rekord" value={setText(top.best, seconds)} sub={formatDate(top.date)} />}
        <Figure label="Zuletzt" value={setText(last.best ?? last.sets[0], seconds)} sub={formatDate(last.date)} />
      </div>

      {points.length > 1 && (
        <section className="mt-5">
          <h3 className="px-1 text-subhead font-semibold text-ink-2">
            {TITLE[measure]}
            {measure === 'strength' && ex.equipment === 'bodyweight' && ' mit Körpergewicht'}
            {measure === 'help' && ', weniger ist besser'}
          </h3>
          <div className="mt-2 h-[170px]">
            <Suspense fallback={null}>
              <TimeChart series={series} from={from} to={today} format={format} axisFormat={fmt1} height={170} label={`${ex.name}, ${TITLE[measure]} seit ${formatDate(from)}: zuletzt ${format(points[points.length - 1].value)}`} />
            </Suspense>
          </div>
        </section>
      )}

      <h3 className="mb-2 mt-5 px-1 text-subhead font-semibold text-ink-2">{workouts.length > LISTED ? `Die letzten ${LISTED} von ${count(workouts.length, 'Training', 'Trainings')}` : count(workouts.length, 'Training', 'Trainings')}</h3>
      <Group className="!bg-fill !shadow-none">
        {workouts
          .slice(-LISTED)
          .reverse()
          .map((w) => {
            const row = (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block text-base tabular-nums">{setsText(w.sets, seconds)}</span>
                  <span className="block text-subhead text-ink-2">{formatDayShort(w.date)}</span>
                </span>
                {w.record && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-footnote font-semibold text-brand-ink">
                    <IconTrophy size={13} /> Rekord
                  </span>
                )}
              </>
            )
            const cls = 'flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left'
            return onOpenSession ? (
              <button key={w.sessionId} type="button" onClick={() => onOpenSession(w.sessionId)} className={`press-row ${cls}`}>
                {row}
              </button>
            ) : (
              <div key={w.sessionId} className={cls}>
                {row}
              </div>
            )
          })}
      </Group>
    </div>
  )
}

export function ExerciseHistorySheet({ ex, onClose, ...rest }: { ex: Exercise | null; excludeSessionId?: string; onOpenSession?: (sessionId: string) => void; onClose: () => void }) {
  return (
    <Sheet open={!!ex} onClose={onClose} title={ex?.name}>
      {ex && <ExerciseHistory ex={ex} {...rest} />}
    </Sheet>
  )
}
