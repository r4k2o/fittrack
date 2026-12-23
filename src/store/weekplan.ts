// Weekly planning and the weekly review's entries. The plan simply carries on; in a week
// with less time it is cut to fewer or shorter sessions, for that week only. A plan the assistant
// builds for new days is an ordinary generated plan: for the week under way it takes over at
// once, for a later week it waits (inactive) until that Monday.

import { db, type Plan } from '../db'
import { addDays, localDay, weekStart } from '../lib/dates'
import { generatePlan, type GeneratedPlan } from '../lib/planner'
import { applyChange, dayMinutes, pickSessions, type WeekChange } from '../lib/shortweek'
import { answersForWeek, cleanSlots, weekdayOf, type WeekSlot } from '../lib/weekplan'
import { activePlan, defaultAnswers, libraryExercises, loadPlan, planAnswers, reactivatePlan, regularPlan, saveGeneratedPlan, type PlanBundle } from './plans'
import { exerciseMap } from './progress'
import { getSetting, setSetting, type WeekCheckin } from './settings'

/** The plan that will be in force during `week`. */
export const planForWeek = (week: string, today = localDay()): Promise<PlanBundle | null> => activePlan(week > today ? week : today)

// ---- one week with less time -----------------------------------------------------------------

/** The days with time and the longest a session may take (null: as long as planned). */
export interface WeekChoice {
  weekdays: number[]
  minutes: number | null
}

export interface WeekRow {
  id: string
  name: string
  weekday: number | null
  exercises: number
  minutes: number
  done: boolean
}

/** The plan for a week, split into the sessions already trained in it and those still open. */
async function regularWeek(week: string, today: string) {
  const bundle = await regularPlan(week > today ? week : today)
  if (!bundle) return null
  const sessions = await db.sessions.where('date').between(week, addDays(week, 6), true, true).filter((s) => !!s.endedAt).toArray()
  const trained = new Map(sessions.map((s) => [s.planDayId, weekdayOf(s.date)]))
  return {
    plan: bundle.plan,
    all: bundle.days,
    open: bundle.days.filter((d) => !trained.has(d.id)),
    done: bundle.days.filter((d) => trained.has(d.id)).map((d) => ({ id: d.id, weekday: trained.get(d.id) ?? 0 })),
    library: await exerciseMap(),
  }
}

/** The coming week as planned, or as it would be with less time. Null without a plan. */
export async function weekAhead(week: string, choice: WeekChoice | null, today = localDay()): Promise<{ plan: Plan; rows: WeekRow[]; planned: number[]; open: number } | null> {
  const w = await regularWeek(week, today)
  if (!w) return null
  const days = choice ? applyChange(w.all, { days: [...w.done, ...pickSessions(w.open, choice.weekdays, w.library)], minutes: choice.minutes }, w.library) : [...w.all].sort((a, b) => (a.weekday ?? 7) - (b.weekday ?? 7))
  const done = new Set(w.done.map((d) => d.id))
  return {
    plan: w.plan,
    rows: days.map((d) => ({ id: d.id, name: d.name, weekday: d.weekday ?? null, exercises: d.exercises.length, minutes: dayMinutes(d, w.library), done: done.has(d.id) })),
    planned: w.open.flatMap((d) => (d.weekday != null ? [d.weekday] : [])).sort((a, b) => a - b),
    open: w.open.length,
  }
}

/** What was changed for `week`, if the plan it was made from still holds. */
export async function shortWeekFor(week: string, today = localDay()): Promise<WeekChoice | null> {
  const [changes, w] = await Promise.all([getSetting('weekChanges'), regularWeek(week, today)])
  const change = changes[week]
  if (!change || change.planId !== w?.plan.id) return null
  const open = new Set(w.open.map((d) => d.id))
  return { weekdays: change.days.filter((d) => open.has(d.id)).map((d) => d.weekday), minutes: change.minutes }
}

/** Keeps the change for a week (null: as planned) and forgets weeks long gone. Returns the undo. */
async function saveChange(week: string, change: WeekChange | null): Promise<() => Promise<void>> {
  const before = await getSetting('weekChanges')
  const { [week]: _, ...others } = before
  const recent = Object.fromEntries(Object.entries(others).filter(([w]) => w >= addDays(week, -56)))
  await setSetting('weekChanges', change ? { ...recent, [week]: change } : recent)
  return async () => {
    const now = await getSetting('weekChanges')
    const { [week]: __, ...rest } = now
    await setSetting('weekChanges', before[week] ? { ...rest, [week]: before[week] } : rest)
  }
}

