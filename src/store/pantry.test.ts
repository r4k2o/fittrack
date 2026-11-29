import { beforeEach, describe, expect, it } from 'vitest'
import { db, type Food } from '../db'
import { kitchen } from '../kitchen/db'
import { localDay, addDays } from '../lib/dates'
import { parseReceipt } from '../lib/receipt'
import { deleteEntries, logFood, restoreEntries, updatePortion } from './diary'
import { saveFood, type NewFood } from './foods'
import { addShopping, addToPantry, itemForFood, setRemaining, shoppingList } from './pantry'
import { applyReceipt, chooseProduct, createReceipt, matchReceipt } from './receipts'
import { saveRecipe } from './recipes'
import { setSetting } from './settings'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await kitchen.delete()
  await kitchen.open()
})

const today = localDay()
const per100 = (kcal: number, protein = 5, carbs = 40, fat = 3) => ({ kcal, protein, carbs, fat })

async function food(name: string, extra: Partial<NewFood> = {}): Promise<Food> {
  return saveFood({ name, source: 'custom', per100: per100(250), ...extra })
}

describe('pantry and diary', () => {
  it('takes what is eaten, gives it back on delete and takes it again on undo', async () => {
    const toast = await food('Buttertoast', { brand: 'ja!', packageAmount: 500, packageUnit: 'g' })
    await addToPantry(toast, 500)
    const entry = await logFood(toast, { grams: 50 }, 'breakfast', today, 'search')
    expect((await itemForFood(toast.id))?.remaining).toBe(450)

    await updatePortion(entry, toast, { grams: 75 })
    expect((await itemForFood(toast.id))?.remaining).toBe(425)

    const rows = await deleteEntries([entry.id])
    expect((await itemForFood(toast.id))?.remaining).toBe(500)
    await restoreEntries(rows)
    expect((await itemForFood(toast.id))?.remaining).toBe(425)
  })

  it('leaves the pantry alone for tomorrow and for foods it does not hold', async () => {
    const toast = await food('Buttertoast', { packageAmount: 500 })
    const other = await food('Apfel')
    await addToPantry(toast, 500)
    await logFood(toast, { grams: 50 }, 'breakfast', addDays(today, 1), 'search')
    await logFood(other, { grams: 150 }, 'snacks', today, 'search')
    expect((await itemForFood(toast.id))?.remaining).toBe(500)
    expect(await kitchen.consumption.count()).toBe(0)
  })

  it('never takes more than is there, and gives back only what it took', async () => {
    const nutella = await food('Nutella', { packageAmount: 450 })
    await addToPantry(nutella, 20)
    const e = await logFood(nutella, { grams: 30 }, 'breakfast', today, 'search')
    expect((await itemForFood(nutella.id))?.remaining).toBe(0)
    await deleteEntries([e.id])
    expect((await itemForFood(nutella.id))?.remaining).toBe(20)
  })

  it('takes a recipe portion out of its ingredients', async () => {
    const pasta = await food('Spaghetti', { packageAmount: 500 })
    const sauce = await food('Tomatensauce', { packageAmount: 400 })
    await addToPantry(pasta, 500)
    await addToPantry(sauce, 400)
    const recipe = await saveRecipe({ name: 'Pasta', servings: 2, cookedWeightG: 1000, ingredients: [{ foodId: pasta.id, grams: 200 }, { foodId: sauce.id, grams: 300 }] })
    // half the dish: 100 g pasta and 150 g sauce
    await logFood({ ...pasta, id: `recipe:${recipe.id}`, name: 'Pasta' }, { grams: 500 }, 'dinner', today, 'recipe')
    expect((await itemForFood(pasta.id))?.remaining).toBe(400)
    expect((await itemForFood(sauce.id))?.remaining).toBe(250)
  })

  it('puts items that run low on the shopping list and ticks them off when bought', async () => {
    const milk = await food('H-Milch', { packageAmount: 1000, packageUnit: 'ml' })
    await addToPantry(milk, 1000, { unit: 'ml' })
    await logFood(milk, { grams: 850 }, 'breakfast', today, 'search')
    let list = await shoppingList()
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ name: 'H-Milch', source: 'low', checked: false })

    await addToPantry(milk, 1000)
    list = await shoppingList()
    expect(list[0].checked).toBe(true)
  })

  it('ticks off entries that only have a name when a matching product comes home', async () => {
    await addShopping('Kokosmilch', null, 'plan', 200, 'ml')
    await addShopping('Eier')
    const coco = await food('Kokosmilch light', { brand: 'Alnatura', packageAmount: 400 })
    await addToPantry(coco, 400)
    const list = await shoppingList()
    expect(list.map((s) => [s.name, s.checked])).toEqual([
      ['Eier', false],
      ['Kokosmilch', true],
    ])
  })

  it('with "only when empty" waits until nothing is left, and removes its entry after a manual refill', async () => {
    await setSetting('pantryWarn', 'empty')
    const rice = await food('Reis', { packageAmount: 1000 })
    const item = await addToPantry(rice, 1000)
    await setRemaining(item.id, 100)
    expect(await shoppingList()).toHaveLength(0)
    await setRemaining(item.id, 0)
    expect(await shoppingList()).toHaveLength(1)
    await setRemaining(item.id, 800)
    expect(await shoppingList()).toHaveLength(0)
  })
})

