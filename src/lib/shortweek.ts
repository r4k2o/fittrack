// Changes for one week: the plan stays as it is, and in this week its sessions are moved,
// left out or cut short. With less time, the sessions kept are the ones that together train
// the most muscles; a shorter session keeps its first exercises, the big lifts.

import { countsAsCompound, primaryGroups, sessionMinutes, type Group } from './volume'
import type { Exercise } from '../db'

export interface WeekExercise {
  id: string
  exerciseId: string
  sets: number
  restSec: number
  supersetWith?: string | null
}

export interface WeekDay {
  id: string
  weekday?: number | null
  exercises: WeekExercise[]
}

/** How one week differs from the plan: its sessions with their weekday (0 = Monday) and the longest they may take. */
export interface WeekChange {
  /** The plan it was made from; it ends with that plan. */
  planId: string
  days: { id: string; weekday: number }[]
  minutes: number | null
}

type Library = ReadonlyMap<string, Pick<Exercise, 'id' | 'primary' | 'compound' | 'pattern'>>

export function dayMinutes(day: Pick<WeekDay, 'exercises'>, library: Library): number {
  return sessionMinutes(
    day.exercises.map((x) => {
      const e = library.get(x.exerciseId)
      return { id: x.id, compound: e ? countsAsCompound(e) : true, sets: x.sets, pairWith: x.supersetWith, restSec: x.restSec }
    }),
  )
}

/** The session within the given minutes; at least one exercise stays. */
export function shortenDay<D extends WeekDay>(day: D, minutes: number | null, library: Library): D {
  if (minutes == null || dayMinutes(day, library) <= minutes) return day
  const kept: WeekExercise[] = []
  for (const x of day.exercises) if (!kept.length || dayMinutes({ exercises: [...kept, x] }, library) <= minutes) kept.push(x)
  const ids = new Set(kept.map((x) => x.id))
  return { ...day, exercises: kept.map((x) => (x.supersetWith && !ids.has(x.supersetWith) ? { ...x, supersetWith: null } : x)) }
}

function combinations<T>(items: readonly T[], k: number): T[][] {
  if (k === 0) return [[]]
  if (items.length < k) return []
  const [first, ...rest] = items
  return [...combinations(rest, k - 1).map((c) => [first, ...c]), ...combinations(rest, k)]
}

/** Which sessions to keep for the chosen weekdays, in the plan's order. */
export function pickSessions(days: readonly WeekDay[], weekdays: readonly number[], library: Library): WeekChange['days'] {
  const chosen = [...new Set(weekdays)].sort((a, b) => a - b).slice(0, days.length)
  const ordered = [...days].sort((a, b) => (a.weekday ?? 7) - (b.weekday ?? 7))
  let best: WeekDay[] = []
  let bestKey = [-1, -1]
  for (const c of combinations(ordered, chosen.length)) {
    const groups = new Set<Group>(
      c.flatMap((d) =>
        d.exercises.flatMap((x) => {
          const e = library.get(x.exerciseId)
          return e ? primaryGroups(e) : []
        }),
      ),
    )
    const key = [groups.size, c.filter((d, i) => d.weekday === chosen[i]).length]
    if (key[0] > bestKey[0] || (key[0] === bestKey[0] && key[1] > bestKey[1])) {
      best = c
      bestKey = key
    }
  }
  return best.map((d, i) => ({ id: d.id, weekday: chosen[i] }))
}

/** The plan's days as they are in that week. */
export function applyChange<D extends WeekDay>(days: readonly D[], change: Pick<WeekChange, 'days' | 'minutes'>, library: Library): D[] {
  return change.days
    .flatMap(({ id, weekday }) => {
      const day = days.find((d) => d.id === id)
      return day ? [shortenDay({ ...day, weekday }, change.minutes, library)] : []
    })
    .sort((a, b) => (a.weekday ?? 7) - (b.weekday ?? 7))
}
