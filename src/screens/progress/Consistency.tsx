// How regularly you train: a calendar of the last 16 weeks (one cell per day, darker
// for more hard sets), this week against the plan, the weekly average and the run of
// weeks with training. Tap or hover a day for what was done.

import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { useToday } from '../../hooks'
import { consistency, heatGrid, type DayLoad, type HeatLevel } from '../../lib/consistency'
import { addDays, formatDayLong, weekStart } from '../../lib/dates'
import { count, fmt1 } from '../../lib/format'
import { regularPlan } from '../../store/plans'
import { dayLoads } from '../../store/progress'
import { CardTitle, cx } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { IconCalendar } from '../../ui/icons'

const WEEKS = 16
const ROW_LABEL = ['Mo', '', 'Mi', '', 'Fr', '', 'So']
const FILL: Record<HeatLevel, string> = { 0: 'var(--fill)', 1: 'var(--heat-1)', 2: 'var(--heat-2)', 3: 'var(--heat-3)', 4: 'var(--heat-4)' }

function describe(date: string, d: DayLoad | undefined, today: string): string {
  const day = date === today ? 'Heute' : formatDayLong(date)
  if (!d || (!d.sessions && !d.cardioMin)) return `${day}: kein Training`
  const parts: string[] = []
  if (d.names.length) parts.push(d.names.join(', '))
  if (d.sets) parts.push(count(d.sets, 'Satz', 'Sätze'))
  if (d.cardioMin) parts.push(`${Math.round(d.cardioMin)} Min Cardio`)
  return `${day}: ${parts.join(' · ')}`
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-title1 leading-tight tabular-nums">{value}</p>
      <p className="mt-0.5 text-subhead leading-snug text-ink-2">{label}</p>
    </div>
  )
}

export function ConsistencyCard() {
  const today = useToday()
  const from = addDays(weekStart(today), -7 * (WEEKS - 1))
  const loads = useLiveQuery(() => dayLoads(from, today), [from, today])
  const planDays = useLiveQuery(async () => (await regularPlan())?.days.length ?? null, [])
  const [picked, setPicked] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)

  if (!loads) return <div className="card h-[22rem]" />
  const grid = heatGrid(loads, today, WEEKS)
  const c = consistency(loads, today, WEEKS)
  const shown = hovered ?? picked ?? today

  return (
    <section className="card p-5">
      <CardTitle
        icon={<IconCalendar size={18} />}
        aside={
          <div className="flex shrink-0 items-center gap-1 text-footnote font-normal" role="img" aria-label="Je kräftiger die Farbe, desto mehr Sätze">
          {([0, 1, 2, 3, 4] as HeatLevel[]).map((l) => (
            <span key={l} className="size-3 rounded-[3px]" style={{ background: FILL[l] }} />
          ))}
          <span className="ml-0.5">mehr</span>
        </div>
        }
      >
        Trainingskalender
      </CardTitle>
      <div className="mt-3 grid grid-cols-3 gap-3">
        <Stat label="diese Woche" value={planDays ? `${c.thisWeek}/${planDays}` : String(c.thisWeek)} />
        <Stat label="Tage pro Woche" value={c.perWeek == null ? '–' : fmt1(Math.round(c.perWeek * 10) / 10)} />
        <Stat label={c.streakWeeks === 1 ? 'Woche in Folge' : 'Wochen in Folge'} value={String(c.streakWeeks)} />
      </div>

      <div
        className="mt-4 grid gap-[3px]"
        style={{ gridTemplateColumns: `1.75rem repeat(${WEEKS}, minmax(0, 1fr))` }}
        onPointerLeave={() => setHovered(null)}
      >
        {/* month labels */}
        <span />
        {grid.weeks.map((w, col) => {
          const m = grid.months.find((x) => x.col === col)
          return (
            <span key={w.monday} className="relative h-5 text-footnote text-ink-2" aria-hidden>
              {m && <span className="absolute left-0 top-0 whitespace-nowrap">{m.label}</span>}
            </span>
          )
        })}
        {ROW_LABEL.map((label, row) => (
          <Row key={row} label={label}>
            {grid.weeks.map((w, col) => {
              const cell = w.days[row]
              if (cell.future) return <span key={cell.date} aria-hidden className="aspect-square" />
              const isToday = cell.date === today
              const isShown = cell.date === shown && (picked != null || hovered != null)
              return (
                <button
                  key={cell.date}
                  type="button"
                  aria-label={describe(cell.date, loads.get(cell.date), today)}
                  aria-pressed={cell.date === picked}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(cell.date)}
                  onClick={() => {
                    haptic()
                    setPicked(cell.date === picked ? null : cell.date)
                  }}
                  className={cx(
                    'heat-cell aspect-square rounded-[4px] outline-offset-1 transition-transform duration-150',
                    isShown && 'scale-110 outline-2 outline-ink',
                    isToday && !isShown && 'outline-2 outline-ink-3',
                  )}
                  style={{ background: FILL[cell.level], animationDelay: `${col * 18}ms`, outlineStyle: isShown || isToday ? 'solid' : undefined } as CSSProperties}
                />
              )
            })}
          </Row>
        ))}
      </div>

      <p className="mt-3 min-h-10 text-subhead text-ink-2" aria-live="polite">
        {describe(shown, loads.get(shown), today)}
      </p>

    </section>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <span className="flex items-center text-caption leading-none text-ink-2" aria-hidden>
        {label}
      </span>
      {children}
    </>
  )
}
