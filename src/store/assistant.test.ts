import { beforeEach, describe, expect, it } from 'vitest'
import library from '../data/exercises.json'
import { db } from '../db'
import { generatePlan, type PlannerExercise } from '../lib/planner'
import { assistantContext, runAction } from './assistant'
import { adoptDraft, createDraft, draftPlan } from './ownplan'
import { activePlan, addPlanExercise, saveGeneratedPlan, type PlanBundle } from './plans'
import { saveFood } from './foods'
import { seedExercises } from './seed'

const EXERCISES = library.exercises.map((x) => ({ ...x, jointStress: x.joints })) as unknown as PlannerExercise[]
const answers = { daysPerWeek: 4, minutes: 60, experience: 'intermediate' as const, equipment: 'full' as const, injuries: [], goal: 'muscle' as const, priority: [] }

// Saturday 2026-12-19; the plan trains Mon, Tue, Thu, Fri (weekdays 0, 1, 3, 4).
const TODAY = '2026-12-19'
const MON = '2026-12-21'

const FOOD = { name: '', source: 'custom' as const, per100: { kcal: 138, protein: 12, carbs: 1, fat: 9 }, servings: [] }

const plan = async () => (await activePlan(TODAY)) as PlanBundle
const weekdays = async () => (await plan()).days.map((d) => d.weekday).sort()
const dayOn = async (weekday: number) => (await plan()).days.find((d) => d.weekday === weekday)!
const nameOf = async (id: string) => (await db.exercises.get(id))!.name

beforeEach(async () => {
  await db.delete()
  await db.open()
  await seedExercises()
  await saveGeneratedPlan(generatePlan(answers, EXERCISES))
})

describe('moving workouts', () => {
  it('moves a workout to a free day for good, and back on undo', async () => {
    const r = await runAction({ type: 'move_workout', from: MON, to: '2026-12-23', always: true }, TODAY)
    expect(r.ok).toBe(true)
    expect(await weekdays()).toEqual([1, 2, 3, 4])
    expect((await plan()).plan.answers).toMatchObject({ weekdays: [1, 2, 3, 4] })
    await r.undo!()
    expect(await weekdays()).toEqual([0, 1, 3, 4])
  })

  it('swaps two workouts when the target day is taken', async () => {
    const mon = (await dayOn(0)).name
    const tue = (await dayOn(1)).name
    const r = await runAction({ type: 'move_workout', from: MON, to: '2026-12-22', always: true }, TODAY)
    expect(r.ok).toBe(true)
    expect((await dayOn(1)).name).toBe(mon)
    expect((await dayOn(0)).name).toBe(tue)
    await r.undo!()
    expect((await dayOn(0)).name).toBe(mon)
  })

  it('refuses days without a workout, other weeks and the past', async () => {
    expect((await runAction({ type: 'move_workout', from: '2026-12-23', to: '2026-12-24' }, TODAY)).ok).toBe(false)
    expect((await runAction({ type: 'move_workout', from: MON, to: '2026-12-28' }, TODAY)).ok).toBe(false)
    expect((await runAction({ type: 'move_workout', from: '2026-12-14', to: '2026-12-16' }, TODAY)).ok).toBe(false)
  })
})

