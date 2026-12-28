// The catalogue as recipes: the dishes of the app read from their short form, with the
// built-in foods they are made of. Both work without the database, so a dish has its values
// even when the user replaced the food list.

import { DISHES, KIND_PIC, type DishSource } from '../data/dishes'
import type { Food, Meal, Recipe } from '../db'
import { parseBaseFoods } from './baseFoods'
import { normalizeTerm } from './foodWords'

export const DISH_PREFIX = 'dish-'
export const isDish = (recipeId: string): boolean => recipeId.startsWith(DISH_PREFIX)
export const dishId = (name: string): string => `${DISH_PREFIX}${normalizeTerm(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`

const MEAL_OF: Record<string, Meal> = { B: 'breakfast', L: 'lunch', D: 'dinner', S: 'snacks' }
/** Dishes were never saved, so they carry no date of their own. */
const NEVER = '2026-01-01T00:00:00.000Z'

let foods: Map<string, Food> | null = null
/** The built-in foods by id, as the database would hold them. */
export function builtInFoods(): ReadonlyMap<string, Food> {
  foods ??= new Map(
    parseBaseFoods().map(({ key, name, per100, servings, synonyms }) => {
      const id = `list:${key}`
      return [id, { id, name, source: 'list', per100, servings: servings ?? [], ...(synonyms ? { synonyms } : {}), createdAt: NEVER, updatedAt: NEVER }]
    }),
  )
  return foods
}

/** "Tofu natur 400; Sojasoße 45" as ingredients. A name nobody knows is left out; a test finds it. */
export function readItems(items: string): Recipe['ingredients'] {
  const byName = new Map([...builtInFoods().values()].map((f) => [f.name, f.id]))
  return items.split(';').flatMap((part) => {
    const m = /^(.+?)\s+(\d+(?:\.\d+)?)$/.exec(part.trim())
    const foodId = m && byName.get(m[1])
    return m && foodId ? [{ foodId, grams: Number(m[2]) }] : []
  })
}

function toRecipe(d: DishSource): Recipe {
  return {
    id: dishId(d.name),
    name: d.name,
    servings: d.serves,
    cookedWeightG: null,
    ingredients: readItems(d.items),
    minutes: d.min,
    steps: [...d.steps],
    meals: [...d.meals].map((m) => MEAL_OF[m]),
    keepDays: d.keeps,
    kind: d.kind,
    ...(d.freezes ? { freezes: true } : {}),
    ...(d.spice ? { spice: d.spice } : {}),
    ...(d.tool ? { tool: d.tool } : {}),
    ...(d.whole ? { whole: true } : {}),
    createdAt: NEVER,
    updatedAt: NEVER,
  }
}

let dishes: Map<string, Recipe> | null = null
/** Every dish of the app by its id, as it ships. */
export function catalogue(): ReadonlyMap<string, Recipe> {
  dishes ??= new Map(DISHES.map((d) => [dishId(d.name), toRecipe(d)]))
  return dishes
}

const pics = new Map(DISHES.map((d) => [dishId(d.name), d.pic ?? KIND_PIC[d.kind]]))
/** The small picture a dish of the app has before there is a photo of it. */
export const picOf = (recipeId: string): string | null => pics.get(recipeId) ?? null

const pairs = new Map(DISHES.flatMap((d) => (d.pairs ? [[dishId(d.name), { recipeId: dishId(d.pairs[0]), tip: d.pairs[1] }] as const] : [])))
/** A dish that shares the shopping or the cooking with this one. */
export const pairOf = (recipeId: string): { recipeId: string; tip: string } | null => pairs.get(recipeId) ?? null

/** What cooks portions for later: more than one of them, and they keep. */
export const isPrep = (r: Pick<Recipe, 'servings' | 'keepDays' | 'freezes'>): boolean => r.servings > 1 && ((r.keepDays ?? 0) >= 2 || !!r.freezes)

export const suits = (r: Pick<Recipe, 'meals'>, meal: Meal): boolean => !!r.meals?.includes(meal)
export const isMain = (r: Pick<Recipe, 'meals'>): boolean => suits(r, 'lunch') || suits(r, 'dinner')

/** The groups the catalogue can be narrowed down to. */
export const DISH_FILTERS = [
  { value: 'quick', label: 'Bis 15 Min', test: (r: Recipe) => (r.minutes ?? 99) <= 15 },
  { value: 'prep', label: 'Meal-Prep', test: isPrep },
  { value: 'breakfast', label: 'Frühstück', test: (r: Recipe) => suits(r, 'breakfast') },
  { value: 'main', label: 'Mittag & Abend', test: isMain },
  { value: 'snacks', label: 'Snack', test: (r: Recipe) => suits(r, 'snacks') },
  { value: 'airfryer', label: 'Airfryer', test: (r: Recipe) => r.tool === 'Airfryer' },
  { value: 'favorite', label: 'Favoriten', test: (r: Recipe) => !!r.favorite },
] as const
export type DishFilter = (typeof DISH_FILTERS)[number]['value']
