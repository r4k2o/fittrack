import { describe, expect, it } from 'vitest'
import text from '../data/products.txt?raw'
import { parseBaseFoods } from './baseFoods'
import { isValidGtin } from './barcode'
import { buildFoodIndex, searchFoods, type Usage } from './foodSearch'
import { isProduct, parseProducts } from './products'

const products = parseProducts(text)

describe('packaged products', () => {
  it('reads a line', () => {
    const [f] = parseProducts('9100000000012|Bio-Vollmilch|Ja! Natürlich|64|3.4|4.6|3.5|0||2.4|0.1|1 Glas=250|1000ml|Billa,Milch|95')
    expect(f).toMatchObject({
      id: 'product:9100000000012',
      barcode: '9100000000012',
      name: 'Bio-Vollmilch',
      brand: 'Ja! Natürlich',
      source: 'off',
      per100: { kcal: 64, protein: 3.4, carbs: 4.6, fat: 3.5, fibre: 0, satFat: 2.4, salt: 0.1 },
      servings: [{ name: '1 Glas', grams: 250 }],
      packageAmount: 1000,
      packageUnit: 'ml',
      keywords: ['Billa', 'Milch'],
      popularity: 95,
    })
    expect(f.per100.sugar).toBeUndefined()
    expect(isProduct(f.id)).toBe(true)
  })

  it('has thousands of them, each once, with a name, a brand and values that can be', () => {
    expect(products.length).toBeGreaterThan(5000)
    expect(new Set(products.map((f) => f.barcode)).size).toBe(products.length)
    const bad = products.filter((f) => {
      const { kcal, protein, carbs, fat } = f.per100
      return !f.name || !f.brand || !isValidGtin(f.barcode!) || [kcal, protein, carbs, fat].some((n) => !Number.isFinite(n) || n < 0) || protein + carbs + fat > 103 || kcal > 905 || f.servings.some((s) => !(s.grams > 0))
    })
    expect(bad.map((f) => `${f.barcode} ${f.name}`)).toEqual([])
  })
})

describe('search over foods and products', () => {
  const base = parseBaseFoods().map((f) => ({ ...f, id: f.key }))
  const all = [buildFoodIndex(base), buildFoodIndex(products)]
  const byId = new Map([...base, ...products].map((f) => [f.id, f]))
  const top = (q: string, n = 5, usage: ReadonlyMap<string, Usage> = new Map()) =>
    searchFoods(all, q, usage, n).map((id) => {
      const f = byId.get(id)!
      return 'brand' in f && f.brand ? `${f.name} · ${f.brand}` : f.name
    })

  it('puts the plain food first, not something made of it', () => {
    for (const [q, name] of [
      ['milch', 'Milch (1,5 %)'],
      ['mil', 'Milch (1,5 %)'],
      ['hafer', 'Haferflocken'],
      ['ei', 'Ei'],
      ['kartoffel', 'Kartoffeln'],
      ['Erdäpfel', 'Kartoffeln'],
      ['butter', 'Butter'],
      ['banane', 'Banane'],
      ['penne gekocht', 'Nudeln (gekocht)'],
      ['hendl', 'Hühnerbrust (roh)'],
      ['burger', 'Hamburger'],
      ['pizza', 'Pizza Margherita'],
    ])
      expect(top(q)[0], q).toBe(name)
  })

  it('finds a product by its brand, its name and the shop', () => {
    expect(top('nutella')[0]).toMatch(/^Nutella ·/)
    expect(top('red bull')[0]).toMatch(/· Red Bull$/)
    expect(top('milka').every((n) => n.endsWith('· Milka'))).toBe(true)
    expect(top('skyr milbona')[0]).toBe('Skyr natur · Milbona')
    expect(top('hofer skyr')[0]).toMatch(/Skyr/i)
    expect(top('cola')).toContain('Coca-Cola · Coca-Cola')
  })

  it('understands typos and words nobody has', () => {
    expect(top('joghrut')[0]).toBe('Joghurt (3,5 %)')
    expect(top('nutela')[0]).toMatch(/^Nutella ·/)
    expect(top('tiefkühlpizza')[0]).toBe('Pizza Margherita')
    expect(top('xqzwv')).toEqual([])
  })

  it('does not fill the list with versions of one food', () => {
    const names = top('nudeln', 8)
    expect(names.slice(0, 2)).toEqual(['Nudeln (trocken)', 'Nudeln (gekocht)'])
    expect(names.filter((n) => /spaghetti/i.test(n)).length).toBeLessThanOrEqual(3)
  })

  it('brings up what is eaten often', () => {
    const oats = products.find((f) => f.name === 'Haferflocken' && f.brand === 'Crownfield')!
    expect(top('hafer', 5, new Map([[oats.id, { count: 20, daysAgo: 0, own: true }]]))[0]).toBe('Haferflocken · Crownfield')
  })
})
