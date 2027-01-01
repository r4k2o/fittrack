// Body weight week by week: the mean of the last seven days as one big number, its change
// against the seven days before, held against the goal, and eight weeks of such means over
// the daily readings. "+" logs a weight; the list of readings opens for corrections. With
// a goal weight it also says roughly when it is reached, from the slower smoothed trend.

import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { db, type Metric } from '../../db'
import { useToday } from '../../hooks'
import { addDays, formatDate } from '../../lib/dates'
import { fmt1, fmt2, signedKg, signedPct } from '../../lib/format'
import { GOALS } from '../../lib/nutrition'
import { weekPace, type RateStatus } from '../../lib/review'
import { ema, MIN_READINGS, weekMean } from '../../lib/trends'
import { deleteMetric, reduceDaily } from '../../store/metrics'
import { getActiveGoal } from '../../store/profile'
import { IconAlert, IconCheckCircle, IconPlus, IconScale, IconTrash, IconTrendDown, IconTrendFlat, IconTrendUp } from '../../ui/icons'
import { CardTitle, Group, IconButton, ListRow, Sheet } from '../../ui/kit'
import { useToast } from '../../ui/toast'
import { WeightSheet } from '../shared/WeightSheet'
import { TimeChart } from './charts'
import { GoalWeight } from './GoalWeight'

const WEEKS = 8

const STATUS: Record<RateStatus, string> = {
  on: 'Im Zielbereich',
  fast: 'Schneller als empfohlen',
  below: 'Unter dem Zielbereich',
  above: 'Über dem Zielbereich',
}

/** Always with its decimal, so the big number does not jump between "81" and "81,2". */
const oneDigit = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const kg = (n: number) => `${fmt1(n)} kg`
/** The goal's weekly change, the smaller step first: "0,25 bis 0,5 %", "−0,5 bis −1 %". */
const bandText = (band: readonly [number, number]) => {
  const [a, b] = [...band].sort((x, y) => Math.abs(x) - Math.abs(y) || x - y).map((n) => fmt2(n).replace('-', '−'))
  return `${a} bis ${b} %`
}

