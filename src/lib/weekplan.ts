// The weekly planning: on Sunday the user says on which days of the coming week there is
// time to train and how long. The plan generator then builds that week's plan from the
// plan's own answers with those days and minutes, so a short week gets fewer or shorter
// sessions and the split follows the number of days.

import { addDays, parseDay, weekStart } from './dates'
import { MINUTES_OPTIONS, snapDayMinutes, splitFor, type PlanAnswers } from './planner'

export interface WeekSlot {
  /** 0 = Monday. */
  weekday: number
  minutes: number
}

/** At most six training days: one rest day stays in every week. */
export const MAX_WEEK_DAYS = 6

/** The day the weekly review and planning are due: Sunday (6 with Monday = 0). */
export const REVIEW_WEEKDAY = 6

export const weekdayOf = (day: string): number => (parseDay(day).getDay() + 6) % 7

/** The week the review looks back on: the current one on Sunday, else the one before. */
export function reviewWeekFor(today: string): string {
  const monday = weekStart(today)
  return weekdayOf(today) === REVIEW_WEEKDAY ? monday : addDays(monday, -7)
}

/** The week the planning is for by default: the coming week from Sunday on, the current week on Monday. */
export function planWeekFor(today: string): string {
  const monday = weekStart(today)
  return weekdayOf(today) === 0 ? monday : addDays(monday, 7)
}

/** Sorted, one slot per weekday, the time snapped to the allowed choices. */
export function cleanSlots(slots: readonly WeekSlot[]): WeekSlot[] {
  const byDay = new Map<number, number>()
  for (const s of slots) if (Number.isInteger(s.weekday) && s.weekday >= 0 && s.weekday <= 6 && s.minutes > 0) byDay.set(s.weekday, snapDayMinutes(s.minutes))
  return [...byDay.entries()].sort((a, b) => a[0] - b[0]).map(([weekday, minutes]) => ({ weekday, minutes }))
}

const gapScore = (days: readonly number[]): number => {
  let min = 7
  for (let i = 1; i < days.length; i++) min = Math.min(min, days[i] - days[i - 1])
  return days.length > 1 ? min : 7
}

/** All ways to choose k items, in order. */
function combinations<T>(items: readonly T[], k: number): T[][] {
  if (k === 0) return [[]]
  if (items.length < k) return []
  const [first, ...rest] = items
  return [...combinations(rest, k - 1).map((c) => [first, ...c]), ...combinations(rest, k)]
}

/**
 * When the split has fewer sessions than chosen days (legs only allows three), the days
 * kept are the ones furthest apart, then the longest.
 */
export function pickSpread(slots: readonly WeekSlot[], n: number): WeekSlot[] {
  if (slots.length <= n) return [...slots]
  let best: WeekSlot[] = slots.slice(0, n)
  let bestKey = [-1, -1]
  for (const c of combinations(slots, n)) {
    const key = [gapScore(c.map((s) => s.weekday)), c.reduce((t, s) => t + s.minutes, 0)]
    if (key[0] > bestKey[0] || (key[0] === bestKey[0] && key[1] > bestKey[1])) {
      best = c
      bestKey = key
    }
  }
  return best
}

/** The plan's answers with the week's days and their minutes. */
export function answersForWeek(base: PlanAnswers, input: readonly WeekSlot[]): PlanAnswers {
  let slots = cleanSlots(input).slice(0, MAX_WEEK_DAYS)
  if (slots.length === 0) throw new Error('Mindestens ein Trainingstag')
  const split = splitFor({ daysPerWeek: slots.length, exclude: base.exclude })
  slots = pickSpread(slots, split.days.length)
  const longest = Math.max(...slots.map((s) => s.minutes))
  // The general answer is the longest day, kept within the questionnaire's choices.
  const minutes = MINUTES_OPTIONS.reduce((b, m) => (Math.abs(m - longest) < Math.abs(b - longest) ? m : b), 60 as number)
  return {
    ...base,
    daysPerWeek: slots.length,
    minutes,
    weekdays: slots.map((s) => s.weekday),
    dayMinutes: slots.map((s) => s.minutes),
  }
}

/** The week as it stands in a plan: its weekdays with each day's time. */
export function slotsFromPlan(days: readonly { weekday?: number | null }[], answers: Pick<PlanAnswers, 'minutes' | 'weekdays' | 'dayMinutes'> | null): WeekSlot[] {
  const minutesFor = (weekday: number) => {
    const i = answers?.weekdays?.indexOf(weekday) ?? -1
    return (i >= 0 ? answers?.dayMinutes?.[i] : undefined) ?? answers?.minutes ?? 60
  }
  return cleanSlots(days.filter((d): d is { weekday: number } => d.weekday != null).map((d) => ({ weekday: d.weekday, minutes: minutesFor(d.weekday) })))
}

/** Pairs of chosen days that follow each other directly. */
export function backToBack(slots: readonly WeekSlot[]): [number, number][] {
  const days = cleanSlots(slots).map((s) => s.weekday)
  const out: [number, number][] = []
  for (let i = 1; i < days.length; i++) if (days[i] - days[i - 1] === 1) out.push([days[i - 1], days[i]])
  return out
}

export const totalMinutes = (slots: readonly WeekSlot[]): number => slots.reduce((t, s) => t + s.minutes, 0)
