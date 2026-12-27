import { describe, expect, it } from 'vitest'
import { historyOf } from './history'
import type { PastWorkout } from './progression'

const ex = { id: 'x', equipment: 'barbell' as const, primary: ['chest' as const] }
/** Workouts as [day, kg, reps, reps, …]. */
const past = (...w: [string, number, ...number[]][]): PastWorkout[] => w.map(([date, kg, ...reps]) => ({ date, sets: reps.map((r) => ({ weightKg: kg, reps: r })) }))

describe('an exercise over time', () => {
  it('finds the best set of each workout and the records', () => {
    const h = historyOf(ex, past(['2026-12-01', 60, 8, 7], ['2026-12-08', 60, 9, 8], ['2026-12-15', 62.5, 6, 6], ['2026-12-22', 62.5, 9, 7]), 80)
    expect(h.measure).toBe('strength')
    expect(h.workouts.map((w) => w.best?.reps)).toEqual([8, 9, 6, 9])
    expect(h.workouts.map((w) => w.record)).toEqual([false, true, false, true])
    expect(h.top?.date).toBe('2026-12-22')
    expect(h.top?.value).toBeCloseTo(62.5 * 1.3)
  })

  it('keeps the earliest of two equal workouts as the best', () => {
    expect(historyOf(ex, past(['2026-12-01', 60, 8], ['2026-12-08', 60, 8]), 80).top?.date).toBe('2026-12-01')
  })

  it('counts reps without weight, seconds for holds, and less help as better', () => {
    expect(historyOf({ ...ex, equipment: 'bodyweight' }, past(['2026-12-01', 0, 12, 10]), 80)).toMatchObject({ measure: 'reps', top: { value: 12 } })
    expect(historyOf({ ...ex, equipment: 'bodyweight', unit: 'seconds' }, past(['2026-12-01', 0, 45]), 80)).toMatchObject({ measure: 'seconds', top: { value: 45 } })
    const assisted = historyOf({ ...ex, id: 'ft:assisted_pull_up_machine', equipment: 'machine' }, past(['2026-12-01', 30, 8], ['2026-12-08', 25, 8]), 80)
    expect(assisted).toMatchObject({ measure: 'help', top: { value: 25 } })
    expect(assisted.workouts[1].record).toBe(true)
  })

  it('adds the own body to extra weight on pull-ups', () => {
    expect(historyOf({ ...ex, equipment: 'bodyweight' }, past(['2026-12-01', 10, 6]), 80).top?.value).toBeCloseTo(90 * 1.2)
  })

  it('is empty without workouts', () => {
    expect(historyOf(ex, [], 80)).toEqual({ measure: 'reps', workouts: [], top: null })
  })
})