export function WeightCard() {
  const toast = useToast()
  const today = useToday()
  const [logging, setLogging] = useState(false)
  const [listing, setListing] = useState(false)
  const rows = useLiveQuery(() => db.metrics.where('[type+date]').between(['weight', ''], ['weight', '￿']).toArray())
  const goal = useLiveQuery(async () => (await getActiveGoal()) ?? null)
  const daily = useMemo(() => reduceDaily(rows ?? []), [rows])
  const trend = useMemo(() => ema(daily), [daily])
  // each mean sits in the middle of its seven days, among the readings it comes from
  const weeks = useMemo(
    () =>
      Array.from({ length: WEEKS }, (_, i) => addDays(today, -7 * (WEEKS - 1 - i))).flatMap((end) => {
        const w = weekMean(daily, end)
        return w.mean != null && w.readings >= MIN_READINGS ? [{ date: addDays(end, -3), value: w.mean }] : []
      }),
    [daily, today],
  )
  const series = useMemo(
    () => [
      { label: 'Wochenschnitt', colorVar: '--body', points: weeks, mode: 'area' as const, endDot: true, dots: true },
      { label: 'Tageswert', colorVar: '--ink-3', points: daily, mode: 'points' as const },
    ],
    [weeks, daily],
  )
  if (!rows || goal === undefined) return <div className="grad-card grad-blue h-[21rem] opacity-60" />

  const latest = daily.at(-1)
  const week = weekMean(daily, today)
  /** Without a reading in the last seven days, the latest one stands in. */
  const shown = week.mean ?? latest?.value ?? 0
  const band = goal ? GOALS[goal.type].rateBand : null
  const { changeKg, rate, status, lastingRate } = weekPace(daily, today, band)
  const TrendIcon = rate == null || Math.abs(rate) < 0.05 ? IconTrendFlat : rate > 0 ? IconTrendUp : IconTrendDown
  const start = addDays(today, -7 * WEEKS + 1)
  const from = daily[0] && daily[0].date > start ? [daily[0].date, addDays(today, -13)].sort()[0] : start
  const missing =
    week.readings < MIN_READINGS
      ? `Für den Wochenvergleich braucht es ${MIN_READINGS} Messungen in 7 Tagen, bisher ${week.readings === 0 ? 'gibt es keine' : week.readings === 1 ? 'ist es eine' : `sind es ${week.readings}`}.`
      : `In den 7 Tagen davor gab es keine ${MIN_READINGS} Messungen, deshalb noch kein Vergleich.`

  const remove = async (m: Metric) => {
    await deleteMetric(m.id)
    toast({ message: `Wert vom ${formatDate(m.date)} gelöscht`, action: { label: 'Rückgängig', onClick: () => void db.metrics.put(m) } })
  }
  const recent = [...rows].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60)

  return (
    <div>
      <section className="grad-card grad-blue animate-rise p-5">
        <div className="flex items-start justify-between gap-3">
          <CardTitle onColor icon={<IconScale size={18} />}>
            Gewicht
          </CardTitle>
          <button
            type="button"
            aria-label="Gewicht eintragen"
            onClick={() => setLogging(true)}
            className="btn-on-color press -mr-1 -mt-1 flex size-11 shrink-0 items-center justify-center rounded-full"
          >
            <IconPlus size={22} />
          </button>
        </div>

        {!latest ? (
          <>
            <p className="mt-1 text-title2">Noch kein Gewicht</p>
            <p className="mt-1 text-subhead text-white/85">Wieg dich morgens vor dem Frühstück und trag es mit dem Plus ein. Der Wochenschnitt glättet die täglichen Schwankungen.</p>
          </>
        ) : (
          <>
            <div className="mt-0.5 flex items-end justify-between gap-4">
              <p className="text-hero">
                {oneDigit.format(shown)}
                <span className="ml-1 text-title3 tracking-normal text-white/85">kg</span>
              </p>
              {rate != null && changeKg != null && (
                <p className="pb-0.5 text-right">
                  <span className="flex items-center justify-end gap-1 text-title3 tabular-nums">
                    <TrendIcon size={19} />
                    {signedKg(changeKg)}
                  </span>
                  <span className="block text-subhead tabular-nums text-white/85">{signedPct(rate)} zur Vorwoche</span>
                </p>
              )}
            </div>
            <p className="mt-1 text-subhead text-white/85">{week.mean != null ? 'Schnitt der letzten 7 Tage' : `Letzter Wert vom ${formatDate(latest.date)}`}</p>

            {daily.length > 1 && (
              <div className="-mx-1.5 mt-4">
                <TimeChart
                  series={series}
                  from={from}
                  to={today}
                  format={kg}
                  axisFormat={fmt1}
                  height={168}
                  onColor
                  label={`Körpergewicht seit ${formatDate(from)}: Wochenschnitt jetzt ${fmt1(shown)} kg`}
                />
              </div>
            )}

            <div className="mt-3 flex items-center justify-between gap-2">
              {status ? (
                <div className="glass-on-color flex min-h-9 items-center gap-1.5 rounded-2xl px-3 py-1.5 text-subhead leading-snug tracking-[-0.015em]">
                  {status === 'on' ? <IconCheckCircle size={18} className="shrink-0" /> : <IconAlert size={18} className="shrink-0" />}
                  <p>
                    <span className="font-semibold">{STATUS[status]}</span>
                    {status !== 'on' && band && (
                      <span className="block text-white/85">{lastingRate == null ? 'Erste Woche, noch abwarten' : `Zweite Woche, Ziel ${bandText(band)}`}</span>
                    )}
                  </p>
                </div>
              ) : (
                <p className="text-subhead text-white/85">{rate == null ? missing : ''}</p>
              )}
              <button type="button" onClick={() => setListing(true)} className="press -mr-2 min-h-9 shrink-0 px-2 text-subhead font-semibold text-white">
                Alle Werte
              </button>
            </div>
            {goal && <GoalWeight goal={goal} trend={trend} current={shown} today={today} />}
          </>
        )}
      </section>

      <WeightSheet open={logging} onClose={() => setLogging(false)} />
      <Sheet open={listing} onClose={() => setListing(false)} title="Gewicht">
        <p className="mb-3 text-subhead text-ink-2">Zum Ändern das Gewicht für denselben Tag noch einmal eintragen.</p>
        <Group>
          {recent.map((m) => (
            <ListRow
              key={m.id}
              title={<span className="tabular-nums">{fmt2(m.value)} kg</span>}
              subtitle={`${formatDate(m.date)}${m.source === 'health' ? ' · importiert' : ''}`}
              chevron={false}
              detail={
                <IconButton label={`Wert vom ${formatDate(m.date)} löschen`} className="-mr-2 text-ink-2" onClick={() => void remove(m)}>
                  <IconTrash size={18} />
                </IconButton>
              }
            />
          ))}
        </Group>
      </Sheet>
    </div>
  )
}
