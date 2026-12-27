// One exercise over time: what each workout was worth, the best one, and how far it has come.
// Loaded exercises are measured like the strength index (strength.ts), the rest by what
// can be counted: reps, seconds, or how little help the machine had to give.

import type { Exercise } from '../db'
import type { PastWorkout, SetTarget } from './progression'
import { setStrength } from './strength'
import { ASSISTED } from './training'

export type Measure = 'strength' | 'reps' | 'seconds' | 'help'

export interface HistoryWorkout extends PastWorkout {
  /** The best set by the exercise's measure, and what it was worth; null when it says nothing. */
  best: SetTarget | null
  value: number | null
  /** Better than every workout before it. The first one is where it starts, not a record. */
  record: boolean
}

export interface ExerciseHistory<W extends PastWorkout = PastWorkout> {
  measure: Measure
  /** Oldest first. */
  workouts: (W & HistoryWorkout)[]
  /** The best workout so far; the earliest on a tie. */
  top: (W & HistoryWorkout) | null
}

type HistoryExercise = Pick<Exercise, 'id' | 'equipment' | 'unit' | 'primary'>

function measureOf(ex: HistoryExercise, workouts: readonly PastWorkout[]): Measure {
  if (ex.unit === 'seconds') return 'seconds'
  if (ASSISTED.has(ex.id)) return 'help'
  return workouts.some((w) => w.sets.some((s) => s.weightKg > 0)) ? 'strength' : 'reps'
}

export function historyOf<W extends PastWorkout>(ex: HistoryExercise, past: readonly W[], bodyWeightKg: number): ExerciseHistory<W> {
  const measure = measureOf(ex, past)
  const better = (a: number, b: number) => (measure === 'help' ? a < b - 1e-9 : a > b + 1e-9)
  const worth = (s: SetTarget): number | null =>
    measure === 'strength' ? setStrength(ex, { ...s, kind: 'work' }, bodyWeightKg) : measure === 'help' ? s.weightKg : s.reps
  let top: (W & HistoryWorkout) | null = null
  const workouts = past.map((w) => {
    let best: SetTarget | null = null
    let value: number | null = null
    for (const s of w.sets) {
      const v = worth(s)
      if (v != null && (value == null || better(v, value))) [best, value] = [s, v]
    }
    const beats = value != null && (top?.value == null || better(value, top.value))
    const out = { ...w, best, value, record: beats && top != null }
    if (beats) top = out
    return out
  })
  return { measure, workouts, top }
}
