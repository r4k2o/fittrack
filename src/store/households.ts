// Households: separate pantries, shopping lists and receipts, for example the own flat
// and the family's kitchen during a few weeks away. One household is active; everything
// the pantry does (receipts, scans, what a diary entry takes out) happens in that one.
//
// The list lives in settings. Pantry rows without a household belong to "home", the
// household every installation starts with, so data from before households stays put.

import { kitchen, type Household } from '../kitchen/db'
import { getSetting, setSetting } from './settings'

export const HOME_ID = 'home'
export const MAX_NAME = 30

/** The household a row belongs to; older rows have none and belong to home. */
export const householdOf = (row: { householdId?: string }): string => row.householdId ?? HOME_ID

export async function listHouseholds(): Promise<Household[]> {
  const list = await getSetting('households')
  return list.length ? list : [{ id: HOME_ID, name: 'Zuhause' }]
}

/** The active household, falling back to the first if the stored one is gone. */
export async function activeHouseholdId(): Promise<string> {
  const [list, active] = await Promise.all([listHouseholds(), getSetting('activeHousehold')])
  return list.some((h) => h.id === active) ? active : list[0].id
}

export async function switchHousehold(id: string): Promise<void> {
  if ((await listHouseholds()).some((h) => h.id === id)) await setSetting('activeHousehold', id)
}

const clean = (name: string) => name.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME)

/** Creates a household and makes it the active one. An existing name is reused, not doubled. */
export async function createHousehold(name: string): Promise<Household | null> {
  const n = clean(name)
  if (!n) return null
  const list = await listHouseholds()
  const same = list.find((h) => h.name.toLowerCase() === n.toLowerCase())
  const h = same ?? { id: `h-${crypto.randomUUID().slice(0, 8)}`, name: n }
  if (!same) await setSetting('households', [...list, h])
  await setSetting('activeHousehold', h.id)
  return h
}

export async function renameHousehold(id: string, name: string): Promise<boolean> {
  const n = clean(name)
  const list = await listHouseholds()
  if (!n || list.some((h) => h.id !== id && h.name.toLowerCase() === n.toLowerCase())) return false
  await setSetting('households', list.map((h) => (h.id === id ? { ...h, name: n } : h)))
  return true
}

export interface HouseholdContent {
  items: number
  shopping: number
  receipts: number
}

export async function contentOf(id: string): Promise<HouseholdContent> {
  const [items, shopping, receipts] = await Promise.all([kitchen.pantry.toArray(), kitchen.shopping.toArray(), kitchen.receipts.toArray()])
  return {
    items: items.filter((i) => householdOf(i) === id && i.remaining >= 1).length,
    shopping: shopping.filter((s) => householdOf(s) === id && !s.checked).length,
    receipts: receipts.filter((r) => householdOf(r) === id && r.status !== 'done').length,
  }
}

/**
 * Deletes a household with its pantry, shopping list and unfinished receipts. The last
 * household cannot be deleted. If it was the active one, the first remaining takes over.
 */
export async function deleteHousehold(id: string): Promise<boolean> {
  const list = await listHouseholds()
  if (list.length <= 1 || !list.some((h) => h.id === id)) return false
  await kitchen.transaction('rw', kitchen.pantry, kitchen.shopping, kitchen.receipts, kitchen.consumption, async () => {
    const items = (await kitchen.pantry.toArray()).filter((i) => householdOf(i) === id)
    await kitchen.consumption.where('pantryItemId').anyOf(items.map((i) => i.id)).delete()
    await kitchen.pantry.bulkDelete(items.map((i) => i.id))
    await kitchen.shopping.bulkDelete((await kitchen.shopping.toArray()).filter((s) => householdOf(s) === id).map((s) => s.id))
    await kitchen.receipts.bulkDelete((await kitchen.receipts.toArray()).filter((r) => householdOf(r) === id).map((r) => r.id))
  })
  const rest = list.filter((h) => h.id !== id)
  await setSetting('households', rest)
  if ((await getSetting('activeHousehold')) === id) await setSetting('activeHousehold', rest[0].id)
  return true
}
