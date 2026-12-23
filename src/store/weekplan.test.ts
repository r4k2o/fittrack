import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { generatePlan, type PlannerExercise } from '../lib/planner'
import library from '../data/exercises.json'
import { activePlan, applyScheduledPlan, saveGeneratedPlan, upcomingPlan } from './plans'
import { getSetting } from './settings'
import { adoptWeekPlan, buildWeekPlan, getCheckin, planForWeek, saveCheckin, slotsForWeek, undoWeekPlan } from './weekplan'
import { seedExercises } from './seed'

const EXERCISES = library.exercises.map((x) => ({ ...x, jointStress: x.joints })) as unknown as PlannerExercise[]
const answers = { daysPerWeek: 3, minutes: 60, experience: 'intermediate' as const, equipment: 'full' as const, injuries: [], goal: 'muscle' as const, priority: [] }

// 2026-12-20 is a Sunday; the week after starts on Monday 2026-12-21.
const SUNDAY = '2026-12-20'
const MONDAY = '2026-12-21'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await seedExercises()
})

describe('weekly planning', () => {
  it('builds next week on Sunday and lets it take over on Monday', async () => {
    const current = await saveGeneratedPlan(generatePlan(answers, EXERCISES))
    expect(await slotsForWeek(MONDAY, SUNDAY)).toEqual([0, 2, 4].map((weekday) => ({ weekday, minutes: 60 })))

    const gen = await buildWeekPlan([{ weekday: 1, minutes: 30 }, { weekday: 5, minutes: 60 }], SUNDAY)
    expect(gen.days.map((d) => d.weekday)).toEqual([1, 5])
    const undo = await adoptWeekPlan(gen, MONDAY, SUNDAY)

    // Sunday: this week's plan still holds, next week's waits.
    expect((await activePlan(SUNDAY))?.plan.id).toBe(current)
    expect((await upcomingPlan(SUNDAY))?.plan.id).toBe(undo.planId)
    expect((await planForWeek(MONDAY, SUNDAY))?.plan.id).toBe(undo.planId)
    expect(await slotsForWeek(MONDAY, SUNDAY)).toEqual([
      { weekday: 1, minutes: 30 },
      { weekday: 5, minutes: 60 },
    ])

    // Monday: the new plan is in force, before and after the flags catch up.
    expect((await activePlan(MONDAY))?.plan.id).toBe(undo.planId)
    await applyScheduledPlan(MONDAY)
    expect(await getSetting('scheduledPlan')).toBeNull()
    expect((await db.plans.get(undo.planId))?.active).toBe(1)
    expect((await db.plans.get(current))?.active).toBe(0)
  })

  it('takes over at once for the week under way, and undo brings the old plan back', async () => {
    const current = await saveGeneratedPlan(generatePlan(answers, EXERCISES))
    const gen = await buildWeekPlan([{ weekday: 2, minutes: 45 }], MONDAY)
    const undo = await adoptWeekPlan(gen, MONDAY, MONDAY)
    expect((await activePlan(MONDAY))?.plan.id).toBe(undo.planId)
    expect((await activePlan(MONDAY))?.days).toHaveLength(1)
    await undoWeekPlan(undo)
    expect((await activePlan(MONDAY))?.plan.id).toBe(current)
    expect(await db.plans.get(undo.planId)).toBeUndefined()
  })

  it('replaces a plan built ahead when the week is planned again', async () => {
    await saveGeneratedPlan(generatePlan(answers, EXERCISES))
    const first = await adoptWeekPlan(await buildWeekPlan([{ weekday: 0, minutes: 60 }], SUNDAY), MONDAY, SUNDAY)
    const second = await adoptWeekPlan(await buildWeekPlan([{ weekday: 0, minutes: 60 }, { weekday: 3, minutes: 60 }], SUNDAY), MONDAY, SUNDAY)
    expect(await db.plans.get(first.planId)).toBeUndefined()
    expect((await getSetting('scheduledPlan'))?.planId).toBe(second.planId)
  })

  it('keeps what was entered in the review', async () => {
    await saveCheckin({ week: '2026-12-14', feeling: 4, energy: 3, hunger: 2, note: 'Wenig Schlaf', plannedWeek: MONDAY, slots: [{ weekday: 0, minutes: 45 }] })
    const c = await getCheckin('2026-12-14')
    expect(c?.feeling).toBe(4)
    expect(c?.note).toBe('Wenig Schlaf')
    expect(await getCheckin('2026-12-07')).toBeNull()
  })
})
