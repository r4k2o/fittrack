import { beforeEach, describe, expect, it } from 'vitest'
import library from '../data/exercises.json'
import { db } from '../db'
import { generatePlan, type PlannerExercise } from '../lib/planner'
import { assistantContext, forgetDayTimes, runAction, upcomingCalendar } from './assistant'
import { activePlan, saveGeneratedPlan, type PlanBundle } from './plans'
import { getSetting, setSetting } from './settings'
import { seedExercises } from './seed'

const EXERCISES = library.exercises.map((x) => ({ ...x, jointStress: x.joints })) as unknown as PlannerExercise[]
const answers = { daysPerWeek: 4, minutes: 60, experience: 'intermediate' as const, equipment: 'full' as const, injuries: [], goal: 'muscle' as const, priority: [] }

// Saturday 2026-12-19; the plan trains Mon, Tue, Thu, Fri (weekdays 0, 1, 3, 4).
const TODAY = '2026-12-19'
const MON = '2026-12-21'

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

describe('workout times', () => {
  it('sets a time, which becomes a calendar event, and undoes it', async () => {
    const r = await runAction({ type: 'set_workout_time', date: MON, time: '18:30' }, TODAY)
    expect(r.ok).toBe(true)
    expect(r.ops).toEqual([expect.objectContaining({ id: 'balance-2026-12-21', action: 'upsert', start: '2026-12-21 18:30' })])
    expect((await getSetting('workoutTimes'))[MON]).toBe('18:30')
    expect(await r.undo!()).toEqual([{ id: 'balance-2026-12-21', action: 'delete' }])
    expect(await getSetting('workoutTimes')).toEqual({})
  })

  it('adds the buffer after the workout to the event', async () => {
    const r = await runAction({ type: 'set_workout_time', date: MON, time: '18:00' }, TODAY)
    expect(r.ops[0]).toMatchObject({ start: '2026-12-21 18:00', end: '2026-12-21 19:30' })
    await setSetting('calendarBufferMin', 0)
    expect((await runAction({ type: 'set_workout_time', date: MON, time: '18:00' }, TODAY)).ops[0]).toMatchObject({ end: '2026-12-21 19:00' })
  })

  it('drops the coming times of a day removed in the editor, and brings them back', async () => {
    await runAction({ type: 'set_workout_time', date: MON, time: '18:00' }, TODAY)
    await runAction({ type: 'set_workout_time', date: '2026-12-22', time: '07:00' }, TODAY)
    const f = await forgetDayTimes(0, TODAY)
    expect(f.ops).toEqual([{ id: 'balance-2026-12-21', action: 'delete' }])
    expect(await getSetting('workoutTimes')).toEqual({ '2026-12-22': '07:00' })
    expect((await f.restore())[0]).toMatchObject({ action: 'upsert', start: '2026-12-21 18:00' })
    expect((await getSetting('workoutTimes'))[MON]).toBe('18:00')
  })

  it('sends a time again even when it is already saved', async () => {
    await runAction({ type: 'set_workout_time', date: MON, time: '18:00' }, TODAY)
    const again = await runAction({ type: 'set_workout_time', date: MON, time: '18:00' }, TODAY)
    expect(again.ops).toEqual([expect.objectContaining({ action: 'upsert', start: '2026-12-21 18:00' })])
  })

  it('sends every coming workout with a time to the calendar once it is on', async () => {
    await runAction({ type: 'set_workout_time', date: MON, time: '18:00' }, TODAY)
    await runAction({ type: 'set_workout_time', date: '2026-12-24', time: '07:00' }, TODAY)
    expect((await runAction({ type: 'sync_calendar' }, TODAY)).ok).toBe(false)
    await setSetting('calendarShortcut', { name: 'Balance Kalender', on: true })
    const r = await runAction({ type: 'sync_calendar' }, TODAY)
    expect(r.ok).toBe(true)
    expect(r.ops.map((o) => o.start)).toEqual(['2026-12-21 18:00', '2026-12-24 07:00'])
    expect(await upcomingCalendar('2026-12-22')).toEqual([expect.objectContaining({ start: '2026-12-24 07:00' })])
  })
})

describe('moving workouts', () => {
  it('moves a workout to a free day with its time, and back on undo', async () => {
    await runAction({ type: 'set_workout_time', date: MON, time: '18:00' }, TODAY)
    const r = await runAction({ type: 'move_workout', from: MON, to: '2026-12-23' }, TODAY)
    expect(r.ok).toBe(true)
    expect(await weekdays()).toEqual([1, 2, 3, 4])
    expect(await getSetting('workoutTimes')).toEqual({ '2026-12-23': '18:00' })
    expect(r.ops.map((o) => `${o.action} ${o.id}`)).toEqual(['delete balance-2026-12-21', 'upsert balance-2026-12-23'])
    expect((await plan()).plan.answers).toMatchObject({ weekdays: [1, 2, 3, 4] })
    const back = await r.undo!()
    expect(back.map((o) => `${o.action} ${o.id}`)).toEqual(['upsert balance-2026-12-21', 'delete balance-2026-12-23'])
    expect(await weekdays()).toEqual([0, 1, 3, 4])
    expect(await getSetting('workoutTimes')).toEqual({ [MON]: '18:00' })
  })

  it('swaps two workouts when the target day is taken', async () => {
    const mon = (await dayOn(0)).name
    const tue = (await dayOn(1)).name
    await runAction({ type: 'set_workout_time', date: '2026-12-22', time: '07:00' }, TODAY)
    const r = await runAction({ type: 'move_workout', from: MON, to: '2026-12-22' }, TODAY)
    expect(r.ok).toBe(true)
    expect((await dayOn(1)).name).toBe(mon)
    expect((await dayOn(0)).name).toBe(tue)
    expect(await getSetting('workoutTimes')).toEqual({ [MON]: '07:00' })
    await r.undo!()
    expect((await dayOn(0)).name).toBe(mon)
  })

  it('refuses days without a workout, other weeks and the past', async () => {
    expect((await runAction({ type: 'move_workout', from: '2026-12-23', to: '2026-12-24' }, TODAY)).ok).toBe(false)
    expect((await runAction({ type: 'move_workout', from: MON, to: '2026-12-28' }, TODAY)).ok).toBe(false)
    expect((await runAction({ type: 'move_workout', from: '2026-12-14', to: '2026-12-16' }, TODAY)).ok).toBe(false)
    expect((await runAction({ type: 'set_workout_time', date: '2026-12-23', time: '18:00' }, TODAY)).ok).toBe(false)
  })
})

