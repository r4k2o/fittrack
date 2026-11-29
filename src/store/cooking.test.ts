import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db'
import { kitchen } from '../kitchen/db'
import { localDay } from '../lib/dates'
import { checkRecipe, parseRecipes } from '../lib/kitchen'
import { addNeedsToShopping, finishCooking, logCooked, readSpoken, recipeIdeas, startCooking } from './cooking'
import { saveFood } from './foods'
import { addToPantry, itemForFood, shoppingList } from './pantry'
import { getSetting, setSetting } from './settings'

const replies: string[] = []
vi.mock('../adapters/vision', async (orig) => ({
  ...(await orig<typeof import('../adapters/vision')>()),
  askText: vi.fn(async () => replies.shift() ?? '{}'),
}))

const cfg = { provider: 'gemini' as const, model: 'test', key: 'k', limit: 50 }
const per100 = (kcal: number, protein: number) => ({ kcal, protein, carbs: 20, fat: 5 })

beforeEach(async () => {
  await db.delete()
  await db.open()
  await kitchen.delete()
  await kitchen.open()
  replies.length = 0
})

async function stock() {
  const toast = await saveFood({ name: 'Buttertoast', brand: 'ja!', source: 'custom', per100: per100(265, 8), servings: [{ name: '1 Scheibe', grams: 25 }], packageAmount: 500 })
  const nutella = await saveFood({ name: 'Nutella', brand: 'Ferrero', source: 'off', per100: per100(539, 6), packageAmount: 450 })
  const toastOther = await saveFood({ name: 'Toastbrot Vollkorn', brand: 'Andere', source: 'list', per100: per100(240, 9) })
  await addToPantry(toast, 500)
  await addToPantry(nutella, 450)
  return { toast, nutella, toastOther }
}

describe('cooking', () => {
  it('reads a spoken meal against the pantry first', async () => {
    const { toast, nutella } = await stock()
    replies.push(JSON.stringify({ items: [{ name: 'Toast', grams: 50, confidence: 0.8 }, { name: 'Nutella', grams: 30, confidence: 0.9 }] }))
    const items = await readSpoken(cfg, 'Ich habe 2 Toastscheiben mit 30g Nutella gegessen')
    expect(items.map((i) => [i.food?.id, i.seen.grams])).toEqual([
      [toast.id, 50],
      [nutella.id, 30],
    ])
  })

  it('logs a cooked idea as a recipe of pantry foods and takes the ingredients', async () => {
    const { toast, nutella } = await stock()
    replies.push(
      JSON.stringify({
        recipes: [
          {
            name: 'Nutella-Toast',
            prepMinutes: 3,
            cookMinutes: 2,
            ingredients: [
              { pantry: 'Buttertoast', name: 'Toast', grams: 50 },
              { pantry: 'Nutella', name: 'Nutella', grams: 30 },
              { pantry: null, name: 'Banane', grams: 100 },
            ],
            steps: ['Toasten.', 'Bestreichen.'],
          },
        ],
      }),
    )
    const [idea] = await recipeIdeas(cfg, { meal: 'breakfast' })
    expect(idea.missing.map((m) => m.name)).toEqual(['Banane'])
    const entry = await logCooked(idea, 'breakfast', localDay())
    expect(entry?.grams).toBe(80)
    expect(entry?.macros.kcal).toBe(Math.round(265 * 0.5 + 539 * 0.3))
    expect((await itemForFood(toast.id))?.remaining).toBe(450)
    expect((await itemForFood(nutella.id))?.remaining).toBe(420)

    expect(await addNeedsToShopping([idea])).toBe(1)
    expect((await shoppingList()).map((s) => [s.name, s.amount])).toEqual([['Banane', 100]])
  })

  it('learns personal cooking time from the timer', async () => {
    await startCooking('Dal', 20)
    const started = new Date((await getSetting('cooking'))!.startedAt).getTime()
    expect(await finishCooking(started + 30 * 60_000)).toBe(30)
    expect(await getSetting('cookRatios')).toEqual([1.5])
    expect(await getSetting('cooking')).toBeNull()
    // a timer left running for a day teaches nothing
    await startCooking('Dal', 20)
    const again = new Date((await getSetting('cooking'))!.startedAt).getTime()
    expect(await finishCooking(again + 24 * 3600_000)).toBeNull()
    expect(await getSetting('cookRatios')).toEqual([1.5])
  })

  it('checks a plan meal against what is at home', async () => {
    await stock()
    await setSetting('kitchenProfile', { diet: 'vegetarian', allergies: [], dislikes: [], appliances: ['toaster'], set: true })
    const [r] = parseRecipes(JSON.stringify({ recipes: [{ name: 'Toast', ingredients: [{ pantry: 'Buttertoast', name: 'Toast', grams: 600 }], steps: ['Toasten.'] }] }))
    const c = checkRecipe(r, await kitchen.pantry.toArray(), new Map((await db.foods.toArray()).map((f) => [f.id, f])))
    expect(c.missing).toHaveLength(1)
    expect(c.missing[0]).toMatchObject({ have: 500, grams: 600 })
  })
})
