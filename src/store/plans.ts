// Training plans are ordinary data: a plan row, its days and one prescription row per
// exercise. The generator's output is saved as such rows, and the editor changes them
// directly, so an edited plan behaves exactly like a generated one.

import { db, newRow, type Exercise, type Plan, type PlanDay, type PlanExercise, type Session } from '../db'
import { addDays, localDay, weekStart } from '../lib/dates'
import { homeVersion } from '../lib/home'
import { prescriptionFor, SETS_PER_EXERCISE, type GeneratedPlan, type PlanAnswers, type PlannedDay } from '../lib/planner'
import { applyChange } from '../lib/shortweek'
import { countsAsCompound, sessionMinutes } from '../lib/volume'
import { getSetting, setSetting } from './settings'
import { startSession } from './training'

export interface PlanDayFull extends PlanDay {
  exercises: PlanExercise[]
}

export interface PlanBundle {
  plan: Plan
  days: PlanDayFull[]
}

const now = () => new Date().toISOString()

export async function loadPlan(planId: string): Promise<PlanBundle | null> {
  const plan = await db.plans.get(planId)
  if (!plan) return null
  const days = await db.planDays.where('planId').equals(planId).sortBy('order')
  const out: PlanDayFull[] = []
  for (const d of days) out.push({ ...d, exercises: await db.planExercises.where('planDayId').equals(d.id).sortBy('order') })
  return { plan, days: out }
}

/**
 * The plan in use on a day: a plan built ahead for a week that has begun, else the active
 * generated plan, with what was changed for that week alone. Or null. Only reads, so it works inside live queries; the flags
 * catch up in applyScheduledPlan.
 */
export async function activePlan(today = localDay()): Promise<PlanBundle | null> {
  const [bundle, changes] = await Promise.all([regularPlan(today), getSetting('weekChanges')])
  const change = changes[weekStart(today)]
  if (!bundle || change?.planId !== bundle.plan.id) return bundle
  const ids = [...new Set(bundle.days.flatMap((d) => d.exercises.map((x) => x.exerciseId)))]
  const library = new Map((await db.exercises.bulkGet(ids)).flatMap((e) => (e ? [[e.id, e] as const] : [])))
  const days = applyChange(bundle.days, change, library)
  // an empty week is meant when every session was left out, not when the plan has since changed
  return days.length || !change.days.length ? { ...bundle, days } : bundle
}

/** The plan itself, without what was cut for a single week. */
export async function regularPlan(today = localDay()): Promise<PlanBundle | null> {
  const scheduled = await getSetting('scheduledPlan')
  if (scheduled && scheduled.from <= today) {
    const bundle = await loadPlan(scheduled.planId)
    if (bundle) return bundle
  }
  const plan = await db.plans
    .where('active')
    .equals(1)
    .filter((p) => p.kind === 'generated')
    .first()
  return plan ? loadPlan(plan.id) : null
}

export function planAnswers(plan: Plan): PlanAnswers | null {
  const a = plan.answers as PlanAnswers | undefined
  return a && typeof a === 'object' && typeof a.daysPerWeek === 'number' ? a : null
}

/** The plan waiting for its week to begin, with the Monday it takes over. */
export async function upcomingPlan(today = localDay()): Promise<(PlanBundle & { from: string }) | null> {
  const scheduled = await getSetting('scheduledPlan')
  if (!scheduled || scheduled.from <= today) return null
  const bundle = await loadPlan(scheduled.planId)
  return bundle ? { ...bundle, from: scheduled.from } : null
}

/** Once its week has begun, a plan built ahead becomes the active plan for good. */
export async function applyScheduledPlan(today = localDay()): Promise<void> {
  const scheduled = await getSetting('scheduledPlan')
  if (!scheduled || scheduled.from > today) return
  await db.transaction('rw', db.plans, db.settings, async () => {
    if (await db.plans.get(scheduled.planId)) await activate(scheduled.planId)
    await setSetting('scheduledPlan', null)
  })
}

/**
 * Saves a generated plan; returns the new plan's id. It becomes the active one, unless
 * `inactive` is set (a plan built ahead for a later week).
 */
