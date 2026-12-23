// Calories: one bar a day for the last two weeks against the target line. Green with a
// tick means reached (within 10% either way); tapping a day shows its numbers.

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useToday } from '../../hooks'
import { addDays, formatDayLong } from '../../lib/dates'
import { fmtInt } from '../../lib/format'
import { KCAL_TOLERANCE, kcalDays, targetLookup, type KcalDay } from '../../lib/progress'
import { WEEKDAY_SHORT } from '../../lib/volume'
import { weekdayOf } from '../../lib/weekplan'
import { allTargets, dayIntakes } from '../../store/progress'
import { IconCheck } from '../../ui/icons'
import { cx } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { Legend } from './charts'

const DAYS = 14
const HEIGHT = 156
const MISSED = 'color-mix(in srgb, var(--ink-3) 78%, var(--surface))'
const COLOR: Record<KcalDay['status'], string> = { reached: 'var(--kcal-hit)', over: MISSED, under: MISSED, open: 'var(--fill-strong)', none: 'var(--fill)' }
const STATUS: Record<KcalDay['status'], string> = { reached: 'erreicht', over: 'darüber', under: 'darunter', open: 'bisher', none: '' }

function describe(d: KcalDay, today: string): string {
  const day = d.date === today ? 'Heute' : formatDayLong(d.date)
  if (d.kcal == null) return `${day}: nichts eingetragen`
  if (d.target == null) return `${day}: ${fmtInt(d.kcal)} kcal`
  return `${day}: ${fmtInt(d.kcal)} von ${fmtInt(d.target)} kcal, ${STATUS[d.status]}`
}

/** Neighbouring days with the same target share one stretch of the line. */
function targetRuns(days: readonly KcalDay[]): { start: number; length: number; kcal: number }[] {
  const out: { start: number; length: number; kcal: number }[] = []
  days.forEach((d, i) => {
    if (d.target == null) return
    const last = out.at(-1)
    if (last && last.kcal === d.target && last.start + last.length === i) last.length++
    else out.push({ start: i, length: 1, kcal: d.target })
  })
  return out
}

export function KcalCard() {
  const today = useToday()
  const from = addDays(today, -DAYS + 1)
  const [picked, setPicked] = useState<string | null>(null)
  const data = useLiveQuery(async () => ({ intakes: await dayIntakes(from, today), targets: await allTargets() }), [from, today])
  if (!data) return <div className="card h-[21rem]" />

  const days = kcalDays(data.intakes, targetLookup(data.targets), today, DAYS)
  const judged = days.filter((d) => d.status === 'reached' || d.status === 'over' || d.status === 'under')
  const reached = judged.filter((d) => d.status === 'reached').length
  const average = judged.length ? judged.reduce((n, d) => n + (d.kcal ?? 0), 0) / judged.length : null
  const target = days.at(-1)?.target ?? null
  const max = Math.max(1, ...days.map((d) => Math.max(d.kcal ?? 0, d.target ?? 0))) * 1.12
  const y = (kcal: number) => `${(kcal / max) * 100}%`
  const shown = days.find((d) => d.date === picked)

  if (days.every((d) => d.kcal == null))
    return (
      <section className="card animate-rise p-5">
        <h2 className="text-title3">Kalorien</h2>
        <p className="mt-1 text-[15px] text-ink-2">Sobald du Mahlzeiten einträgst, siehst du hier jeden Tag gegen dein Ziel.</p>
      </section>
    )

  return (
    <section className="card animate-rise p-5">
      <h2 className="text-title3">Kalorien</h2>
      {judged.length > 0 ? (
        <p className="mt-2 flex items-baseline gap-2">
          <span className="text-[44px] font-bold leading-none tracking-[-0.035em]">{reached}</span>
          <span className="text-[17px] font-semibold text-ink-2">von {judged.length === 1 ? 'einem Tag' : `${judged.length} Tagen`} im Ziel</span>
        </p>
      ) : (
        <p className="mt-1 text-[15px] text-ink-2">Heute läuft noch. Ab morgen siehst du, ob du dein Ziel erreicht hast.</p>
      )}

      <div className="relative mt-5" style={{ height: HEIGHT }}>
        <div className="absolute inset-0 flex">
          {days.map((d) => (
            <button
              key={d.date}
              type="button"
              aria-label={describe(d, today)}
              aria-pressed={d.date === picked}
              onClick={() => {
                haptic()
                setPicked(d.date === picked ? null : d.date)
              }}
              className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end"
            >
              <span
                className={cx('flex w-[68%] max-w-6 shrink-0 items-end justify-center rounded-t-[4px] pb-1 text-surface transition-[height,opacity] duration-300', picked && d.date !== picked && 'opacity-45')}
                style={{ height: d.kcal ? y(d.kcal) : 2, background: COLOR[d.status] }}
              >
                {d.status === 'reached' && <IconCheck size={13} strokeWidth={3.4} />}
              </span>
            </button>
          ))}
        </div>
        {targetRuns(days).map((r) => (
          <span
            key={r.start}
            aria-hidden
            className="pointer-events-none absolute border-t-[1.5px] border-dashed border-ink-2"
            style={{ bottom: y(r.kcal), left: `${(r.start / DAYS) * 100}%`, width: `${(r.length / DAYS) * 100}%` }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex border-t border-line pt-1.5 text-center text-[12px] font-medium text-ink-2" aria-hidden>
        {days.map((d) => (
          <span key={d.date} className={cx('min-w-0 flex-1', d.date === today && 'font-bold text-ink')}>
            {WEEKDAY_SHORT[weekdayOf(d.date)]}
          </span>
        ))}
      </div>

      <p className="mt-3 min-h-5 text-[15px] text-ink-2" aria-live="polite">
        {shown ? describe(shown, today) : average != null ? `Im Schnitt ${fmtInt(average)} kcal am Tag` : ''}
      </p>
      <Legend
        className="mt-2 text-ink-2"
        items={[
          { label: `Erreicht (±${KCAL_TOLERANCE * 100} %)`, color: COLOR.reached, kind: 'bar' },
          { label: 'Daneben', color: MISSED, kind: 'bar' },
          ...(target != null ? [{ label: `Ziel ${fmtInt(target)} kcal`, color: 'var(--ink-2)', kind: 'dash' as const }] : []),
        ]}
      />
    </section>
  )
}
