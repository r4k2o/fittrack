import { beforeEach, describe, expect, it } from 'vitest'
import library from '../data/exercises.json'
import { db } from '../db'
import { generatePlan, type PlannerExercise } from '../lib/planner'
import { assistantContext, runAction } from './assistant'
import { activePlan, saveGeneratedPlan } from './plans'
import { getSetting } from './settings'

const EXERCISES = library.exercises.map((x) => ({ ...x, jointStress: x.joints })) as unknown as PlannerExercise[]
const answers = { daysPerWeek: 4, minutes: 60, experience: 'intermediate' as const, equipment: 'full' as const, injuries: [], goal: 'muscle' as const, priority: [] }

// Saturday 2026-12-19; the plan trains Mon, Tue, Thu, Fri (weekdays 0, 1, 3, 4).
const TODAY = '2026-12-19'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await saveGeneratedPlan(generatePlan(answers, EXERCISES))
})

describe('assistant actions', () => {
  it('sets a time, which becomes a calendar event, and undoes it', async () => {
    const r = await runAction({ type: 'set_workout_time', date: '2026-12-21', time: '18:30' }, TODAY)
    expect(r.ok).toBe(true)
    expect(r.ops).toEqual([expect.objectContaining({ id: 'balance-2026-12-21', action: 'upsert', start: '2026-12-21 18:30' })])
    expect((await getSetting('workoutTimes'))['2026-12-21']).toBe('18:30')
    expect(await r.undo!()).toEqual([{ id: 'balance-2026-12-21', action: 'delete' }])
    expect(await getSetting('workoutTimes')).toEqual({})
  })

  it('moves a workout to a free day of the same week with its time, and back on undo', async () => {
    await runAction({ type: 'set_workout_time', date: '2026-12-21', time: '18:00' }, TODAY)
    const r = await runAction({ type: 'move_workout', from: '2026-12-21', to: '2026-12-23' }, TODAY)
    expect(r.ok).toBe(true)
    expect((await activePlan(TODAY))!.days.map((d) => d.weekday).sort()).toEqual([1, 2, 3, 4])
    expect(await getSetting('workoutTimes')).toEqual({ '2026-12-23': '18:00' })
    expect(r.ops.map((o) => `${o.action} ${o.id}`)).toEqual(['delete balance-2026-12-21', 'upsert balance-2026-12-23'])
    await r.undo!()
    expect((await activePlan(TODAY))!.days.map((d) => d.weekday).sort()).toEqual([0, 1, 3, 4])
    expect(await getSetting('workoutTimes')).toEqual({ '2026-12-21': '18:00' })
  })

  it('refuses days without a workout, taken days, other weeks and the past', async () => {
    expect((await runAction({ type: 'move_workout', from: '2026-12-23', to: '2026-12-24' }, TODAY)).ok).toBe(false)
    expect((await runAction({ type: 'move_workout', from: '2026-12-21', to: '2026-12-22' }, TODAY)).ok).toBe(false)
    expect((await runAction({ type: 'move_workout', from: '2026-12-21', to: '2026-12-28' }, TODAY)).ok).toBe(false)
    expect((await runAction({ type: 'move_workout', from: '2026-12-14', to: '2026-12-16' }, TODAY)).ok).toBe(false)
    expect((await runAction({ type: 'set_workout_time', date: '2026-12-23', time: '18:00' }, TODAY)).ok).toBe(false)
  })

  it('logs weight and restores the earlier value on undo', async () => {
    const r = await runAction({ type: 'log_weight', kg: 81.25 }, TODAY)
    expect(r.label).toBe('Gewicht 81,3 kg')
    await r.undo!()
    expect(await db.metrics.count()).toBe(0)
  })

  it('gives the model both weeks of workouts with their times', async () => {
    await runAction({ type: 'set_workout_time', date: '2026-12-22', time: '07:00' }, TODAY)
    const c = await assistantContext(TODAY, new Date('2026-12-19T14:05:00'))
    expect(c.now).toBe('14:05')
    expect(c.workouts.map((w) => w.date)).toEqual(['2026-12-14', '2026-12-15', '2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22', '2026-12-24', '2026-12-25'])
    expect(c.workouts.find((w) => w.date === '2026-12-22')?.time).toBe('07:00')
  })
})
