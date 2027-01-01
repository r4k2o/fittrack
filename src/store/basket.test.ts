import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { addToBasket, basketItems, itemKcal, logBasket, removeFromBasket } from './basket'
import { saveFood } from './foods'

const DAY = '2026-12-14'

beforeEach(async () => {
  removeFromBasket(basketItems().map((i) => i.key))
  await db.diaryEntries.clear()
  await db.foods.clear()
})

describe('basket', () => {
  it('holds items back until they are logged together', async () => {
    const food = await saveFood({ name: 'Skyr', source: 'custom', per100: { kcal: 60, protein: 11, carbs: 4, fat: 0.2 }, servings: [] })
    addToBasket({ kind: 'food', food, portion: { grams: 200 }, source: 'barcode' }, 'breakfast', DAY)
    addToBasket({ kind: 'quick', quick: { kcal: 300 } }, 'lunch', DAY)
    expect(await db.diaryEntries.count()).toBe(0)
    expect(basketItems().reduce((n, i) => n + itemKcal(i), 0)).toBe(420)

    const entries = await logBasket(basketItems())
    expect(entries.map((e) => [e.name, e.meal, e.macros.kcal, e.source])).toEqual([
      ['Skyr', 'breakfast', 120, 'barcode'],
      ['Quick-Add', 'lunch', 300, 'quick'],
    ])
    expect(basketItems()).toHaveLength(0)
  })

  it('logs nothing twice', async () => {
    addToBasket({ kind: 'quick', quick: { kcal: 100 } }, 'snacks', DAY)
    const rows = [...basketItems()]
    await Promise.all([logBasket(rows), logBasket(rows)])
    expect(await db.diaryEntries.count()).toBe(1)
  })
})
