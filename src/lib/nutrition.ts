// Calorie and macro targets: Mifflin-St Jeor (or Katch-McArdle with a body-fat
// reading) × activity factor, shifted for the goal, then protein, fat and the
// remainder as carbohydrate. Every default can be overridden; an override is
// stored as a defined value and survives recalculation ("set by you").

import type { GoalType, Sex } from '../db'

export interface ActivityLevel {
  factor: number
  label: string
  detail: string
}

export const ACTIVITY_LEVELS: readonly ActivityLevel[] = [
  { factor: 1.2, label: 'Sitzend', detail: 'Bürojob, wenig Gehen, kein regelmäßiges Training' },
  { factor: 1.375, label: 'Leicht', detail: 'Bürojob und 1–3 × Training pro Woche oder viel auf den Beinen' },
  { factor: 1.55, label: 'Mittel', detail: '3–5 × Training pro Woche oder ein Job mit viel Gehen' },
  { factor: 1.725, label: 'Sehr aktiv', detail: '6–7 × hartes Training oder körperliche Arbeit plus Training' },
  { factor: 1.9, label: 'Extrem', detail: 'Schwere körperliche Arbeit plus Training oder 2 × täglich' },
]

/** What the onboarding asks: the day without sport. Training is counted on top. */
export const EVERYDAY = [
  { value: 0, label: 'Meist im Sitzen', detail: 'Büro, Schule oder Studium' },
  { value: 1, label: 'Viel auf den Beinen', detail: 'Zum Beispiel Verkauf, Pflege oder viel zu Fuß' },
  { value: 2, label: 'Körperliche Arbeit', detail: 'Zum Beispiel Bau, Lager oder Landwirtschaft' },
] as const

/** The activity factor from everyday life and training days: up to 3 days raise it one level, more raise it two. */
export function activityFor(everyday: number, trainingDays: number): number {
  const level = everyday + (trainingDays === 0 ? 0 : trainingDays <= 3 ? 1 : 2)
  return ACTIVITY_LEVELS[Math.min(ACTIVITY_LEVELS.length - 1, level)].factor
}

export interface GoalInfo {
  label: string
  blurb: string
  /** Default calorie shift in % of maintenance. */
  adjustPct: number
  /** Range the slider offers. */
  adjustRange: [number, number]
  /** Planned weekly weight change in % of body weight. */
  rateBand: [number, number]
  proteinPerKg: number
  fatPerKg: number
}

export const GOALS: Record<GoalType, GoalInfo> = {
  bulk: {
    label: 'Lean Bulk',
    blurb: 'Etwa 0,25–0,5 % des Körpergewichts pro Woche zunehmen',
    adjustPct: 10,
    adjustRange: [5, 20],
    rateBand: [0.25, 0.5],
    proteinPerKg: 2.0,
    fatPerKg: 0.9,
  },
  maintain: {
    label: 'Halten',
    blurb: 'Gewicht halten und trainieren',
    adjustPct: 0,
    adjustRange: [0, 0],
    rateBand: [-0.25, 0.25],
    proteinPerKg: 2.0,
    fatPerKg: 0.9,
  },
  cut: {
    label: 'Diät',
    blurb: 'Etwa 0,5–1 % pro Woche abnehmen und Muskeln halten',
    adjustPct: -20,
    adjustRange: [-25, -10],
    rateBand: [-1, -0.5],
    proteinPerKg: 2.2,
    fatPerKg: 0.7,
  },
}

export const PROTEIN_RANGE: [number, number] = [1.6, 2.6]
export const FAT_RANGE: [number, number] = [0.5, 1.5]
export const ACTIVITY_RANGE: [number, number] = [1.2, 1.9]
export const FAT_FLOOR_PER_KG = 0.5
/** The least protein the app plans with, also when more calories go to carbohydrate. */
export const PROTEIN_FLOOR_PER_KG = 1
export const KCAL_LIMITS: [number, number] = [1000, 6000]
export const CARB_WARN_PER_KG = 3

