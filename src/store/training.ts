import Dexie from 'dexie'
import { db, newRow, type Exercise, type Plan, type PlanDay, type PlanExercise, type Session, type SetKind, type SetLog } from '../db'
import { localDay } from '../lib/dates'
import { homeReps } from '../lib/home'
import { nextTarget, type NextTarget, type PastWorkout } from '../lib/progression'
import { ASSISTED, bestE1rm, defaultRepRange, defaultRestSec, loadStep } from '../lib/training'

/** Enough workouts to see a stall and the last lighter restart. */
const HISTORY_WORKOUTS = 12

/** The latest workouts with an exercise, oldest first, work sets in order. */
export async function exerciseHistory(exerciseId: string, excludeSessionId?: string): Promise<(PastWorkout & { sessionId: string })[]> {
  const bySession = new Map<string, SetLog[]>()
  await db.setLogs
    .where('[exerciseId+date]')
    .between([exerciseId, Dexie.minKey], [exerciseId, Dexie.maxKey])
    .reverse()
    .filter((s) => s.kind === 'work' && s.reps > 0 && s.sessionId !== excludeSessionId)
    .until((s) => bySession.size >= HISTORY_WORKOUTS && !bySession.has(s.sessionId))
    .each((s) => {
      bySession.set(s.sessionId, [...(bySession.get(s.sessionId) ?? []), s])
    })
  return [...bySession.entries()]
    .map(([sessionId, sets]) => ({ sessionId, date: sets[0].date, at: sets.map((s) => s.createdAt).sort()[0], sets: sets.sort((a, b) => a.setIndex - b.setIndex) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at))
    .map(({ sessionId, date, sets }) => ({ sessionId, date, sets: sets.map((s) => ({ weightKg: s.weightKg, reps: s.reps })) }))
}

export interface Prescribed {
  sets: number
  repMin: number
  repMax: number
}

/** The targets for an exercise's next workout, read off everything logged so far. */
export async function nextTargetFor(ex: Exercise, prescription: Prescribed | undefined, opts: { excludeSessionId?: string; today?: string } = {}): Promise<NextTarget | null> {
  return nextTarget(await exerciseHistory(ex.id, opts.excludeSessionId), {
    range: prescription ? [prescription.repMin, prescription.repMax] : defaultRepRange(ex),
    step: loadStep(ex),
    sets: prescription?.sets,
    unit: ex.unit,
    today: opts.today ?? localDay(),
    bodyweight: ex.equipment === 'bodyweight' || ex.equipment === 'band',
    assisted: ASSISTED.has(ex.id),
  })
}

/**
 * The plan's prescription for every exercise of a workout: its own row, or the row of the
 * exercise it stands in for (a swap, or the home version with its higher reps).
 */
export function sessionPrescriptions(session: Pick<Session, 'exerciseIds' | 'swaps' | 'home'>, rows: readonly PlanExercise[], exercises: ReadonlyMap<string, Exercise>): Map<string, PlanExercise> {
  const planned = new Map(rows.map((p) => [p.exerciseId, p]))
  const out = new Map<string, PlanExercise>()
  for (const id of session.exerciseIds) {
    const from = session.swaps?.[id]
    const p = planned.get(id) ?? (from ? planned.get(from) : undefined)
    const ex = exercises.get(id)
    if (p) out.set(id, session.home && ex && p.exerciseId !== id ? { ...p, ...homeReps(p, ex) } : p)
  }
  return out
}

/** Best estimated 1RM per exercise over all sessions other than `excludeSessionId`. */
export async function previousBests(exerciseIds: readonly string[], excludeSessionId: string): Promise<Map<string, number | null>> {
  const out = new Map<string, number | null>()
  for (const id of exerciseIds) {
    const sets = await db.setLogs
      .where('[exerciseId+date]')
      .between([id, Dexie.minKey], [id, Dexie.maxKey])
      .filter((s) => s.sessionId !== excludeSessionId)
      .toArray()
    out.set(id, bestE1rm(sets))
  }
  return out
}

export async function activeSession(): Promise<Session | undefined> {
  const open = await db.sessions.filter((s) => !s.endedAt).toArray()
  return open.sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0]
}

