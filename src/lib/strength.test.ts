import { describe, expect, it } from 'vitest'
import { addDays } from './dates'
import { chainIndex, rebase, setStrength, strengthProgress, strengthTrend, weeklyStrength, type StrengthExercise, type StrengthSet } from './strength'

const ex = (id: string, over: Partial<StrengthExercise> = {}): StrengthExercise => ({ id, equipment: 'barbell', unit: 'reps', primary: ['chest'], ...over })
const MONDAY = '2026-09-07'
let n = 0
/** One workout: its sets as [weight, reps]. */
const workout = (exerciseId: string, date: string, ...sets: [number, number][]): StrengthSet[] => {
  const sessionId = `s${n++}`
  return sets.map(([weightKg, reps]) => ({ exerciseId, sessionId, date, kind: 'work', weightKg, reps }))
}
const week = (i: number) => addDays(MONDAY, 7 * i)

describe('strength of a set', () => {
  it('counts weight and reps, and body weight where the body is the load', () => {
    expect(setStrength(ex('a'), { kind: 'work', weightKg: 90, reps: 10 }, 80)).toBeCloseTo(120)
    expect(setStrength(ex('a', { equipment: 'bodyweight' }), { kind: 'work', weightKg: 0, reps: 15 }, 80)).toBeCloseTo(120)
  })
  it('leaves out warm-ups, holds, bands without weight and the assisted machine', () => {
    expect(setStrength(ex('a'), { kind: 'warmup', weightKg: 90, reps: 10 }, 80)).toBeNull()
    expect(setStrength(ex('a', { unit: 'seconds' }), { kind: 'work', weightKg: 20, reps: 30 }, 80)).toBeNull()
    expect(setStrength(ex('a', { equipment: 'band' }), { kind: 'work', weightKg: 0, reps: 15 }, 80)).toBeNull()
    expect(setStrength(ex('ft:assisted_pull_up_machine', { equipment: 'machine' }), { kind: 'work', weightKg: 30, reps: 8 }, 80)).toBeNull()
  })
})

describe('strength index', () => {
  it('starts at the better of the first two workouts', () => {
    const lifts = weeklyStrength([...workout('a', week(0), [60, 10]), ...workout('a', week(1), [90, 10], [80, 10]), ...workout('a', week(2), [99, 10])], new Map([['a', ex('a')]]), 80)
    expect(lifts.get('a')).toEqual([
      { date: week(1), value: 120 },
      { date: week(2), value: expect.closeTo(132) },
    ])
    expect(chainIndex(lifts.values()).at(-1)?.value).toBeCloseTo(10)
  })

  it('does not jump when an exercise joins or leaves', () => {
    const a = [0, 1, 2, 3].map((i) => ({ date: week(i), value: 100 * 1.02 ** i }))
    const joins = [2, 3].map((i) => ({ date: week(i), value: 500 * 1.02 ** i }))
    const leaves = [0, 1].map((i) => ({ date: week(i), value: 20 * 1.02 ** i }))
    const index = chainIndex([a, joins])
    expect(index.at(-1)?.value).toBeCloseTo((1.02 ** 3 - 1) * 100)
    // the one that left counts as unchanged while it is still current, never as a drop
    const values = chainIndex([a, leaves]).map((p) => p.value)
    expect(values).toEqual([...values].sort((x, y) => x - y))
  })

  it('weighs a week with one trained lift by its share of all current lifts', () => {
    const a = [{ date: week(0), value: 100 }, { date: week(1), value: 104 }]
    const b = [{ date: week(0), value: 100 }, { date: week(2), value: 104 }]
    expect(chainIndex([a, b]).map((p) => Math.round(p.value * 10) / 10)).toEqual([0, 2, 4])
  })

  it('limits a typo and takes it back when the next value is right', () => {
    const typo = [100, 1000, 100].map((value, i) => ({ date: week(i), value }))
    const index = chainIndex([typo])
    expect(index[1].value).toBeCloseTo(25)
    expect(index[2].value).toBeCloseTo(0)
  })

  it('counts what was lost over a long break', () => {
    const index = chainIndex([[{ date: week(0), value: 100 }, { date: week(1), value: 110 }, { date: week(10), value: 99 }]])
    expect(index.at(-1)?.value).toBeCloseTo(-1)
  })

  it('can be read from any week on', () => {
    const index = [0, 10, 21].map((value, i) => ({ date: week(i), value }))
    expect(rebase(index, addDays(week(1), 3)).map((p) => Math.round(p.value * 10) / 10)).toEqual([0, 10])
  })
})

describe('strength progress', () => {
  const lib = new Map([ex('bench'), ex('row', { primary: ['lats', 'midBack'] })].map((e) => [e.id, e]))

  it('reports the change overall and per muscle', () => {
    const sets: StrengthSet[] = []
    for (let i = 0; i < 10; i++) sets.push(...workout('bench', week(i), [100 * 1.01 ** i, 8]), ...workout('row', week(i), [80, 10]))
    const p = strengthProgress(sets, lib, 80, addDays(week(9), 2))!
    expect(p.groups).toEqual([
      { group: 'chest', change: expect.closeTo((1.01 ** 8 - 1) * 100, 1), lifts: 1 },
      { group: 'back', change: expect.closeTo(0), lifts: 1 },
    ])
    expect(p.change).toBeCloseTo((1.01 ** 4 - 1) * 100, 1)
    expect(p.recent).toBeCloseTo((1.01 ** 2 - 1) * 100, 1)
    expect(p.lifts).toBe(2)
    expect(strengthTrend(p.recent)).toBe('up')
  })

  it('waits until a lift can be compared with its starting point', () => {
    const two = [...workout('bench', week(0), [100, 8]), ...workout('bench', week(1), [100, 9])]
    expect(strengthProgress(two, lib, 80, week(2))).toBeNull()
    expect(strengthProgress([...two, ...workout('bench', week(2), [100, 10])], lib, 80, week(2))?.change).toBeGreaterThan(0)
  })
})