export async function saveGeneratedPlan(gen: GeneratedPlan, opts: { inactive?: boolean } = {}): Promise<string> {
  return db.transaction('rw', db.plans, db.planDays, db.planExercises, db.settings, async () => {
    const t = now()
    if (!opts.inactive) {
      const current = await db.plans
        .where('active')
        .equals(1)
        .filter((p) => p.kind === 'generated')
        .toArray()
      for (const p of current) await db.plans.update(p.id, { active: 0, updatedAt: t })
      // A plan chosen now replaces whatever was waiting for next week.
      await setSetting('scheduledPlan', null)
    }
    const plan = newRow<Plan>({
      name: gen.name,
      split: gen.split,
      daysPerWeek: gen.daysPerWeek,
      answers: gen.answers,
      generatorVersion: gen.generatorVersion,
      active: opts.inactive ? 0 : 1,
      kind: 'generated',
    })
    await db.plans.add(plan)
    for (const [order, d] of gen.days.entries()) {
      const day = newRow<PlanDay>({ planId: plan.id, name: d.name, order, weekday: d.weekday })
      await db.planDays.add(day)
      await db.planExercises.bulkAdd(
        d.exercises.map((x, i) =>
          newRow<PlanExercise>({
            planDayId: day.id,
            exerciseId: x.exerciseId,
            order: i,
            sets: x.sets,
            repMin: x.repMin,
            repMax: x.repMax,
            targetRir: x.targetRir,
            restSec: x.restSec,
            supersetWith: null,
          }),
        ),
      )
    }
    return plan.id
  })
}

export interface PlanSnapshot {
  plan: Plan
  days: PlanDay[]
  exercises: PlanExercise[]
}

async function snapshot(planId: string): Promise<PlanSnapshot | null> {
  const plan = await db.plans.get(planId)
  if (!plan) return null
  const days = await db.planDays.where('planId').equals(planId).toArray()
  const exercises = await db.planExercises.where('planDayId').anyOf(days.map((d) => d.id)).toArray()
  return { plan, days, exercises }
}

/** Deletes a plan with its days; returns what is needed to undo it. */
export async function deletePlan(planId: string): Promise<PlanSnapshot | null> {
  return db.transaction('rw', db.plans, db.planDays, db.planExercises, async () => {
    const snap = await snapshot(planId)
    if (!snap) return null
    await db.planExercises.bulkDelete(snap.exercises.map((e) => e.id))
    await db.planDays.bulkDelete(snap.days.map((d) => d.id))
    await db.plans.delete(planId)
    return snap
  })
}

export async function restorePlan(snap: PlanSnapshot): Promise<void> {
  await db.transaction('rw', db.plans, db.planDays, db.planExercises, async () => {
    await db.plans.put(snap.plan)
    await db.planDays.bulkPut(snap.days)
    await db.planExercises.bulkPut(snap.exercises)
  })
}

export async function renamePlan(planId: string, name: string): Promise<void> {
  await db.plans.update(planId, { name, updatedAt: now() })
}

// ---- days -------------------------------------------------------------------------------

export async function updatePlanDay(dayId: string, patch: Partial<Pick<PlanDay, 'name' | 'weekday'>>): Promise<void> {
  await db.planDays.update(dayId, { ...patch, updatedAt: now() })
}

/** Rewrites `order` as 0, 1, 2… in the given sequence, touching only rows that moved. */
function renumbered<T extends { order: number; updatedAt: string }>(rows: T[]): T[] {
  const t = now()
  return rows.flatMap((r, i) => (r.order === i ? [] : [{ ...r, order: i, updatedAt: t }]))
}

async function renumberDays(rows: PlanDay[]): Promise<void> {
  const moved = renumbered(rows)
  if (moved.length) await db.planDays.bulkPut(moved)
}

async function renumberExercises(rows: PlanExercise[]): Promise<void> {
  const moved = renumbered(rows)
  if (moved.length) await db.planExercises.bulkPut(moved)
}

export async function movePlanDay(planId: string, dayId: string, dir: -1 | 1): Promise<void> {
  await db.transaction('rw', db.planDays, async () => {
    const days = await db.planDays.where('planId').equals(planId).sortBy('order')
    const i = days.findIndex((d) => d.id === dayId)
    const j = i + dir
    if (i < 0 || j < 0 || j >= days.length) return
    ;[days[i], days[j]] = [days[j], days[i]]
    await renumberDays(days)
  })
}

