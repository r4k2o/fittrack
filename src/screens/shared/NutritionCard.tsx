// Calories and macros for a day on a soft coral gradient: how much is left, a bar for
// the day, and one column per macro. Used on Today (tappable, opens Food) and on Food.

import { useLiveQuery } from 'dexie-react-hooks'
import type { CSSProperties } from 'react'
import { db } from '../../db'
import { useSetting, useTarget } from '../../hooks'
import { fmtInt } from '../../lib/format'
import { sumNutrients } from '../../lib/macros'
import { burnedKcal } from '../../store/cardio'
import { IconChevronRight, IconFood } from '../../ui/icons'
import { AnimatedNumber, CardTitle, cx } from '../../ui/kit'

function Bar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cx('overflow-hidden rounded-full bg-white/25', className)}>
      <div className="h-full rounded-full bg-white transition-[width] duration-700 ease-[var(--ease-out)]" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  )
}

export function NutritionCard({ date, onClick, className }: { date: string; onClick?: () => void; className?: string }) {
  const target = useTarget(date)
  const entries = useLiveQuery(() => db.diaryEntries.where('date').equals(date).toArray(), [date])
  const addBurned = useSetting('addBurnedCalories')
  const burned = useLiveQuery(async () => (addBurned ? burnedKcal(date) : 0), [addBurned, date])
  const totals = sumNutrients(entries?.map((e) => e.macros) ?? [])
  const kcalTarget = (target?.kcal ?? 0) + (burned ?? 0)
  const left = kcalTarget - totals.kcal
  const over = left < 0
  const macros = [
    { label: 'Eiweiß', value: totals.protein, target: target?.proteinG ?? 0 },
    { label: 'Kohlenh.', value: totals.carbs, target: target?.carbsG ?? 0 },
    { label: 'Fett', value: totals.fat, target: target?.fatG ?? 0 },
  ]
  const body = (
    <>
      <CardTitle onColor icon={<IconFood size={18} />} aside={onClick && <IconChevronRight size={18} />}>
        Ernährung
      </CardTitle>
      <p className="mt-2 flex items-baseline gap-2">
        <AnimatedNumber value={Math.abs(left)} className="text-hero tabular-nums" />
        <span className="text-headline text-white/85">{over ? 'kcal drüber' : 'kcal übrig'}</span>
      </p>
      <p className="mt-1.5 text-base text-white/85">
        {fmtInt(totals.kcal)} von {fmtInt(kcalTarget)} kcal{burned ? ' inkl. Cardio' : ''}
      </p>
      <Bar value={kcalTarget ? totals.kcal / kcalTarget : 0} className="mt-4 h-2.5" />
      <div className="mt-5 grid grid-cols-3 gap-4">
        {macros.map((m) => (
          <div key={m.label} className="min-w-0">
            <p className="truncate text-subhead text-white/85">{m.label}</p>
            <p className="truncate text-headline tabular-nums">
              {fmtInt(m.value)}
              <span className="text-subhead font-normal text-white/85"> / {fmtInt(m.target)} g</span>
            </p>
            <Bar value={m.target ? m.value / m.target : 0} className="mt-2 h-1.5" />
          </div>
        ))}
      </div>
    </>
  )
  const cls = cx('grad-card grad-coral animate-rise block w-full p-5 text-left', className)
  return onClick ? (
    <button type="button" onClick={onClick} className={cx(cls, 'press')} style={{ '--i': 1 } as CSSProperties}>
      {body}
    </button>
  ) : (
    <section className={cls}>{body}</section>
  )
}