describe('one week alone', () => {
  const daysOf = async (date: string) => (await activePlan(date))!.days.map((d) => d.weekday).sort()

  it('moves a workout this once and leaves the plan as it is', async () => {
    const r = await runAction({ type: 'move_workout', from: MON, to: '2026-12-23' }, TODAY)
    expect(r.label).toContain('nur diese Woche')
    expect(await daysOf(MON)).toEqual([1, 2, 3, 4])
    expect(await daysOf('2026-12-28')).toEqual([0, 1, 3, 4])
    // moved again, now for good: both the week and the plan follow
    const again = await runAction({ type: 'move_workout', from: '2026-12-23', to: '2026-12-26', always: true }, TODAY)
    expect(again.ok).toBe(true)
    expect(await daysOf(MON)).toEqual([1, 3, 4, 5])
    expect(await daysOf('2026-12-28')).toEqual([1, 3, 4, 5])
    await again.undo!()
    expect(await daysOf(MON)).toEqual([1, 2, 3, 4])
    expect(await daysOf('2026-12-28')).toEqual([0, 1, 3, 4])
    await r.undo!()
    expect(await daysOf(MON)).toEqual([0, 1, 3, 4])
  })

  it('drops a workout, even the last one', async () => {
    for (const date of [MON, '2026-12-22', '2026-12-24', '2026-12-25']) expect((await runAction({ type: 'remove_workout', date }, TODAY)).ok).toBe(true)
    expect(await daysOf(MON)).toEqual([])
    expect(await daysOf('2026-12-28')).toEqual([0, 1, 3, 4])
  })

  it('shortens a week with less time', async () => {
    const r = await runAction({ type: 'short_week', days: ['2026-12-23', '2026-12-26'], minutes: 30 }, TODAY)
    expect(r.ok).toBe(true)
    expect(r.label).toMatch(/^Woche gekürzt: Mi .+, \d+ Min · Sa .+ Danach wie geplant$/)
    expect(await daysOf(MON)).toEqual([2, 5])
    expect(await daysOf('2026-12-28')).toEqual([0, 1, 3, 4])
    await r.undo!()
    expect(await daysOf(MON)).toEqual([0, 1, 3, 4])
    expect((await runAction({ type: 'short_week', days: ['2026-12-16'] }, TODAY)).ok).toBe(false)
  })
})

describe('logging food', () => {
  it('logs named foods with their grams, without asking a model again', async () => {
    await saveFood({ ...FOOD, name: 'Ei' })
    await saveFood({ ...FOOD, name: 'Vollkornbrot', per100: { ...FOOD.per100, kcal: 220 } })
    const r = await runAction({ type: 'log_food', items: [{ name: 'Ei', grams: 120 }, { name: 'Vollkornbrot', grams: 50 }, { name: 'Zzyzx', grams: 10 }], meal: 'breakfast' }, TODAY)
    expect(r).toMatchObject({ ok: true, label: 'Frühstück: Ei 120 g, Vollkornbrot 50 g · 276 kcal (nicht gefunden: Zzyzx)' })
    expect((await db.diaryEntries.toArray()).map((e) => [e.meal, e.date])).toEqual([['breakfast', TODAY], ['breakfast', TODAY]])
    await r.undo!()
    expect(await db.diaryEntries.count()).toBe(0)
  })

  it('says so when nothing was found', async () => {
    expect(await runAction({ type: 'log_food', items: [{ name: 'Zzyzx', grams: 10 }] }, TODAY)).toMatchObject({ ok: false })
    expect(await db.diaryEntries.count()).toBe(0)
  })
})

describe('building the plan', () => {
  it('adds a whole workout with a focus on a free day and removes it on undo', async () => {
    const r = await runAction({ type: 'add_workout', date: '2026-12-26', focus: ['arms'], minutes: 45 }, TODAY)
    expect(r.ok).toBe(true)
    const day = await dayOn(5)
    expect(day.name).toBe('Arme')
    expect(day.exercises.length).toBeGreaterThan(2)
    expect((await plan()).plan.answers).toMatchObject({ weekdays: [0, 1, 3, 4, 5], dayMinutes: [60, 60, 60, 60, 45] })
    await r.undo!()
    expect(await weekdays()).toEqual([0, 1, 3, 4])
  })

  it('does not add a workout on a taken day or in the past', async () => {
    expect((await runAction({ type: 'add_workout', date: MON }, TODAY)).ok).toBe(false)
    expect((await runAction({ type: 'add_workout', date: '2026-12-16' }, TODAY)).ok).toBe(false)
  })

  it('removes a workout from the plan and brings it back', async () => {
    const r = await runAction({ type: 'remove_workout', date: '2026-12-24', always: true }, TODAY)
    expect(r.ok).toBe(true)
    expect(await weekdays()).toEqual([0, 1, 4])
    await r.undo!()
    expect(await weekdays()).toEqual([0, 1, 3, 4])
    expect((await dayOn(3)).exercises.length).toBeGreaterThan(0)
  })

  it('rebuilds the plan around new days', async () => {
    const before = (await plan()).plan.id
    const r = await runAction({ type: 'plan_week', days: [{ date: MON }, { date: '2026-12-23' }, { date: '2026-12-25', minutes: 45 }] }, TODAY)
    expect(r.ok).toBe(true)
    // Next week's plan waits for its Monday; from then on it is the plan.
    const next = (await activePlan(MON))!
    expect(next.days.map((d) => d.weekday)).toEqual([0, 2, 4])
    expect(next.days.every((d) => d.name.startsWith('Ganzkörper'))).toBe(true)
    expect((await plan()).plan.id).toBe(before)
    await r.undo!()
    expect((await activePlan(MON))!.plan.id).toBe(before)
  })

  it('does not rebuild a week that already has workouts done or days in the past', async () => {
    expect((await runAction({ type: 'plan_week', days: [{ date: '2026-12-18' }, { date: '2026-12-20' }] }, TODAY)).ok).toBe(false)
    expect((await runAction({ type: 'plan_week', days: [{ date: MON }, { date: '2026-12-29' }] }, TODAY)).ok).toBe(false)
  })
})