export async function startSession(
  name: string,
  exerciseIds: string[] = [],
  planDayId: string | null = null,
  extra: Pick<Session, 'swaps' | 'home'> = {},
): Promise<Session> {
  const now = new Date()
  const session = newRow<Session>({
    date: localDay(now),
    startedAt: now.toISOString(),
    endedAt: null,
    planDayId,
    name,
    exerciseIds,
    ...(extra.swaps && Object.keys(extra.swaps).length ? { swaps: extra.swaps } : {}),
    ...(extra.home ? { home: true } : {}),
  })
  await db.sessions.add(session)
  return session
}

export async function setSessionExercises(sessionId: string, exerciseIds: string[]): Promise<void> {
  await db.sessions.update(sessionId, { exerciseIds, updatedAt: new Date().toISOString() })
}

/**
 * Swaps one exercise in a running workout; the new one keeps the planned prescription.
 * Sets already ticked belong to the old exercise and go with it. Returns the undo.
 */
export async function swapSessionExercise(session: Session, oldId: string, newId: string): Promise<{ dropped: number; undo: () => Promise<void> }> {
  const index = session.exerciseIds.indexOf(oldId)
  if (index < 0) return { dropped: 0, undo: async () => undefined }
  const exerciseIds = [...session.exerciseIds]
  exerciseIds[index] = newId
  const swaps = { ...(session.swaps ?? {}) }
  const planned = swaps[oldId] ?? oldId
  delete swaps[oldId]
  if (planned !== newId) swaps[newId] = planned
  const sets = await db.setLogs.where('sessionId').equals(session.id).filter((s) => s.exerciseId === oldId).toArray()
  await db.transaction('rw', db.sessions, db.setLogs, async () => {
    await db.setLogs.bulkDelete(sets.map((s) => s.id))
    await db.sessions.update(session.id, { exerciseIds, swaps, updatedAt: new Date().toISOString() })
  })
  const undo = () =>
    db.transaction('rw', db.sessions, db.setLogs, async () => {
      await db.setLogs.where('sessionId').equals(session.id).filter((s) => s.exerciseId === newId).delete()
      await db.setLogs.bulkPut(sets)
      await db.sessions.update(session.id, { exerciseIds: session.exerciseIds, swaps: session.swaps, updatedAt: new Date().toISOString() })
    })
  return { dropped: sets.length, undo }
}

export async function renameSession(sessionId: string, name: string): Promise<void> {
  await db.sessions.update(sessionId, { name, updatedAt: new Date().toISOString() })
}

