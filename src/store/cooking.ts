// Cooking with the model: recipe ideas and week plans from the pantry, a spoken meal
// matched against the pantry, the cook timer that learns personal cooking times, and
// logging a cooked dish (as a recipe of pantry foods, so the pantry gives up exactly
// those ingredients).

import { AiError, askText, type AiConfig } from '../adapters/vision'
import { db, type DiaryEntry, type Food, type Meal } from '../db'
import { kitchen, type PantryItem } from '../kitchen/db'
import { matchItems, parseItems, type MatchedItem } from '../lib/ai'
import { checkRecipe, findPantryItem, ideaPrompt, parsePlan, parseRecipes, planPrompt, shoppingNeeds, speechPrompt, type CheckedRecipe, type IdeaRequest, type PlanDay, type PlanRequest } from '../lib/kitchen'
import { recipeAsFood } from '../lib/recipes'
import { logFood } from './diary'
import { recentFoods } from './foods'
import { addShopping } from './pantry'
import { saveRecipe } from './recipes'
import { getSetting, setSetting } from './settings'

async function pantryWithFoods(): Promise<{ items: PantryItem[]; foods: Map<string, Food> }> {
  const items = await kitchen.pantry.toArray()
  const foods = (await db.foods.bulkGet([...new Set(items.map((i) => i.foodId))])).filter((f): f is Food => !!f)
  return { items, foods: new Map(foods.map((f) => [f.id, f])) }
}

function noAnswer(): never {
  throw new AiError('Die Antwort hatte nicht die erwartete Form. Bitte nochmal versuchen.')
}

/** Recipe ideas for one meal, each checked against the pantry by the app. */
export async function recipeIdeas(cfg: AiConfig, req: Omit<IdeaRequest, 'pantry' | 'profile' | 'avoid'>): Promise<CheckedRecipe[]> {
  const { items, foods } = await pantryWithFoods()
  const profile = await getSetting('kitchenProfile')
  const avoid = await getSetting('recipeRejects')
  const text = await askText(cfg, ideaPrompt({ ...req, pantry: items, profile, avoid }), true)
  let recipes
  try {
    recipes = parseRecipes(text)
  } catch {
    noAnswer()
  }
  if (!recipes.length) noAnswer()
  return recipes.map((r) => checkRecipe(r, items, foods))
}

export async function rejectRecipe(name: string): Promise<void> {
  const list = await getSetting('recipeRejects')
  await setSetting('recipeRejects', [...list.filter((n) => n !== name), name].slice(-40))
}

/** A week plan from the pantry, kept until the next one. */
export async function makeWeekPlan(cfg: AiConfig, req: Omit<PlanRequest, 'pantry' | 'profile'>): Promise<PlanDay[]> {
  const { items } = await pantryWithFoods()
  const profile = await getSetting('kitchenProfile')
  const text = await askText(cfg, planPrompt({ ...req, pantry: items, profile }), true)
  let days: PlanDay[]
  try {
    days = parsePlan(text)
  } catch {
    noAnswer()
  }
  if (!days.length) noAnswer()
  await setSetting('weekPlan', { createdAt: new Date().toISOString(), days })
  return days
}

/** Plan meals checked against today's pantry. */
export async function checkPlan(days: readonly PlanDay[]): Promise<{ day: number; meals: CheckedRecipe[] }[]> {
  const { items, foods } = await pantryWithFoods()
  return days.map((d) => ({ day: d.day, meals: d.meals.map((m) => checkRecipe(m, items, foods)) }))
}

/** Puts what recipes need and the pantry lacks onto the shopping list. Returns how many entries. */
export async function addNeedsToShopping(recipes: readonly CheckedRecipe[]): Promise<number> {
  const needs = shoppingNeeds(recipes)
  for (const n of needs) await addShopping(n.name, n.foodId, 'plan', n.grams, 'g')
  return needs.length
}

/**
 * Logs one portion of a cooked dish: saved as a recipe of the pantry foods it used, so
 * the diary entry takes exactly those amounts out of the pantry. Ingredients that are
 * not in the pantry have no nutrition values and are left out.
 */
export async function logCooked(checked: CheckedRecipe, meal: Meal, date: string): Promise<DiaryEntry | null> {
  const used = checked.ingredients.filter((i) => i.food && i.grams > 0)
  if (!used.length) return null
  const recipe = await saveRecipe({ name: checked.recipe.name, servings: 1, cookedWeightG: null, ingredients: used.map((i) => ({ foodId: i.food!.id, grams: i.grams })) })
  const foods = new Map(used.map((i) => [i.food!.id, i.food!]))
  return logFood(recipeAsFood(recipe, foods), { grams: used.reduce((n, i) => n + i.grams, 0) }, meal, date, 'recipe')
}

export async function startCooking(name: string, minutes: number): Promise<void> {
  await setSetting('cooking', { name, minutes, startedAt: new Date().toISOString() })
}

/** Ends the timer and learns from it: measured ÷ estimated, kept for the last 20 cooks. */
export async function finishCooking(now = Date.now()): Promise<number | null> {
  const c = await getSetting('cooking')
  await setSetting('cooking', null)
  if (!c) return null
  const actual = (now - new Date(c.startedAt).getTime()) / 60_000
  if (actual < 2 || actual > 240 || c.minutes <= 0) return null
  const ratios = await getSetting('cookRatios')
  await setSetting('cookRatios', [...ratios, actual / c.minutes].slice(-20))
  return Math.round(actual)
}

/**
 * A spoken or typed meal: the model lists foods and grams, and each is matched to the
 * pantry first, then to all foods. The pantry is a short list, so "Toast" means the
 * toast at home rather than one of thousands.
 */
export async function readSpoken(cfg: AiConfig, text: string): Promise<MatchedItem[]> {
  const { items, foods: pantryFoods } = await pantryWithFoods()
  const all = await db.foods.toArray()
  const answer = await askText(cfg, speechPrompt(text, items, await recentFoods(40)), true)
  let seen
  try {
    seen = parseItems(answer)
  } catch {
    noAnswer()
  }
  return seen.map((s) => {
    const item = findPantryItem({ pantry: s.name, name: s.name }, items)
    const food = item ? pantryFoods.get(item.foodId) : undefined
    if (food) return { seen: s, food, alternatives: [] }
    return matchItems([s], all)[0]
  })
}