export interface TargetInputs {
  sex: Sex
  ageYears: number
  heightCm: number
  weightKg: number
  bodyFatPct: number | null
  /** Use Katch-McArdle; only honoured when bodyFatPct is known. */
  useLeanMass: boolean
  activityFactor: number
  goal: GoalType
  /** Overrides. Undefined means "use the default for the goal". */
  goalAdjustPct?: number
  proteinPerKg?: number
  fatPerKg?: number
  kcalOverride?: number
  /** Maintenance measured from 14 days of intake and weight trend; replaces resting × activity. */
  maintenanceOverride?: number
}

export type TargetWarningCode = 'belowResting' | 'lowCarbs' | 'minorNoDeficit' | 'macrosExceedKcal'

export interface TargetWarning {
  code: TargetWarningCode
  message: string
}

export interface TargetResult {
  method: 'mifflin' | 'katch' | 'adaptive'
  /** Resting × activity, also when the maintenance in use comes from your data. */
  formulaMaintenanceKcal: number
  restingKcal: number
  maintenanceKcal: number
  goalAdjustPct: number
  kcal: number
  proteinPerKg: number
  fatPerKg: number
  proteinG: number
  fatG: number
  carbsG: number
  carbsPerKg: number
  warnings: TargetWarning[]
  setByYou: { goalAdjustPct: boolean; proteinPerKg: boolean; fatPerKg: boolean; kcal: boolean }
}

export function mifflinStJeor(sex: Sex, weightKg: number, heightCm: number, ageYears: number): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * ageYears + (sex === 'male' ? 5 : -161)
}

export function katchMcArdle(weightKg: number, bodyFatPct: number): number {
  const leanKg = weightKg * (1 - bodyFatPct / 100)
  return 370 + 21.6 * leanKg
}

export const roundTo = (n: number, step: number) => Math.round(n / step) * step

export function calculateTargets(i: TargetInputs): TargetResult {
  const goal = GOALS[i.goal]
  const warnings: TargetWarning[] = []
  const katch = i.useLeanMass && i.bodyFatPct != null && i.bodyFatPct > 0
  const resting = katch ? katchMcArdle(i.weightKg, i.bodyFatPct as number) : mifflinStJeor(i.sex, i.weightKg, i.heightCm, i.ageYears)
  const formulaMaintenance = resting * i.activityFactor
  const maintenance = i.maintenanceOverride && i.maintenanceOverride > 0 ? i.maintenanceOverride : formulaMaintenance

  let adjust = i.goalAdjustPct ?? goal.adjustPct
  if (i.ageYears < 18 && adjust < 0) {
    adjust = 0
    warnings.push({
      code: 'minorNoDeficit',
      message: 'Unter 18 gibt es kein Defizit-Ziel. Sprich vor einer Diät bitte mit Ärztin oder Ernährungsberatung.',
    })
  }

  const kcal = i.kcalOverride != null ? Math.round(i.kcalOverride) : roundTo(maintenance * (1 + adjust / 100), 10)
  const proteinPerKg = i.proteinPerKg ?? goal.proteinPerKg
  const fatPerKg = Math.max(FAT_FLOOR_PER_KG, i.fatPerKg ?? goal.fatPerKg)
  const proteinG = Math.round(proteinPerKg * i.weightKg)
  const fatExact = fatPerKg * i.weightKg
  const fatG = Math.round(fatExact)
  // from the unrounded fat, so carbohydrate set by hand comes out to the gram
  let carbsG = Math.round((kcal - 4 * proteinG - 9 * fatExact) / 4)
  if (carbsG < 0) {
    carbsG = 0
    warnings.push({
      code: 'macrosExceedKcal',
      message: 'Eiweiß und Fett verbrauchen schon alle Kalorien. Erhöhe das Kalorienziel oder senke Eiweiß oder Fett.',
    })
  }
  const carbsPerKg = carbsG / i.weightKg
  if (kcal < resting) {
    warnings.push({
      code: 'belowResting',
      message: `Das Ziel liegt unter deinem geschätzten Grundumsatz von ${Math.round(resting)} kcal.`,
    })
  }
  if (carbsPerKg < CARB_WARN_PER_KG && carbsG > 0) {
    warnings.push({
      code: 'lowCarbs',
      message: 'Kohlenhydrate unter 3 g pro kg: das untere Ende für hartes Training.',
    })
  }

  return {
    method: i.maintenanceOverride && i.maintenanceOverride > 0 ? 'adaptive' : katch ? 'katch' : 'mifflin',
    formulaMaintenanceKcal: Math.round(formulaMaintenance),
    restingKcal: Math.round(resting),
    maintenanceKcal: Math.round(maintenance),
    goalAdjustPct: adjust,
    kcal,
    proteinPerKg,
    fatPerKg,
    proteinG,
    fatG,
    carbsG,
    carbsPerKg,
    warnings,
    setByYou: {
      goalAdjustPct: i.goalAdjustPct != null,
      proteinPerKg: i.proteinPerKg != null,
      fatPerKg: i.fatPerKg != null,
      kcal: i.kcalOverride != null,
    },
  }
}

