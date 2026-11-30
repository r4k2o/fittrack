// The pantry: what is at home, in grams or millilitres. Receipts and scans add to it;
// diary entries take from it (only for days up to today, so planning tomorrow changes
// nothing), and every withdrawal is recorded, so editing or deleting the entry gives
// the amount back. Items that run low go onto the shopping list by themselves.
//
// The pantry lives in its own database (see kitchen/db.ts). Its writes come after the
// diary's and never block it: if one fails, the diary entry still stands.

import { db, newRow, type DiaryEntry, type Food, type Recipe } from '../db'
import { kitchen, type Consumption, type PantryItem, type ShoppingItem, type Unit } from '../kitchen/db'
import { localDay } from '../lib/dates'
import { nameFit } from '../lib/kitchen'
import { needsRestock, recipeUse } from '../lib/pantry'
import { activeHouseholdId, householdOf } from './households'
import { getSetting } from './settings'

const round1 = (n: number) => Math.round(n * 10) / 10

/** What is at home in the active household (or the one given). */
export async function pantryItems(household?: string): Promise<PantryItem[]> {
  const hid = household ?? (await activeHouseholdId())
  return (await kitchen.pantry.toArray()).filter((i) => householdOf(i) === hid).sort((a, b) => a.name.localeCompare(b.name, 'de'))
}

export async function itemForFood(foodId: string, household?: string): Promise<PantryItem | undefined> {
  const hid = household ?? (await activeHouseholdId())
  return (await kitchen.pantry.where('foodId').equals(foodId).toArray()).find((i) => householdOf(i) === hid)
}

/** The weight of one piece (a slice, an egg, a bar) from the food's servings, when it has one. */
function pieceOf(food: Pick<Food, 'servings'>): number | null {
  const s = food.servings?.find((v) => /scheibe|stück|stk|riegel|\bei\b|eier|piece|slice/i.test(v.name))
  return s && s.grams > 0 ? s.grams : null
}

export interface AddOptions {
  /** Default: the active household. A receipt adds to the household it was scanned in. */
  household?: string
  packageAmount?: number | null
  unit?: Unit
  boughtAt?: string | null
}

/**
 * Adds an amount of a food. A food already in the pantry is topped up instead of
 * listed twice, and open shopping-list entries for it count as bought – also those
 * that only have a name, like "Kokosmilch" from a week plan.
 */
export async function addToPantry(food: Pick<Food, 'id' | 'name' | 'brand' | 'packageAmount' | 'packageUnit' | 'servings'>, amount: number, opts: AddOptions = {}): Promise<PantryItem> {
  const now = new Date().toISOString()
  const hid = opts.household ?? (await activeHouseholdId())
  return kitchen.transaction('rw', kitchen.pantry, kitchen.shopping, async () => {
    const existing = (await kitchen.pantry.where('foodId').equals(food.id).toArray()).find((i) => householdOf(i) === hid)
    const packageAmount = opts.packageAmount ?? existing?.packageAmount ?? food.packageAmount ?? null
    const row: PantryItem = existing
      ? {
          ...existing,
          name: food.name,
          ...(food.brand ? { brand: food.brand } : {}),
          remaining: round1(Math.max(0, existing.remaining) + amount),
          packageAmount,
          boughtAt: opts.boughtAt ?? existing.boughtAt ?? null,
          updatedAt: now,
        }
      : newRow<PantryItem>({
          householdId: hid,
          foodId: food.id,
          name: food.name,
          ...(food.brand ? { brand: food.brand } : {}),
          unit: opts.unit ?? food.packageUnit ?? 'g',
          packageAmount,
          remaining: round1(amount),
          pieceG: pieceOf(food),
          boughtAt: opts.boughtAt ?? null,
          lowAt: null,
        })
    await kitchen.pantry.put(row)
    // bought: entries for this food, and entries by name only ("Kokosmilch" from a plan)
    const open = (await kitchen.shopping.toArray()).filter((s) => householdOf(s) === hid && !s.checked && (s.foodId === food.id || (!s.foodId && nameFit(s.name, `${food.name} ${food.brand ?? ''}`) === 1)))
    for (const s of open) await kitchen.shopping.put({ ...s, checked: true, updatedAt: now })
    return row
  })
}