describe('a plan by hand', () => {
  it('is not rebuilt, but its workouts can still be moved', async () => {
    await createDraft([0, 3])
    for (const d of (await draftPlan())!.days) await addPlanExercise(d.id, (await db.exercises.toCollection().first())!)
    await adoptDraft()
    const id = (await plan()).plan.id
    expect((await runAction({ type: 'plan_week', days: [{ date: MON }, { date: '2026-12-23' }] }, TODAY)).ok).toBe(false)
    expect((await plan()).plan.id).toBe(id)
    expect((await runAction({ type: 'move_workout', from: MON, to: '2026-12-22', always: true }, TODAY)).ok).toBe(true)
    expect(await weekdays()).toEqual([1, 3])
  })
})

describe('exercises', () => {
  it('swaps an exercise for a named one or a fitting alternative', async () => {
    const mon = await dayOn(0)
    const first = await nameOf(mon.exercises[0].exerciseId)
    const r = await runAction({ type: 'swap_exercise', date: MON, exercise: first }, TODAY)
    expect(r.ok).toBe(true)
    const swapped = (await dayOn(0)).exercises[0].exerciseId
    expect(swapped).not.toBe(mon.exercises[0].exerciseId)
    await r.undo!()
    expect((await dayOn(0)).exercises[0].exerciseId).toBe(mon.exercises[0].exerciseId)
    const named = await runAction({ type: 'swap_exercise', date: MON, exercise: first, to: 'Arnold Press' }, TODAY)
    expect(named.label).toContain('Arnold Press')
  })

  it('adds and removes exercises', async () => {
    const n = (await dayOn(0)).exercises.length
    const add = await runAction({ type: 'add_exercise', date: MON, exercise: 'Ab-Roller', sets: 2 }, TODAY)
    expect(add.ok).toBe(true)
    expect((await dayOn(0)).exercises.at(-1)).toMatchObject({ exerciseId: 'fedb:Ab_Roller', sets: 2 })
    const remove = await runAction({ type: 'remove_exercise', date: MON, exercise: 'ab roller' }, TODAY)
    expect(remove.ok).toBe(true)
    expect((await dayOn(0)).exercises.length).toBe(n)
    await remove.undo!()
    expect((await dayOn(0)).exercises.length).toBe(n + 1)
    expect((await runAction({ type: 'remove_exercise', date: MON, exercise: 'Hula Hoop' }, TODAY)).ok).toBe(false)
  })
})

describe('context', () => {
  it('logs weight and restores the earlier value on undo', async () => {
    const r = await runAction({ type: 'log_weight', kg: 81.25 }, TODAY)
    expect(r.label).toBe('Gewicht 81,3 kg')
    await r.undo!()
    expect(await db.metrics.count()).toBe(0)
  })

  it('gives the model both weeks of workouts and the coming exercises', async () => {
    const c = await assistantContext(TODAY, new Date('2026-12-19T14:05:00'))
    expect(c.now).toBe('14:05')
    expect(c.workouts.map((w) => w.date)).toEqual(['2026-12-14', '2026-12-15', '2026-12-17', '2026-12-18', MON, '2026-12-22', '2026-12-24', '2026-12-25'])
    expect(c.workouts[0].exercises).toBeUndefined()
    expect(c.workouts[4].exercises?.length).toBeGreaterThan(2)
    expect(c.exerciseChoices).toContain('Arnold Press')
  })
})
