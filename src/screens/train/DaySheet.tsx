import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Exercise } from '../../db'
import { count, fmt2 } from '../../lib/format'
import { dayPreview, homeOn, type PlanDayFull } from '../../store/plans'
import { nextTargetFor } from '../../store/training'
import { IconPlay } from '../../ui/icons'
import { Button, Sheet } from '../../ui/kit'
import { useStartWorkout } from '../shared/useStartWorkout'

const repsText = (r: { repMin: number; repMax: number; unit?: string }) => `${r.repMin === r.repMax ? r.repMin : `${r.repMin}–${r.repMax}`}${r.unit === 'seconds' ? ' s' : ''}`

/** A plan day's exercises, with the weight each one starts at next. */
export function DaySheet({ day, date, today, onClose }: { day: PlanDayFull | null; date: string; today: string; onClose: () => void }) {
  const start = useStartWorkout()
  const data = useLiveQuery(async () => {
    if (!day) return null
    const home = await homeOn(date)
    const preview = await dayPreview(day, { home })
    const exercises = new Map((await db.exercises.bulkGet(preview.rows.map((r) => r.exerciseId))).filter((e): e is Exercise => !!e).map((e) => [e.id, e]))
    const weights = new Map<string, number>()
    for (const r of preview.rows) {
      const ex = exercises.get(r.exerciseId)
      const kg = ex && (await nextTargetFor(ex, r, { today: date }))?.sets[0].weightKg
      if (kg) weights.set(r.id, kg)
    }
    return { home, preview, weights }
  }, [day, date])
  return (
    <Sheet
      open={!!day}
      onClose={onClose}
      title={day?.name}
      footer={
        day &&
        date <= today && (
          <Button
            block
            size="lg"
            aria-label="Training starten"
            disabled={!data?.preview.rows.length}
            onClick={() => {
              onClose()
              void start(day, data?.home)
            }}
          >
            <IconPlay size={26} />
          </Button>
        )
      }
    >
      {data && (
        <div className="pb-1">
          <p className="text-[15px] text-ink-2">
            {data.preview.minutes} Min · {count(data.preview.rows.length, 'Übung', 'Übungen')}
            {data.home ? ' · Zuhause' : ''}
          </p>
          <ul className="mt-2 divide-y divide-line">
            {data.preview.rows.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0 text-[17px] font-medium">{r.name}</span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="block text-[17px] font-semibold">
                    {r.sets} × {repsText(r)}
                  </span>
                  {data.weights.has(r.id) && <span className="block text-[15px] text-ink-2">{fmt2(data.weights.get(r.id) ?? 0)} kg</span>}
                </span>
              </li>
            ))}
          </ul>
          {data.preview.dropped.length > 0 && <p className="mt-2 text-[15px] text-ink-3">Zuhause ohne Ersatz: {data.preview.dropped.join(', ')}</p>}
        </div>
      )}
    </Sheet>
  )
}
