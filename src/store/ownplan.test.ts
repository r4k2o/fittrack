import { beforeEach, describe, expect, it } from 'vitest'
import library from '../data/exercises.json'
import { db, type Exercise } from '../db'
import { addDays, localDay, weekStart } from '../lib/dates'
import { generatePlan, type PlannerExercise } from '../lib/planner'
import { adoptDraft, createDraft, discardDraft, draftPlan, isOwnPlan } from './ownplan'
import { activePlan, addPlanExercise, planAnswers, saveGeneratedPlan, trainingMarks, updatePlanDay } from './plans'
import { getSetting, setSetting } from './settings'

const EXERCISES = library.exercises.map((x) => ({ ...x, jointStress: x.joints })) as unknown as PlannerExercise[]
const t = '2026-01-01T00:00:00.000Z'
const rows = library.exercises.map((x) => ({ ...x, jointStress: x.joints, custom: 0, createdAt: t, updatedAt: t })) as unknown as Exercise[]
const find = (muscle: string) => rows.find((e) => e.primary[0] === muscle)!
const answers = { daysPerWeek: 3, minutes: 60, experience: 'beginner' as const, equipment: 'full' as const, injuries: [], goal: 'muscle' as const, priority: [] }

beforeEach(async () => {
  await db.delete()
  await db.open()
  await db.exercises.bulkPut(rows)
})

describe('own plan', () => {
  it('starts with an empty day per weekday and leaves the plan in use alone', async () => {
    const current = await saveGeneratedPlan(generatePlan(answers, EXERCISES))
    await createDraft([4, 0, 0])
    const draft = await draftPlan()
    expect(draft?.days.map((d) => [d.name, d.weekday, d.exercises.length])).toEqual([
      ['Tag 1', 0, 0],
      ['Tag 2', 4, 0],
    ])
    expect((await activePlan())?.plan.id).toBe(current)
  })

  it('cannot be taken over while a day is empty', async () => {
    await createDraft([0, 3])
    const draft = (await draftPlan())!
    await addPlanExercise(draft.days[0].id, find('chest'))
    expect(await adoptDraft()).toBe(false)
    expect(await activePlan()).toBeNull()
  })

  it('becomes the only plan in use, with named days', async () => {
    const before = await saveGeneratedPlan(generatePlan(answers, EXERCISES))
    await setSetting('scheduledPlan', { planId: before, from: addDays(weekStart(localDay()), 7) })
    await createDraft([0, 2, 4])
    const [a, b, c] = (await draftPlan())!.days
    await addPlanExercise(a.id, find('chest'))
    await addPlanExercise(b.id, find('quads'))
    await addPlanExercise(c.id, find('biceps'))
    await updatePlanDay(c.id, { name: 'Arme' })
    expect(await adoptDraft()).toBe(true)
    const active = (await activePlan())!
    expect(active.days.map((d) => d.name)).toEqual(['Push', 'Beine', 'Arme'])
    expect(isOwnPlan(active.plan)).toBe(true)
    expect(planAnswers(active.plan)).toBeNull()
    expect((await db.plans.get(before))?.active).toBe(0)
    expect(await draftPlan()).toBeNull()
    expect(await getSetting('scheduledPlan')).toBeNull()
  })

  it('counts no day before the takeover as missed, however old the draft is', async () => {
    const monday = weekStart(localDay())
    await createDraft([0, 1, 2, 3, 4, 5, 6])
    const draft = (await draftPlan())!
    for (const d of draft.days) await addPlanExercise(d.id, find('back') ?? find('lats'))
    await db.plans.update(draft.plan.id, { createdAt: '2020-01-01T00:00:00.000Z' })
    await adoptDraft()
    expect([...(await trainingMarks(monday)).values()]).not.toContain('missed')
  })

  it('discards a draft with everything in it; a new one replaces the old', async () => {
    await createDraft([0])
    await addPlanExercise((await draftPlan())!.days[0].id, find('chest'))
    await createDraft([1, 2])
    expect(await db.plans.count()).toBe(1)
    expect(await db.planExercises.count()).toBe(0)
    await discardDraft()
    expect(await db.plans.count()).toBe(0)
    expect(await db.planDays.count()).toBe(0)
    expect(await draftPlan()).toBeNull()
  })
})
