import { describe, expect, it } from 'vitest'
import library from '../data/exercises.json'
import type { Equipment, Joint, Muscle, Pattern } from '../db'
import { generatePlan, normalizeAnswers, type PlanAnswers, type PlannerExercise } from './planner'
import { countsAsCompound, sessionMinutes } from './volume'
import { answersForWeek, backToBack, cleanSlots, pickSpread, planWeekFor, reviewWeekFor, slotsFromPlan, totalMinutes, weekdayOf } from './weekplan'

const EXERCISES: PlannerExercise[] = library.exercises.map((x) => ({
  id: x.id,
  name: x.name,
  primary: x.primary as Muscle[],
  secondary: x.secondary as Muscle[],
  equipment: x.equipment as Equipment,
  pattern: x.pattern as Pattern,
  jointStress: x.joints as Joint[],
  compound: x.compound,
  ...('unit' in x && x.unit ? { unit: x.unit as 'reps' | 'seconds' } : {}),
  level: x.level,
}))
const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]))

const base: PlanAnswers = { daysPerWeek: 3, minutes: 60, experience: 'intermediate', equipment: 'full', injuries: [], goal: 'muscle', priority: [] }

const realMinutes = (exercises: { key: string; exerciseId: string; sets: number; restSec: number }[]) =>
  sessionMinutes(exercises.map((x) => ({ id: x.key, compound: countsAsCompound(BY_ID.get(x.exerciseId)!), sets: x.sets, restSec: x.restSec })))

describe('weeks', () => {
  it('reviews the current week on Sunday and the one before on other days', () => {
    // 2026-12-20 is a Sunday, 2026-12-21 a Monday
    expect(weekdayOf('2026-12-20')).toBe(6)
    expect(weekdayOf('2026-12-21')).toBe(0)
    expect(reviewWeekFor('2026-12-20')).toBe('2026-12-14')
    expect(reviewWeekFor('2026-12-21')).toBe('2026-12-14')
    expect(reviewWeekFor('2026-12-23')).toBe('2026-12-14')
  })

  it('plans the coming week from Sunday on and the current week on Monday', () => {
    expect(planWeekFor('2026-12-20')).toBe('2026-12-21')
    expect(planWeekFor('2026-12-19')).toBe('2026-12-21')
    expect(planWeekFor('2026-12-21')).toBe('2026-12-21')
  })
})

describe('slots', () => {
  it('sorts, removes repeats and snaps the time', () => {
    expect(cleanSlots([{ weekday: 4, minutes: 50 }, { weekday: 0, minutes: 22 }, { weekday: 4, minutes: 61 }, { weekday: 9, minutes: 30 }])).toEqual([
      { weekday: 0, minutes: 20 },
      { weekday: 4, minutes: 60 },
    ])
    expect(totalMinutes([{ weekday: 0, minutes: 30 }, { weekday: 2, minutes: 45 }])).toBe(75)
  })

  it('finds days that follow each other', () => {
    expect(backToBack([{ weekday: 0, minutes: 30 }, { weekday: 1, minutes: 30 }, { weekday: 3, minutes: 30 }])).toEqual([[0, 1]])
  })

  it('keeps the days furthest apart when fewer fit', () => {
    const s = [0, 1, 2, 4, 5].map((weekday) => ({ weekday, minutes: 45 }))
    expect(pickSpread(s, 3).map((x) => x.weekday)).toEqual([0, 2, 4])
  })

  it('reads the week back from a plan', () => {
    expect(slotsFromPlan([{ weekday: 2 }, { weekday: 0 }, { weekday: null }], { minutes: 60, weekdays: [0, 2], dayMinutes: [30, 45] })).toEqual([
      { weekday: 0, minutes: 30 },
      { weekday: 2, minutes: 45 },
    ])
    expect(slotsFromPlan([{ weekday: 1 }], { minutes: 45 })).toEqual([{ weekday: 1, minutes: 45 }])
    // Plans from before could ask for 75 or 90 minutes.
    expect(slotsFromPlan([{ weekday: 1 }], { minutes: 90 })).toEqual([{ weekday: 1, minutes: 60 }])
  })
})

