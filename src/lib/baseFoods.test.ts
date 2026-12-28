import { describe, expect, it } from 'vitest'
import { BASE_FOODS_TEXT, STAPLES } from '../data/baseFoods'
import { baseKey, parseBaseFoods } from './baseFoods'
import { buildFoodIndex, searchFoods } from './foodSearch'
import { checkEnergy } from './macros'

const foods = parseBaseFoods()
// alcohol carries energy that the macros do not show; so does fibre where there is much of it
const EXEMPT = new Set(['Bier', 'Weizenbier', 'Weißwein', 'Rotwein', 'Rosé', 'Sekt', 'Aperol Spritz', 'Schnaps', 'Whisky', 'Rum', 'Gin', 'Likör', 'Glühwein', 'Artischocke', 'Artischocken (eingelegt)', 'Weizenkleie'])

describe('built-in food database', () => {
  it('reads every data line and has no duplicate ids', () => {
    const lines = BASE_FOODS_TEXT.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#'))
    expect(foods).toHaveLength(lines.length)
    expect(foods.length).toBeGreaterThan(700)
    const keys = foods.map((f) => f.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('has values that add up: calories near 4P + 4C + 9F, and macros within 100 g', () => {
    const bad = foods
      .filter((f) => !EXEMPT.has(f.name))
      .filter((f) => !checkEnergy(f.per100).ok || f.per100.protein + f.per100.carbs + f.per100.fat > 100.5 || (f.per100.sugar ?? 0) > f.per100.carbs + 0.5 || (f.per100.satFat ?? 0) > f.per100.fat + 0.5)
      .map((f) => `${f.name}: ${JSON.stringify(f.per100)}`)
    expect(bad).toEqual([])
  })

  it('has every staple under its name', () => {
    const names = new Set(foods.map((f) => f.name))
    expect([...STAPLES].filter((n) => !names.has(n))).toEqual([])
  })

  it('has one entry per food, not one per recipe', () => {
    const pasta = foods.filter((f) => /eifrei|teigwaren/i.test(f.name))
    expect(pasta).toEqual([])
    expect(foods.some((f) => /mürbeteig|kuchenboden/i.test(f.name))).toBe(false)
  })

  it('has sane portions', () => {
    for (const f of foods) for (const s of f.servings ?? []) expect(s.grams, `${f.name} ${s.name}`).toBeGreaterThan(0)
    expect(foods.find((f) => f.name === 'Ei')?.servings?.[0]).toEqual({ name: '1 Stück', grams: 60 })
  })

  it('is found by the names people use, also Austrian ones', () => {
    const idx = buildFoodIndex(foods.map((f) => ({ id: f.key, name: f.name, synonyms: f.synonyms })))
    const names = new Map(foods.map((f) => [f.key, f.name]))
    const top = (q: string) => searchFoods(idx, q, new Map(), 5).map((id) => names.get(id))
    expect(top('Topfen')).toContain('Magerquark')
    expect(top('paradeiser')).toContain('Tomate')
    expect(top('hafer')).toContain('Haferflocken')
    expect(top('Semmel')[0]).toBe('Semmel')
    expect(top('nutella')).toContain('Nuss-Nougat-Creme')
    for (const q of ['Nudeln', 'penne', 'Fusilli', 'Teigwaren']) expect(top(q), q).toContain('Nudeln (gekocht)')
  })

  it('derives stable keys from names', () => {
    expect(baseKey('Käsekrainer')).toBe('base-kasekrainer')
    expect(baseKey('Thunfisch (Dose, naturell)')).toBe('base-thunfisch-dose-naturell')
  })
})
