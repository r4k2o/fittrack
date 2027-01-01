// Every metric is reduced to one value per day. Body weight is then compared week by week,
// the mean of seven days against the seven before; the slower smoothed trend serves the
// goal date and the expenditure estimate. No single noisy day counts as progress.

import { addDays, daysBetween } from './dates'

export interface DayValue {
  date: string
  value: number
}

/** Exponential smoothing: each reading moves the trend 10% of the way toward it. */
export function ema(values: readonly DayValue[], alpha = 0.1): DayValue[] {
  const sorted = [...values].sort((a, b) => a.date.localeCompare(b.date))
  const out: DayValue[] = []
  let trend: number | null = null
  for (const v of sorted) {
    trend = trend == null ? v.value : trend + alpha * (v.value - trend)
    out.push({ date: v.date, value: trend })
  }
  return out
}

/** The trend value on `date`, carried forward from the last reading on or before it. */
export function valueOn(series: readonly DayValue[], date: string): number | null {
  let found: number | null = null
  for (const p of series) {
    if (p.date <= date) found = p.value
    else break
  }
  return found
}

/** Fewer readings than this in seven days say too little to compare weeks. */
export const MIN_READINGS = 4

/** The readings of the seven days that end on `end`, and their mean. */
export function weekMean(values: readonly DayValue[], end: string): { mean: number | null; readings: number } {
  const start = addDays(end, -6)
  const inWeek = values.filter((v) => v.date >= start && v.date <= end)
  return { mean: inWeek.length ? inWeek.reduce((n, v) => n + v.value, 0) / inWeek.length : null, readings: inWeek.length }
}

/** Mean of the seven days up to `end` against the seven before; null unless both have enough readings. */
export function weekChange(values: readonly DayValue[], end: string): { kg: number; pct: number } | null {
  const now = weekMean(values, end)
  const before = weekMean(values, addDays(end, -7))
  if (now.mean == null || before.mean == null || now.readings < MIN_READINGS || before.readings < MIN_READINGS) return null
  const kg = now.mean - before.mean
  return { kg, pct: (kg / before.mean) * 100 }
}

/** Estimated one-rep max (Epley): weight × (1 + reps ÷ 30), from sets of 10 reps or fewer. */
export function e1rm(weightKg: number, reps: number): number | null {
  if (reps < 1 || reps > 10 || weightKg <= 0) return null
  return weightKg * (1 + reps / 30)
}

export const KCAL_PER_KG = 7700

/**
 * True expenditure from real data: average intake minus trend weight change × 7,700 kcal
 * per kg ÷ days. Needs `days` days with at least 80% of them logged. A steering signal,
 * not a measurement: 7,700 kcal per kg is a convention.
 */
export function estimateExpenditure(
  intakeByDay: ReadonlyMap<string, number>,
  trend: readonly DayValue[],
  endDate: string,
  days = 14,
): { kcal: number; loggedDays: number; avgIntake: number; trendChangeKg: number } | null {
  const start = addDays(endDate, -(days - 1))
  let logged = 0
  let total = 0
  for (let i = 0; i < days; i++) {
    const v = intakeByDay.get(addDays(start, i))
    if (v != null && v > 0) {
      logged += 1
      total += v
    }
  }
  if (logged < Math.ceil(days * 0.8)) return null
  const tEnd = valueOn(trend, endDate)
  const tStart = valueOn(trend, addDays(start, -1))
  if (tEnd == null || tStart == null) return null
  const span = daysBetween(addDays(start, -1), endDate)
  const avgIntake = total / logged
  const trendChangeKg = tEnd - tStart
  return { kcal: avgIntake - (trendChangeKg * KCAL_PER_KG) / span, loggedDays: logged, avgIntake, trendChangeKg }
}
