import { beforeEach, describe, expect, it } from 'vitest'
import { db, type Food } from '../db'
import { kitchen } from '../kitchen/db'
import { localDay } from '../lib/dates'
import { parseReceipt } from '../lib/receipt'
import { logFood } from './diary'
import { saveFood } from './foods'
import { activeHouseholdId, contentOf, createHousehold, deleteHousehold, HOME_ID, listHouseholds, renameHousehold, switchHousehold } from './households'
import { addShopping, addToPantry, itemForFood, pantryItems, shoppingList } from './pantry'
import { applyReceipt, createReceipt, matchReceipt, openReceipts } from './receipts'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await kitchen.delete()
  await kitchen.open()
})

const per100 = { kcal: 260, protein: 8, carbs: 48, fat: 3 }
const food = (name: string, extra = {}): Promise<Food> => saveFood({ name, source: 'custom', per100, packageAmount: 500, ...extra })

describe('households', () => {
  it('starts with one home household and keeps the pantry of each one apart', async () => {
    expect(await listHouseholds()).toEqual([{ id: HOME_ID, name: 'Zuhause' }])
    const toast = await food('Buttertoast')
    await addToPantry(toast, 500)
    await addShopping('Nudeln')

    const family = await createHousehold('Familie')
    expect(family?.name).toBe('Familie')
    expect(await activeHouseholdId()).toBe(family!.id)
    expect(await pantryItems()).toEqual([])
    expect(await shoppingList()).toEqual([])

    await addToPantry(toast, 300)
    await addShopping('Milch')
    expect((await itemForFood(toast.id))?.remaining).toBe(300)

    // eating in the family kitchen takes from the family's toast only
    await logFood(toast, { grams: 50 }, 'breakfast', localDay(), 'search')
    expect((await itemForFood(toast.id))?.remaining).toBe(250)
    await switchHousehold(HOME_ID)
    expect((await itemForFood(toast.id))?.remaining).toBe(500)
    expect((await shoppingList()).map((s) => s.name)).toEqual(['Nudeln'])
  })

  it('treats rows from before households as home, and reuses a name instead of doubling it', async () => {
    const toast = await food('Buttertoast')
    await kitchen.pantry.add({ id: 'old', foodId: toast.id, name: 'Buttertoast', unit: 'g', packageAmount: 500, remaining: 400, createdAt: '', updatedAt: '' })
    expect((await pantryItems()).map((i) => i.id)).toEqual(['old'])
    const a = await createHousehold('Familie')
    const b = await createHousehold(' familie ')
    expect(b?.id).toBe(a?.id)
    expect(await listHouseholds()).toHaveLength(2)
    expect(await createHousehold('   ')).toBeNull()
    expect(await renameHousehold(a!.id, 'Zuhause')).toBe(false)
    expect(await renameHousehold(a!.id, 'Bei Mama')).toBe(true)
    expect((await listHouseholds()).map((h) => h.name)).toEqual(['Zuhause', 'Bei Mama'])
  })

  it('files a receipt under the household it was scanned in, even if the person has switched since', async () => {
    const toast = await food('Buttertoast', { brand: 'ja!' })
    const family = await createHousehold('Familie')
    const read = parseReceipt(JSON.stringify({ store: 'SPAR', items: [{ raw: 'JA! TOASTBROT 500G', qty: 1, kind: 'food', name: 'Buttertoast', brand: 'ja!', size: '500 g' }] }))
    const receipt = await createReceipt(read)
    await matchReceipt(receipt.id, { online: false })
    expect((await openReceipts()).map((r) => r.id)).toEqual([receipt.id])
    await switchHousehold(HOME_ID)
    expect(await openReceipts()).toEqual([])
    await applyReceipt(receipt.id)
    expect(await pantryItems()).toEqual([])
    expect((await itemForFood(toast.id, family!.id))?.remaining).toBe(500)
  })

  it('deletes a household with its content, never the last one, and moves the active one', async () => {
    const toast = await food('Buttertoast')
    await addToPantry(toast, 500)
    const family = await createHousehold('Familie')
    await addToPantry(toast, 300)
    await logFood(toast, { grams: 50 }, 'breakfast', localDay(), 'search')
    await addShopping('Milch')
    expect(await contentOf(family!.id)).toEqual({ items: 1, shopping: 1, receipts: 0 })

    expect(await deleteHousehold(family!.id)).toBe(true)
    expect(await activeHouseholdId()).toBe(HOME_ID)
    expect(await kitchen.pantry.count()).toBe(1)
    expect(await kitchen.shopping.count()).toBe(0)
    expect(await kitchen.consumption.count()).toBe(0)
    expect(await deleteHousehold(HOME_ID)).toBe(false)
  })
})
