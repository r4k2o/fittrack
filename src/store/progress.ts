// Queries behind the Progress page, the weekly review and the target correction.

import { db, newRow, type Exercise, type NutritionTarget } from '../db'
import { CARDIO_LABEL, weekMinutes } from '../lib/cardio'
import type { DayLoad } from '../lib/consistency'
import { addDays, localDay } from '../lib/dates'
import { adherenceByWeek, targetLookup, weeklySets, type DayIntake } from '../lib/progress'
import { adaptiveProposal, weeklyReview, type AdaptiveProposal, type WeeklyReview } from '../lib/review'
import { strengthProgress, type StrengthProgress } from '../lib/strength'
import { ema, estimateExpenditure, type DayValue } from '../lib/trends'
import { volumeOf, type Volume } from '../lib/volume'
import { bodyWeightKg, cardioBetween } from './cardio'
import { metricSeries } from './metrics'
import { activePlan } from './plans'
import { setSetting } from './settings'

export async function exerciseMap(): Promise<Map<string, Exercise>> {
  return new Map((await db.exercises.toArray()).map((e) => [e.id, e]))
}

/** Hard sets per group for each week between two dates. */
export async function setsByWeek(from: string, to: string): Promise<Map<string, Volume>> {
  const sets = await db.setLogs.filter((s) => s.date >= from && s.date <= to).toArray()
  return weeklySets(sets, await exerciseMap())
}

/** Finished workouts, their hard sets and cardio minutes per day, for the consistency calendar. */
export async function dayLoads(from: string, to: string): Promise<Map<string, DayLoad>> {
  const out = new Map<string, DayLoad>()
  const get = (date: string) => {
    let d = out.get(date)
    if (!d) {
      d = { date, sessions: 0, sets: 0, cardioMin: 0, names: [] }
      out.set(date, d)
    }
    return d
  }
  const sessions = await db.sessions.where('date').between(from, to, true, true).filter((s) => !!s.endedAt).toArray()
  for (const s of sessions) {
    const d = get(s.date)
    d.sessions++
    d.names.push(s.name)
  }
  if (sessions.length) {
    const ids = sessions.map((s) => s.id)
    const done = new Map(sessions.map((s) => [s.id, s.date]))
    await db.setLogs
      .where('sessionId')
      .anyOf(ids)
      .each((x) => {
        const date = done.get(x.sessionId)
        if (date && x.kind === 'work') get(date).sets++
      })
  }
  for (const c of await cardioBetween(from, to)) {
    const d = get(c.date)
    d.cardioMin += c.durationMin
    d.names.push(CARDIO_LABEL[c.type] ?? 'Cardio')
  }
  return out
}

/** Strength over the last twelve weeks, overall and per muscle; null while there is too little to compare. */
export async function strengthState(today = localDay()): Promise<StrengthProgress | null> {
  const [sets, exercises, weight] = await Promise.all([db.setLogs.filter((s) => s.kind === 'work' && s.date <= today).toArray(), exerciseMap(), bodyWeightKg()])
  return strengthProgress(sets, exercises, weight ?? 75, today)
}

export async function dayIntakes(from: string, to: string): Promise<DayIntake[]> {
  const rows = await db.diaryEntries.where('date').between(from, to, true, true).toArray()
  const by = new Map<string, DayIntake>()
  for (const r of rows) {
    const d = by.get(r.date) ?? { date: r.date, kcal: 0, protein: 0 }
    d.kcal += r.macros.kcal
    d.protein += r.macros.protein
    by.set(r.date, d)
  }
  return [...by.values()].sort((a, b) => a.date.localeCompare(b.date))
}

export async function allTargets(): Promise<NutritionTarget[]> {
  return db.nutritionTargets.orderBy('effectiveFrom').toArray()
}

export async function weightTrend(from = '0000-00-00', to = '9999-99-99'): Promise<DayValue[]> {
  return ema(await metricSeries('weight', from, to))
}

/** The day the calorie target took its present value; rows that only change macros do not count. */
function kcalSince(targets: readonly NutritionTarget[]): string | null {
  let since: NutritionTarget | null = null
  for (const t of targets) if (t.kcal !== since?.kcal) since = t
  return since?.effectiveFrom ?? null
}

