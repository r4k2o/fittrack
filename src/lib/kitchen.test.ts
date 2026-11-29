import { describe, expect, it } from 'vitest'
import type { Food } from '../db'
import type { PantryItem } from '../kitchen/db'
import { checkRecipe, DEFAULT_KITCHEN, findPantryItem, nameFit, ideaPrompt, parsePlan, parseRecipes, personalMinutes, proteinIdeas, shoppingNeeds, speechPrompt, timeFactor } from './kitchen'

const item = (id: string, name: string, remaining: number, extra: Partial<PantryItem> = {}): PantryItem => ({
  id,
  foodId: `food-${id}`,
  name,
  unit: 'g',
  packageAmount: 500,
  remaining,
  createdAt: '',
  updatedAt: '',
  ...extra,
})
const food = (id: string, kcal: number, protein: number): Food => ({ id: `food-${id}`, name: id, source: 'custom', per100: { kcal, protein, carbs: 10, fat: 5 }, servings: [], createdAt: '', updatedAt: '' })

const pantry = [item('rice', 'Basmatireis', 800), item('lentils', 'Rote Linsen', 120), item('tomatoes', 'Gehackte Tomaten', 400, { brand: 'Clever' }), item('chicken', 'Hühnerbrust', 0)]
const foods = new Map([food('rice', 350, 8), food('lentils', 340, 24), food('tomatoes', 22, 1)].map((f) => [f.id, f]))

const answer = JSON.stringify({
  recipes: [
    {
      name: 'Linsen-Dal mit Reis',
      cuisine: 'indisch',
      prepMinutes: 5,
      cookMinutes: '20',
      appliances: ['stove'],
      ingredients: [
        { pantry: 'Rote Linsen', name: 'Rote Linsen', grams: 100 },
        { pantry: 'Basmatireis', name: 'Reis', grams: 80 },
        { pantry: 'Gehackte Tomaten (Clever)', name: 'Tomaten', grams: 200 },
        { pantry: null, name: 'Kokosmilch', grams: 100 },
      ],
      steps: ['Reis kochen.', 'Linsen mit Tomaten köcheln.'],
      note: 'Viel Eiweiß aus den Linsen.',
    },
    { name: 'Kaputt', ingredients: [], steps: [] },
  ],
})

describe('recipe ideas', () => {
  it('keeps valid recipes and drops broken ones', () => {
    const r = parseRecipes(answer)
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ name: 'Linsen-Dal mit Reis', prepMinutes: 5, cookMinutes: 20 })
  })

  it('finds ingredients in the pantry, computes macros itself and lists what is missing', () => {
    const [recipe] = parseRecipes(answer)
    const c = checkRecipe(recipe, pantry, foods)
    expect(c.ingredients.map((i) => i.item?.name ?? null)).toEqual(['Rote Linsen', 'Basmatireis', 'Gehackte Tomaten', null])
    // 100 g lentils (340) + 80 g rice (350) + 200 g tomatoes (22) = 340 + 280 + 44
    expect(c.macros.kcal).toBe(664)
    expect(c.missing.map((i) => i.name)).toEqual(['Kokosmilch'])
    expect(c.fromPantry).toBeCloseTo(380 / 480)
  })

  it('matches loose names and ignores empty pantry items as a source of amounts', () => {
    expect(findPantryItem({ pantry: null, name: 'Linsen' }, pantry)?.name).toBe('Rote Linsen')
    expect(findPantryItem({ pantry: null, name: 'Schokolade' }, pantry)).toBeNull()
    expect(findPantryItem({ pantry: null, name: 'Reis' }, pantry)?.name).toBe('Basmatireis')
    expect(nameFit('Ei', 'Eis')).toBe(0)
    expect(nameFit('Toast', 'Buttertoast ja!')).toBe(1)
    const [recipe] = parseRecipes(answer)
    const two = [checkRecipe(recipe, pantry, foods), checkRecipe(recipe, pantry, foods)]
    // two portions need 200 g lentils (120 at home), 400 g tomatoes (400 at home), 200 ml coconut milk
    expect(shoppingNeeds(two)).toEqual([
      { name: 'Kokosmilch', foodId: null, grams: 200 },
      { name: 'Rote Linsen', foodId: 'food-lentils', grams: 80 },
    ])
  })

  it('builds prompts from profile and pantry, and leaves out what is used up', () => {
    const p = ideaPrompt({ pantry, profile: { ...DEFAULT_KITCHEN, diet: 'vegetarian', allergies: ['peanuts'], dislikes: ['Pilze'] }, meal: 'dinner', craving: 'etwas Indisches', maxMinutes: 30, kcalLeft: 700, proteinLeft: 45 })
    expect(p).toContain('Diet: vegetarian')
    expect(p).toContain('peanuts')
    expect(p).toContain('Pilze')
    expect(p).toContain('etwas Indisches')
    expect(p).toContain('at most 30 minutes')
    expect(p).toContain('- Rote Linsen: 120 g')
    expect(p).not.toContain('Hühnerbrust')
    expect(speechPrompt('2 Toastscheiben mit 30g Nutella', pantry, [])).toContain('2 Toastscheiben mit 30g Nutella')
  })

  it('reads a week plan day by day', () => {
    const plan = parsePlan(JSON.stringify({ days: [{ day: 1, meals: [{ meal: 'dinner', ...JSON.parse(answer).recipes[0] }] }, { day: 2, meals: [] }] }))
    expect(plan).toHaveLength(1)
    expect(plan[0].meals[0]).toMatchObject({ meal: 'dinner', name: 'Linsen-Dal mit Reis' })
  })
})

describe('cooking times and protein', () => {
  it('learns how long this person really takes', () => {
    expect(timeFactor([])).toBe(1)
    expect(timeFactor([1.5])).toBe(1)
    expect(timeFactor([1.2, 1.4, 1.3])).toBeCloseTo(1.3)
    expect(timeFactor([5, 6])).toBe(2)
    expect(personalMinutes({ prepMinutes: 10, cookMinutes: 20 }, [1.2, 1.4, 1.3])).toBe(39)
  })

  it('suggests protein that fits diet and allergies', () => {
    expect(proteinIdeas({ diet: 'vegan', allergies: ['soy'] })).toEqual(['Linsen', 'Kichererbsen', 'Erbsenprotein'])
    expect(proteinIdeas({ diet: 'vegetarian', allergies: ['milk'] })).toEqual(['Eier', 'Linsen', 'Tofu', 'Kichererbsen'])
  })
})
