// The weekly review: one card each Monday that sums up the week before and ends with
// at most one suggestion. And the target correction from real data: after 14 days with
// at least 80% of them logged, measured expenditure replaces the formula's maintenance
// when the two differ by more than 5%.

import type { GoalType } from '../db'
import { calculateTargets, GOALS, type TargetInputs, type TargetResult } from './nutrition'
import { KCAL_PER_KG, weekChange, weekMean, type DayValue } from './trends'
import { addDays } from './dates'
import { GROUPS, VOLUME_MINIMUM, type Group, type Volume } from './volume'

export interface ReviewInput {
  /** Monday of the week under review. */
  week: string
  /** Daily readings, from at least three weeks back. */
  weight: readonly DayValue[]
  /** Since when the calorie target is what it is now. */
  kcalSince?: string | null
  goal: GoalType | null
  adherence: { logged: number; onTarget: number } | null
  /** Hard sets per group that week, when any training was logged. */
  sets: Volume | null
  /** The plan's weekly sets per group; what it leaves out on purpose is not called low. */
  planned?: Volume | null
  steps: readonly DayValue[]
  cardioMin: number
}

export type RateStatus = 'on' | 'below' | 'above' | 'fast'

export interface Suggestion {
  text: string
  /** A calorie change the user can apply with one tap. */
  kcalDelta?: number
}

export interface WeeklyReview {
  week: string
  /** The week's mean weight against the week before, in kg and in % of body weight. */
  weightChangeKg: number | null
  rate: number | null
  band: readonly [number, number] | null
  status: RateStatus | null
  /** Outside the band, but too early to change the calories: what to tell the user. */
  wait: string | null
  adherence: { logged: number; onTarget: number } | null
  /** Whether any training was logged that week; lowGroups is only meaningful then. */
  trained: boolean
  lowGroups: { group: Group; sets: number }[]
  avgSteps: number | null
  cardioMin: number
  suggestion: Suggestion | null
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null)

export function rateStatus(rate: number | null, band: readonly [number, number] | null): RateStatus | null {
  if (rate == null || !band) return null
  if (rate < -1 || rate > 0.5) return 'fast'
  if (rate < band[0] - 0.05) return 'below'
  if (rate > band[1] + 0.05) return 'above'
  return 'on'
}

export interface WeekPace {
  changeKg: number | null
  /** % of body weight against the week before. */
  rate: number | null
  status: RateStatus | null
  /** The mean rate of both weeks, once two in a row were off the band on the same side. */
  lastingRate: number | null
}

/**
 * The week up to `end` against the one before. A weekly mean still moves by a few hundred
 * grams of water, so one week off the band is a hint and only the second in a row counts.
 */
export function weekPace(weight: readonly DayValue[], end: string, band: readonly [number, number] | null): WeekPace {
  const now = weekChange(weight, end)
  const before = weekChange(weight, addDays(end, -7))
  const rate = now?.pct ?? null
  const status = rateStatus(rate, band)
  /** −1 under the band, 1 over it, 0 inside. */
  const side = (r: number) => (!band || rateStatus(r, band) === 'on' ? 0 : r > band[1] ? 1 : r < band[0] ? -1 : 0)
  const lasting = now && before && side(now.pct) !== 0 && side(now.pct) === side(before.pct)
  return { changeKg: now?.kg ?? null, rate, status, lastingRate: lasting ? (now.pct + before.pct) / 2 : null }
}

/**
 * Calories a day that would move the weekly rate back to the nearest edge of the
 * goal's band: rate gap × weight × 7,700 kcal per kg ÷ 7, rounded toward zero to 50.
 */
export function kcalCorrection(rate: number, band: readonly [number, number], weightKg: number): number {
  const edge = rate > band[1] ? band[1] : rate < band[0] ? band[0] : rate
  const perDay = (((edge - rate) / 100) * weightKg * KCAL_PER_KG) / 7
  return Math.sign(perDay) * Math.floor(Math.abs(perDay) / 50) * 50
}

const pct = (n: number) => `${Math.abs(n).toFixed(2).replace(/\.?0+$/, '').replace('.', ',')} %`

export function weeklyReview(input: ReviewInput): WeeklyReview {
  const end = addDays(input.week, 6)
  const band = input.goal ? GOALS[input.goal].rateBand : null
  const { changeKg: weightChangeKg, rate, status, lastingRate } = weekPace(input.weight, end, band)
  const inWeek = (p: DayValue) => p.date >= input.week && p.date <= end
  const lowGroups = input.sets ? GROUPS.filter((g) => input.sets![g] < Math.min(VOLUME_MINIMUM, input.planned?.[g] ?? VOLUME_MINIMUM)).map((g) => ({ group: g, sets: input.sets![g] })) : []

  // both weeks have to be eaten on today's target; changed on the Sunday or Monday of a review still counts
  const settled = !input.kcalSince || input.kcalSince <= addDays(input.week, -6)
  const weightKg = weekMean(input.weight, end).mean
  let suggestion: Suggestion | null = null
  let wait: string | null = null
  if (band && status && status !== 'on') {
    if (lastingRate == null) wait = 'Eine Woche kann auch Wasser sein. Erst wenn es nächste Woche so bleibt, lohnt es sich, die Kalorien anzupassen.'
    else if (!settled) wait = 'Dein Kalorienziel ist noch keine zwei Wochen alt. Gib ihm Zeit, bevor du es wieder änderst.'
    else if (weightKg != null) {
      const delta = kcalCorrection(lastingRate, band, weightKg)
      const bandText = `${band[0] > 0 ? '' : '−'}${pct(band[0])} bis ${band[1] > 0 ? '' : '−'}${pct(band[1])}`
      if (delta !== 0)
        suggestion = {
          text: `Zwei Wochen in Folge außerhalb des Ziels von ${bandText}: im Schnitt ${pct(lastingRate)} ${lastingRate >= 0 ? 'Zunahme' : 'Abnahme'} pro Woche. ${Math.abs(delta)} kcal am Tag ${delta < 0 ? 'weniger' : 'mehr'}?`,
          kcalDelta: delta,
        }
    }
  }

  return {
    week: input.week,
    weightChangeKg,
    rate,
    band,
    status,
    wait,
    adherence: input.adherence,
    trained: !!input.sets,
    lowGroups,
    avgSteps: mean(input.steps.filter(inWeek).map((p) => p.value)),
    cardioMin: input.cardioMin,
    suggestion,
  }
}

export interface AdaptiveProposal {
  /** Expenditure measured from intake and trend. */
  measuredKcal: number
  /** The maintenance the current target uses. */
  currentKcal: number
  diffPct: number
  result: TargetResult
  inputs: TargetInputs
}

/** A new target from measured expenditure, when it differs from the current maintenance by over 5%. */
export function adaptiveProposal(measuredKcal: number | null, inputs: TargetInputs, weightKg?: number | null): AdaptiveProposal | null {
  if (measuredKcal == null || measuredKcal <= 0) return null
  const current = calculateTargets(inputs).maintenanceKcal
  const diffPct = ((measuredKcal - current) / current) * 100
  if (Math.abs(diffPct) <= 5) return null
  const next: TargetInputs = { ...inputs, maintenanceOverride: Math.round(measuredKcal / 10) * 10, kcalOverride: undefined }
  if (weightKg && weightKg > 0) next.weightKg = Math.round(weightKg * 10) / 10
  return { measuredKcal: Math.round(measuredKcal), currentKcal: current, diffPct, result: calculateTargets(next), inputs: next }
}
