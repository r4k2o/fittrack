// Calories on a coral gradient, like the other cards: the average of the last seven full
// days as the big number, how many of them were on target, and a bar a day for two weeks
// against the target line. A reached day (within 10% either way) is solid white, any other
// is faded; tapping a day shows its numbers.

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useToday } from '../../hooks'
import { addDays, formatDayLong } from '../../lib/dates'
import { fmtInt } from '../../lib/format'
import { kcalDays, targetLookup, type KcalDay } from '../../lib/progress'
import { WEEKDAY_SHORT } from '../../lib/volume'
import { weekdayOf } from '../../lib/weekplan'
import { allTargets, dayIntakes } from '../../store/progress'
import { IconFood } from '../../ui/icons'
import { CardTitle, cx } from '../../ui/kit'
import { haptic } from '../../ui/motion'

const DAYS = 14
const HEIGHT = 132
const FADED = 'rgb(255 255 255 / 0.42)'
const COLOR: Record<KcalDay['status'], string> = { reached: '#fff', over: FADED, under: FADED, open: 'rgb(255 255 255 / 0.22)', none: 'rgb(255 255 255 / 0.16)' }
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
  if (!data) return <div className="grad-card grad-coral h-[21rem] opacity-60" />

  const days = kcalDays(data.intakes, targetLookup(data.targets), today, DAYS)
  const judged = (list: KcalDay[]) => list.filter((d) => d.status === 'reached' || d.status === 'over' || d.status === 'under')
  const mean = (list: KcalDay[]) => (list.length ? list.reduce((n, d) => n + (d.kcal ?? 0), 0) / list.length : null)
  // today can still change, so the week is the seven days before it
  const week = judged(days.slice(-8, -1))
  const average = mean(week)
  const before = mean(judged(days.slice(0, -8)))
  const reached = week.filter((d) => d.status === 'reached').length
  const change = average != null && before != null ? Math.round(average - before) : null
  const target = days.at(-1)?.target ?? null
  const max = Math.max(1, ...days.map((d) => Math.max(d.kcal ?? 0, d.target ?? 0))) * 1.08
  const y = (kcal: number) => `${(kcal / max) * 100}%`
  const shown = days.find((d) => d.date === picked)

  const title = (
    <CardTitle onColor icon={<IconFood size={18} />}>
      Kalorien
    </CardTitle>
  )

  if (days.every((d) => d.kcal == null))
    return (
      <section className="grad-card grad-coral animate-rise p-5">
        {title}
        <p className="mt-1 text-title2">Noch nichts eingetragen</p>
        <p className="mt-1 text-subhead text-white/85">Sobald du Mahlzeiten einträgst, siehst du hier jeden Tag gegen dein Ziel.</p>
      </section>
    )

  return (
    <section className="grad-card grad-coral animate-rise p-5">
      {title}
      {average != null ? (
        <>
          <div className="mt-0.5 flex items-end justify-between gap-4">
            <p className="text-hero tabular-nums">
              {fmtInt(average)}
              <span className="ml-1 text-title3 tracking-normal text-white/85">kcal</span>
            </p>
            <p className="pb-0.5 text-right">
              <span className="block text-title3 tabular-nums">
                {reached} von {week.length}
              </span>
              <span className="block text-subhead text-white/85">Tagen im Ziel</span>
            </p>
          </div>
          <p className="mt-1 text-subhead text-white/85">
            Schnitt der letzten 7 Tage
            {change != null && `, ${change > 0 ? '+' : change < 0 ? '−' : '±'}${fmtInt(Math.abs(change))} zur Woche davor`}
          </p>
        </>
      ) : (
        <p className="mt-1 text-subhead text-white/85">Ab dem ersten vollen Tag siehst du hier deinen Schnitt.</p>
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
              className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
            >
              <span
                className={cx('w-[62%] max-w-5 shrink-0 rounded-full transition-[height,opacity] duration-300', picked && d.date !== picked && 'opacity-40')}
                style={{ height: d.kcal ? y(d.kcal) : 4, background: COLOR[d.status] }}
              />
            </button>
          ))}
        </div>
        {targetRuns(days).map((r) => (
          <span
            key={r.start}
            aria-hidden
            className="pointer-events-none absolute border-t-[1.5px] border-dashed border-white/80"
            style={{ bottom: y(r.kcal), left: `${(r.start / DAYS) * 100}%`, width: `${(r.length / DAYS) * 100}%` }}
          />
        ))}
      </div>
      <div className="mt-2 flex text-center text-caption text-white/85" aria-hidden>
        {days.map((d) => (
          <span key={d.date} className={cx('min-w-0 flex-1', d.date === today && 'font-bold text-white')}>
            {WEEKDAY_SHORT[weekdayOf(d.date)]}
          </span>
        ))}
      </div>

      <p className="glass-on-color mt-3 flex min-h-11 items-center justify-center rounded-2xl px-3 py-2 text-center text-subhead font-semibold leading-snug" aria-live="polite">
        {shown ? describe(shown, today) : target != null ? `Ziel ${fmtInt(target)} kcal · weiß = im Ziel` : 'Tippe auf einen Tag'}
      </p>
    </section>
  )
}
