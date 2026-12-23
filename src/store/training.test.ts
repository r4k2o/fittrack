import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { logSet, startSession, swapSessionExercise } from './training'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

const ticked = async (id: string) => (await db.setLogs.where('sessionId').equals(id).toArray()).map((s) => s.exerciseId).sort()

describe('swapping an exercise in a running workout', () => {
  it('works for the first one, keeps its place and what was planned', async () => {
    const s = await startSession('A', ['squat', 'bench', 'row'])
    expect((await swapSessionExercise(s, 'squat', 'press')).dropped).toBe(0)
    const now = await db.sessions.get(s.id)
    expect(now?.exerciseIds).toEqual(['press', 'bench', 'row'])
    expect(now?.swaps).toEqual({ press: 'squat' })

    // a second swap still points at the planned one; back to it needs no note
    await swapSessionExercise(now!, 'press', 'lunge')
    const later = await db.sessions.get(s.id)
    expect(later?.swaps).toEqual({ lunge: 'squat' })
    await swapSessionExercise(later!, 'lunge', 'squat')
    expect((await db.sessions.get(s.id))?.swaps).toEqual({})
  })

  it('works after a set was ticked, and the undo brings the sets back', async () => {
    const s = await startSession('A', ['squat', 'bench'])
    await logSet(s, 'squat', 0, { weightKg: 80, reps: 8 })
    await logSet(s, 'bench', 0, { weightKg: 60, reps: 8 })
    const { dropped, undo } = await swapSessionExercise(s, 'squat', 'press')
    expect(dropped).toBe(1)
    expect(await ticked(s.id)).toEqual(['bench'])

    await logSet(s, 'press', 0, { weightKg: 100, reps: 10 })
    await undo()
    expect((await db.sessions.get(s.id))?.exerciseIds).toEqual(['squat', 'bench'])
    expect(await ticked(s.id)).toEqual(['bench', 'squat'])
  })

  it('leaves the workout alone when the exercise is not in it', async () => {
    const s = await startSession('A', ['squat'])
    expect((await swapSessionExercise(s, 'row', 'press')).dropped).toBe(0)
    expect((await db.sessions.get(s.id))?.exerciseIds).toEqual(['squat'])
  })
})
