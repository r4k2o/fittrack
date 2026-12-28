import { describe, expect, it } from 'vitest'
import type { DiaryEntry, Meal, Recipe } from '../db'
import { builtInFoods, catalogue, isMain, isPrep } from './dishes'
import { fittingPortion, isGood, mealBudget, mealIdeas, menuLeft, portionsText, proposeMenu, untilText, usualPortions, type Batch, type BatchLeft, type Dish, type Menu, type Pick } from './menu'
import { recipeTotals } from './recipes'

const dishes = new Map<string, Dish>([...catalogue().values()].map((r) => [r.id, { recipe: r, per: recipeTotals(r, builtInFoods()).perServing }]))
const byName = (name: string) => [...dishes.values()].find((d) => d.recipe.name === name)!
const chili = byName('Chili sin Carne').recipe.id
const day = (iso: string) => iso.slice(0, 10)
const eat = (recipeId: string, grams: number, at: string, date = day(at)) => ({ recipeId, grams, date, createdAt: at }) as DiaryEntry
const batch = (b: Partial<Batch> = {}): Batch => ({ id: 'b', recipeId: 'r', portions: 4, servingG: 400, day: '2026-03-02', at: '2026-03-02T18:00:00.000Z', keepDays: 3, ...b })
const pick = (p: Partial<Pick> = {}): Pick => ({ id: 'p', recipeId: 'r', portions: 4, at: '2026-03-01T10:00:00.000Z', ...p })
const left = (menu: Partial<Menu>, entries: DiaryEntry[]) => menuLeft({ picks: [], batches: [], ...menu }, entries, () => 400, day)

describe('what is left', () => {
  it('goes down with every logged portion and comes back when the entry goes', () => {
    const entry = eat('r', 400, '2026-03-02T18:05:00.000Z')
    expect(left({ batches: [batch()] }, [entry]).batches[0].left).toBe(3)
    expect(left({ batches: [batch()] }, []).batches[0].left).toBe(4)
  })

  it('does not count what was eaten before it was cooked or chosen', () => {
    const entry = eat('r', 400, '2026-03-02T12:00:00.000Z')
    expect(left({ batches: [batch()] }, [entry]).batches[0].left).toBe(4)
    expect(left({ picks: [pick({ at: '2026-03-02T13:00:00.000Z' })] }, [entry]).picks[0].left).toBe(4)
  })

  it('counts a meal logged later for the day it was eaten', () => {
    // written down the day after, for the evening it was cooked
    expect(left({ batches: [batch()] }, [eat('r', 400, '2026-03-03T07:00:00.000Z', '2026-03-02')]).batches[0].left).toBe(3)
  })

  it('takes from the older batch first, and only then from what was chosen', () => {
    const menu = { batches: [batch({ id: 'new', day: '2026-03-04', at: '2026-03-04T18:00:00.000Z' }), batch({ id: 'old', portions: 1 })], picks: [pick()] }
    const two = [eat('r', 400, '2026-03-04T19:00:00.000Z'), eat('r', 400, '2026-03-05T12:00:00.000Z')]
    const now = left(menu, two)
    expect(now.batches.map((b) => [b.id, b.left])).toEqual([['new', 3]])
    expect(now.picks[0].left).toBe(4)
  })

  it('treats a big last helping as the last portion', () => {
    const now = left({ batches: [batch({ portions: 1 })], picks: [pick()] }, [eat('r', 500, '2026-03-03T12:00:00.000Z')])
    expect(now.batches).toEqual([])
    expect(now.picks[0].left).toBe(4)
  })

  it('knows how long it keeps, and that the freezer stops the clock', () => {
    const [b] = left({ batches: [batch()] }, []).batches
    expect(b.until).toBe('2026-03-05')
    expect(isGood(b, '2026-03-05')).toBe(true)
    expect(isGood(b, '2026-03-06')).toBe(false)
    expect(isGood(left({ batches: [batch({ frozen: true })] }, []).batches[0], '2026-06-01')).toBe(true)
  })
})

describe('words', () => {
  it('writes portions as people say them', () => {
    expect([0.75, 1, 1.5, 2, 2.25].map(portionsText)).toEqual(['¾ Portion', '1 Portion', '1½ Portionen', '2 Portionen', '2¼ Portionen'])
  })
  it('names the day it keeps until', () => {
    const text = (until: string) => untilText(until, '2026-03-02', () => 'Donnerstag', () => '20. März')
    expect(['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-05', '2026-03-20'].map(text)).toEqual(['war gut bis gestern', 'gut bis heute', 'gut bis morgen', 'gut bis Donnerstag', 'gut bis 20. März'])
  })
})

describe('portions', () => {
  it('share what is left between the open meals', () => {
    const open: Meal[] = ['lunch', 'dinner', 'snacks']
    const parts = open.map((m) => mealBudget({ kcal: 1500, protein: 90 }, m, open).kcal)
    expect(Math.round(parts.reduce((a, b) => a + b))).toBe(1500)
    expect(parts[2]).toBeLessThan(parts[0])
    expect(mealBudget({ kcal: 600, protein: 40 }, 'dinner', ['dinner']).kcal).toBe(600)
  })
  it('stay at one unless another is clearly better', () => {
    expect(fittingPortion(600, { kcal: 640, protein: 40 })).toBe(1)
    expect(fittingPortion(600, { kcal: 900, protein: 40 })).toBe(1.5)
    expect(fittingPortion(700, { kcal: 480, protein: 40 })).toBe(0.75)
    expect(fittingPortion(600, null)).toBe(1)
  })
  it('never cut a burger, and never give more than there is', () => {
    expect(fittingPortion(700, { kcal: 500, protein: 40 }, { whole: true, max: 2 })).toBe(1)
    expect(fittingPortion(600, { kcal: 900, protein: 40 }, { max: 0.5 })).toBe(0.5)
  })
})