/** Cuts the plan for one week, or with null lets it run as planned. Returns the undo. */
export async function setShortWeek(week: string, choice: WeekChoice | null, today = localDay()): Promise<() => Promise<void>> {
  const w = choice && (await regularWeek(week, today))
  const days = w ? pickSessions(w.open, choice.weekdays, w.library) : []
  return saveChange(week, w && days.length ? { planId: w.plan.id, days: [...w.done, ...days], minutes: choice.minutes } : null)
}

/** Changes the sessions of one week alone: moved to another weekday or left out. Returns the undo. */
export async function changeWeekDays(week: string, change: (days: WeekChange['days']) => WeekChange['days'], today = localDay()): Promise<() => Promise<void>> {
  const [bundle, changes] = await Promise.all([planForWeek(week, today), getSetting('weekChanges')])
  if (!bundle) return async () => undefined
  const days = change(bundle.days.flatMap((d) => (d.weekday != null ? [{ id: d.id, weekday: d.weekday }] : [])))
  const before = changes[week]
  return saveChange(week, { planId: bundle.plan.id, days, minutes: before?.planId === bundle.plan.id ? before.minutes : null })
}

// ---- a plan built for a week and kept from then on (the assistant) ---------------------------

/**
 * The week's plan from the plan in use: same answers, the chosen days and minutes, and
 * where they fit the same lifts, so their progression carries on.
 */
export async function buildWeekPlan(slots: readonly WeekSlot[], today = localDay()): Promise<GeneratedPlan> {
  const current = await regularPlan(today)
  const base = (current && planAnswers(current.plan)) || (await defaultAnswers())
  const prefer = current ? current.days.flatMap((d) => d.exercises.map((e) => e.exerciseId)) : []
  const gen = generatePlan(answersForWeek(base, cleanSlots(slots)), await libraryExercises(), { prefer })
  return gen
}

export interface WeekPlanUndo {
  planId: string
  /** The plan active before, when the new one took over at once. */
  previousActive: string | null
  /** What was waiting for a later week before. */
  previousScheduled: { planId: string; from: string } | null
}

/** Puts a week's plan in place: at once for the week under way, else from that Monday. */
export async function adoptWeekPlan(gen: GeneratedPlan, week: string, today = localDay()): Promise<WeekPlanUndo> {
  const previousScheduled = await getSetting('scheduledPlan')
  const previousActive = (await db.plans.where('active').equals(1).filter((p) => p.kind === 'generated').first())?.id ?? null
  const startsNow = week <= weekStart(today)
  const planId = await saveGeneratedPlan(gen, { inactive: !startsNow })
  if (!startsNow) await setSetting('scheduledPlan', { planId, from: week })
  // A plan built ahead and then replaced before its week began is never used: remove it.
  if (previousScheduled && previousScheduled.planId !== planId && previousScheduled.from > today) await dropPlanQuietly(previousScheduled.planId)
  return { planId, previousActive: startsNow ? previousActive : null, previousScheduled: previousScheduled && previousScheduled.from > today ? null : previousScheduled }
}

async function dropPlanQuietly(planId: string): Promise<void> {
  const bundle = await loadPlan(planId)
  if (!bundle || bundle.plan.active) return
  await db.transaction('rw', db.plans, db.planDays, db.planExercises, async () => {
    await db.planExercises.bulkDelete(bundle.days.flatMap((d) => d.exercises.map((e) => e.id)))
    await db.planDays.bulkDelete(bundle.days.map((d) => d.id))
    await db.plans.delete(planId)
  })
}

export async function undoWeekPlan(u: WeekPlanUndo): Promise<void> {
  const scheduled = await getSetting('scheduledPlan')
  if (scheduled?.planId === u.planId) await setSetting('scheduledPlan', u.previousScheduled)
  if (u.previousActive) await reactivatePlan(u.previousActive)
  const row = await db.plans.get(u.planId)
  if (row) {
    await db.plans.update(u.planId, { active: 0 })
    await dropPlanQuietly(u.planId)
  }
}

// ---- review entries --------------------------------------------------------------------------

export async function getCheckin(week: string): Promise<WeekCheckin | null> {
  return (await getSetting('weekCheckins'))[week] ?? null
}

export async function saveCheckin(c: Omit<WeekCheckin, 'savedAt'>): Promise<void> {
  const all = await getSetting('weekCheckins')
  await setSetting('weekCheckins', { ...all, [c.week]: { ...c, savedAt: new Date().toISOString() } })
}
