// Trend maths for the Progress page and the weekly review, as plain functions.

import type { Exercise, NutritionTarget, SetLog } from '../db'
import { addDays, weekStart } from './dates'
import { addCredits, emptyVolume, groupCredits, type Volume } from './volume'

/** Hard sets per muscle group for each week, from logged work sets. */
export function weeklySets(sets: readonly Pick<SetLog, 'exerciseId' | 'date' | 'kind'>[], exercises: ReadonlyMap<string, Pick<Exercise, 'primary' | 'secondary'>>): Map<string, Volume> {
  const out = new Map<string, Volume>()
  for (const s of sets) {
    if (s.kind !== 'work') continue
    const ex = exercises.get(s.exerciseId)
    if (!ex) continue
    const w = weekStart(s.date)
    const v = out.get(w) ?? emptyVolume()
    addCredits(v, groupCredits(ex), 1)
    out.set(w, v)
  }
  return out
}

export interface DayIntake {
  date: string
  kcal: number
  protein: number
}

/** The target valid on each day: the newest row whose effectiveFrom is on or before it. */
export function targetLookup(targets: readonly Pick<NutritionTarget, 'effectiveFrom' | 'kcal' | 'proteinG'>[]) {
  const sorted = [...targets].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
  return (date: string) => {
    let found: (typeof sorted)[number] | null = null
    for (const t of sorted) {
      if (t.effectiveFrom <= date) found = t
      else break
    }
    return found
  }
}

export interface WeekAdherence {
  week: string
  logged: number
  onTarget: number
}

/** Calories count as reached within this share of the target, above or below. */
export const KCAL_TOLERANCE = 0.1

export const kcalReached = (kcal: number, target: number): boolean => Math.abs(kcal - target) <= target * KCAL_TOLERANCE

/** On target: calories within 10% of the target and protein at least 90% of it. */
export function isOnTarget(day: DayIntake, target: { kcal: number; proteinG: number }): boolean {
  return kcalReached(day.kcal, target.kcal) && day.protein >= target.proteinG * 0.9
}

export interface KcalDay {
  date: string
  /** Null when nothing was logged. */
  kcal: number | null
  target: number | null
  /** 'open' is today, which can still change. */
  status: 'reached' | 'over' | 'under' | 'open' | 'none'
}

/** One entry per day for the calorie bars, the oldest first, ending today. */
export function kcalDays(intakes: readonly DayIntake[], targetOn: (date: string) => { kcal: number } | null, today: string, days = 14): KcalDay[] {
  const by = new Map(intakes.map((d) => [d.date, d.kcal]))
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(today, i - days + 1)
    const kcal = by.get(date) || null
    const target = targetOn(date)?.kcal ?? null
    const status = kcal == null ? 'none' : date === today ? 'open' : target == null ? 'none' : kcalReached(kcal, target) ? 'reached' : kcal > target ? 'over' : 'under'
    return { date, kcal, target, status }
  })
}

/** Per week: days logged (any calories) and how many of them were on target. */
export function adherenceByWeek(days: readonly DayIntake[], targetOn: (date: string) => { kcal: number; proteinG: number } | null): WeekAdherence[] {
  const byWeek = new Map<string, WeekAdherence>()
  for (const d of days) {
    if (d.kcal <= 0) continue
    const w = weekStart(d.date)
    const a = byWeek.get(w) ?? { week: w, logged: 0, onTarget: 0 }
    a.logged++
    const t = targetOn(d.date)
    if (t && isOnTarget(d, t)) a.onTarget++
    byWeek.set(w, a)
  }
  return [...byWeek.values()].sort((a, b) => a.week.localeCompare(b.week))
}