describe('receipt to pantry', () => {
  const answer = JSON.stringify({
    store: 'BILLA',
    date: '2026-11-28',
    total: 9.17,
    items: [
      { raw: 'JA! TOASTBROT 500G', qty: 1, price: 1.49, kind: 'food', name: 'Buttertoast', brand: 'ja!', size: '500 g' },
      { raw: 'BANANEN', qty: 1, price: 1.98, weightKg: 1.1, kind: 'food', name: 'Bananen' },
      { raw: '2 X SKYR NATUR', qty: 2, price: 3.98, kind: 'food', name: 'Skyr natur' },
      { raw: 'TRAGETASCHE', qty: 1, price: 0.2, kind: 'nonfood' },
    ],
  })

  it('matches lines on the phone and online, then fills the pantry and learns each line', async () => {
    const toast = await food('Buttertoast', { brand: 'ja!', packageAmount: 500, packageUnit: 'g' })
    const banana = await saveFood({ name: 'Banane', source: 'list', per100: per100(89, 1, 20, 0) })
    const searched: string[] = []
    const search = async (q: string): Promise<NewFood[]> => {
      searched.push(q)
      return /skyr/i.test(q) ? [{ name: 'Skyr Natur', brand: 'Clever', barcode: '9001234567890', source: 'off', per100: per100(63, 11, 4, 0), packageAmount: 450, packageUnit: 'g' }] : []
    }

    const receipt = await createReceipt(parseReceipt(answer))
    await matchReceipt(receipt.id, { search })
    let r = (await kitchen.receipts.get(receipt.id))!
    expect(r.status).toBe('review')
    expect(r.lines.map((l) => l.matchedBy)).toEqual(['local', 'list', 'off', null])
    expect(r.lines[0]).toMatchObject({ foodId: toast.id, confidence: 1, packageAmount: 500 })
    expect(r.lines[1].foodId).toBe(banana.id)
    // a branded product for a line without a brand is offered, but marked for checking
    expect(r.lines[2].confidence).toBeLessThan(0.8)
    expect(searched).toEqual(['Skyr natur'])

    const result = await applyReceipt(receipt.id)
    expect(result).toEqual({ added: 3, skipped: 0 })
    expect((await itemForFood(toast.id))?.remaining).toBe(500)
    expect((await itemForFood(banana.id))?.remaining).toBe(1100)
    const skyr = await db.foods.where('barcode').equals('9001234567890').first()
    expect((await itemForFood(skyr!.id))?.remaining).toBe(900)
    expect(await kitchen.memory.count()).toBe(3)

    // the next receipt from the same shop is recognised from memory, without searching
    searched.length = 0
    const again = await createReceipt(parseReceipt(answer))
    await matchReceipt(again.id, { search })
    r = (await kitchen.receipts.get(again.id))!
    expect(r.lines.slice(0, 3).map((l) => l.matchedBy)).toEqual(['memory', 'memory', 'memory'])
    expect(searched).toEqual([])
  })

  it('keeps a product the person chose while the search was still running', async () => {
    const quark = await food('Magerquark', { brand: 'Milbona', packageAmount: 500 })
    const receipt = await createReceipt(parseReceipt(JSON.stringify({ store: 'LIDL', items: [{ raw: 'QUARK MAGER', qty: 1, kind: 'food', name: 'Magerquark' }] })))
    await chooseProduct(receipt.id, 0, quark)
    await matchReceipt(receipt.id, { search: async () => [{ name: 'Magerquark', brand: 'Andere', source: 'off', per100: per100(67), packageAmount: 250 }] })
    const r = (await kitchen.receipts.get(receipt.id))!
    expect(r.lines[0]).toMatchObject({ foodId: quark.id, matchedBy: 'manual' })
  })

  it('skips ticked lines that have no product or no amount', async () => {
    const receipt = await createReceipt(parseReceipt(JSON.stringify({ items: [{ raw: 'SONDERPOSTEN', qty: 1, kind: 'food' }] })))
    await matchReceipt(receipt.id, { online: false })
    expect(await applyReceipt(receipt.id)).toEqual({ added: 0, skipped: 1 })
  })
})