/** The review of the week that starts on `monday`. */
export async function reviewForWeek(monday: string): Promise<WeeklyReview> {
  const end = addDays(monday, 6)
  const [weight, goal, intakes, targets, sets, steps, cardio, plan] = await Promise.all([
    metricSeries('weight', addDays(monday, -14), end),
    db.goals.where('active').equals(1).first(),
    dayIntakes(monday, end),
    allTargets(),
    setsByWeek(monday, end),
    metricSeries('steps', monday, end),
    cardioBetween(monday, end),
    activePlan(end),
  ])
  const exercises = plan ? await exerciseMap() : null
  const adherence = adherenceByWeek(intakes, targetLookup(targets))[0] ?? null
  return weeklyReview({
    week: monday,
    weight,
    kcalSince: kcalSince(targets),
    goal: goal?.type ?? null,
    adherence: adherence ? { logged: adherence.logged, onTarget: adherence.onTarget } : null,
    sets: sets.get(monday) ?? null,
    planned: plan && exercises ? volumeOf(plan.days.flatMap((d) => d.exercises.map((x) => ({ exercise: exercises.get(x.exerciseId), sets: x.sets })))) : null,
    steps,
    cardioMin: weekMinutes(cardio).moderateEquivalent,
  })
}

/** A new target row from today, carrying the inputs and new numbers. */
async function addTargetRow(fields: Pick<NutritionTarget, 'kcal' | 'proteinG' | 'carbsG' | 'fatG' | 'method' | 'inputs'>, today: string): Promise<void> {
  const current = await db.nutritionTargets.where('effectiveFrom').belowOrEqual(today).last()
  const row = { goalId: current?.goalId ?? '', effectiveFrom: today, ...fields }
  const sameDay = await db.nutritionTargets.where('effectiveFrom').equals(today).first()
  if (sameDay) await db.nutritionTargets.put({ ...sameDay, ...row, updatedAt: new Date().toISOString() })
  else await db.nutritionTargets.add(newRow<NutritionTarget>(row))
}

/** Applies the review's calorie change: protein and fat stay, carbohydrate takes the difference. */
export async function applyKcalChange(delta: number, today = localDay()): Promise<void> {
  const current = await db.nutritionTargets.where('effectiveFrom').belowOrEqual(today).last()
  if (!current) return
  const kcal = current.kcal + delta
  const carbsG = Math.max(0, Math.round((kcal - 4 * current.proteinG - 9 * current.fatG) / 4))
  await addTargetRow({ kcal, proteinG: current.proteinG, fatG: current.fatG, carbsG, method: current.method, inputs: { ...current.inputs, kcalOverride: kcal } }, today)
}

export interface ExpenditureState {
  estimate: { kcal: number; loggedDays: number; avgIntake: number; trendChangeKg: number } | null
  proposal: AdaptiveProposal | null
  /** Days with food logged in the last 14 complete days. */
  loggedDays: number
}

/** Measured expenditure over the last 14 complete days and, if it differs enough, new targets. */
export async function expenditureState(today = localDay()): Promise<ExpenditureState> {
  const end = addDays(today, -1)
  const start = addDays(end, -13)
  const [intakes, trend, current] = await Promise.all([dayIntakes(start, end), weightTrend(addDays(start, -60), end), db.nutritionTargets.where('effectiveFrom').belowOrEqual(today).last()])
  const byDay = new Map(intakes.map((d) => [d.date, d.kcal]))
  const estimate = estimateExpenditure(byDay, trend, end, 14)
  const loggedDays = intakes.filter((d) => d.kcal > 0).length
  const proposal = estimate && current ? adaptiveProposal(estimate.kcal, current.inputs, trend.at(-1)?.value) : null
  return { estimate, proposal, loggedDays }
}

export async function acceptProposal(p: AdaptiveProposal, today = localDay()): Promise<void> {
  await addTargetRow({ kcal: p.result.kcal, proteinG: p.result.proteinG, carbsG: p.result.carbsG, fatG: p.result.fatG, method: 'adaptive', inputs: p.inputs }, today)
  await setSetting('adaptiveSnoozedUntil', null)
}

export async function snoozeProposal(today = localDay()): Promise<void> {
  await setSetting('adaptiveSnoozedUntil', addDays(today, 7))
}