/** Sets what is left, e.g. after a look into the fridge. */
export async function setRemaining(id: string, remaining: number): Promise<void> {
  const item = await kitchen.pantry.get(id)
  if (!item) return
  const next = { ...item, remaining: round1(Math.max(0, remaining)), updatedAt: new Date().toISOString() }
  await kitchen.pantry.put(next)
  await syncShopping([next])
}

export async function updateItem(item: PantryItem): Promise<void> {
  const next = { ...item, remaining: round1(Math.max(0, item.remaining)), updatedAt: new Date().toISOString() }
  await kitchen.pantry.put(next)
  await syncShopping([next])
}

/** Removes an item and returns it, so an Undo can put it back. */
export async function removeItem(id: string): Promise<PantryItem | undefined> {
  return kitchen.transaction('rw', kitchen.pantry, kitchen.consumption, async () => {
    const item = await kitchen.pantry.get(id)
    await kitchen.pantry.delete(id)
    await kitchen.consumption.where('pantryItemId').equals(id).delete()
    return item
  })
}

export async function restoreItem(item: PantryItem): Promise<void> {
  await kitchen.pantry.put(item)
}

// ---- consumption --------------------------------------------------------------------

/**
 * Takes what diary entries ate out of the pantry: a food directly, a recipe by its
 * ingredients in proportion to the portion. Future days, quick adds and foods that
 * are not in the pantry are left alone. Never takes more than is there.
 */
export async function consumeEntries(entries: readonly DiaryEntry[], today = localDay()): Promise<void> {
  const due = entries.filter((e) => e.date <= today && (e.grams ?? 0) > 0 && (e.foodId || e.recipeId))
  if (!due.length || !(await kitchen.pantry.count())) return
  const hid = await activeHouseholdId()
  const recipeIds = [...new Set(due.map((e) => e.recipeId).filter((id): id is string => !!id))]
  const recipes = new Map((await db.recipes.bulkGet(recipeIds)).filter((r): r is Recipe => !!r).map((r) => [r.id, r]))
  const now = new Date().toISOString()
  const touched = new Map<string, PantryItem>()
  await kitchen.transaction('rw', kitchen.pantry, kitchen.consumption, async () => {
    for (const e of due) {
      const recipe = e.recipeId ? recipes.get(e.recipeId) : undefined
      const uses = e.foodId ? [{ foodId: e.foodId, amount: e.grams ?? 0 }] : recipe ? recipeUse(recipe, e.grams ?? 0) : []
      for (const u of uses) {
        const item = (await kitchen.pantry.where('foodId').equals(u.foodId).toArray()).find((i) => householdOf(i) === hid)
        if (!item || item.remaining <= 0 || u.amount <= 0) continue
        const used = round1(Math.min(item.remaining, u.amount))
        const next = { ...item, remaining: round1(item.remaining - used), updatedAt: now }
        await kitchen.pantry.put(next)
        await kitchen.consumption.add(newRow<Consumption>({ pantryItemId: item.id, diaryEntryId: e.id, amount: used }))
        touched.set(next.id, next)
      }
    }
  })
  await syncShopping([...touched.values()])
}

/**
 * Gives back what deleted or changed diary entries had taken. Returns the ids that had
 * taken something, so an Undo takes it again and nothing else.
 */
export async function releaseEntries(entryIds: readonly string[]): Promise<string[]> {
  if (!entryIds.length) return []
  const now = new Date().toISOString()
  const touched = new Map<string, PantryItem>()
  const released = await kitchen.transaction('rw', kitchen.pantry, kitchen.consumption, async () => {
    const rows = await kitchen.consumption.where('diaryEntryId').anyOf([...entryIds]).toArray()
    for (const c of rows) {
      const item = touched.get(c.pantryItemId) ?? (await kitchen.pantry.get(c.pantryItemId))
      if (!item) continue
      const next = { ...item, remaining: round1(item.remaining + c.amount), updatedAt: now }
      await kitchen.pantry.put(next)
      touched.set(next.id, next)
    }
    await kitchen.consumption.bulkDelete(rows.map((r) => r.id))
    return [...new Set(rows.map((r) => r.diaryEntryId))]
  })
  await syncShopping([...touched.values()])
  return released
}

