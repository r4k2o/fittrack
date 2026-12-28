import { describe, expect, it } from 'vitest'
import { DISHES } from '../data/dishes'
import { builtInFoods, catalogue, dishId, isMain, isPrep, pairOf, picOf } from './dishes'
import { recipeTotals } from './recipes'
import { shopInfo } from './shopping'

const all = [...catalogue().values()]
const per = (id: string) => recipeTotals(catalogue().get(id)!, builtInFoods()).perServing

describe('the catalogue', () => {
  it('has every dish once, with all of its ingredients', () => {
    expect(all).toHaveLength(DISHES.length)
    for (const d of DISHES) expect(catalogue().get(dishId(d.name))?.ingredients, d.name).toHaveLength(d.items.split(';').length)
  })

  it('knows where in the shop each ingredient is', () => {
    for (const r of all) for (const i of r.ingredients) expect(shopInfo().has(i.foodId), `${r.name}: ${i.foodId}`).toBe(true)
    for (const id of shopInfo().keys()) expect(builtInFoods().has(id), id).toBe(true)
  })

  it('fills up: main dishes have the energy of a meal and protein to match', () => {
    for (const r of all.filter(isMain)) {
      const { kcal, protein } = per(r.id)
      expect(kcal, r.name).toBeGreaterThan(450)
      expect(kcal, r.name).toBeLessThan(900)
      expect(protein, r.name).toBeGreaterThanOrEqual(22)
    }
  })

  it('is vegetarian', () => {
    // meat and fish only ever in their plant versions
    const meat = /huhn|hähn|rind|schwein|faschiert|speck|schinken|wurst|würst|lachs|thunfisch|pute|cevapcici|laberl|kebap|nugget/i
    for (const r of all) for (const i of r.ingredients) {
      const { name } = builtInFoods().get(i.foodId)!
      if (meat.test(name)) expect(name, r.name).toMatch(/vegan|vegetar|veggie|plant/i)
    }
  })

  it('is mostly quick, with enough to cook ahead', () => {
    const mains = all.filter(isMain)
    expect(mains.filter((r) => r.minutes! <= 20).length).toBeGreaterThan(mains.length / 2)
    expect(mains.filter(isPrep).length).toBeGreaterThanOrEqual(12)
    // cooked rice does not keep long
    for (const r of mains.filter((x) => x.ingredients.some((i) => /reis/i.test(builtInFoods().get(i.foodId)!.name)))) expect(r.keepDays ?? 0, r.name).toBeLessThanOrEqual(3)
  })

  it('names real partners and has steps and a picture for each dish', () => {
    for (const r of all) {
      expect(r.steps!.length, r.name).toBeGreaterThan(0)
      expect(picOf(r.id), r.name).toBeTruthy()
      const pair = pairOf(r.id)
      if (pair) expect(catalogue().has(pair.recipeId), r.name).toBe(true)
    }
  })
})