export async function finishSession(sessionId: string): Promise<void> {
  await db.sessions.update(sessionId, { endedAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
}

/** Removes a workout and its sets (used when a workout is discarded). */
export async function deleteSession(sessionId: string): Promise<void> {
  await db.transaction('rw', db.sessions, db.setLogs, async () => {
    await db.setLogs.where('sessionId').equals(sessionId).delete()
    await db.sessions.delete(sessionId)
  })
}

export interface SetInput {
  weightKg: number
  reps: number
  kind?: SetKind
  rir?: number | null
}

export async function logSet(session: Session, exerciseId: string, setIndex: number, input: SetInput): Promise<SetLog> {
  const row = newRow<SetLog>({
    sessionId: session.id,
    exerciseId,
    date: session.date,
    kind: input.kind ?? 'work',
    weightKg: input.weightKg,
    reps: input.reps,
    rir: input.rir ?? null,
    setIndex,
  })
  await db.setLogs.add(row)
  return row
}

export async function updateSet(set: SetLog, input: SetInput): Promise<void> {
  await db.setLogs.put({ ...set, weightKg: input.weightKg, reps: input.reps, kind: input.kind ?? set.kind, rir: input.rir ?? set.rir ?? null, updatedAt: new Date().toISOString() })
}

export async function deleteSet(id: string): Promise<void> {
  await db.setLogs.delete(id)
}

export async function sessionSets(sessionId: string): Promise<SetLog[]> {
  const rows = await db.setLogs.where('sessionId').equals(sessionId).toArray()
  return rows.sort((a, b) => a.setIndex - b.setIndex)
}

// Routines: workouts saved by hand live in one plan of kind 'routines'.

async function routinesPlan(): Promise<Plan> {
  const existing = await db.plans.filter((p) => p.kind === 'routines').first()
  if (existing) return existing
  const plan = newRow<Plan>({ name: 'My routines', split: 'custom', daysPerWeek: 0, generatorVersion: null, active: 0, kind: 'routines' })
  await db.plans.add(plan)
  return plan
}

export interface Routine {
  day: PlanDay
  exercises: PlanExercise[]
}

export async function listRoutines(): Promise<Routine[]> {
  const plan = await db.plans.filter((p) => p.kind === 'routines').first()
  if (!plan) return []
  const days = await db.planDays.where('planId').equals(plan.id).sortBy('order')
  const out: Routine[] = []
  for (const day of days) {
    const exercises = await db.planExercises.where('planDayId').equals(day.id).sortBy('order')
    out.push({ day, exercises })
  }
  return out
}

/** Saves a finished workout as a routine: same exercises, same number of work sets. */
export async function saveRoutineFromSession(sessionId: string, name: string, restCompoundSec = 180, restIsolationSec = 120): Promise<PlanDay> {
  return db.transaction('rw', [db.plans, db.planDays, db.planExercises, db.sessions, db.setLogs, db.exercises], async () => {
    const session = await db.sessions.get(sessionId)
    if (!session) throw new Error('Training nicht gefunden')
    const plan = await routinesPlan()
    const count = await db.planDays.where('planId').equals(plan.id).count()
    const day = newRow<PlanDay>({ planId: plan.id, name, order: count, weekday: null })
    await db.planDays.add(day)
    const sets = await db.setLogs.where('sessionId').equals(sessionId).toArray()
    const rows: PlanExercise[] = []
    for (const [order, exerciseId] of session.exerciseIds.entries()) {
      const ex = await db.exercises.get(exerciseId)
      if (!ex) continue
      const work = sets.filter((s) => s.exerciseId === exerciseId && s.kind === 'work').length
      const [repMin, repMax] = defaultRepRange(ex)
      rows.push(
        newRow<PlanExercise>({
          planDayId: day.id,
          exerciseId,
          order,
          sets: Math.max(1, work || 3),
          repMin,
          repMax,
          targetRir: 2,
          restSec: defaultRestSec(ex, restCompoundSec, restIsolationSec),
          supersetWith: null,
        }),
      )
    }
    await db.planExercises.bulkAdd(rows)
    await db.sessions.update(sessionId, { planDayId: day.id })
    return day
  })
}

export async function deleteRoutine(dayId: string): Promise<void> {
  await db.transaction('rw', db.planDays, db.planExercises, async () => {
    await db.planExercises.where('planDayId').equals(dayId).delete()
    await db.planDays.delete(dayId)
  })
}

export async function recentSessions(limit = 20): Promise<Session[]> {
  const rows = await db.sessions.orderBy('date').reverse().limit(limit * 2).toArray()
  return rows
    .filter((s) => s.endedAt)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, limit)
}

export async function createCustomExercise(fields: Omit<Exercise, 'id' | 'createdAt' | 'updatedAt' | 'custom'>): Promise<Exercise> {
  const ex = newRow<Exercise>({ ...fields, custom: 1 })
  await db.exercises.add(ex)
  return ex
}