export type TargetField = 'kcal' | 'protein' | 'carbs' | 'fat'

/**
 * One value set by hand, the others follow. Calories stay where they are unless they are
 * the value being set. Carbohydrate takes up the difference; when carbohydrate itself is
 * set, fat does, and once fat is at its floor, protein. Impossible values stop at the
 * nearest possible one, so the grams always add up to the calories.
 */
export function adjustTargets(i: TargetInputs, field: TargetField, value: number): TargetInputs {
  const now = calculateTargets(i)
  const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), Math.max(lo, hi))
  const minFat = FAT_FLOOR_PER_KG * i.weightKg
  const minProtein = Math.ceil(PROTEIN_FLOOR_PER_KG * i.weightKg)
  const v = Math.round(value)
  let kcal = now.kcal
  let protein = now.proteinG
  let fat = now.fatPerKg * i.weightKg

  if (field === 'kcal') kcal = clamp(v, Math.max(KCAL_LIMITS[0], Math.ceil(4 * minProtein + 9 * minFat)), KCAL_LIMITS[1])
  if (field === 'protein') protein = clamp(v, minProtein, Math.floor((kcal - 9 * minFat) / 4))
  if (field === 'fat') fat = clamp(v, minFat, Math.floor((kcal - 4 * protein) / 9))
  if (field === 'carbs') {
    const carbs = clamp(v, 0, Math.floor((kcal - 4 * minProtein - 9 * minFat) / 4))
    fat = (kcal - 4 * protein - 4 * carbs) / 9
    if (fat < minFat) {
      fat = minFat
      protein = Math.floor((kcal - 9 * fat - 4 * carbs) / 4)
    }
  }
  if (kcal < 4 * protein + 9 * fat) {
    fat = Math.max(minFat, (kcal - 4 * protein) / 9)
    protein = Math.min(protein, Math.floor((kcal - 9 * fat) / 4))
  }
  return {
    ...i,
    kcalOverride: field === 'kcal' ? kcal : i.kcalOverride,
    proteinPerKg: protein === now.proteinG ? i.proteinPerKg : protein / i.weightKg,
    fatPerKg: Math.abs(fat - now.fatPerKg * i.weightKg) < 0.01 ? i.fatPerKg : fat / i.weightKg,
  }
}

/** Nearest activity level for a factor, for labels. */
export function activityLevelFor(factor: number): ActivityLevel {
  return ACTIVITY_LEVELS.reduce((best, l) => (Math.abs(l.factor - factor) < Math.abs(best.factor - factor) ? l : best))
}
