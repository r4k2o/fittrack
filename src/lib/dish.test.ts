import { describe, expect, it } from 'vitest'
import type { Food } from '../db'
import { dishTotals, eatenFoods, partOf, shareText } from './dish'

const food = (id: string, kcal: number, brand?: string): Food => ({ id, name: id, brand, source: 'list', per100: { kcal, protein: 10, carbs: 20, fat: 5, salt: 1 }, servings: [], createdAt: 'x', updatedAt: 'x' })

describe('a dish of several ingredients', () => {
  const parts = [partOf(food('reis', 125), 200), partOf(food('recipe:r1', 80, 'Meins'), 50)]

  it('adds up its ingredients, in the share that was eaten', () => {
    expect(dishTotals(parts)).toEqual({ grams: 250, macros: { kcal: 290, protein: 25, carbs: 50, fat: 12.5, salt: 2.5 } })
    expect(dishTotals(parts, 0.5)).toMatchObject({ grams: 125, macros: { kcal: 145, protein: 12.5 } })
  })

  it('gives its ingredients where foods and recipes are counted', () => {
    const row = { foodId: 'apfel', recipeId: null, grams: 180 }
    expect(eatenFoods([row, { foodId: null, recipeId: null, grams: 125, parts, share: 0.5 }])).toMatchObject([row, { foodId: 'reis', recipeId: null, grams: 100 }, { foodId: null, recipeId: 'r1', grams: 25 }])
  })

  it('names the share', () => {
    expect([0.25, 0.5, 0.75, 1, 0.6].map(shareText)).toEqual(['¼', '½', '¾', 'Alles', '60 %'])
  })
})
