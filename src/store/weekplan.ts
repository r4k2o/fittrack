// Weekly planning and the weekly review's entries. A week's plan is an ordinary
// generated plan: for the week under way it takes over at once, for a later week it
// waits (inactive) until that Monday, when activePlan starts returning it.

import { db } from '../db'
import { addDays, localDay, weekStart } from '../lib/dates'
import { generatePlan, type GeneratedPlan } from '../lib/planner'
import { answersForWeek, cleanSlots, slotsFromPlan, type WeekSlot } from '../lib/weekplan'
import { activePlan, defaultAnswers, libraryExercises, loadPlan, planAnswers, reactivatePlan, saveGeneratedPlan, upcomingPlan, type PlanBundle } from './plans'
import { getSetting, setSetting, type WeekCheckin } from './settings'

/** The plan that will be in force during `week`. */
export async function planForWeek(week: string, today = localDay()): Promise<PlanBundle | null> {
  const upcoming = await upcomingPlan(today)
  if (upcoming && upcoming.from <= week) return upcoming
  return activePlan(today)
}

/** The days and minutes the planner starts from: what the plan for that week already holds. */
export async function slotsForWeek(week: string, today = localDay()): Promise<WeekSlot[]> {
  const bundle = await planForWeek(week, today)
  if (!bundle) return [0, 2, 4].map((weekday) => ({ weekday, minutes: 60 }))
  return slotsFromPlan(bundle.days, planAnswers(bundle.plan))
}

/**
 * The week's plan from the plan in use: same answers, the chosen days and minutes, and
 * where they fit the same lifts, so their progression carries on.
 */
export async function buildWeekPlan(slots: readonly WeekSlot[], today = localDay()): Promise<GeneratedPlan> {
  const current = await activePlan(today)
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

/** Reviews from the last weeks, newest first, for the trend of how weeks felt. */
export async function recentCheckins(n = 8): Promise<WeekCheckin[]> {
  const all = await getSetting('weekCheckins')
  return Object.values(all)
    .sort((a, b) => b.week.localeCompare(a.week))
    .slice(0, n)
}

export const nextMonday = (today = localDay()): string => addDays(weekStart(today), 7)