describe('building the plan', () => {
  it('adds a whole workout with a focus on a free day, with its time, and removes it on undo', async () => {
    const r = await runAction({ type: 'add_workout', date: '2026-12-26', focus: ['arms'], minutes: 45, time: '10:00' }, TODAY)
    expect(r.ok).toBe(true)
    const day = await dayOn(5)
    expect(day.name).toBe('Arme')
    expect(day.exercises.length).toBeGreaterThan(2)
    expect((await plan()).plan.answers).toMatchObject({ weekdays: [0, 1, 3, 4, 5], dayMinutes: [60, 60, 60, 60, 45] })
    expect(r.ops).toEqual([expect.objectContaining({ id: 'balance-2026-12-26', title: 'Training: Arme', start: '2026-12-26 10:00', end: '2026-12-26 11:15' })])
    await r.undo!()
    expect(await weekdays()).toEqual([0, 1, 3, 4])
    expect(await getSetting('workoutTimes')).toEqual({})
  })

  it('does not add a workout on a taken day or in the past', async () => {
    expect((await runAction({ type: 'add_workout', date: MON }, TODAY)).ok).toBe(false)
    expect((await runAction({ type: 'add_workout', date: '2026-12-16' }, TODAY)).ok).toBe(false)
  })

  it('removes a workout from the plan and brings it back', async () => {
    const r = await runAction({ type: 'remove_workout', date: '2026-12-24' }, TODAY)
    expect(r.ok).toBe(true)
    expect(await weekdays()).toEqual([0, 1, 4])
    await r.undo!()
    expect(await weekdays()).toEqual([0, 1, 3, 4])
    expect((await dayOn(3)).exercises.length).toBeGreaterThan(0)
  })

  it('rebuilds the plan around new days, keeping times of days that stay', async () => {
    await runAction({ type: 'set_workout_time', date: MON, time: '18:00' }, TODAY)
    await runAction({ type: 'set_workout_time', date: '2026-12-22', time: '07:00' }, TODAY)
    const before = (await plan()).plan.id
    const r = await runAction({ type: 'plan_week', days: [{ date: MON }, { date: '2026-12-23' }, { date: '2026-12-25', minutes: 45 }] }, TODAY)
    expect(r.ok).toBe(true)
    // Next week's plan waits for its Monday; from then on it is the plan.
    const next = (await activePlan(MON))!
    expect(next.days.map((d) => d.weekday)).toEqual([0, 2, 4])
    expect(next.days.every((d) => d.name.startsWith('Ganzkörper'))).toBe(true)
    expect((await plan()).plan.id).toBe(before)
    expect(await getSetting('workoutTimes')).toEqual({ [MON]: '18:00' })
    expect(r.ops.map((o) => `${o.action} ${o.id}`)).toEqual(['upsert balance-2026-12-21', 'delete balance-2026-12-22'])
    await r.undo!()
    expect((await activePlan(MON))!.plan.id).toBe(before)
    expect(await getSetting('workoutTimes')).toEqual({ [MON]: '18:00', '2026-12-22': '07:00' })
  })

  it('does not rebuild a week that already has workouts done or days in the past', async () => {
    expect((await runAction({ type: 'plan_week', days: [{ date: '2026-12-18' }, { date: '2026-12-20' }] }, TODAY)).ok).toBe(false)
    expect((await runAction({ type: 'plan_week', days: [{ date: MON }, { date: '2026-12-29' }] }, TODAY)).ok).toBe(false)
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

  it('gives the model both weeks of workouts with times and coming exercises', async () => {
    await runAction({ type: 'set_workout_time', date: '2026-12-22', time: '07:00' }, TODAY)
    const c = await assistantContext(TODAY, new Date('2026-12-19T14:05:00'))
    expect(c.now).toBe('14:05')
    expect(c.workouts.map((w) => w.date)).toEqual(['2026-12-14', '2026-12-15', '2026-12-17', '2026-12-18', MON, '2026-12-22', '2026-12-24', '2026-12-25'])
    expect(c.workouts.find((w) => w.date === '2026-12-22')?.time).toBe('07:00')
    expect(c.workouts[0].exercises).toBeUndefined()
    expect(c.workouts[4].exercises?.length).toBeGreaterThan(2)
    expect(c.calendarOn).toBe(false)
    expect(c.exerciseChoices).toContain('Arnold Press')
  })
})