export async function addPlanDay(planId: string, name: string, weekday: number | null): Promise<PlanDay> {
  return db.transaction('rw', db.planDays, db.plans, async () => {
    const count = await db.planDays.where('planId').equals(planId).count()
    const day = newRow<PlanDay>({ planId, name, order: count, weekday })
    await db.planDays.add(day)
    await db.plans.update(planId, { daysPerWeek: count + 1, updatedAt: now() })
    return day
  })
}

/** Adds a generated day (its exercises and sets) to an existing plan. */
export async function addGeneratedDay(planId: string, d: PlannedDay, name = d.name): Promise<PlanDay> {
  return db.transaction('rw', db.planDays, db.planExercises, db.plans, async () => {
    const day = await addPlanDay(planId, name, d.weekday)
    await db.planExercises.bulkAdd(
      d.exercises.map((x, i) =>
        newRow<PlanExercise>({
          planDayId: day.id,
          exerciseId: x.exerciseId,
          order: i,
          sets: x.sets,
          repMin: x.repMin,
          repMax: x.repMax,
          targetRir: x.targetRir,
          restSec: x.restSec,
          supersetWith: null,
        }),
      ),
    )
    return day
  })
}

export async function removePlanDay(dayId: string): Promise<{ day: PlanDay; exercises: PlanExercise[] } | null> {
  return db.transaction('rw', db.planDays, db.planExercises, db.plans, async () => {
    const day = await db.planDays.get(dayId)
    if (!day) return null
    const exercises = await db.planExercises.where('planDayId').equals(dayId).toArray()
    await db.planExercises.bulkDelete(exercises.map((e) => e.id))
    await db.planDays.delete(dayId)
    const rest = await db.planDays.where('planId').equals(day.planId).sortBy('order')
    await renumberDays(rest)
    await db.plans.update(day.planId, { daysPerWeek: rest.length, updatedAt: now() })
    return { day, exercises }
  })
}

export async function restorePlanDay(saved: { day: PlanDay; exercises: PlanExercise[] }): Promise<void> {
  await db.transaction('rw', db.planDays, db.planExercises, db.plans, async () => {
    await db.planDays.put(saved.day)
    await db.planExercises.bulkPut(saved.exercises)
    const days = (await db.planDays.where('planId').equals(saved.day.planId).sortBy('order')).filter((d) => d.id !== saved.day.id)
    days.splice(Math.min(saved.day.order, days.length), 0, saved.day)
    await renumberDays(days)
    await db.plans.update(saved.day.planId, { daysPerWeek: days.length, updatedAt: now() })
  })
}

// ---- exercises within a day ------------------------------------------------------------------

export type PrescriptionPatch = Partial<Pick<PlanExercise, 'sets' | 'repMin' | 'repMax' | 'targetRir' | 'restSec' | 'exerciseId'>>

export async function updatePlanExercise(id: string, patch: PrescriptionPatch): Promise<void> {
  await db.planExercises.update(id, { ...patch, updatedAt: now() })
}

/** Adds an exercise at the end of a day with the generator's prescription for its kind. */
export async function addPlanExercise(dayId: string, ex: Exercise): Promise<PlanExercise> {
  return db.transaction('rw', db.planExercises, async () => {
    const count = await db.planExercises.where('planDayId').equals(dayId).count()
    const row = newRow<PlanExercise>({
      planDayId: dayId,
      exerciseId: ex.id,
      order: count,
      sets: SETS_PER_EXERCISE,
      ...prescriptionFor(ex, ex.compound && ex.pattern !== 'isolation' ? 'compound' : 'accessory', false),
      supersetWith: null,
    })
    await db.planExercises.add(row)
    return row
  })
}

export async function removePlanExercise(id: string): Promise<PlanExercise[]> {
  return db.transaction('rw', db.planExercises, async () => {
    const row = await db.planExercises.get(id)
    if (!row) return []
    const changed: PlanExercise[] = [row]
    if (row.supersetWith) {
      const partner = await db.planExercises.get(row.supersetWith)
      if (partner) {
        changed.push(partner)
        await db.planExercises.update(partner.id, { supersetWith: null, updatedAt: now() })
      }
    }
    await db.planExercises.delete(id)
    const rest = await db.planExercises.where('planDayId').equals(row.planDayId).sortBy('order')
    await renumberExercises(rest)
    return changed
  })
}

