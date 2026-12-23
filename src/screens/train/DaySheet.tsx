import { useLiveQuery } from 'dexie-react-hooks'
import { count, fmt2 } from '../../lib/format'
import { dayPreview, homeOn, type PlanDayFull } from '../../store/plans'
import { nextTargetFor } from '../../store/training'
import { IconPlay } from '../../ui/icons'
import { Sheet } from '../../ui/kit'
import { ExerciseIcon } from '../shared/ExerciseIcon'
import { useStartWorkout } from '../shared/useStartWorkout'

const repsText = (r: { repMin: number; repMax: number; unit?: string }) => `${r.repMin === r.repMax ? r.repMin : `${r.repMin}–${r.repMax}`}${r.unit === 'seconds' ? ' s' : ''}`

/** A plan day's exercises, with the weight each one starts at next: the training card, opened up. */
export function DaySheet({ day, date, today, onClose }: { day: PlanDayFull | null; date: string; today: string; onClose: () => void }) {
  const start = useStartWorkout()
  const data = useLiveQuery(async () => {
    if (!day) return null
    const home = await homeOn(date)
    const preview = await dayPreview(day, { home })
    const weights = new Map<string, number>()
    for (const r of preview.rows) {
      const kg = r.exercise && (await nextTargetFor(r.exercise, r, { today: date }))?.sets[0].weightKg
      if (kg) weights.set(r.id, kg)
    }
    return { home, preview, weights }
  }, [day, date])
  return (
    <Sheet
      open={!!day}
      onClose={onClose}
      title={day?.name}
      tone="grad-violet"
      footer={
        day &&
        date <= today && (
          <button
            type="button"
            aria-label="Training starten"
            disabled={!data?.preview.rows.length}
            onClick={() => {
              onClose()
              void start(day, data?.home)
            }}
            className="btn-on-color press flex min-h-14 w-full items-center justify-center rounded-full shadow-[0_12px_26px_-12px_rgba(0,0,0,0.45)] disabled:opacity-60"
          >
            <IconPlay size={28} />
          </button>
        )
      }
    >
      {data && (
        <div className="pb-1">
          <p className="text-[15px] text-white/85">
            {data.preview.minutes} Min · {count(data.preview.rows.length, 'Übung', 'Übungen')}
            {data.home ? ' · Zuhause' : ''}
          </p>
          <ul className="mt-2 divide-y divide-white/15">
            {data.preview.rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2.5">
                <ExerciseIcon ex={r.exercise} size={60} onColor />
                <span className="min-w-0 flex-1 text-[17px] font-semibold leading-snug">{r.name}</span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="block text-[17px] font-semibold">
                    {r.sets} × {repsText(r)}
                  </span>
                  {data.weights.has(r.id) && <span className="block text-[15px] text-white/85">{fmt2(data.weights.get(r.id) ?? 0)} kg</span>}
                </span>
              </li>
            ))}
          </ul>
          {data.preview.dropped.length > 0 && <p className="mt-2 text-[15px] text-white/75">Zuhause ohne Ersatz: {data.preview.dropped.join(', ')}</p>}
        </div>
      )}
    </Sheet>
  )
}