/** Entries whose deletion gave something back; their Undo takes it again. */
const releasedOnDelete = new Set<string>()

export async function releaseDeleted(entryIds: readonly string[]): Promise<void> {
  for (const id of await releaseEntries(entryIds)) releasedOnDelete.add(id)
}

export async function consumeRestored(entries: readonly DiaryEntry[]): Promise<void> {
  const again = entries.filter((e) => releasedOnDelete.delete(e.id))
  await consumeEntries(again)
}

/** A changed portion: only an entry that had taken from the pantry takes the new amount. */
export async function reconsume(before: DiaryEntry, after: DiaryEntry): Promise<void> {
  if (!(await kitchen.consumption.where('diaryEntryId').equals(before.id).count())) return
  await releaseEntries([before.id])
  await consumeEntries([after])
}

/** Runs a pantry update after a diary write; a failure is logged, never thrown at the diary. */
export async function quietly(task: () => Promise<unknown>): Promise<void> {
  try {
    await task()
  } catch (e) {
    console.warn('Vorrat nicht aktualisiert', e)
  }
}

// ---- shopping list -----------------------------------------------------------------

/**
 * Keeps the automatic part of the shopping list in step with the pantry: an item that
 * needs restocking (per the warning setting) gets an entry; one restocked by hand
 * loses its automatic entry again. Entries added by hand are never touched.
 */
export async function syncShopping(items: readonly PantryItem[]): Promise<void> {
  if (!items.length) return
  const mode = await getSetting('pantryWarn')
  await kitchen.transaction('rw', kitchen.shopping, async () => {
    for (const item of items) {
      const hid = householdOf(item)
      const open = (await kitchen.shopping.where('foodId').equals(item.foodId).toArray()).find((s) => !s.checked && householdOf(s) === hid)
      if (needsRestock(item, mode)) {
        if (!open) await kitchen.shopping.add(newRow<ShoppingItem>({ householdId: hid, name: item.name, foodId: item.foodId, checked: false, source: 'low' }))
      } else if (open?.source === 'low') await kitchen.shopping.delete(open.id)
    }
  })
}

/** Open entries first (oldest first), then the ticked ones. */
export async function shoppingList(household?: string): Promise<ShoppingItem[]> {
  const hid = household ?? (await activeHouseholdId())
  const rows = (await kitchen.shopping.toArray()).filter((s) => householdOf(s) === hid)
  return rows.sort((a, b) => Number(a.checked) - Number(b.checked) || a.createdAt.localeCompare(b.createdAt))
}

export async function addShopping(name: string, foodId: string | null = null, source: ShoppingItem['source'] = 'manual', amount: number | null = null, unit: Unit | null = null): Promise<ShoppingItem | null> {
  const clean = name.trim()
  if (!clean) return null
  const hid = await activeHouseholdId()
  const dupe = (await kitchen.shopping.toArray()).find((s) => householdOf(s) === hid && !s.checked && (foodId ? s.foodId === foodId : s.name.toLowerCase() === clean.toLowerCase()))
  if (dupe) {
    if (amount && (dupe.amount ?? 0) < amount) await kitchen.shopping.put({ ...dupe, amount, unit: unit ?? dupe.unit ?? 'g', updatedAt: new Date().toISOString() })
    return dupe
  }
  const row = newRow<ShoppingItem>({ householdId: hid, name: clean, foodId, checked: false, source, ...(amount ? { amount, unit: unit ?? 'g' } : {}) })
  await kitchen.shopping.add(row)
  return row
}

export async function toggleShopping(id: string): Promise<void> {
  const s = await kitchen.shopping.get(id)
  if (s) await kitchen.shopping.put({ ...s, checked: !s.checked, updatedAt: new Date().toISOString() })
}

export async function removeShopping(ids: readonly string[]): Promise<ShoppingItem[]> {
  return kitchen.transaction('rw', kitchen.shopping, async () => {
    const rows = (await kitchen.shopping.bulkGet([...ids])).filter((r): r is ShoppingItem => !!r)
    await kitchen.shopping.bulkDelete([...ids])
    return rows
  })
}

export async function restoreShopping(rows: readonly ShoppingItem[]): Promise<void> {
  await kitchen.shopping.bulkPut([...rows])
}
