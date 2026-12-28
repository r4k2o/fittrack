import { beforeEach, describe, expect, it } from 'vitest'
import library from '../data/exercises.json'
import { db, newRow, type Session } from '../db'
import { generatePlan, type PlannerExercise } from '../lib/planner'
import {
  activePlan,
  deletePlan,
  loadPlan,
  orderPlanExercises,
  planWeek,
  removePlanExercise,
  restorePlan,
  restorePlanExercises,
  saveGeneratedPlan,
  toggleSuperset,
  trainingMarksBetween,
} from './plans'

const EXERCISES = library.exercises.map((x) => ({ ...x, jointStress: x.joints })) as unknown as PlannerExercise[]

beforeEach(async () => {
  await db.delete()
  await db.open()
})

const answers = { daysPerWeek: 4, minutes: 60, experience: 'intermediate' as const, equipment: 'full' as const, injuries: [], goal: 'muscle' as const, priority: [] }

describe('plans store', () => {
  it('saves a generated plan as rows without supersets and makes it the only active plan', async () => {
    const gen = generatePlan(answers, EXERCISES)
    const first = await saveGeneratedPlan(gen)
    const second = await saveGeneratedPlan(generatePlan({ ...answers, minutes: 30 }, EXERCISES))
    expect((await db.plans.get(first))?.active).toBe(0)
    const bundle = await activePlan()
    expect(bundle?.plan.id).toBe(second)
    expect(bundle?.days.map((d) => d.weekday)).toEqual([0, 1, 3, 4])
    const rows = bundle!.days.flatMap((d) => d.exercises)
    expect(rows.every((r) => !r.supersetWith)).toBe(true)
    expect(bundle!.days[0].exercises.map((r) => r.order)).toEqual(bundle!.days[0].exercises.map((_, i) => i))
  })

  it('removes an exercise with its superset link and restores both on undo', async () => {
    const id = await saveGeneratedPlan(generatePlan({ ...answers, minutes: 30 }, EXERCISES))
    expect(await toggleSuperset((await loadPlan(id))!.days[0].exercises[0].id)).toBe('paired')
    const before = (await loadPlan(id))!
    const row = before.days.flatMap((d) => d.exercises).find((r) => r.supersetWith)!
    const saved = await removePlanExercise(row.id)
    const mid = (await loadPlan(id))!
    expect(mid.days.flatMap((d) => d.exercises).some((r) => r.supersetWith === row.id)).toBe(false)
    await restorePlanExercises(saved)
    const after = (await loadPlan(id))!
    const day = after.days.find((d) => d.id === row.planDayId)!
    expect(day.exercises.map((r) => r.id)).toEqual(before.days.find((d) => d.id === row.planDayId)!.exercises.map((r) => r.id))
    expect(day.exercises.find((r) => r.id === row.supersetWith)?.supersetWith).toBe(row.id)
  })

  it('pairs with the next exercise and splits again', async () => {
    const id = await saveGeneratedPlan(generatePlan(answers, EXERCISES))
    const day = (await loadPlan(id))!.days[0]
    const unpaired = day.exercises.findIndex((r, i) => !r.supersetWith && day.exercises[i + 1] && !day.exercises[i + 1].supersetWith)
    expect(unpaired).toBeGreaterThanOrEqual(0)
    const a = day.exercises[unpaired]
    const b = day.exercises[unpaired + 1]
    expect(await toggleSuperset(a.id)).toBe('paired')
    expect((await db.planExercises.get(b.id))?.supersetWith).toBe(a.id)
    expect(await toggleSuperset(b.id)).toBe('split')
    expect((await db.planExercises.get(a.id))?.supersetWith).toBeNull()
  })

  it('deletes a plan and brings it back on undo', async () => {
    const id = await saveGeneratedPlan(generatePlan(answers, EXERCISES))
    const count = await db.planExercises.count()
    const snap = await deletePlan(id)
    expect(await db.planExercises.count()).toBe(0)
    await restorePlan(snap!)
    expect(await db.planExercises.count()).toBe(count)
    expect((await activePlan())?.plan.id).toBe(id)
  })

  it('marks done, today, missed and the next session of the week', async () => {
    const id = await saveGeneratedPlan(generatePlan(answers, EXERCISES))
    const bundle = (await loadPlan(id))!
    // Week of Monday 2026-11-23; today is Thursday the 26th. Monday was trained, Tuesday skipped.
    const done = newRow<Session>({ date: '2026-11-23', startedAt: '2026-11-23T17:00:00Z', endedAt: '2026-11-23T18:00:00Z', planDayId: bundle.days[0].id, name: 'Upper A', exerciseIds: [] })
    const week = planWeek(bundle, [done], '2026-11-26')
    expect(week.map((w) => w.status)).toEqual(['done', 'missed', 'today', 'upcoming'])
    const friday = planWeek(bundle, [done], '2026-11-28')
    expect(friday.map((w) => w.status)).toEqual(['done', 'next', 'missed', 'missed'])
  })

  it('puts the exercises of a day in the order they were dragged into', async () => {
    const id = await saveGeneratedPlan(generatePlan(answers, EXERCISES))
    const day = (await loadPlan(id))!.days[0]
    const ids = day.exercises.map((r) => r.id)
    const wanted = [ids.at(-1)!, ...ids.slice(0, -1)]
    await orderPlanExercises(day.id, wanted)
    const after = (await loadPlan(id))!
    expect(after.days[0].exercises.map((r) => r.id)).toEqual(wanted)
    expect(after.days[0].exercises.map((r) => r.order)).toEqual(wanted.map((_, i) => i))
    expect(after.days[1]).toEqual((await loadPlan(id))!.days[1])
  })

  it('marks trained and planned days for a whole month', async () => {
    await saveGeneratedPlan(generatePlan(answers, EXERCISES))
    await db.sessions.add(newRow<Session>({ date: '2026-11-03', startedAt: '2026-11-03T17:00:00Z', endedAt: '2026-11-03T18:00:00Z', name: 'Upper A', exerciseIds: [] }))
    const marks = await trainingMarksBetween('2026-10-26', '2026-12-06', '2026-11-25')
    expect(marks.get('2026-11-03')).toBe('done')
    // the next week trains on Monday, Tuesday, Thursday and Friday
    expect(['2026-11-30', '2026-12-01', '2026-12-03', '2026-12-04'].map((d) => marks.get(d))).toEqual(['planned', 'planned', 'planned', 'planned'])
    expect(marks.get('2026-12-02')).toBeUndefined()
    expect([...marks].filter(([d, m]) => d < '2026-11-25' && m === 'planned')).toEqual([])
  })
})
