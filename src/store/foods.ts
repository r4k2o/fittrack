import { db, newRow, type Food, type Nutrients, type Serving } from '../db'
import { checkEnergy } from '../lib/macros'
import { BASE_FOODS_VERSION } from '../data/baseFoods'
import { BASE_LIST_NAME, parseBaseFoods } from '../lib/baseFoods'
import { everydayName } from '../lib/foodImport'
import { getSetting, setSetting } from './settings'

export async function findByBarcode(code: string): Promise<Food | undefined> {
  return db.foods.where('barcode').equals(code).first()
}

export interface NewFood {
  name: string
  brand?: string
  barcode?: string
  source: Food['source']
  per100: Nutrients
  servings?: Serving[]
  synonyms?: string[]
  packageAmount?: number
  packageUnit?: 'g' | 'ml'
}

/** Saves a scanned or hand-made food. A barcode that already exists updates that food. */
export async function saveFood(input: NewFood): Promise<Food> {
  const flagged = !checkEnergy(input.per100).ok
  return db.transaction('rw', db.foods, async () => {
    const existing = input.barcode ? await db.foods.where('barcode').equals(input.barcode).first() : undefined
    if (existing) {
      const updated: Food = {
        ...existing,
        ...input,
        servings: input.servings ?? existing.servings,
        flagged,
        updatedAt: new Date().toISOString(),
      }
      await db.foods.put(updated)
      return updated
    }
    const food = newRow<Food>({ ...input, servings: input.servings ?? [], flagged })
    await db.foods.add(food)
    return food
  })
}

export async function updateFood(food: Food): Promise<void> {
  await db.foods.put({ ...food, flagged: !checkEnergy(food.per100).ok, updatedAt: new Date().toISOString() })
}

export async function deleteFood(id: string): Promise<void> {
  await db.foods.delete(id)
}

/** Most recently logged foods first. */
export async function recentFoods(limit = 20): Promise<Food[]> {
  const out: Food[] = []
  await db.foods
    .orderBy('lastUsedAt')
    .reverse()
    .until(() => out.length >= limit)
    .each((f) => {
      if (f.lastUsedAt) out.push(f)
    })
  return out
}

/** Scanned and hand-made foods, by name. */
export async function myFoods(): Promise<Food[]> {
  const rows = await db.foods.where('source').anyOf('off', 'custom').toArray()
  return rows.sort((a, b) => a.name.localeCompare(b.name))
}

export interface ListFood {
  key: string
  name: string
  per100: Nutrients
  synonyms?: string[]
  servings?: Serving[]
  /** Curated values: no energy warning, whatever the macros add up to (alcohol, for one). */
  trusted?: boolean
}

/**
 * Replaces the imported food list. Ids are derived from each row's key, so importing
 * the same table again keeps the links from recent foods and the diary intact.
 */
export async function importFoodList(rows: readonly ListFood[], listName: string): Promise<number> {
  const now = new Date().toISOString()
  const foods: Food[] = rows.map((r) => ({
    id: `list:${r.key}`,
    name: r.name,
    source: 'list',
    per100: r.per100,
    servings: r.servings ?? [],
    ...(r.synonyms?.length ? { synonyms: r.synonyms } : {}),
    flagged: r.trusted ? false : !checkEnergy(r.per100).ok,
    createdAt: now,
    updatedAt: now,
  }))
  await db.transaction('rw', db.foods, db.settings, async () => {
    const keep = new Set(foods.map((f) => f.id))
    const old = await db.foods.where('source').equals('list').toArray()
    const usage = new Map(old.map((f) => [f.id, f]))
    await db.foods.bulkDelete(old.filter((f) => !keep.has(f.id)).map((f) => f.id))
    // carry over per-food memory (recent use, last portion) for foods that stay
    await db.foods.bulkPut(
      foods.map((f) => {
        const prev = usage.get(f.id)
        return prev ? { ...f, createdAt: prev.createdAt, lastUsedAt: prev.lastUsedAt, lastPortionG: prev.lastPortionG } : f
      }),
    )
    await setSetting('foodList', { name: listName, count: foods.length, importedAt: now, everydayNames: true })
  })
  return foods.length
}

/**
 * Puts the built-in database in on first start (and when a newer version ships). A food
 * list the person imported themselves is never replaced.
 */
export async function seedBaseFoods(): Promise<void> {
  const have = await getSetting('baseFoodsVersion')
  if (have >= BASE_FOODS_VERSION) return
  const meta = await getSetting('foodList')
  if (meta && meta.name !== BASE_LIST_NAME) {
    await setSetting('baseFoodsVersion', BASE_FOODS_VERSION)
    return
  }
  await importFoodList(parseBaseFoods(), BASE_LIST_NAME)
  await setSetting('baseFoodsVersion', BASE_FOODS_VERSION)
}

/** Gives a list imported by an earlier version its everyday names, once. Ids, use and the diary stay as they are. */
export async function renameListFoods(): Promise<void> {
  await db.transaction('rw', db.foods, db.settings, async () => {
    const meta = await getSetting('foodList')
    if (!meta || meta.everydayNames) return
    const now = new Date().toISOString()
    const list = await db.foods.where('source').equals('list').toArray()
    await db.foods.bulkPut(list.filter((f) => everydayName(f.name) !== f.name).map((f) => ({ ...f, name: everydayName(f.name), updatedAt: now })))
    await setSetting('foodList', { ...meta, everydayNames: true })
  })
}

export async function removeFoodList(): Promise<void> {
  await db.transaction('rw', db.foods, db.settings, async () => {
    await db.foods.where('source').equals('list').delete()
    await setSetting('foodList', null)
  })
}
