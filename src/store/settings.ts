import { db } from '../db'
import type { WeekChange } from '../lib/shortweek'
import type { Menu } from '../lib/menu'
import type { SetSetup } from '../lib/warmup'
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

export interface WeekText {
  key: string
  text: string
  quote: string
}

export interface DeviceCheckResult {
  ranAt: string
  results: Record<string, { ok: boolean; detail: string }>
}

export interface FoodListMeta {
  name: string
  count: number
  importedAt: string
  /** The foods carry everyday names ("Nudeln" for "Teigwaren"); lists from before 2.6.1 get them at the next start. */
  everydayNames?: boolean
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
  /** "Ignore" on the target correction hides it until this date. */
  adaptiveSnoozedUntil: string | null
  /** Days trained at home with bodyweight and bands (local dates); every other day is the gym. */
  homeDays: string[]
  /** 1 once plan and workout names from the English version were renamed to German. */
  namesVersion: number
  /** Optional vision/language model. The key stays on this phone and never goes into a backup. */
  aiProvider: 'gemini' | 'openrouter' | 'mistral'
  aiModel: string | null
  aiApiKey: string | null
  aiDailyLimit: number | null
  aiUsage: { date: string; count: number } | null
  /** Version of the built-in food database that was put in. */
  baseFoodsVersion: number
  /** A week's training plan built ahead: it takes over on `from` (a Monday). */
  scheduledPlan: { planId: string; from: string } | null
  /** Weeks that differ from the plan (moved, fewer or shorter sessions), by their Monday. */
  weekChanges: Record<string, WeekChange>
  /** The weekly summary's text by week; `key` is what it was written from. */
  weekTexts: Record<string, WeekText>
  /** A plan being put together by hand, not in use yet. */
  planDraft: string | null
  /** Weekly reviews the user filled in, by the Monday of the week reviewed. */
  weekCheckins: Record<string, WeekCheckin>
  /** Warm-up and hard sets as the user set them up, by exercise. Without an entry the app suggests. */
  setSetups: Record<string, SetSetup>
  /** The dishes chosen for the coming days and the portions cooked ahead. */
  menu: Menu
  /** What the user wrote on the shopping list by hand. */
  shoppingOwn: OwnItem[]
  /** Foods that are always at home (true) or that belong on the list after all (false), by food id. */
  staples: Record<string, boolean>
  /** Dishes of the catalogue not to show again. */
  hiddenDishes: string[]
  /** What the AI provider is told about the user's kitchen when asked for a recipe. */
  kitchenNote: string
  /** What holds for every meal photo, such as "Faschiertes ist bei mir immer vegan". */
  photoNote: string
}

export interface OwnItem {
  id: string
  name: string
  done: boolean
}

export const SETTING_DEFAULTS: SettingsMap = {
  onboardingDone: false,
  adultConfirmedAt: null,
  firstRunAt: null,
  lastBackupAt: null,
  exerciseLibraryVersion: 0,
  foodList: null,
  addBurnedCalories: false,
  restCompoundSec: 180,
  restIsolationSec: 120,
  deviceCheck: null,
  adaptiveSnoozedUntil: null,
  homeDays: [],
  namesVersion: 0,
  aiProvider: 'gemini',
  aiModel: null,
  aiApiKey: null,
  aiDailyLimit: null,
  aiUsage: null,
  baseFoodsVersion: 0,
  scheduledPlan: null,
  weekChanges: {},
  weekTexts: {},
  planDraft: null,
  weekCheckins: {},
  setSetups: {},
  menu: { picks: [], batches: [] },
  shoppingOwn: [],
  staples: {},
  hiddenDishes: [],
  kitchenNote: 'Vegetarisch, gern mit veganem Fleischersatz. Herd, Ofen, Mikrowelle, Wasserkocher, Reiskocher und Airfryer.',
  photoNote: '',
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

/** Changes a setting from what it is now, in one step, so two quick taps do not undo each other. */
export async function changeSetting<K extends keyof SettingsMap>(key: K, change: (now: SettingsMap[K]) => SettingsMap[K]): Promise<void> {
  await db.transaction('rw', db.settings, async () => setSetting(key, change(await getSetting(key))))
}