/** Undo for removePlanExercise: the row returns to its place and its partner's link comes back. */
export async function restorePlanExercises(rows: PlanExercise[]): Promise<void> {
  if (!rows.length) return
  const [main, ...linked] = rows
  await db.transaction('rw', db.planExercises, async () => {
    for (const o of linked) await db.planExercises.update(o.id, { supersetWith: o.supersetWith ?? null, updatedAt: now() })
    await db.planExercises.put(main)
    const list = (await db.planExercises.where('planDayId').equals(main.planDayId).sortBy('order')).filter((r) => r.id !== main.id)
    list.splice(Math.min(main.order, list.length), 0, main)
    await renumberExercises(list)
  })
}

/** Puts a day's exercises in this order. */
export async function orderPlanExercises(dayId: string, ids: readonly string[]): Promise<void> {
  await db.transaction('rw', db.planExercises, async () => {
    const list = await db.planExercises.where('planDayId').equals(dayId).sortBy('order')
    const place = (r: PlanExercise) => (ids.includes(r.id) ? ids.indexOf(r.id) : ids.length)
    await renumberExercises(list.sort((x, y) => place(x) - place(y)))
  })
}

/** Pairs an exercise with the next one in its day as a superset, or splits an existing pair. */
export async function toggleSuperset(id: string): Promise<'paired' | 'split' | 'none'> {
  return db.transaction('rw', db.planExercises, async () => {
    const row = await db.planExercises.get(id)
    if (!row) return 'none'
    const t = now()
    if (row.supersetWith) {
      await db.planExercises.update(row.supersetWith, { supersetWith: null, updatedAt: t })
      await db.planExercises.update(id, { supersetWith: null, updatedAt: t })
      return 'split'
    }
    const list = await db.planExercises.where('planDayId').equals(row.planDayId).sortBy('order')
    const i = list.findIndex((r) => r.id === id)
    const next = list[i + 1]
    if (!next || next.supersetWith) return 'none'
    await db.planExercises.update(id, { supersetWith: next.id, updatedAt: t })
    await db.planExercises.update(next.id, { supersetWith: id, updatedAt: t })
    return 'paired'
  })
}

// ---- the week -------------------------------------------------------------------------------

export type DayStatus = 'done' | 'today' | 'next' | 'upcoming' | 'missed'

export interface WeekDay {
  day: PlanDayFull
  status: DayStatus
  /** The date this day falls on in the current week, when it has a weekday. */
  date: string | null
  session: Session | null
}

/**
 * This week's plan days with their status. A day is done when a finished workout this
 * week was started from it. "next" marks the one to do now: today's, or else the
 * earliest one not yet done.
 */
export function planWeek(bundle: PlanBundle, sessionsThisWeek: readonly Session[], today: string): WeekDay[] {
  const monday = weekStart(today)
  const doneBy = new Map<string, Session>()
  for (const s of sessionsThisWeek) if (s.planDayId && s.endedAt && !doneBy.has(s.planDayId)) doneBy.set(s.planDayId, s)
  const out: WeekDay[] = bundle.days.map((day) => {
    const date = day.weekday != null ? addDays(monday, day.weekday) : null
    const session = doneBy.get(day.id) ?? null
    let status: DayStatus = 'upcoming'
    if (session) status = 'done'
    else if (date === today) status = 'today'
    else if (date && date < today) status = 'missed'
    return { day, status, date, session }
  })
  if (!out.some((d) => d.status === 'today')) {
    const next = out.find((d) => d.status === 'upcoming') ?? out.find((d) => d.status === 'missed')
    if (next) next.status = 'next'
  }
  return out
}

/**
 * Starts a plan day. At home every exercise is swapped for a bodyweight or band one;
 * the session remembers which planned exercise each stands for, to keep its prescription.
 */
export async function startPlanDay(day: PlanDayFull, opts: { home?: boolean } = {}): Promise<Session> {
  if (!opts.home) return startSession(day.name, day.exercises.map((e) => e.exerciseId), day.id)
  const plan = await db.plans.get(day.planId)
  const answers = plan ? planAnswers(plan) : null
  const library = await db.exercises.toArray()
  const { rows } = homeVersion(day.exercises, library, answers ?? undefined)
  const swaps = Object.fromEntries(rows.filter((r) => r.exerciseId !== r.from).map((r) => [r.exerciseId, r.from]))
  return startSession(`${day.name} · Zuhause`, rows.map((r) => r.exerciseId), day.id, { swaps, home: true })
}

