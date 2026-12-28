import { describe, expect, it } from 'vitest'
import type { Food } from '../db'
import { builtInFoods, catalogue } from './dishes'
import { buyAmount, cookAmount, listAsText, shopInfoOf, shoppingLines, type ShopPick } from './shopping'

const foods = builtInFoods()
const recipe = (name: string) => [...catalogue().values()].find((r) => r.name === name)!
const pick = (name: string, portions: number, bought?: ShopPick['bought']): ShopPick => ({ id: name, recipe: recipe(name), portions, bought })
const idOf = (name: string) => [...foods.values()].find((f) => f.name === name)!.id

describe('the shopping list', () => {
  it('says how much to buy', () => {
    expect(buyAmount(400, { name: 'Dose', grams: 400 })).toBe('400 g · 1 Dose')
    expect(buyAmount(430, { name: 'Dose', grams: 400 })).toBe('430 g · 1 Dose')
    expect(buyAmount(700, { name: 'Dose', grams: 400 })).toBe('700 g · 2 Dosen')
    expect(buyAmount(180, { name: 'Stück', grams: 60 })).toBe('3 Stück')
    expect(buyAmount(12)).toBe('12 g')
  })

  it('counts at the stove what is not worth weighing', () => {
    expect(cookAmount(8, { name: 'Zehe', grams: 4 })).toBe('8 g · 2 Zehen')
    expect(cookAmount(40, { name: 'Stück', grams: 80 })).toBe('40 g · ½ Stück')
    expect(cookAmount(120, { name: 'Stück', grams: 80 })).toBe('120 g · 1½ Stück')
    expect(cookAmount(243, { name: 'Dose', grams: 400 })).toBe('245 g')
  })

  it('adds up what two dishes need', () => {
    const [a, b] = ['Spaghetti Bolognese', 'Burrito-Bowl mit Faschiertem'].map((n) => pick(n, recipe(n).servings))
    const shared = a.recipe.ingredients.find((i) => b.recipe.ingredients.some((j) => j.foodId === i.foodId))!
    const other = b.recipe.ingredients.find((i) => i.foodId === shared.foodId)!
    const line = shoppingLines([a, b], foods).filter((l) => l.foodId === shared.foodId)
    expect(line).toHaveLength(1)
    expect(line[0].grams).toBeCloseTo(shared.grams + other.grams)
    expect(line[0].dishes).toHaveLength(2)
  })

  it('shrinks and grows with the portions still to cook', () => {
    const tofu = idOf('Tofu natur')
    const r = [...catalogue().values()].find((x) => x.ingredients.some((i) => i.foodId === tofu) && x.servings > 1)!
    const grams = (portions: number) => shoppingLines([pick(r.name, portions)], foods).find((l) => l.foodId === tofu)!.grams
    expect(grams(r.servings / 2)).toBeCloseTo(grams(r.servings) / 2)
  })

  it('keeps bought things ticked, and asks for the rest when more is cooked', () => {
    const r = recipe('Chili sin Carne')
    const first = r.ingredients[0].foodId
    const of = (portions: number) => shoppingLines([pick(r.name, portions, { [first]: 4 })], foods).filter((l) => l.foodId === first)
    expect(of(4).map((l) => l.done)).toEqual([true])
    expect(of(6).map((l) => [l.done, Math.round(l.grams)])).toEqual([
      [false, Math.round(r.ingredients[0].grams / 2)],
      [true, Math.round(r.ingredients[0].grams)],
    ])
  })

  it('goes by the aisles and folds away what is always at home', () => {
    const lines = shoppingLines([pick('Spaghetti Bolognese', 4)], foods)
    const oil = lines.find((l) => l.aisle === 'Vorrat')!
    expect(lines.at(-1)!.aisle).toBe('Vorrat')
    expect(shoppingLines([pick('Spaghetti Bolognese', 4)], foods, { [oil.foodId]: false }).find((l) => l.foodId === oil.foodId)!.aisle).not.toBe('Vorrat')
    const text = listAsText(lines, ['Klopapier'])
    expect(text).toContain('Spaghetti')
    expect(text).toContain('- Klopapier')
    expect(text).not.toContain(oil.label)
  })

  it('finds a place for foods of the user', () => {
    const at = (name: string) => shopInfoOf({ id: 'x', name } as Food).aisle
    expect(['Skyr natur', 'Veganes Gulasch', 'Mini-Paprika', 'Erbsen TK', 'Vollkorntoast', 'Rapsöl', 'Irgendwas'].map(at)).toEqual(['Kühlregal', 'Fleischersatz & Tofu', 'Obst & Gemüse', 'Tiefkühl', 'Brot', 'Vorrat', 'Sonstiges'])
  })
})
