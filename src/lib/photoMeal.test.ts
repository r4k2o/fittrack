import { describe, expect, it } from 'vitest'
import type { Food } from '../db'
import { doubtOf, matchItems, parseMeal, photoPrompt, type SeenItem } from './ai'
import { parseBaseFoods } from './baseFoods'

const builtIn: Food[] = parseBaseFoods().map((r) => ({ id: r.key, name: r.name, source: 'list', per100: r.per100, servings: r.servings ?? [], synonyms: r.synonyms, createdAt: 'x', updatedAt: 'x' }))
const match = (name: string, kcal: number, more: Partial<SeenItem> = {}) => matchItems([{ name, grams: 50, confidence: 0.9, kcal, ...more }], builtIn)[0]

describe('the question to a meal photo', () => {
  it('needs no description, and then says nothing about one', () => {
    const plain = photoPrompt()
    expect(plain).not.toMatch(/person says|always holds|first result/)
    expect(photoPrompt({ notes: ['  '], always: ' ' })).toBe(plain)
  })

  it('sends what was written, what always holds, and the result a correction is about', () => {
    const p = photoPrompt({ notes: ['200 g Reis', 'das ist "Tofu", kein Huhn'], always: 'Faschiertes ist immer vegan', before: [{ name: 'Hühnerbrust', grams: 119.6 }] })
    expect(p).toContain('always holds for this person: "Faschiertes ist immer vegan"')
    expect(p).toContain(`"200 g Reis", then "das ist 'Tofu', kein Huhn"`)
    // "200 g Reis" is what lies on the plate: read as dry rice it would be three times the energy
    expect(p).toContain('"200 g Reis" is "Reis gekocht"')
    expect(p).toContain('first result was: Hühnerbrust 120 g.')
  })
})

describe('the answer', () => {
  it('has the dish, and tells what is assumed', () => {
    const meal = parseMeal('{"dish":"Salat mit Huhn","scale":"…","items":[{"name":"Olivenöl","size":"-","grams":6,"confidence":0.6,"guess":true,"also":["Öl"],"per100":{"kcal":884,"protein":0,"carbs":0,"fat":100}}]}')
    expect(meal).toEqual({ dish: 'Salat mit Huhn', items: [{ name: 'Olivenöl', grams: 6, confidence: 0.6, also: ['Öl'], kcal: 884, guess: true, per100: { kcal: 884, protein: 0, carbs: 0, fat: 100 } }] })
    expect(parseMeal('{"items":[]}')).toEqual({ dish: '', items: [] })
  })

  it('is read even when a bracket was left out, as a small model did with real plates', () => {
    const broken = '{"dish":"Frühstück {groß}","items":[{"name":"Ei","grams":60,"confidence":0.9},{"name":"Pudding","grams":70,"confidence":0.8,"per100":{"kcal":130,"protein":4.5,"carbs":8,"fat":9}]}'
    expect(parseMeal(broken).items.map((i) => [i.name, i.kcal])).toEqual([['Ei', undefined], ['Pudding', 130]])
    expect(() => parseMeal('{"items":[{"name":')).toThrow()
  })
})

describe('what needs a look', () => {
  it('never takes one sauce for another without saying so', () => {
    expect(match('Knoblauchsauce', 300).food?.name).toBe('Knoblauchsauce')
    for (const [name, kcal] of [['Käsesauce', 200], ['Pfeffersauce', 120], ['Senfsauce', 150]] as const) {
      const m = match(name, kcal)
      expect([name, m.food ? m.unsure : true]).toEqual([name, true])
    }
  })

  it('finds dressings, fats and sides', () => {
    const names = [['Balsamico-Dressing', 280], ['Joghurtdressing', 120], ['Olivenöl für den Salat', 884], ['Pflanzenöl zum Braten', 884], ['Kräuterbutter', 620], ['Ofengemüse', 70], ['Kartoffeln gebacken', 140], ['Veganes Faschiertes gebraten', 190], ['Faschiertes gebraten', 250]] as const
    expect(names.map(([n, k]) => match(n, k).food?.name)).toEqual(['Balsamico-Dressing', 'Salatdressing (Joghurt)', 'Olivenöl', 'Rapsöl', 'Kräuterbutter', 'Grillgemüse', 'Ofenkartoffeln', 'Veganes Hack', 'Hackfleisch gemischt'])
    expect(names.every(([n, k]) => !match(n, k).unsure)).toBe(true)
  })

  it('finds the vegan version when the description says so', () => {
    const names = [['Hackfleisch vegan', 190], ['Veganes Faschiertes gebraten', 190], ['Soja-Fleischersatz vegan gebraten', 150], ['Veganer Fleischersatz aus Soja gebraten', 150], ['Veganes Hähnchen gebraten', 160], ['Veganer Reibekäse', 270]] as const
    expect(names.map(([n, k]) => match(n, k).food?.name)).toEqual(['Veganes Hack', 'Veganes Hack', 'Vegane Hühnerstreifen', 'Vegane Hühnerstreifen', 'Vegane Hühnerstreifen', 'Veganer Käse'])
  })

  it('tells raw and dry food from cooked food', () => {
    const names = [['Reis gekocht', 130], ['Reis roh', 350], ['Nudeln roh', 350], ['Hähnchenbrust roh', 105], ['Rindfleisch gebraten', 210]] as const
    expect(names.map(([n, k]) => match(n, k).food?.name)).toEqual(['Reis (gekocht)', 'Reis (trocken)', 'Spaghetti (trocken)', 'Hühnerbrust (roh)', 'Rinderbraten'])
  })

  it('asks when a part is missing from the match or the energy is far off', () => {
    expect(match('Chiapudding mit Milch', 130)).toMatchObject({ food: { name: 'Chiapudding' }, unsure: true })
    expect(match('Apfel', 250)).toMatchObject({ food: { name: 'Apfel' }, unsure: true })
  })

  it('says why', () => {
    expect(doubtOf(match('Reis gekocht', 125))).toBeNull()
    expect(doubtOf(match('Reis gekocht', 125, { confidence: 0.3 }))).toBe('unsicher')
    expect(doubtOf(match('Olivenöl', 884, { guess: true }))).toBe('vermutet')
    expect(doubtOf(match('Käsesauce', 200))).toBe('passt nur ungefähr')
    expect(doubtOf(match('Zzzz', 200))).toBe('nicht gefunden')
  })
})
