// Warm-up sets: what the app suggests before the hard sets, and how the way someone set up
// an exercise is kept for the next time.
//
// The rules (sources in docs/trainingsmodell.md):
// 1. Warm up with the exercise itself, getting heavier: the last warm-up set is at about 80%
//    of the working weight, with few reps, so it wakes up without tiring.
// 2. How many depends on how hard the exercise is: up to three before heavy squats and
//    pulls from the floor, two before presses with a barbell, one before most machines and
//    isolation. Never more than there are hard sets.
// 3. A muscle that already worked in this workout is warm: one set less, often none.
// 4. What the user changes counts from then on, and moves along with the working weight.

import type { Equipment, Exercise } from '../db'
import { ASSISTED, loadStep } from './training'

/**
 * A warm-up set relative to the working weight: `kg` when the hard sets were done with `of`.
 * Suggestions use shares of 1. Without `of` the weight stays what it is (bodyweight).
 */
export interface WarmupSet {
  kg: number | null
  of: number | null
  reps: number
}

/** How an exercise is set up, kept from workout to workout. */
export interface SetSetup {
  warmups: WarmupSet[]
  /** Hard sets, when the user turned some into warm-up sets or back while the plan said `planned`. */
  sets?: number
  planned?: number
}

/** Short, because a warm-up set does not tire. */
export const WARMUP_REST_SEC = 60

const BAR_KG = 20
const BARS: ReadonlySet<Equipment> = new Set(['barbell', 'trapbar', 'smith'])
const LEGS: ReadonlySet<Exercise['pattern']> = new Set(['squat', 'hinge'])
const LADDER: Record<number, readonly [share: number, reps: number][]> = {
  0: [],
  1: [[0.7, 6]],
  2: [
    [0.5, 8],
    [0.8, 4],
  ],
  3: [
    [0.4, 8],
    [0.6, 5],
    [0.8, 3],
  ],
}

export type WarmupExercise = Pick<Exercise, 'id' | 'equipment' | 'pattern' | 'compound' | 'unit' | 'loadStepKg'>

const down = (kg: number, step: number) => Math.round(Math.floor(kg / step + 1e-6) * step * 100) / 100

/** The weight of a warm-up set today; null while the working weight is not known yet. */
export function warmupKg(set: Pick<WarmupSet, 'kg' | 'of'>, workKg: number | null, ex: Pick<Exercise, 'equipment' | 'loadStepKg'>): number | null {
  if (set.kg == null || set.of == null || set.of <= 0) return set.kg
  if (workKg == null) return null
  if (workKg === set.of) return set.kg
  const step = Math.max(loadStep(ex), BARS.has(ex.equipment) || ex.equipment === 'ezbar' ? 2.5 : 0.5)
  const kg = down((set.kg / set.of) * workKg, step)
  // nothing is lighter than the empty bar
  return ex.equipment === 'barbell' && set.kg > 0 ? Math.max(kg, Math.min(BAR_KG, workKg)) : kg
}

/** Whether earlier exercises of the workout already used the muscles this one is for. */
export function alreadyWarm(ex: Pick<Exercise, 'primary'>, before: readonly Pick<Exercise, 'primary' | 'secondary'>[]): boolean {
  return before.some((b) => ex.primary.some((m) => b.primary.includes(m) || b.secondary.includes(m)))
}

function warmupCount(ex: WarmupExercise, sets: number, repMin: number, warm: boolean): number {
  const heavy = ex.compound && BARS.has(ex.equipment) && ex.pattern !== 'isolation'
  const level = !ex.compound || ex.pattern === 'isolation' ? 1 : heavy ? (LEGS.has(ex.pattern) || repMin <= 5 ? 3 : 2) : LEGS.has(ex.pattern) ? 2 : 1
  return Math.min(sets, 3, warm ? Math.max(heavy ? 1 : 0, level - 1) : level)
}

export interface WarmupContext {
  /** Hard sets that follow. */
  sets: number
  range: readonly [number, number]
  /** Null while it is not known, the first time with an exercise. */
  workKg: number | null
  warm: boolean
}

/** The warm-up sets the app puts in front of an exercise the user has not set up differently. */
export function suggestWarmups(ex: WarmupExercise, { sets, range, workKg, warm }: WarmupContext): WarmupSet[] {
  if (ex.unit === 'seconds' || ex.equipment === 'band' || sets < 1) return []
  // the machine's weight is help here, so easier means more of it
  if (ASSISTED.has(ex.id)) return warm || workKg === 0 ? [] : [{ kg: 1.4, of: 1, reps: 6 }]
  // nothing is lighter than the own body, unless extra weight comes off
  if (ex.equipment === 'bodyweight') return workKg ? [{ kg: 0, of: null, reps: Math.min(5, range[1]) }] : []
  const out: WarmupSet[] = []
  let last = 0
  for (const [share, reps] of LADDER[warmupCount(ex, sets, range[0], warm)]) {
    const set = { kg: share, of: 1, reps: Math.min(reps, range[1]) }
    if (workKg != null) {
      // light weights leave no room for every step
      const kg = warmupKg(set, workKg, ex) ?? 0
      if (kg <= last || kg >= workKg) continue
      last = kg
    }
    out.push(set)
  }
  return out
}

/** One more warm-up set, halfway between the last one and the working weight. */
export function nextWarmup(ex: WarmupExercise, warmups: readonly WarmupSet[], workKg: number | null, workReps: number | null): WarmupSet {
  if (ASSISTED.has(ex.id)) return { kg: 1.4, of: 1, reps: 6 }
  if (workKg === 0 || ex.unit === 'seconds' || ex.equipment === 'bodyweight' || ex.equipment === 'band') return { kg: 0, of: null, reps: Math.max(1, Math.round((workReps ?? 10) / 2)) }
  const last = warmups.at(-1)
  const share = last?.kg != null && last.of ? last.kg / last.of : 0
  if (!last || share <= 0 || share >= 1) return { kg: 0.5, of: 1, reps: 8 }
  return { kg: Math.round(((share + 1) / 2) * 20) / 20, of: 1, reps: Math.max(2, Math.round(last.reps / 2)) }
}

/** How many hard sets an exercise gets: the plan's number, unless the user set it up differently since. */
export function workSets<T extends number | null | undefined>(setup: SetSetup | null | undefined, planned: T): T | number {
  return setup?.sets != null && setup.planned === planned ? setup.sets : planned
}

/** What to keep of an exercise's sets. The number of hard sets only where it differs from the plan. */
export function setupOf(warmups: readonly WarmupSet[], sets: number, planned: number | null | undefined): SetSetup {
  return { warmups: [...warmups], ...(planned != null && sets !== planned ? { sets, planned } : {}) }
}