describe('a week plan', () => {
  it('uses the chosen days and gives each day its own time', () => {
    const a = answersForWeek(base, [
      { weekday: 5, minutes: 60 },
      { weekday: 1, minutes: 30 },
    ])
    expect(a.daysPerWeek).toBe(2)
    expect(a.weekdays).toEqual([1, 5])
    expect(a.dayMinutes).toEqual([30, 60])
    const plan = generatePlan(a, EXERCISES)
    expect(plan.days.map((d) => d.weekday)).toEqual([1, 5])
    expect(plan.days[0].minutes).toBeLessThanOrEqual(30)
    expect(plan.days[1].minutes).toBeLessThanOrEqual(60)
    expect(plan.days[1].minutes).toBeGreaterThan(plan.days[0].minutes)
    for (const d of plan.days) expect(realMinutes(d.exercises)).toBe(d.minutes)
  })

  it('keeps per-day minutes paired with their weekday through normalising', () => {
    const n = normalizeAnswers({ ...base, daysPerWeek: 2, weekdays: [4, 0], dayMinutes: [45, 20] })
    expect(n.weekdays).toEqual([0, 4])
    expect(n.dayMinutes).toEqual([20, 45])
    expect(normalizeAnswers({ ...base, dayMinutes: [30, 30, 30] }).dayMinutes).toBeUndefined()
  })

  it('builds a one-day week as a full-body session', () => {
    const plan = generatePlan(answersForWeek(base, [{ weekday: 3, minutes: 60 }]), EXERCISES)
    expect(plan.days).toHaveLength(1)
    expect(plan.days[0].kind).toBe('full')
    expect(plan.days[0].weekday).toBe(3)
    expect(plan.days[0].minutes).toBeLessThanOrEqual(60)
  })

  it('fits a 20-minute day', () => {
    const plan = generatePlan(answersForWeek(base, [{ weekday: 0, minutes: 20 }, { weekday: 3, minutes: 20 }]), EXERCISES)
    for (const d of plan.days) {
      expect(d.minutes).toBeLessThanOrEqual(20)
      expect(d.exercises.length).toBeGreaterThan(0)
    }
  })

  it('switches the split with the number of days', () => {
    const days = (n: number) => answersForWeek(base, [0, 1, 3, 4, 5, 2].slice(0, n).map((weekday) => ({ weekday, minutes: 60 })))
    expect(generatePlan(days(3), EXERCISES).split).toBe('full-body')
    expect(generatePlan(days(4), EXERCISES).split).toBe('upper-lower')
    expect(generatePlan(days(6), EXERCISES).split).toBe('ppl')
  })

  it('caps a legs-only week at three days, keeping those furthest apart', () => {
    const a = answersForWeek({ ...base, exclude: ['chest', 'back', 'shoulders', 'arms'] }, [0, 1, 2, 3, 4].map((weekday) => ({ weekday, minutes: 45 })))
    expect(a.weekdays).toEqual([0, 2, 4])
    expect(generatePlan(a, EXERCISES).days).toHaveLength(3)
  })

  it('keeps the lifts of the plan in use where they fit', () => {
    const before = generatePlan({ ...base, daysPerWeek: 3 }, EXERCISES, { variant: 2 })
    const prefer = before.days.flatMap((d) => d.exercises.map((x) => x.exerciseId))
    const week = answersForWeek(base, [{ weekday: 1, minutes: 60 }, { weekday: 4, minutes: 60 }])
    const fresh = generatePlan(week, EXERCISES)
    const kept = generatePlan(week, EXERCISES, { prefer })
    const share = (p: typeof fresh) => {
      const ids = p.days.flatMap((d) => d.exercises.map((x) => x.exerciseId))
      return ids.filter((id) => prefer.includes(id)).length / ids.length
    }
    expect(share(kept)).toBeGreaterThan(share(fresh))
    expect(share(kept)).toBeGreaterThanOrEqual(0.8)
  })
})
