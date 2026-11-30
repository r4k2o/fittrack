// The kitchen lives in its own IndexedDB database: pantry, receipts, what the app has
// learned about receipt lines, consumption records, the shopping list and (later)
// recipes and meal plans. Keeping it apart from the main database means version
// 1.2.0 still opens the main database unchanged if the app is ever rolled back.

import Dexie, { type Table } from 'dexie'
import type { Row } from '../db'

export const KITCHEN_DB_NAME = 'fittrack-kitchen'
export const KITCHEN_SCHEMA_VERSION = 1

export type Unit = 'g' | 'ml'

/** A separate pantry, e.g. the own flat or the family's kitchen. */
export interface Household {
  id: string
  name: string
}

export interface PantryItem extends Row {
  /** Missing on rows from before households: they belong to "home". */
  householdId?: string
  /** The food in the main database: name, brand, barcode and nutrition per 100 g. */
  foodId: string
  name: string
  brand?: string
  unit: Unit
  /** Net amount of one package, when known (500 g, 1000 ml). */
  packageAmount: number | null
  /** What is left, in the unit above. */
  remaining: number
  /** Weight of one piece (a slice of toast, an egg), when known. */
  pieceG?: number | null
  /** Most recent purchase. */
  boughtAt?: string | null
  /** The user's own "running low" mark; default is a fifth of a package. */
  lowAt?: number | null
}

export type LineKind = 'food' | 'nonfood' | 'deposit' | 'discount'
export type MatchSource = 'memory' | 'local' | 'off' | 'list' | 'barcode' | 'manual'

export interface ReceiptLine {
  raw: string
  qty: number
  price?: number | null
  /** Sold by weight (fruit, vegetables, cheese counter). */
  weightKg?: number | null
  kind: LineKind
  /** The model's reading of the abbreviation. */
  guess?: { name: string; brand?: string | null; size?: string | null } | null
  foodId?: string | null
  /** A product found online but not saved yet; saved when the receipt is applied. */
  candidate?: unknown
  matchedBy?: MatchSource | null
  /** 0–1: how sure the match is. Memory, barcode and manual choices are 1. */
  confidence?: number
  /** Amount of one package in the food's unit, when known. */
  packageAmount?: number | null
  unit?: Unit
  include: boolean
  /** Matching has run for this line, so a resumed search skips it. */
  matchTried?: boolean
}

export interface Receipt extends Row {
  householdId?: string
  /** A supermarket receipt, or a photo of shelves and fridge for the first inventory. */
  kind?: 'receipt' | 'shelf'
  takenAt: string
  /** Purchase day from the receipt, when it was readable. */
  date?: string | null
  store?: string | null
  total?: number | null
  lines: ReceiptLine[]
  status: 'matching' | 'review' | 'done'
}

/** "This line at this store is that product": learned from every confirmed receipt. */
export interface ReceiptMemory extends Row {
  foodId: string
  packageAmount: number | null
  unit: Unit
  uses: number
}

/** How much of a pantry item a diary entry used, so an edit or delete can give it back. */
export interface Consumption extends Row {
  pantryItemId: string
  diaryEntryId: string
  amount: number
}

export interface ShoppingItem extends Row {
  householdId?: string
  name: string
  foodId?: string | null
  amount?: number | null
  unit?: Unit | null
  checked: boolean
  source: 'low' | 'plan' | 'manual'
}

export type KitchenDb = Dexie & {
  pantry: Table<PantryItem, string>
  receipts: Table<Receipt, string>
  memory: Table<ReceiptMemory, string>
  consumption: Table<Consumption, string>
  shopping: Table<ShoppingItem, string>
}

export const KITCHEN_STORES = {
  pantry: 'id, foodId, updatedAt',
  receipts: 'id, takenAt, status',
  memory: 'id, foodId',
  consumption: 'id, pantryItemId, diaryEntryId',
  shopping: 'id, foodId',
} as const

export type KitchenStoreName = keyof typeof KITCHEN_STORES

export function createKitchenDb(name = KITCHEN_DB_NAME): KitchenDb {
  const kdb = new Dexie(name) as KitchenDb
  kdb.version(KITCHEN_SCHEMA_VERSION).stores(KITCHEN_STORES)
  return kdb
}

export const kitchen = createKitchenDb()