export interface PreviewRow {
  id: string
  exerciseId: string
  exercise?: Exercise
  name: string
  sets: number
  repMin: number
  repMax: number
  unit: Exercise['unit']
  /** The planned exercise's name when this one stands in for it at home. */
  replaces: string | null
}

export interface DayPreview {
  rows: PreviewRow[]
  /** Planned exercises with no home replacement. */
  dropped: string[]
  minutes: number
}

/** What a plan day will look like when started: at the gym or at home. */
export async function dayPreview(day: PlanDayFull, opts: { home?: boolean } = {}): Promise<DayPreview> {
  let rows: (PlanExercise & { from?: string })[] = day.exercises
  let dropped: string[] = []
  let library: Exercise[]
  if (opts.home) {
    library = await db.exercises.toArray()
    const plan = await db.plans.get(day.planId)
    const answers = plan ? planAnswers(plan) : null
    const v = homeVersion(day.exercises, library, answers ?? undefined)
    rows = v.rows
    dropped = v.dropped
  } else {
    library = (await db.exercises.bulkGet(day.exercises.map((e) => e.exerciseId))).filter((e): e is Exercise => !!e)
  }
  const byId = new Map(library.map((e) => [e.id, e]))
  const out: PreviewRow[] = rows.map((r) => {
    const ex = byId.get(r.exerciseId)
    return {
      id: r.id,
      exerciseId: r.exerciseId,
      exercise: ex,
      name: ex?.name ?? '',
      sets: r.sets,
      repMin: r.repMin,
      repMax: r.repMax,
      unit: ex?.unit ?? 'reps',
      replaces: r.from && r.from !== r.exerciseId ? (byId.get(r.from)?.name ?? null) : null,
    }
  })
  const minutes = sessionMinutes(
    out.map((r, i) => {
      const ex = byId.get(r.exerciseId)
      return { id: r.id, compound: ex ? countsAsCompound(ex) : true, sets: r.sets, pairWith: rows[i].supersetWith, restSec: rows[i].restSec }
    }),
  )
  return { rows: out, dropped, minutes }
}

/** Whether a day's workout is done at home. */
export async function homeOn(day = localDay()): Promise<boolean> {
  return (await getSetting('homeDays')).includes(day)
}

/** Gym or home for one day; days gone by are forgotten on the way. */
export async function setHomeFor(day: string, home: boolean, today = localDay()): Promise<void> {
  const others = (await getSetting('homeDays')).filter((d) => d !== day && d >= today)
  await setSetting('homeDays', home ? [...others, day].sort() : others)
}

// ---- one day, and the calendar --------------------------------------------------------------

const finishedBetween = (from: string, to: string) =>
  db.sessions
    .where('date')
    .between(from, to, true, true)
    .filter((s) => !!s.endedAt)
    .toArray()

/** A day the plan already covered; days before it was made do not count as missed. */
const coveredBy = (plan: Plan, date: string) => localDay(new Date(plan.createdAt)) <= date

export interface TrainingDay {
  plan: PlanBundle | null
  /** Finished workouts of that day, oldest first. */
  done: Session[]
  /** The planned workout still open: due on that day, or missed when the day has gone by. */
  due: PlanDayFull | null
  missed: boolean
  home: boolean
  preview: DayPreview | null
  /** The planned workout after that day. */
  next: PlanDayFull | null
  /** Only for today: an earlier workout of this week that was skipped. */
  catchUp: PlanDayFull | null
}

