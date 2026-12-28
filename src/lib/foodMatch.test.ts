import { describe, expect, it } from 'vitest'
import type { Food } from '../db'
import { matchItems, type SeenItem } from './ai'
import { parseBaseFoods } from './baseFoods'
import { everydayName } from './foodImport'
import { buildFoodIndex, searchFoods } from './foodSearch'

// Names and values from the Bundeslebensmittelschlüssel 4.0 (Max Rubner-Institut, CC BY 4.0,
// blsdb.de; energy worked out from the macros). They are the ones that went wrong: the photo
// of a plate of penne was logged as "Gekochte Zwiebelwurst".
const BLS: [name: string, kcal: number, protein: number, carbs: number, fat: number][] = [
  ['Gekochte Zwiebelwurst', 314, 17.6, 0.2, 27],
  ['Buchweizen gekocht', 115, 4.4, 21, 1],
  ['Hirse gekocht', 139, 4.7, 26.8, 1.2],
  ['Amaranth gekocht', 119, 4.5, 19.9, 1.8],
  ['Ausgezogene Nudeln/Knienudeln (Hefeteig) frittiert', 421, 9.9, 55, 17.1],
  ['Teigwaren eifrei, roh', 346, 12.4, 68.8, 1.6],
  ['Teigwaren eifrei, gekocht', 146, 5.4, 28.7, 0.7],
  ['Eierteigwaren gekocht', 131, 5.2, 24.7, 0.9],
  ['Vollkornteigwaren eifrei, gekocht', 130, 5.4, 22.6, 1.1],
  ['Eierteigwaren mit Bologneser Sauce', 163, 8.3, 13.9, 8],
  ['Reisnudeln gekocht', 91, 1.9, 20.4, 0.1],
  ['Basmatireis roh', 354, 9.2, 76.7, 1],
  ['Reis gekocht', 112, 2.5, 24.6, 0.2],
  ['Reis unpoliert, gekocht', 128, 3, 26.3, 0.9],
  ['Tomatensauce italienische Art', 54, 1.1, 3.5, 3.6],
  ['Thunfisch in Tomatensauce, Konserve', 126, 11.9, 6.6, 5.6],
  ['Broccoli gekocht', 33, 3.3, 2.5, 0.5],
  ['Broccoli tiefgefroren, gekocht', 33, 2.3, 2.5, 0.7],
  ['Blumenkohl gekocht', 41, 1.9, 5.1, 0.9],
  ['Tomate roh', 20, 0.9, 3.2, 0.1],
  ['Tomate getrocknet', 262, 12.2, 41.7, 1.4],
  ['Hafer Flocken', 348, 13.2, 53.3, 6.7],
  ['Haferflocken-Nussplätzchen', 517, 9.7, 37.9, 35.2],
  ['Parmaschinken', 304, 26.7, 0.1, 21.8],
  ['Pfannkuchen/Eierkuchen, ungesüßt, mit Milch 1,5 % Fett, gebraten', 211, 8.8, 31.6, 5],
  ['Berliner/Pfannkuchen/Krapfen (Hefeteig) frittiert, ungefüllt', 355, 7.8, 40.7, 17.3],
  ['Hähnchen Brustfilet, roh', 109, 23.2, 0, 1.8],
  ['Hähnchen Brust, ohne Haut, gebraten ohne Fett (Pfanne)', 136, 29.3, 0, 2.1],
  ['Pute Brust, ohne Haut, gebraten ohne Fett (Pfanne)', 148, 33.7, 0, 1.4],
  ['Hühnerbrühe', 5, 0.5, 0, 0.3],
  ['Weizenbrötchen', 280, 10.1, 54, 1.8],
  ['Haferbrötchen', 301, 10.5, 52, 4.5],
  ['Brötchen (Blätterteig)', 425, 4.2, 28.6, 32.2],
  ['Matjes-Brötchen', 184, 11.9, 15.2, 8.2],
  ['Brötchen mit Fleischkäse', 281, 13.8, 18.4, 16.6],
  ['Zwiebelkuchen ohne Speck', 169, 4.9, 17, 8.6],
  ['Lachs geräuchert (Räucherlachs)', 168, 21.2, 0.2, 9.2],
  ['Lachs gebraten ohne Fett (Pfanne)', 208, 23.6, 0, 12.6],
  ['Rucola roh', 21, 3.6, 0, 0.4],
  ['Erdnussbutter/Erdnusscreme', 606, 24.1, 16.1, 47.8],
  ['Butter gesalzen', 732, 1.2, 0.6, 80.6],
]

