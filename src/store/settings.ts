import { db } from '../db'
import type { Household } from '../kitchen/db'
import type { KitchenProfile, PlanDay } from '../lib/kitchen'
import type { WeekSlot } from '../lib/weekplan'

/** What the user entered in a weekly review, filed under the Monday of the week reviewed. */
export interface WeekCheckin {
  week: string
  /** How the week went, 1 (bad) to 5 (very good). */
  feeling: number | null
  /** Energy in training and day to day, 1 to 5. */
  energy: number | null
  /** Hunger on the current calories, 1 (none) to 5 (constant). */
  hunger: number | null
  note: string
  /** The week planned at the end of the review, and its days. */
  plannedWeek: string | null
  slots: WeekSlot[] | null
  savedAt: string
}

export interface DeviceCheckResult {
  ranAt: string
  results: Record<string, { ok: boolean; detail: string }>
}

export interface FoodListMeta {
  name: string
  count: number
  importedAt: string
}

/** Every key the app stores in the settings table, with its type and default. */
export interface SettingsMap {
  onboardingDone: boolean
  adultConfirmedAt: string | null
  firstRunAt: string | null
  lastBackupAt: string | null
  exerciseLibraryVersion: number
  foodList: FoodListMeta | null
  addBurnedCalories: boolean
  restCompoundSec: number
  restIsolationSec: number
  deviceCheck: DeviceCheckResult | null
  /** First and last day of a lighter week (half the sets), as local dates. */
  deloadFrom: string | null
  deloadUntil: string | null
  /** The lighter-week offer stays hidden until this date after "Not now". */
  deloadSnoozedUntil: string | null
  /** Monday of the week whose review card was closed on Today. */
  reviewDismissedWeek: string | null
  /** "Ignore" on the target correction hides it until this date. */
  adaptiveSnoozedUntil: string | null
  /** The capture guide for progress photos has been shown. */
  photoGuideSeen: boolean
  /** Train at home: every plan day starts with bodyweight and band exercises. */
  homeMode: boolean
  /** Just this day at home (a local date); the next day is back to the gym. */
  homeDay: string | null
  /** 1 once plan and workout names from the English version were renamed to German. */
  namesVersion: number
  /** Optional vision/language model. The key stays on this phone and never goes into a backup. */
  aiProvider: 'gemini' | 'openrouter' | 'mistral'
  aiModel: string | null
  aiApiKey: string | null
  aiDailyLimit: number | null
  aiUsage: { date: string; count: number } | null
  /** How far confirmed grams were from the model's guesses, to learn its error. */
  aiStats: { meals: number; items: number; aiGrams: number; finalGrams: number; absDiffGrams: number } | null
  /** When the pantry puts something on the shopping list: running low, empty, or never. */
  pantryWarn: 'low' | 'empty' | 'off'
  /** Version of the built-in food database that was put in. */
  baseFoodsVersion: number
  /** Households with their own pantry; the first is "home". */
  households: Household[]
  activeHousehold: string
  /** Diet, allergies, dislikes and kitchen appliances, for recipe ideas and plans. */
  kitchenProfile: KitchenProfile
  /** Measured ÷ estimated cooking times of the last cooks, for personal estimates. */
  cookRatios: number[]
  /** Dishes swiped away, so ideas do not repeat. */
  recipeRejects: string[]
  /** The current week plan. */
  weekPlan: { createdAt: string; days: PlanDay[] } | null
  /** A dish being cooked: when it started and how long the recipe said. */
  cooking: { name: string; minutes: number; startedAt: string } | null
  /** A week's training plan built ahead: it takes over on `from` (a Monday). */
  scheduledPlan: { planId: string; from: string } | null
  /** Weekly reviews the user filled in, by the Monday of the week reviewed. */
  weekCheckins: Record<string, WeekCheckin>
  /** Planned start time of a workout, by date: "18:00". */
  workoutTimes: Record<string, string>
  /** The Shortcut that writes workouts into the iPhone calendar; null until set up. */
  calendarShortcut: { name: string; on: boolean } | null
  /** Minutes added to the end of a calendar event: getting there, back and showered. */
  calendarBufferMin: number
}

export const SETTING_DEFAULTS: SettingsMap = {
  onboardingDone: false,
  adultConfirmedAt: null,
  firstRunAt: null,
  lastBackupAt: null,
  exerciseLibraryVersion: 0,
  foodList: null,
  addBurnedCalories: false,
  restCompoundSec: 150,
  restIsolationSec: 90,
  deviceCheck: null,
  deloadFrom: null,
  deloadUntil: null,
  deloadSnoozedUntil: null,
  reviewDismissedWeek: null,
  adaptiveSnoozedUntil: null,
  photoGuideSeen: false,
  homeMode: false,
  homeDay: null,
  namesVersion: 0,
  aiProvider: 'gemini',
  aiModel: null,
  aiApiKey: null,
  aiDailyLimit: null,
  aiUsage: null,
  aiStats: null,
  pantryWarn: 'low',
  baseFoodsVersion: 0,
  households: [{ id: 'home', name: 'Zuhause' }],
  activeHousehold: 'home',
  kitchenProfile: { diet: 'omnivore', allergies: [], dislikes: [], appliances: ['stove', 'oven', 'microwave', 'kettle'], set: false },
  cookRatios: [],
  recipeRejects: [],
  weekPlan: null,
  cooking: null,
  scheduledPlan: null,
  weekCheckins: {},
  workoutTimes: {},
  calendarShortcut: null,
  calendarBufferMin: 30,
}

/** Keys that never go into a backup file (secrets and per-device state). */
export const LOCAL_ONLY_SETTINGS: ReadonlySet<string> = new Set(['deviceCheck', 'aiApiKey', 'aiUsage'])

export async function getSetting<K extends keyof SettingsMap>(key: K): Promise<SettingsMap[K]> {
  const row = await db.settings.get(key)
  return row ? (row.value as SettingsMap[K]) : SETTING_DEFAULTS[key]
}

export async function setSetting<K extends keyof SettingsMap>(key: K, value: SettingsMap[K]): Promise<void> {
  await db.settings.put({ key, value, updatedAt: new Date().toISOString() })
}
