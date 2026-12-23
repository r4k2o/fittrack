import { describe, expect, it } from 'vitest'
import { addDays } from './dates'
import { nextTarget, stalled, type PastWorkout, type ProgressionOptions } from './progression'

const D0 = '2026-11-02'
/** Workouts a week apart: [kg, reps, reps, …]. */
const runs = (...w: number[][]): PastWorkout[] => w.map(([kg, ...reps], i) => ({ date: addDays(D0, i * 7), sets: reps.map((r) => ({ weightKg: kg, reps: r })) }))
const next = (history: PastWorkout[], o: Partial<ProgressionOptions> = {}) =>
  nextTarget(history, { range: [6, 10], step: 2.5, today: addDays(history.at(-1)?.date ?? D0, 7), ...o })
const kgs = (t: ReturnType<typeof next>) => t!.sets.map((s) => s.weightKg)
const reps = (t: ReturnType<typeof next>) => t!.sets.map((s) => s.reps)

describe('automatic progression', () => {
  it('has nothing to say before the first workout', () => {
    expect(next([])).toBeNull()
  })

  it('adds a rep to every set after the first workout and after an improvement', () => {
    const t = next(runs([72.5, 8, 8, 7]))
    expect(t).toMatchObject({ step: 'reps', reason: 'improved', deltaKg: 0 })
    expect(reps(t)).toEqual([9, 9, 8])
    expect(reps(next(runs([72.5, 8, 8, 7], [72.5, 9, 9, 8])))).toEqual([10, 10, 9])
  })

  it('adds one rep to the weakest set when last time was only matched', () => {
    const t = next(runs([72.5, 8, 8, 7], [72.5, 8, 8, 7]))
    expect(t!.reason).toBe('matched')
    expect(reps(t)).toEqual([8, 8, 8])
  })

  it('repeats the better workout after a bad day', () => {
    const t = next(runs([72.5, 9, 9, 8], [72.5, 8, 7, 7]))
    expect(t).toMatchObject({ step: 'hold', reason: 'slipped' })
    expect(reps(t)).toEqual([9, 9, 8])
  })

  it('raises the load by one step at the top of the range, with the reps that strength allows', () => {
    const t = next(runs([72.5, 10, 10, 9]))
    expect(t).toMatchObject({ step: 'load', deltaKg: 2.5, reason: 'top' })
    expect(kgs(t)).toEqual([75, 75, 75])
    expect(reps(t)).toEqual([8, 8, 7])
  })

  it('does not raise the load while later sets fall far behind', () => {
    expect(next(runs([72.5, 10, 8, 6]))!.step).toBe('reps')
  })

  it('jumps further when the weight was clearly too light, but at most 10%', () => {
    const t = next(runs([60, 15, 15, 15]))
    expect(kgs(t)[0]).toBe(65)
    expect(next(runs([100, 20, 20, 20]))!.sets[0].weightKg).toBe(110)
  })

  it('builds reps past the range until a big dumbbell step is within reach', () => {
    const o = { range: [12, 20] as const, step: 2 }
    const t = next(runs([8, 20, 19, 18]), o)
    expect(t).toMatchObject({ step: 'reps', deltaKg: 0 })
    expect(reps(t)).toEqual([21, 20, 19])
    const up = next(runs([8, 22, 22, 21]), o)
    expect(up).toMatchObject({ step: 'load', deltaKg: 2 })
    expect(reps(up)).toEqual([12, 12, 12])
  })

  it('takes weight off when the range is out of reach', () => {
    const t = next(runs([80, 5, 4, 4]))
    expect(t).toMatchObject({ step: 'lighter', reason: 'heavy' })
    expect(kgs(t)[0]).toBeLessThan(80)
    expect(Math.min(...reps(t))).toBeGreaterThanOrEqual(6)
  })

  it('keeps a new weight that is just one rep short at first', () => {
    const o = { range: [8, 12] as const, step: 2 }
    const up = next(runs([18, 12, 11]), o)!
    expect(up).toMatchObject({ step: 'load', deltaKg: 2 })
    expect(next(runs([18, 12, 11], [20, 7, 6]), o)!.step).toBe('reps')
  })

  it('starts a fresh run-up 10% lighter after three workouts without progress, once', () => {
    const history = runs([80, 8, 8, 8], [80, 8, 8, 8], [80, 8, 8, 7], [80, 8, 8, 8])
    expect(stalled(history, 3)).toBe(true)
    const t = next(history)
    expect(t).toMatchObject({ step: 'lighter', reason: 'stall' })
    expect(kgs(t)[0]).toBe(70)
    // The lighter workout itself is not another stall: it climbs again.
    const after = [...history, { date: addDays(D0, 28), sets: t!.sets }]
    expect(stalled(after, 3)).toBe(false)
    expect(next(after)!.step).not.toBe('lighter')
  })

  it('does not call a workout with a new best set a stall', () => {
    const history = runs([18, 9, 9], [18, 9, 9], [18, 9, 8], [18, 10, 8])
    expect(stalled(history, 2)).toBe(false)
    expect(next(history, { range: [8, 12], step: 2 })!.step).not.toBe('lighter')
  })

  it('eases back in after four weeks off', () => {
    const h = runs([80, 9, 9, 8])
    const t = next(h, { today: addDays(D0, 35) })
    expect(t).toMatchObject({ reason: 'break', step: 'lighter' })
    expect(kgs(t)[0]).toBe(70)
    expect(next(runs([0, 15, 12]), { today: addDays(D0, 35), step: 0 })!.sets.map((s) => s.reps)).toEqual([12, 10])
  })

  it('progresses bodyweight work by reps, past the range', () => {
    const o = { range: [8, 15] as const, step: 0, bodyweight: true }
    expect(reps(next(runs([0, 15, 15, 14]), o))).toEqual([16, 16, 15])
    expect(reps(next(runs([0, 30, 30]), o))).toEqual([30, 30])
  })

  it('adds weight to a loaded bodyweight lift in small steps', () => {
    const t = next(runs([5, 6, 6, 5]), { range: [3, 6], step: 0, bodyweight: true })
    expect(t).toMatchObject({ step: 'load', deltaKg: 2.5 })
    expect(reps(t)).toEqual([3, 3, 3])
  })

  it('takes assistance away instead of adding it', () => {
    const t = next(runs([30, 12, 12, 11]), { range: [8, 12], step: 5, assisted: true })
    expect(t).toMatchObject({ step: 'load', deltaKg: -5 })
  })

  it('holds seconds a little longer each time', () => {
    const t = next(runs([0, 40, 35]), { range: [30, 60], step: 0, unit: 'seconds' })
    expect(reps(t)).toEqual([45, 40])
  })

  it('fits the number of planned sets', () => {
    expect(next(runs([50, 8, 8, 7]), { sets: 4 })!.sets).toHaveLength(4)
    expect(next(runs([50, 8, 8, 7]), { sets: 2 })!.sets).toHaveLength(2)
  })

  it('keeps getting stronger over months when every target is met', () => {
    let history = runs([60, 8, 8, 8])
    for (let i = 1; i < 30; i++) {
      const today = addDays(D0, i * 4)
      const t = nextTarget(history, { range: [6, 10], step: 2.5, today })!
      expect(t.step === 'load' || t.step === 'reps', `workout ${i}: ${t.reason}`).toBe(true)
      expect(t.sets.every((s) => s.reps >= 6 && s.reps <= 10)).toBe(true)
      history = [...history, { date: today, sets: t.sets }]
    }
    const kg = history.at(-1)!.sets[0].weightKg
    expect(kg).toBeGreaterThan(75)
    // About one step every three to four workouts, not one every time.
    expect(kg).toBeLessThan(100)
  })
})