describe('ideas for today', () => {
  const base = { day: '2026-03-03', left: { kcal: 1600, protein: 100 }, picks: [], batches: [], dishes, eaten: new Map<string, number>() }
  const cooked: BatchLeft = { ...batch({ recipeId: chili }), left: 3, until: '2026-03-05' }

  it('gives three for each open meal, that suit it and are quick', () => {
    const ideas = mealIdeas({ ...base, open: ['breakfast', 'lunch', 'dinner', 'snacks'] })
    for (const [meal, list] of ideas) {
      expect(list, meal).toHaveLength(3)
      for (const i of list) {
        expect(i.recipe.meals).toContain(meal)
        expect(i.recipe.minutes).toBeLessThanOrEqual(20)
      }
    }
    const names = [...ideas.values()].flat().map((i) => i.recipe.name)
    expect(new Set(names).size).toBe(names.length)
  })

  it('are the same all day and others tomorrow', () => {
    const names = (d: string) => mealIdeas({ ...base, day: d, open: ['dinner'] }).get('dinner')!.map((i) => i.recipe.name)
    expect(names('2026-03-03')).toEqual(names('2026-03-03'))
    expect(new Set(['2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06'].flatMap(names)).size).toBeGreaterThan(5)
  })

  it('put what is cooked first, then what was chosen, but nothing past its time', () => {
    const chosen = byName('Naan-Pizza').recipe.id
    const input = { ...base, open: ['dinner'] as Meal[], batches: [cooked], picks: [{ ...pick({ recipeId: chosen }), left: 1 }] }
    expect(mealIdeas(input).get('dinner')!.map((i) => i.from)).toEqual(['cooked', 'chosen', 'catalogue'])
    expect(mealIdeas({ ...input, day: '2026-03-06' }).get('dinner')![0].from).toBe('chosen')
  })

  it('leave out what was just eaten', () => {
    const first = mealIdeas({ ...base, open: ['dinner'] }).get('dinner')![0].recipe.id
    expect(mealIdeas({ ...base, open: ['dinner'], eaten: new Map([[first, 1]]) }).get('dinner')!.map((i) => i.recipe.id)).not.toContain(first)
  })

  it('offer own recipes that do not say when they suit as a main dish', () => {
    const own: Recipe = { ...catalogue().get(chili)!, id: 'own', meals: undefined }
    const all = new Map([...dishes, ['own', { ...byName('Chili sin Carne'), recipe: own }]])
    const input = { ...base, dishes: all, picks: [{ ...pick({ recipeId: 'own' }), left: 2 }], open: ['breakfast', 'lunch'] as Meal[] }
    const ideas = mealIdeas(input)
    expect(ideas.get('breakfast')!.some((i) => i.recipe.id === 'own')).toBe(false)
    expect(ideas.get('lunch')![0].recipe.id).toBe('own')
  })
})

describe('a proposal', () => {
  /** Reproducible luck. */
  const luck = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const propose = (seed: number, more: Partial<Parameters<typeof proposeMenu>[0]> = {}) => proposeMenu({ dishes, count: 3, eaten: new Map(), random: luck(seed), ...more }).map((id) => dishes.get(id)!.recipe)

  it('mixes one or more to cook ahead with quick ones', () => {
    for (let seed = 1; seed < 40; seed++) {
      for (const count of [2, 3, 4, 5]) {
        const list = propose(seed, { count })
        expect(list).toHaveLength(count)
        expect(list.every(isMain)).toBe(true)
        const ahead = list.filter((r) => isPrep(r) && r.servings >= 3).length
        expect(ahead).toBeGreaterThanOrEqual(1)
        expect(ahead).toBeLessThanOrEqual(Math.max(1, Math.floor(count / 2)))
      }
    }
  })

  it('varies within a week and from week to week', () => {
    for (let seed = 1; seed < 40; seed++) expect(new Set(propose(seed).map((r) => r.kind)).size).toBeGreaterThanOrEqual(2)
    expect(new Set(Array.from({ length: 30 }, (_, i) => propose(i + 1)).flat().map((r) => r.id)).size).toBeGreaterThan(20)
  })

  it('leaves out what is skipped, keeps what is kept, and adds a breakfast on request', () => {
    const [a, b] = propose(7)
    const next = propose(7, { keep: [a.id], skip: new Set([b.id]) })
    expect(next[0].id).toBe(a.id)
    expect(next.map((r) => r.id)).not.toContain(b.id)
    const withBreakfast = propose(7, { breakfast: true })
    expect(withBreakfast).toHaveLength(4)
    expect(withBreakfast[3].meals![0]).toBe('breakfast')
    expect(usualPortions(withBreakfast[3])).toBeGreaterThan(1)
  })
})