const asFood = (f: Pick<Food, 'name' | 'per100'> & Partial<Food>): Food => ({ id: f.name, source: 'list', servings: [], createdAt: 'x', updatedAt: 'x', ...f })
const bls = BLS.map(([name, kcal, protein, carbs, fat]) => asFood({ name, per100: { kcal, protein, carbs, fat } }))
const base = parseBaseFoods().map((f) => asFood({ ...f, id: f.key }))

const PASTA = ['Penne', 'Spaghetti', 'Fusilli', 'Rigatoni', 'Farfalle', 'Tagliatelle', 'Makkaroni', 'Bandnudeln', 'Linguine', 'Nudeln', 'Pasta', 'Teigwaren']

const match = (seen: string | Partial<SeenItem>, foods: readonly Food[]) =>
  matchItems([{ name: '', grams: 100, confidence: 0.9, ...(typeof seen === 'string' ? { name: seen } : seen) }], foods)[0]

describe('matching what was seen or said to a food', () => {
  it('finds cooked pasta for every kind of pasta, in a food table and in the built-in list', () => {
    for (const kind of PASTA)
      for (const name of [kind, `${kind} gekocht`]) {
        expect(match(name, bls).food?.name, `${name}, BLS`).toBe('Teigwaren eifrei, gekocht')
        expect(match(name, base).food?.name, `${name}, built-in`).toMatch(/^(Nudeln|Spaghetti) \(gekocht\)$/)
      }
  })

  it('offers other pasta to switch to', () => {
    expect(match({ name: 'Penne gekocht', kcal: 155 }, bls).alternatives.slice(0, 3).map((f) => f.name)).toEqual(expect.arrayContaining(['Eierteigwaren gekocht', 'Vollkornteigwaren eifrei, gekocht']))
  })

  it('works the same once the list says Nudeln', () => {
    const renamed = bls.map((f) => ({ ...f, name: everydayName(f.name) }))
    for (const kind of PASTA) expect(match(`${kind} gekocht`, renamed).food?.name, kind).toBe('Nudeln eifrei, gekocht')
  })

  it('never takes a food only because it is prepared the same way', () => {
    const m = match('Penne gekocht', bls)
    expect([m.food, ...m.alternatives].map((f) => f?.name).join()).not.toMatch(/wurst|weizen|Hirse|Amaranth/)
    expect(match('Gyoza gekocht', bls)).toMatchObject({ food: null, alternatives: [] })
    expect(match('Gebratenes', bls).food).toBeNull()
  })

  it.each([
    ['Vollkornnudeln gekocht', 'Vollkornteigwaren eifrei, gekocht'],
    ['Reisnudeln gekocht', 'Reisnudeln gekocht'],
    ['Spaghetti Bolognese', 'Eierteigwaren mit Bologneser Sauce'],
    ['Basmatireis gekocht', 'Reis gekocht'],
    ['Vollkornreis gekocht', 'Reis unpoliert, gekocht'],
    ['Tomatensoße', 'Tomatensauce italienische Art'],
    ['Brokkoli gekocht', 'Broccoli gekocht'],
    ['Karfiol gekocht', 'Blumenkohl gekocht'],
    ['Paradeiser', 'Tomate roh'],
    ['Haferflocken', 'Hafer Flocken'],
    ['Palatschinken', 'Pfannkuchen/Eierkuchen, ungesüßt, mit Milch 1,5 % Fett, gebraten'],
    ['Hähnchenbrust gebraten', 'Hähnchen Brust, ohne Haut, gebraten ohne Fett (Pfanne)'],
    ['Hühnerbrust gegrillt', 'Hähnchen Brust, ohne Haut, gebraten ohne Fett (Pfanne)'],
    ['Putenbrust gebraten', 'Pute Brust, ohne Haut, gebraten ohne Fett (Pfanne)'],
    ['Semmel', 'Weizenbrötchen'],
    ['Brötchen', 'Weizenbrötchen'],
    ['Haferbrötchen', 'Haferbrötchen'],
    ['Lachsfilet gebraten', 'Lachs gebraten ohne Fett (Pfanne)'],
    ['Räucherlachs', 'Lachs geräuchert (Räucherlachs)'],
    ['Erdnussbutter', 'Erdnussbutter/Erdnusscreme'],
  ])('%s is %s', (seen, food) => {
    expect(match(seen, bls).food?.name).toBe(food)
  })

  it('leaves out what a food is made without, and words that only end the same', () => {
    expect(match('Speck gebraten', bls).food).toBeNull()
    expect(match('Cola', bls).food).toBeNull()
  })

  it('uses the other names when the first one is unknown', () => {
    expect(match('Orecchini della casa', bls).food).toBeNull()
    expect(match({ name: 'Orecchini della casa', also: ['Nudeln gekocht', 'Teigwaren'] }, bls).food?.name).toBe('Teigwaren eifrei, gekocht')
  })

  it('uses the usual energy to choose between versions, and says when nothing comes close', () => {
    expect(match({ name: 'Tomaten', kcal: 18 }, bls).food?.name).toBe('Tomate roh')
    expect(match({ name: 'Tomaten', kcal: 260 }, bls).food?.name).toBe('Tomate getrocknet')
    expect(match({ name: 'Penne gekocht', kcal: 155 }, bls).unsure).toBeUndefined()
    expect(match({ name: 'Rucola', kcal: 400 }, bls)).toMatchObject({ food: { name: 'Rucola roh' }, unsure: true })
  })

  it('prefers what the user eats anyway between equal foods', () => {
    const own = asFood({ name: 'Nudeln gekocht', id: 'own', source: 'custom', per100: { kcal: 150, protein: 5, carbs: 30, fat: 1 } })
    expect(match('Penne gekocht', [...bls, own]).food?.id).toBe('own')
    const used = base.map((f) => (f.name === 'Spaghetti (gekocht)' ? { ...f, lastUsedAt: '2026-12-01T00:00:00.000Z' } : f))
    expect(match('Penne gekocht', used).food?.name).toBe('Spaghetti (gekocht)')
  })
})

describe('searching a food table by everyday words', () => {
  const index = buildFoodIndex(bls)
  const find = (q: string) => searchFoods(index, q, new Map())

  it('lists pasta for any kind of pasta', () => {
    for (const kind of PASTA) expect(find(kind).slice(0, 4), kind).toContain('Teigwaren eifrei, gekocht')
    expect(find('nud')).toContain('Teigwaren eifrei, gekocht')
    expect(find('penne gekocht')[0]).toBe('Teigwaren eifrei, gekocht')
  })

  it('puts the food before dishes with it, and never searches by preparation alone', () => {
    expect(find('hühnerbrust')[0]).toBe('Hähnchen Brust, ohne Haut, gebraten ohne Fett (Pfanne)')
    expect(find('tomatensauce')[0]).toBe('Tomatensauce italienische Art')
    expect(find('xyzq gekocht')).toEqual([])
    expect(find('zwiebelwurst')).toEqual(['Gekochte Zwiebelwurst'])
    expect(find('gekocht').length).toBeGreaterThan(5)
  })
})
