// Automatic progression: from what was lifted so far to the targets for the next time.
// The user only confirms sets; weight and reps are decided here, after every workout.
//
// The rules (sources in docs/trainingsmodell.md):
// 1. Reps first, then load (double progression). Adding reps and adding load build the
//    same muscle, and small rep steps always fit, whatever weights the gym has.
// 2. The load rises once the first set reaches the top of the rep range and the others
//    stay within two reps of it. How far is read off the performance itself (estimated
//    1RM), at most 10% at a time, and the new rep targets are what that strength allows.
// 3. Where one step is a big jump (8 to 10 kg on a lateral raise), reps keep rising past
//    the range until the heavier weight is within reach.
// 4. Who improved gets one more rep on every set, who matched last time one more on the
//    weakest set, who slipped repeats the better of the two workouts.
// 5. A weight that is too heavy for the range goes down at once. Three workouts without
//    any progress, or four weeks off, mean 10% less and a fresh run-up. There is no
//    scheduled deload: a planned week off did not help growth and cost some strength.

import { daysBetween } from './dates'

export interface SetTarget {
  weightKg: number
  reps: number
}

export interface PastWorkout {
  date: string
  /** Work sets in the order they were done. */
  sets: readonly SetTarget[]
}

export type ProgressionStep = 'load' | 'reps' | 'hold' | 'lighter'

export interface NextTarget {
  sets: SetTarget[]
  step: ProgressionStep
  /** Change in weight against last time, in kg. */
  deltaKg: number
  reason: 'top' | 'improved' | 'matched' | 'slipped' | 'heavy' | 'stall' | 'break'
}

export interface ProgressionOptions {
  range: readonly [number, number]
  /** Smallest load step in kg; 0 means there is no load to add. */
  step: number
  /** How many sets are planned; without a plan as many as last time. */
  sets?: number | null
  unit?: 'reps' | 'seconds'
  today: string
  /** The body is part of the load (pull-ups, dips), so the added weight alone says little. */
  bodyweight?: boolean
  /** The weight is help, not load (assisted pull-ups): progress means less of it. */
  assisted?: boolean
}

/** Beyond about 30 reps sets get long without building more. */
export const MAX_REPS = 30
const MAX_SECONDS = 120
const MAX_JUMP = 0.1
const BREAK_DAYS = 28
const STALL_WORKOUTS = 3

/** Estimated 1RM by Epley at any rep count; reps alone without external load. */
const strength = (s: SetTarget) => (s.weightKg > 0 ? s.weightKg * (1 + s.reps / 30) : s.reps)
const repsAt = (oneRm: number, kg: number) => 30 * (oneRm / kg - 1)

const floorTo = (kg: number, step: number) => Math.round(Math.floor(kg / step + 1e-6) * step * 100) / 100
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** The weight most sets were done with; the heavier one on a tie. */
export function workingWeight(sets: readonly SetTarget[]): number {
  const n = new Map<number, number>()
  for (const s of sets) n.set(s.weightKg, (n.get(s.weightKg) ?? 0) + 1)
  let best = 0
  let most = 0
  for (const [kg, c] of n) if (c > most || (c === most && kg > best)) [best, most] = [kg, c]
  return best
}

/** One number for a whole workout: the mean estimated strength over its first `n` sets. */
function workoutScore(sets: readonly SetTarget[], n: number): number {
  const list = sets.slice(0, n)
  return list.reduce((t, s) => t + strength(s), 0) / Math.max(1, list.length)
}

/** Workouts since the load last came down on purpose, so a fresh run-up is not a stall. */
function sinceLighter(history: readonly PastWorkout[]): readonly PastWorkout[] {
  for (let i = history.length - 1; i > 0; i--) {
    const before = workingWeight(history[i - 1].sets)
    if (before > 0 && workingWeight(history[i].sets) <= before * 0.95) return history.slice(i)
  }
  return history
}

/** Three workouts in a row that beat the ones before them neither on average nor with their best set. */
export function stalled(history: readonly PastWorkout[], sets: number): boolean {
  const run = sinceLighter(history)
  if (run.length <= STALL_WORKOUTS) return false
  const flat = (scores: number[]) => {
    const best = Math.max(...scores.slice(0, -STALL_WORKOUTS))
    return scores.slice(-STALL_WORKOUTS).every((s) => s <= best + 1e-9)
  }
  // With two sets the average is coarse, so a record in one of them is progress as well.
  return flat(run.map((w) => workoutScore(w.sets, sets))) && flat(run.map((w) => Math.max(0, ...w.sets.map(strength))))
}

/**
 * What to aim for next time, from the workouts so far (oldest first). Null without a
 * history: the first time, the user picks the weight.
 */
