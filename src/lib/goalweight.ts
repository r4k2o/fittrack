// The goal weight and when it will be reached. The date comes from the user's own pace, the
// trend weight over the last four weeks; before there is one, from the pace the goal plans.
// It is a direction, not a promise, so it is only ever given roughly.

import type { GoalType } from '../db'
import { addDays, daysBetween, parseDay } from './dates'
import { fmt1 } from './format'
import { valueOn, type DayValue } from './trends'

/** Below this body mass index an adult counts as underweight (WHO). */
const MIN_BMI = 18.5
const PACE_DAYS = 28
const MIN_PACE_DAYS = 14
/** Slower than this per week, in percent of body weight, is standing still. */
const STILL_PCT = 0.05
const MAX_DAYS = 365

/** What is wrong with a goal weight, or null when it is fine. */
export function goalWeightError(goal: GoalType, targetKg: number, currentKg: number, { heightCm, ageYears }: { heightCm?: number | null; ageYears?: number | null }): string | null {
  if (targetKg < 30 || targetKg > 300) return 'Zwischen 30 und 300 kg.'
  if (goal === 'cut') {
    if (ageYears != null && ageYears < 18) return 'Unter 18 gibt es kein Zielgewicht zum Abnehmen. Sprich bitte mit Ärztin oder Ernährungsberatung.'
    if (targetKg >= currentKg) return `Für eine Diät muss das Ziel unter ${fmt1(currentKg)} kg liegen.`
    const least = heightCm ? Math.ceil(MIN_BMI * (heightCm / 100) ** 2 * 10) / 10 : 0
    if (targetKg < least) return `Unter ${fmt1(least)} kg wärst du bei deiner Größe untergewichtig. Wähl ein höheres Ziel.`
  }
  if (goal === 'bulk' && targetKg <= currentKg) return `Für den Aufbau muss das Ziel über ${fmt1(currentKg)} kg liegen.`
  return null
}

export interface GoalForecast {
  status: 'reached' | 'dated' | 'far' | 'away'
  /** Kilograms still to go, always positive. */
  leftKg: number
  /** Share of the way from the starting weight, 0 to 1. */
  done: number
  /** The day at this pace, for "dated". */
  date: string | null
  /** The pace is the planned one, because there is not enough data yet. */
  planned: boolean
}

export function goalForecast(o: {
  goal: GoalType
  /** The day the goal began: what the weight did before says nothing about it. */
  since: string
  startKg: number
  targetKg: number
  /** Smoothed weight, oldest first. */
  trend: readonly DayValue[]
  /** The weight shown to the user, when it is not the trend's last value. */
  nowKg?: number | null
  /** The goal's planned change, percent of body weight per week. */
  plannedPct: number
  today: string
}): GoalForecast | null {
  const trendNow = valueOn(o.trend, o.today)
  const now = o.nowKg ?? trendNow
  if (now == null || trendNow == null || o.goal === 'maintain') return null
  const way = o.targetKg - now
  const total = o.targetKg - o.startKg
  const reached = o.goal === 'cut' ? way >= -0.05 : way <= 0.05
  const done = Math.max(0, Math.min(1, total === 0 ? 1 : 1 - way / total))
  if (reached) return { status: 'reached', leftKg: 0, done: 1, date: null, planned: false }

  // up to the last reading, so days without one do not look like standing still
  const to = o.trend[o.trend.length - 1].date
  const from = [o.trend[0].date, o.since, addDays(to, -PACE_DAYS)].sort().at(-1)!
  const span = daysBetween(from, to)
  const planned = span < MIN_PACE_DAYS
  const then = valueOn(o.trend, from) ?? trendNow
  const perDay = planned ? (o.plannedPct / 100 / 7) * now : (trendNow - then) / span
  const base = { leftKg: Math.abs(way), done, planned }
  if (Math.sign(perDay) !== Math.sign(way) || Math.abs(perDay * 7) < (STILL_PCT / 100) * now) return { ...base, status: 'away', date: null }
  const days = Math.ceil(way / perDay)
  return days > MAX_DAYS ? { ...base, status: 'far', date: null } : { ...base, status: 'dated', date: addDays(o.today, days) }
}

const monthFmt = new Intl.DateTimeFormat('de-DE', { month: 'long' })

/** "in etwa 2 Wochen" up to a month ahead, then "etwa Mitte Februar". */
export function roughly(day: string, today: string): string {
  const days = daysBetween(today, day)
  if (days <= 10) return 'in etwa einer Woche'
  if (days <= 31) return `in etwa ${Math.round(days / 7)} Wochen`
  const d = parseDay(day)
  const part = d.getDate() <= 10 ? 'Anfang' : d.getDate() <= 20 ? 'Mitte' : 'Ende'
  // a year away, the month alone could be this one
  return `etwa ${part} ${monthFmt.format(d)}${days > 300 ? ` ${d.getFullYear()}` : ''}`
}
