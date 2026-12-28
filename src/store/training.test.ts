import { beforeEach, describe, expect, it } from 'vitest'
import { db, type Exercise } from '../db'
import { exerciseHistory, getSetup, logSet, nextTargetFor, removeSet, replaceSets, saveSetup, startSession, swapSessionExercise, switchSetKind } from './training'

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

/** The sets of an exercise as "W1 40×8" and "1 60×8", in order. */
const sets = async (id: string, exId = 'bench') =>
  (await db.setLogs.where('sessionId').equals(id).toArray())
    .filter((s) => s.exerciseId === exId)
    .sort((a, b) => a.kind.localeCompare(b.kind) || a.setIndex - b.setIndex)
    .map((s) => `${s.kind === 'warmup' ? 'W' : ''}${s.setIndex + 1} ${s.weightKg}×${s.reps}`)

describe('warm-up sets', () => {
  it('are numbered on their own and move along when a set changes its kind', async () => {
    const s = await startSession('A', ['bench', 'row'])
    await logSet(s, 'bench', 0, { weightKg: 40, reps: 8, kind: 'warmup' })
    await logSet(s, 'bench', 0, { weightKg: 60, reps: 8 })
    await logSet(s, 'bench', 1, { weightKg: 60, reps: 7 })
    await logSet(s, 'row', 0, { weightKg: 50, reps: 9 })

    // the first hard set was meant as a second warm-up set
    await switchSetKind(s.id, 'bench', 'work', 0, 1)
    expect(await sets(s.id)).toEqual(['W1 40×8', 'W2 60×8', '1 60×7'])
    // and back: it is the first hard one again
    await switchSetKind(s.id, 'bench', 'warmup', 1, 2)
    expect(await sets(s.id)).toEqual(['W1 40×8', '1 60×8', '2 60×7'])
    expect(await sets(s.id, 'row')).toEqual(['1 50×9'])
  })

  it('close the gap of a removed set', async () => {
    const s = await startSession('A', ['bench'])
    await logSet(s, 'bench', 0, { weightKg: 60, reps: 8 })
    await logSet(s, 'bench', 2, { weightKg: 60, reps: 6 })
    await logSet(s, 'bench', 1, { weightKg: 45, reps: 4, kind: 'warmup' })
    // a set that was not ticked yet
    await removeSet(s.id, 'bench', 'work', 1)
    expect(await sets(s.id)).toEqual(['W2 45×4', '1 60×8', '2 60×6'])
    // a ticked one goes too, and the undo puts it back in its place
    const undo = await removeSet(s.id, 'bench', 'work', 0)
    expect(await sets(s.id)).toEqual(['W2 45×4', '1 60×6'])
    await undo()
    expect(await sets(s.id)).toEqual(['W2 45×4', '1 60×8', '2 60×6'])
  })

  it('are kept per exercise until the suggestion is wanted back', async () => {
    const mine = { warmups: [{ kg: 40, of: 60, reps: 8 }] }
    await saveSetup('bench', mine)
    await saveSetup('row', { warmups: [] })
    expect(await getSetup('bench')).toEqual(mine)
    await saveSetup('bench', null)
    expect(await getSetup('bench')).toBeNull()
    expect(await getSetup('row')).toEqual({ warmups: [] })
  })

  it('leave the target alone, and a changed number of hard sets carries over', async () => {
    const bench: Exercise = { id: 'bench', name: 'Bankdrücken', primary: ['chest'], secondary: [], equipment: 'barbell', pattern: 'hpush', compound: true, custom: false } as unknown as Exercise
    const s = await startSession('A', ['bench'])
    await logSet(s, 'bench', 0, { weightKg: 40, reps: 8, kind: 'warmup' })
    await logSet(s, 'bench', 0, { weightKg: 60, reps: 8 })
    await logSet(s, 'bench', 1, { weightKg: 60, reps: 8 })
    const plan = { sets: 3, repMin: 6, repMax: 10 }
    const later = { today: s.date }
    const before = await nextTargetFor(bench, plan, later)
    expect(before?.sets).toHaveLength(3)
    expect(before?.sets[0].weightKg).toBe(60)

    await saveSetup('bench', { warmups: [], sets: 2, planned: 3 })
    expect((await nextTargetFor(bench, plan, later))?.sets).toHaveLength(2)
    // a new plan counts again
    expect((await nextTargetFor(bench, { ...plan, sets: 4 }, later))?.sets).toHaveLength(4)
  })
})

describe('correcting a finished workout', () => {
  it('writes the new sets in order, keeps what they were, and can be undone', async () => {
    const s = await startSession('A', ['bench'])
    await logSet(s, 'bench', 0, { weightKg: 750, reps: 8 })
    await logSet(s, 'bench', 1, { weightKg: 75, reps: 7 })
    const [first, second] = (await db.setLogs.toArray()).sort((a, b) => a.setIndex - b.setIndex)

    const undo = await replaceSets(s, 'bench', [
      { kind: 'warmup', weightKg: 40, reps: 8 },
      { id: first.id, kind: 'work', weightKg: 75, reps: 8 },
      { id: second.id, kind: 'work', weightKg: 75, reps: 7 },
    ])
    expect(await sets(s.id)).toEqual(['W1 40×8', '1 75×8', '2 75×7'])
    expect((await db.setLogs.get(first.id))?.createdAt).toBe(first.createdAt)
    expect((await exerciseHistory('bench'))[0].sets.map((x) => x.weightKg)).toEqual([75, 75])

    await undo()
    expect(await sets(s.id)).toEqual(['1 750×8', '2 75×7'])
  })

  it('removes sets and leaves other exercises alone', async () => {
    const s = await startSession('A', ['bench', 'row'])
    await logSet(s, 'bench', 0, { weightKg: 60, reps: 8 })
    await logSet(s, 'row', 0, { weightKg: 50, reps: 9 })
    await replaceSets(s, 'bench', [])
    expect(await ticked(s.id)).toEqual(['row'])
  })
})