/** What is planned or was trained on any date, past or future. */
export async function trainingDay(date: string, today = localDay()): Promise<TrainingDay> {
  const monday = weekStart(date)
  const [plan, sessions, home] = await Promise.all([activePlan(date < today ? today : date), finishedBetween(monday, addDays(monday, 6)), homeOn(date)])
  const done = sessions.filter((s) => s.date === date).sort((a, b) => a.startedAt.localeCompare(b.startedAt))
  const past = date < today
  const thisWeek = monday === weekStart(today)
  const week = plan ? planWeek(plan, sessions, date) : []
  const covered = !!plan && (!past || (thisWeek && coveredBy(plan.plan, date)))
  // Plan days without a weekday have no rest days: today, the next one is always due.
  const flexible = week.length > 0 && week.every((w) => w.day.weekday == null)
  const due = covered ? (week.find((w) => w.status === 'today')?.day ?? (flexible && date === today ? (week.find((w) => w.status === 'next')?.day ?? null) : null)) : null
  const later = week.find((w) => w.date && w.date > date && w.status !== 'done')?.day
  // After a week's last workout the next one comes from the week after, which may have its own plan.
  const byWeekday = (b: PlanBundle | null) => (b?.days ?? []).filter((d) => d.weekday != null).sort((a, b) => (a.weekday ?? 0) - (b.weekday ?? 0))
  const next = later ?? byWeekday(await activePlan(addDays(monday, 7)))[0] ?? null
  const skipped = date === today && plan ? week.find((w) => w.date && w.date < today && w.status !== 'done' && coveredBy(plan.plan, w.date)) : undefined
  return { plan, done, due, missed: !!due && past, home, preview: due ? await dayPreview(due, { home }) : null, next, catchUp: skipped?.day ?? null }
}

export type CalendarMark = 'done' | 'planned' | 'missed'

/** The training days of a week for the calendar: trained, planned or missed. */
export async function trainingMarks(monday: string, today = localDay()): Promise<Map<string, CalendarMark>> {
  const sessions = await finishedBetween(monday, addDays(monday, 6))
  const marks = new Map<string, CalendarMark>()
  const thisWeek = weekStart(today)
  const plan = monday >= thisWeek ? await activePlan(monday === thisWeek ? today : monday) : null
  if (plan)
    for (const w of planWeek(plan, sessions, monday === thisWeek ? today : monday)) {
      if (!w.date || w.status === 'done') continue
      if (w.date >= today) marks.set(w.date, 'planned')
      else if (coveredBy(plan.plan, w.date)) marks.set(w.date, 'missed')
    }
  for (const s of sessions) marks.set(s.date, 'done')
  return marks
}

/** The marks of several weeks, for the month calendar; `from` is a Monday. */
export async function trainingMarksBetween(from: string, to: string, today = localDay()): Promise<Map<string, CalendarMark>> {
  const weeks: Promise<Map<string, CalendarMark>>[] = []
  for (let monday = from; monday <= to; monday = addDays(monday, 7)) weeks.push(trainingMarks(monday, today))
  return new Map((await Promise.all(weeks)).flatMap((m) => [...m]))
}

// ---- questionnaire --------------------------------------------------------------------------

/** The last plan's answers, or a start built from the profile and the nutrition goal. */
export async function defaultAnswers(): Promise<PlanAnswers> {
  const active = await regularPlan()
  const prev = active ? planAnswers(active.plan) : null
  if (prev) return { ...prev, weekdays: undefined, dayMinutes: undefined }
  const profile = await db.profile.get('me')
  const goal = await db.goals.where('active').equals(1).first()
  return {
    daysPerWeek: 3,
    minutes: 60,
    experience: profile?.experience ?? 'beginner',
    equipment: 'full',
    injuries: [],
    goal: goal?.type === 'cut' ? 'cut' : 'muscle',
    priority: [],
  }
}

/** The bundled library the generator chooses from (custom exercises carry no slot ranking). */
export function libraryExercises(): Promise<Exercise[]> {
  return db.exercises.where('custom').equals(0).toArray()
}

/** Saves the plan, makes it active and remembers the experience answer on the profile. */
export async function adoptPlan(gen: GeneratedPlan): Promise<string> {
  const id = await saveGeneratedPlan(gen)
  const profile = await db.profile.get('me')
  if (profile && profile.experience !== gen.answers.experience) await db.profile.update('me', { experience: gen.answers.experience, updatedAt: now() })
  return id
}

/** Makes a plan the one in use; call it inside a transaction on `plans`. */
export async function activate(planId: string): Promise<void> {
  const t = now()
  const active = await db.plans
    .where('active')
    .equals(1)
    .filter((p) => p.kind === 'generated')
    .toArray()
  for (const p of active) if (p.id !== planId) await db.plans.update(p.id, { active: 0, updatedAt: t })
  await db.plans.update(planId, { active: 1, updatedAt: t })
}

/** Makes an earlier plan the active one again (undo after adopting a new plan). */
export async function reactivatePlan(planId: string): Promise<void> {
  await db.transaction('rw', db.plans, async () => activate(planId))
}
