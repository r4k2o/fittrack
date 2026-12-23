// A plan put together by hand. It is built as a draft (an inactive plan) with the plan
// editor, so the plan in use stays in force until the draft is taken over, and a draft
// left half done is still there the next time.

import { db, newRow, type Plan, type PlanDay } from '../db'
import { defaultDayName, ownDayNames } from '../lib/ownplan'
import { primaryGroups } from '../lib/volume'
import { activate, deletePlan, loadPlan, type PlanBundle } from './plans'
import { getSetting, setSetting } from './settings'

const OWN = 'own'

/** Put together by hand: no answers behind it, so the generator must not rebuild it unasked. */
export const isOwnPlan = (plan: Pick<Plan, 'split'>): boolean => plan.split === OWN

export async function draftPlan(): Promise<PlanBundle | null> {
  const id = await getSetting('planDraft')
  return id ? loadPlan(id) : null
}

/** Starts a draft with one empty day per chosen weekday (0 = Monday), in place of an earlier draft. */
export async function createDraft(weekdays: readonly number[]): Promise<string> {
  await discardDraft()
  const days = [...new Set(weekdays)].sort((a, b) => a - b)
  return db.transaction('rw', db.plans, db.planDays, db.settings, async () => {
    const plan = newRow<Plan>({ name: 'Mein Plan', split: OWN, daysPerWeek: days.length, active: 0, kind: 'generated' })
    await db.plans.add(plan)
    await db.planDays.bulkAdd(days.map((weekday, order) => newRow<PlanDay>({ planId: plan.id, name: defaultDayName(order + 1), order, weekday })))
    await setSetting('planDraft', plan.id)
    return plan.id
  })
}

export async function discardDraft(): Promise<void> {
  const id = await getSetting('planDraft')
  if (!id) return
  await deletePlan(id)
  await setSetting('planDraft', null)
}

/** The day names as shown: from the exercises, unless the user typed one. */
export async function draftDayNames(bundle: PlanBundle): Promise<string[]> {
  const ids = [...new Set(bundle.days.flatMap((d) => d.exercises.map((e) => e.exerciseId)))]
  const group = new Map((await db.exercises.bulkGet(ids)).flatMap((e) => (e ? [[e.id, primaryGroups(e)[0]] as const] : [])))
  return ownDayNames(bundle.days.map((d) => ({ name: d.name, groups: d.exercises.map((e) => group.get(e.exerciseId)) })))
}

/** The draft becomes the plan in use, from today. False when a day still has no exercise. */
export async function adoptDraft(): Promise<boolean> {
  const bundle = await draftPlan()
  if (!bundle || !bundle.days.length || bundle.days.some((d) => !d.exercises.length)) return false
  const names = await draftDayNames(bundle)
  const t = new Date().toISOString()
  await db.transaction('rw', db.plans, db.planDays, db.settings, async () => {
    for (const [i, d] of bundle.days.entries()) if (names[i] !== d.name) await db.planDays.update(d.id, { name: names[i], updatedAt: t })
    // Days before today were not missed: the plan begins now, not when the draft was started.
    await db.plans.update(bundle.plan.id, { createdAt: t })
    await activate(bundle.plan.id)
    await setSetting('planDraft', null)
    // A plan chosen now replaces whatever was waiting for next week.
    await setSetting('scheduledPlan', null)
  })
  return true
}