export function nextTarget(history: readonly PastWorkout[], opts: ProgressionOptions): NextTarget | null {
  const past = history.filter((w) => w.sets.length > 0)
  const last = past.at(-1)
  if (!last) return null
  const [lo, hi] = opts.range
  const seconds = opts.unit === 'seconds'
  const kg = workingWeight(last.sets)
  const step = opts.step > 0 ? opts.step : kg > 0 ? 2.5 : 0
  const n = Math.max(1, opts.sets ?? last.sets.length)

  // Only the sets with the working weight count; missing ones repeat the last of them.
  const done = last.sets.filter((s) => s.weightKg === kg).map((s) => s.reps)
  const reps = Array.from({ length: n }, (_, i) => done[Math.min(i, done.length - 1)])
  const top = Math.max(...reps)
  const mean = reps.reduce((a, b) => a + b, 0) / n
  const oneRm = strength({ weightKg: kg, reps: top })
  /** The Epley estimate only holds when the logged weight is the whole load. */
  const measurable = kg > 0 && !seconds && !opts.bodyweight && !opts.assisted
  const ceiling = seconds ? MAX_SECONDS : MAX_REPS

  const at = (weightKg: number, list: number[], stepKind: ProgressionStep, reason: NextTarget['reason']): NextTarget => ({
    sets: list.map((r) => ({ weightKg, reps: Math.round(r) })),
    step: stepKind,
    deltaKg: Math.round((weightKg - kg) * 100) / 100,
    reason,
  })
  /** The same drop from set to set as last time, starting from `first` reps. */
  const shaped = (first: number) => reps.map((r) => clamp(Math.floor(first + 1e-6) + (r - top), lo, hi))
  /** About `share` of the load, with the reps that strength allows there, two in hand. */
  const lighter = (share: number, reason: NextTarget['reason']): NextTarget => {
    const next = Math.max(step, Math.min(kg - step, floorTo(kg * share, step)))
    if (next >= kg) return at(kg, reps.map((r) => Math.max(1, Math.min(r, hi))), 'hold', reason)
    return at(next, shaped(measurable ? repsAt(oneRm, next) - 2 : hi - 2), 'lighter', reason)
  }

  // Four weeks off: strength is mostly still there, the habit of it is not.
  if (daysBetween(last.date, opts.today) >= BREAK_DAYS) {
    if (kg > 0 && step > 0 && !opts.assisted) return lighter(0.9, 'break')
    return at(kg, reps.map((r) => Math.max(1, r * 0.8)), 'hold', 'break')
  }

  // Too heavy: clearly short of the range. One rep short on the first set is what a step up
  // in weight may cost at first, so that weight stays.
  if (kg > 0 && step > 0 && mean < lo - 1.5 && !opts.assisted) {
    const share = measurable ? oneRm / (1 + (lo + 2) / 30) / kg : 1 - step / kg
    return lighter(Math.min(share, 1), 'heavy')
  }

  const ready = top >= hi && reps[0] >= hi && reps.every((r) => r >= hi - 2) && done.length >= Math.min(2, n)
  if (ready && step > 0 && kg > 0) {
    if (opts.assisted) return at(Math.max(0, kg - step), reps.map(() => lo), 'load', 'top')
    if (!measurable) return at(kg + step, reps.map(() => lo), 'load', 'top')
    // One step always; further only as far as the reps say, and at most 10%.
    let next = Math.max(floorTo(kg + step, step), floorTo(Math.min(kg * (1 + MAX_JUMP), oneRm / (1 + (lo + 2) / 30)), step))
    if (next <= kg) next = kg + step
    const first = repsAt(oneRm, next)
    if (first >= lo - 1 || top >= MAX_REPS) return at(next, shaped(first), 'load', 'top')
  }

  if (measurable && step > 0 && stalled(past, n)) return lighter(0.9, 'stall')

  const add = seconds ? 5 : 1
  // Past the top of the range only where the next weight is still out of reach.
  const cap = ready || (kg === 0 && top >= hi) || step === 0 ? ceiling : Math.max(hi, top)
  const more = (r: number) => Math.min(cap, r + add)
  const before = past.at(-2)
  if (before) {
    const kgBefore = workingWeight(before.sets)
    const k = Math.min(n, last.sets.length, before.sets.length)
    const diff = workoutScore(last.sets, k) - workoutScore(before.sets, k)
    if (kg === kgBefore && diff < -1e-9) {
      const earlier = before.sets.filter((s) => s.weightKg === kg).map((s) => s.reps)
      return at(kg, reps.map((r, i) => Math.max(r, earlier[Math.min(i, earlier.length - 1)])), 'hold', 'slipped')
    }
    if (kg === kgBefore && diff <= 1e-9) {
      const weakest = reps.indexOf(Math.min(...reps))
      return at(kg, reps.map((r, i) => (i === weakest ? more(r) : r)), 'reps', 'matched')
    }
  }
  return at(kg, reps.map(more), 'reps', 'improved')
}
