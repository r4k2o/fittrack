import { describe, expect, it } from 'vitest'
import { applyChange, dayMinutes, pickSessions, shortenDay, type WeekDay } from './shortweek'
import type { Exercise, Muscle } from '../db'

const ex = (id: string, muscle: Muscle, compound = true) => ({ id, primary: [muscle], compound, pattern: compound ? 'squat' : 'isolation' }) as Pick<Exercise, 'id' | 'primary' | 'compound' | 'pattern'>
const LIB = new Map([ex('squat', 'quads'), ex('bench', 'chest'), ex('row', 'lats'), ex('curl', 'biceps', false), ex('press', 'triceps', false)].map((e) => [e.id, e]))
const x = (exerciseId: string, supersetWith: string | null = null) => ({ id: exerciseId, exerciseId, sets: 2, restSec: exerciseId === 'curl' || exerciseId === 'press' ? 120 : 180, supersetWith })
const day = (id: string, weekday: number, ...list: string[]): WeekDay => ({ id, weekday, exercises: list.map((e) => x(e)) })

describe('a week with less time', () => {
  it('keeps the first exercises that fit', () => {
    const d = day('a', 0, 'squat', 'bench', 'row', 'curl')
    expect(dayMinutes(d, LIB)).toBe(35)
    expect(shortenDay(d, 30, LIB).exercises.map((e) => e.exerciseId)).toEqual(['squat', 'bench', 'row'])
    expect(shortenDay(d, 28, LIB).exercises.map((e) => e.exerciseId)).toEqual(['squat', 'bench', 'curl'])
    expect(shortenDay(d, 5, LIB).exercises).toHaveLength(1)
    expect(shortenDay(d, null, LIB)).toBe(d)
  })

  it('splits a superset when one half goes', () => {
    const d: WeekDay = { id: 'a', weekday: 0, exercises: [x('squat'), x('curl', 'press'), x('press', 'curl')] }
    const cut = shortenDay(d, 19, LIB)
    expect(cut.exercises.map((e) => e.exerciseId)).toEqual(['squat', 'curl'])
    expect(cut.exercises[1].supersetWith).toBeNull()
  })

  it('keeps the sessions that train the most muscles together', () => {
    const plan = [day('push', 0, 'bench', 'press'), day('push2', 2, 'bench'), day('pull', 4, 'row', 'curl')]
    expect(pickSessions(plan, [1, 3], LIB)).toEqual([
      { id: 'push', weekday: 1 },
      { id: 'pull', weekday: 3 },
    ])
    expect(pickSessions(plan, [], LIB)).toEqual([])
    // more days than sessions: nothing is trained twice
    expect(pickSessions(plan, [0, 1, 2, 3], LIB)).toHaveLength(3)
  })

  it('applies a change in the order of the week and skips sessions gone from the plan', () => {
    const plan = [day('a', 0, 'squat'), day('b', 2, 'bench')]
    expect(applyChange(plan, { days: [{ id: 'a', weekday: 5 }, { id: 'gone', weekday: 1 }, { id: 'b', weekday: 3 }], minutes: null }, LIB).map((d) => [d.id, d.weekday])).toEqual([['b', 3], ['a', 5]])
  })
})
