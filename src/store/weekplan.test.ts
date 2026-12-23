import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { generatePlan, type PlannerExercise } from '../lib/planner'
import library from '../data/exercises.json'
import { activePlan, applyScheduledPlan, regularPlan, saveGeneratedPlan, startPlanDay, upcomingPlan } from './plans'
import { getSetting } from './settings'
import { adoptWeekPlan, buildWeekPlan, getCheckin, planForWeek, changeWeekDays, saveCheckin, setShortWeek, shortWeekFor, undoWeekPlan, weekAhead } from './weekplan'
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
    expect((await weekAhead(MONDAY, null, SUNDAY))?.planned).toEqual([0, 2, 4])

    const gen = await buildWeekPlan([{ weekday: 1, minutes: 30 }, { weekday: 5, minutes: 60 }], SUNDAY)
    expect(gen.days.map((d) => d.weekday)).toEqual([1, 5])
    const undo = await adoptWeekPlan(gen, MONDAY, SUNDAY)

    // Sunday: this week's plan still holds, next week's waits.
    expect((await activePlan(SUNDAY))?.plan.id).toBe(current)
    expect((await upcomingPlan(SUNDAY))?.plan.id).toBe(undo.planId)
    expect((await planForWeek(MONDAY, SUNDAY))?.plan.id).toBe(undo.planId)
    expect((await weekAhead(MONDAY, null, SUNDAY))?.planned).toEqual([1, 5])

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

describe('one week that differs from the plan', () => {
  const NEXT = '2026-12-28'
  const days = async (date: string) => (await activePlan(date))!.days.map((d) => d.weekday)

  it('holds for its week only and leaves the plan alone', async () => {
    const id = await saveGeneratedPlan(generatePlan(answers, EXERCISES))
    const before = (await regularPlan(MONDAY))!
    await setShortWeek(MONDAY, { weekdays: [1, 5], minutes: 30 }, SUNDAY)
    expect(await days(SUNDAY)).toEqual([0, 2, 4])
    expect(await days(MONDAY)).toEqual([1, 5])
    expect(await days('2026-12-27')).toEqual([1, 5])
    expect(await days(NEXT)).toEqual([0, 2, 4])
    expect(await regularPlan(MONDAY)).toEqual(before)
    expect((await activePlan(MONDAY))!.plan.id).toBe(id)
    expect(await shortWeekFor(MONDAY, SUNDAY)).toEqual({ weekdays: [1, 5], minutes: 30 })
    for (const r of (await weekAhead(MONDAY, { weekdays: [1, 5], minutes: 30 }, SUNDAY))!.rows) {
      expect(r.minutes).toBeLessThanOrEqual(30)
      expect(r.exercises).toBeGreaterThan(1)
    }
  })

  it('goes back to the plan, and undo brings the change back', async () => {
    await saveGeneratedPlan(generatePlan(answers, EXERCISES))
    await setShortWeek(MONDAY, { weekdays: [3], minutes: null }, SUNDAY)
    const undo = await setShortWeek(MONDAY, null, SUNDAY)
    expect(await days(MONDAY)).toEqual([0, 2, 4])
    await undo()
    expect(await days(MONDAY)).toEqual([3])
  })

  it('ends with the plan it was made from', async () => {
    await saveGeneratedPlan(generatePlan(answers, EXERCISES))
    await setShortWeek(MONDAY, { weekdays: [3], minutes: null }, SUNDAY)
    await saveGeneratedPlan(generatePlan({ ...answers, daysPerWeek: 4 }, EXERCISES))
    expect(await days(MONDAY)).toHaveLength(4)
    expect(await shortWeekFor(MONDAY, SUNDAY)).toBeNull()
  })

  it('keeps what was trained already and cuts the rest', async () => {
    await saveGeneratedPlan(generatePlan(answers, EXERCISES))
    const first = (await activePlan(MONDAY))!.days[0]
    const s = await startPlanDay(first)
    await db.sessions.update(s.id, { date: MONDAY, endedAt: new Date().toISOString() })
    const TUESDAY = '2026-12-22'
    await setShortWeek(MONDAY, { weekdays: [5], minutes: 45 }, TUESDAY)
    const w = (await weekAhead(MONDAY, await shortWeekFor(MONDAY, TUESDAY), TUESDAY))!
    expect(w.rows.map((r) => [r.weekday, r.done])).toEqual([[0, true], [5, false]])
    expect(w.open).toBe(2)
  })

  it('moves or drops one session of one week', async () => {
    await saveGeneratedPlan(generatePlan(answers, EXERCISES))
    await changeWeekDays(MONDAY, (d) => d.map((x) => (x.weekday === 2 ? { ...x, weekday: 3 } : x)), MONDAY)
    const undo = await changeWeekDays(MONDAY, (d) => d.filter((x) => x.weekday !== 4), MONDAY)
    expect(await days(MONDAY)).toEqual([0, 3])
    await undo()
    expect(await days(MONDAY)).toEqual([0, 3, 4])
    expect(await days(NEXT)).toEqual([0, 2, 4])
  })
})
