// One number for training progress: how much stronger you got, across all lifts and per
// muscle, from the sets already logged.
//
// 1. Each workout gives one value per exercise: the best set's estimated 1RM (Epley),
//    so more weight and more reps both count, and ten extra easy sets do not.
// 2. An exercise is only ever compared with itself. The better of its first two workouts
//    is the starting point, so finding the right weight does not pass as strength.
// 3. Week by week the average relative change of all current exercises is chained into an
//    index. New exercises join at the index's level and dropped ones leave without a jump,
//    so changing the plan moves nothing.
//
// Strength is a stand-in for muscle: both rise together over months of training in the
// same rep ranges, but early on strength runs ahead because lifting is also a skill.

import type { Exercise, SetLog } from '../db'
import { addDays, daysBetween, weekStart } from './dates'
import { ASSISTED } from './training'
import type { DayValue } from './trends'
import { GROUPS, primaryGroups, type Group } from './volume'

/** An exercise counts as current for this long after its last workout. */
const CURRENT_DAYS = 28
/** No real week changes a lift by more than a quarter; a typo does. */
const MAX_WEEKLY_LN = Math.log(1.25)
/** Reps past this say more about endurance than strength. */
const MAX_REPS = 30

export type StrengthSet = Pick<SetLog, 'exerciseId' | 'sessionId' | 'date' | 'kind' | 'weightKg' | 'reps'>
export type StrengthExercise = Pick<Exercise, 'id' | 'equipment' | 'unit' | 'primary'>

/** What a set says about strength, on the exercise's own scale; null when it says nothing. */
export function setStrength(ex: StrengthExercise, set: Pick<SetLog, 'kind' | 'weightKg' | 'reps'>, bodyWeightKg: number): number | null {
  if (set.kind !== 'work' || ex.unit === 'seconds' || ASSISTED.has(ex.id)) return null
  const load = set.weightKg + (ex.equipment === 'bodyweight' ? bodyWeightKg : 0)
  if (load <= 0 || set.reps < 1 || set.reps > MAX_REPS) return null
  return load * (1 + set.reps / 30)
}

/** Per exercise and week, the mean of its workouts' best sets, from the starting point on. */
export function weeklyStrength(sets: readonly StrengthSet[], exercises: ReadonlyMap<string, StrengthExercise>, bodyWeightKg: number): Map<string, DayValue[]> {
  const workouts = new Map<string, Map<string, DayValue>>()
  for (const s of sets) {
    const ex = exercises.get(s.exerciseId)
    const v = ex ? setStrength(ex, s, bodyWeightKg) : null
    if (v == null) continue
    const mine = workouts.get(s.exerciseId) ?? new Map<string, DayValue>()
    const best = mine.get(s.sessionId)
    if (!best || v > best.value) mine.set(s.sessionId, { date: s.date, value: v })
    workouts.set(s.exerciseId, mine)
  }
  const out = new Map<string, DayValue[]>()
  for (const [id, mine] of workouts) {
    const list = [...mine.values()].sort((a, b) => a.date.localeCompare(b.date))
    if (list.length < 2) continue
    const start = { date: list[1].date, value: Math.max(list[0].value, list[1].value) }
    const weeks = new Map<string, number[]>()
    for (const w of [start, ...list.slice(2)]) {
      const week = weekStart(w.date)
      weeks.set(week, [...(weeks.get(week) ?? []), w.value])
    }
    out.set(
      id,
      [...weeks.entries()].map(([date, xs]) => ({ date, value: xs.reduce((n, x) => n + x, 0) / xs.length })),
    )
  }
  return out
}

/** The chained index in percent against its first week, one point per week with training. */
export function chainIndex(lifts: Iterable<readonly DayValue[]>): DayValue[] {
  const list = [...lifts].filter((l) => l.length > 0)
  const weeks = [...new Set(list.flatMap((l) => l.map((p) => p.date)))].sort()
  let level = 0
  const out: DayValue[] = []
  for (const week of weeks) {
    let sum = 0
    let current = 0
    for (const lift of list) {
      const i = lift.findLastIndex((p) => p.date <= week)
      // not started, or only just: nothing to compare with yet
      if (i < 0 || (i === 0 && lift[0].date === week)) continue
      if (daysBetween(lift[i].date, week) > CURRENT_DAYS) continue
      current++
      if (lift[i].date === week) sum += Math.max(-MAX_WEEKLY_LN, Math.min(MAX_WEEKLY_LN, Math.log(lift[i].value / lift[i - 1].value)))
    }
    if (current) level += sum / current
    out.push({ date: week, value: level })
  }
  return out.map((p) => ({ date: p.date, value: (Math.exp(p.value) - 1) * 100 }))
}

/** The part of an index from a day on, set to zero at the last point before or on it. */
export function rebase(index: readonly DayValue[], from: string): DayValue[] {
  const before = index.findLastIndex((p) => p.date <= from)
  const first = Math.max(0, before)
  const base = index[first]
  if (!base) return []
  return index.slice(first).map((p) => ({ date: p.date, value: ((1 + p.value / 100) / (1 + base.value / 100) - 1) * 100 }))
}

export interface StrengthProgress {
  /** Percent against the start of the window, weekly. Empty until two weeks can be compared. */
  points: DayValue[]
  /** Change over the window and over its last four weeks, in percent. */
  change: number
  recent: number
  /** Change over the window per muscle that is the target of at least one lift. */
  groups: { group: Group; change: number; lifts: number }[]
  /** Change over the window per exercise, the biggest gain first. */
  exercises: { id: string; change: number }[]
  lifts: number
}

export const STRENGTH_WEEKS = 12

export function strengthProgress(sets: readonly StrengthSet[], exercises: ReadonlyMap<string, StrengthExercise>, bodyWeightKg: number, today: string, weeks = STRENGTH_WEEKS): StrengthProgress | null {
  const from = addDays(weekStart(today), -7 * weeks)
  const all = weeklyStrength(sets, exercises, bodyWeightKg)
  const points = rebase(chainIndex(all.values()), from)
  if (points.length < 2) return null
  const last = points[points.length - 1]
  if (last.date < addDays(from, 7)) return null
  const inWindow = (l: readonly DayValue[]) => l.length > 1 && l[l.length - 1].date >= from
  const groups = GROUPS.flatMap((group) => {
    const mine = [...all.entries()].filter(([id, l]) => inWindow(l) && primaryGroups(exercises.get(id)!).includes(group)).map(([, l]) => l)
    const g = rebase(chainIndex(mine), from)
    return g.length > 1 ? [{ group, change: g[g.length - 1].value, lifts: mine.length }] : []
  })
  const lifts = [...all.entries()]
    .filter(([, l]) => inWindow(l))
    .map(([id, l]) => ({ id, change: rebase(chainIndex([l]), from).at(-1)?.value ?? 0 }))
    .sort((a, b) => b.change - a.change)
  const month = rebase(points, addDays(weekStart(today), -28))
  return { points, change: last.value, recent: month[month.length - 1].value, groups, exercises: lifts, lifts: lifts.length }
}

export type StrengthTrend = 'up' | 'flat' | 'down'

/** Within one percent in four weeks is standing still. */
export const strengthTrend = (recent: number): StrengthTrend => (recent >= 1 ? 'up' : recent <= -1 ? 'down' : 'flat')
