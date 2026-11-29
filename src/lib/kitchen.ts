// Cooking from the pantry. The kitchen profile (diet, allergies, dislikes, appliances);
// prompts for recipe ideas, a spoken meal and a week plan; validation of the model's
// answers; and what the app works out itself, never the model: which pantry item an
// ingredient is, the macros from real nutrition values, what is missing, and how long
// cooking really takes this person.

import { z } from 'zod'
import type { Food, Nutrients } from '../db'
import type { PantryItem } from '../kitchen/db'
import { extractJson } from './ai'
import { normalizeTerm } from './foodSearch'
import { addNutrients, EMPTY_NUTRIENTS, roundNutrients, scaleNutrients } from './macros'
import { fmtAmount } from './pantry'
import { matchScore } from './receipt'

// ---- profile ------------------------------------------------------------------------

export type Diet = 'omnivore' | 'pescetarian' | 'vegetarian' | 'vegan'

export const DIETS: { value: Diet; label: string; en: string }[] = [
  { value: 'omnivore', label: 'Isst alles', en: 'eats everything' },
  { value: 'pescetarian', label: 'Pescetarisch', en: 'pescetarian (fish, no meat)' },
  { value: 'vegetarian', label: 'Vegetarisch', en: 'vegetarian' },
  { value: 'vegan', label: 'Vegan', en: 'vegan' },
]

/** The 14 allergens food labels must declare in the EU. */
export const ALLERGENS: { value: string; label: string; en: string }[] = [
  { value: 'gluten', label: 'Gluten', en: 'gluten' },
  { value: 'milk', label: 'Milch, Laktose', en: 'milk and lactose' },
  { value: 'eggs', label: 'Eier', en: 'eggs' },
  { value: 'nuts', label: 'Nüsse', en: 'tree nuts' },
  { value: 'peanuts', label: 'Erdnüsse', en: 'peanuts' },
  { value: 'soy', label: 'Soja', en: 'soy' },
  { value: 'fish', label: 'Fisch', en: 'fish' },
  { value: 'crustaceans', label: 'Krebstiere', en: 'crustaceans' },
  { value: 'molluscs', label: 'Weichtiere', en: 'molluscs' },
  { value: 'celery', label: 'Sellerie', en: 'celery' },
  { value: 'mustard', label: 'Senf', en: 'mustard' },
  { value: 'sesame', label: 'Sesam', en: 'sesame' },
  { value: 'sulphites', label: 'Sulfite', en: 'sulphites' },
  { value: 'lupin', label: 'Lupinen', en: 'lupin' },
]

export const APPLIANCES: { value: string; label: string; en: string }[] = [
  { value: 'stove', label: 'Herd', en: 'stove top' },
  { value: 'oven', label: 'Backofen', en: 'oven' },
  { value: 'microwave', label: 'Mikrowelle', en: 'microwave' },
  { value: 'airfryer', label: 'Heißluftfritteuse', en: 'air fryer' },
  { value: 'toaster', label: 'Toaster', en: 'toaster' },
  { value: 'kettle', label: 'Wasserkocher', en: 'kettle' },
  { value: 'blender', label: 'Mixer', en: 'blender' },
  { value: 'grill', label: 'Kontaktgrill', en: 'contact grill' },
  { value: 'sandwich', label: 'Sandwichmaker', en: 'sandwich maker' },
  { value: 'ricecooker', label: 'Reiskocher', en: 'rice cooker' },
  { value: 'processor', label: 'Küchenmaschine', en: 'food processor' },
  { value: 'slowcooker', label: 'Slow Cooker', en: 'slow cooker' },
]

export interface KitchenProfile {
  diet: Diet
  allergies: string[]
  /** Free text, e.g. "Pilze", "Koriander". */
  dislikes: string[]
  appliances: string[]
  /** The person has been through the short setup once. */
  set: boolean
}

export const DEFAULT_KITCHEN: KitchenProfile = { diet: 'omnivore', allergies: [], dislikes: [], appliances: ['stove', 'oven', 'microwave', 'kettle'], set: false }

const enOf = (list: { value: string; en: string }[], values: readonly string[]) => values.map((v) => list.find((x) => x.value === v)?.en ?? v)

function profileLines(p: KitchenProfile): string {
  return [
    `Diet: ${DIETS.find((d) => d.value === p.diet)?.en ?? p.diet}.`,
    `Allergies (never use, also not as traces of an ingredient): ${p.allergies.length ? enOf(ALLERGENS, p.allergies).join(', ') : 'none'}.`,
    `Dislikes (never use): ${p.dislikes.length ? p.dislikes.join(', ') : 'none'}.`,
    `Kitchen appliances available: ${p.appliances.length ? enOf(APPLIANCES, p.appliances).join(', ') : 'stove top only'}.`,
  ].join('\n')
}

/** The pantry as the model sees it: name, brand, amount at home and a piece size. */
export function pantryLines(items: readonly PantryItem[]): string {
  const rows = items.filter((i) => i.remaining >= 1)
  if (!rows.length) return '(empty)'
  return rows.map((i) => `- ${i.name}${i.brand ? ` (${i.brand})` : ''}: ${fmtAmount(i.remaining, i.unit)}${i.pieceG ? `, one piece about ${Math.round(i.pieceG)} g` : ''}`).join('\n')
}

// ---- answers ------------------------------------------------------------------------

const num = z.union([z.number(), z.string()]).transform((v) => (typeof v === 'number' ? v : Number(String(v).replace(',', '.'))))

const ingredientSchema = z.object({
  pantry: z.string().trim().max(120).nullable().optional(),
  name: z.string().trim().min(1).max(120),
  grams: num.pipe(z.number().min(0).max(3000)),
})

const recipeSchema = z.object({
  name: z.string().trim().min(2).max(120),
  cuisine: z.string().trim().max(60).nullable().optional(),
  prepMinutes: num.pipe(z.number().min(0).max(600)).optional().default(10),
  cookMinutes: num.pipe(z.number().min(0).max(600)).optional().default(10),
  appliances: z.array(z.string()).max(8).optional().default([]),
  ingredients: z.array(ingredientSchema).min(1).max(25),
  steps: z.array(z.string().trim().min(1).max(500)).min(1).max(15),
  note: z.string().trim().max(300).nullable().optional(),
  meal: z.string().optional(),
})

export type Ingredient = z.infer<typeof ingredientSchema>
export type IdeaRecipe = z.infer<typeof recipeSchema>

function lenient<T>(schema: z.ZodType<T>, rows: unknown[]): T[] {
  const out: T[] = []
  for (const r of rows) {
    const p = schema.safeParse(r)
    if (p.success) out.push(p.data)
  }
  return out
}

/** Recipes from the model; broken ones are dropped, not the whole answer. */
export function parseRecipes(text: string): IdeaRecipe[] {
  const raw = extractJson(text) as { recipes?: unknown } | unknown[]
  const rows = Array.isArray(raw) ? raw : Array.isArray(raw?.recipes) ? raw.recipes : []
  return lenient(recipeSchema, rows).slice(0, 6)
}

// ---- prompts ------------------------------------------------------------------------

export type MealKind = 'breakfast' | 'lunch' | 'dinner' | 'snacks'
const MEAL_EN: Record<MealKind, string> = { breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner', snacks: 'a snack' }

export interface IdeaRequest {
  pantry: readonly PantryItem[]
  profile: KitchenProfile
  meal: MealKind
  craving?: string
  maxMinutes?: number | null
  kcalLeft?: number | null
  proteinLeft?: number | null
  avoid?: readonly string[]
  count?: number
}

const RECIPE_JSON = `{"name":"German dish name","cuisine":"e.g. indisch","prepMinutes":0,"cookMinutes":0,"appliances":["stove"],"ingredients":[{"pantry":"exact pantry name, or null if not in the pantry","name":"German ingredient name","grams":0}],"steps":["short German step in Du-Form"],"note":"one German sentence why it fits"}`

export function ideaPrompt(r: IdeaRequest): string {
  const portion = r.kcalLeft && r.kcalLeft > 150 ? Math.round(Math.min(r.kcalLeft, r.meal === 'snacks' ? 350 : 900) / 10) * 10 : null
  return `You are a practical home cook in Austria planning ${MEAL_EN[r.meal]} for one person.
Use ingredients from the pantry below, plus water, salt, pepper, oil and common dried spices, which are always there. An ingredient that is not in the pantry is allowed only when the dish needs it; mark it with "pantry": null and keep such cases rare.
${profileLines(r.profile)}
${r.craving?.trim() ? `The person feels like: ${r.craving.trim()}.` : ''}
${r.maxMinutes ? `From entering the kitchen to eating: at most ${r.maxMinutes} minutes.` : ''}
${portion ? `Aim one portion at about ${portion} kcal${r.proteinLeft && r.proteinLeft > 10 ? ` and as much protein as the pantry allows (${Math.round(r.proteinLeft)} g are still missing today)` : ''}.` : ''}
${r.avoid?.length ? `Do not suggest these again: ${r.avoid.slice(-20).join('; ')}.` : ''}
Pantry (name: amount at home):
${pantryLines(r.pantry)}
Suggest ${r.count ?? 4} clearly different recipes. Grams are for one portion and never more than is at home. Use the pantry names exactly.
Reply with JSON only: {"recipes":[${RECIPE_JSON}]}`
}

export interface PlanRequest extends Omit<IdeaRequest, 'meal' | 'craving' | 'count'> {
  days: number
  meals: MealKind[]
  kcalTarget?: number | null
  proteinTarget?: number | null
}

export function planPrompt(r: PlanRequest): string {
  return `You are a practical home cook in Austria. Plan ${r.days} days of ${r.meals.map((m) => MEAL_EN[m]).join(' and ')} for one person.
Use up what is in the pantry first, especially what there is a lot of, and vary the dishes. Ingredients that are missing are fine: mark them with "pantry": null; they go on a shopping list.
${profileLines(r.profile)}
${r.maxMinutes ? `Each meal at most ${r.maxMinutes} minutes from entering the kitchen to eating.` : ''}
${r.kcalTarget ? `The day's targets are about ${Math.round(r.kcalTarget)} kcal and ${Math.round(r.proteinTarget ?? 0)} g protein; these meals should cover their fair share.` : ''}
Pantry (name: amount at home):
${pantryLines(r.pantry)}
Grams are for one portion. Use the pantry names exactly.
Reply with JSON only: {"days":[{"day":1,"meals":[{"meal":"dinner",${RECIPE_JSON.slice(1)}]}]}`
}

const planSchema = z.object({ days: z.array(z.object({ day: num.optional(), meals: z.array(z.looseObject({})).max(4) })).max(14) })

export interface PlanDay {
  day: number
  meals: (IdeaRecipe & { meal: MealKind })[]
}

export function parsePlan(text: string): PlanDay[] {
  const parsed = planSchema.parse(extractJson(text))
  return parsed.days
    .map((d, i) => ({
      day: i + 1,
      meals: lenient(recipeSchema, d.meals).map((m) => ({ ...m, meal: (['breakfast', 'lunch', 'dinner', 'snacks'].includes(m.meal ?? '') ? m.meal : 'dinner') as MealKind })),
    }))
    .filter((d) => d.meals.length)
}

/** A spoken or typed meal, matched against the pantry first (the "closed world"). */
export function speechPrompt(text: string, pantry: readonly PantryItem[], foods: readonly Pick<Food, 'name' | 'brand' | 'servings'>[]): string {
  const known = foods
    .slice(0, 40)
    .map((f) => `- ${f.name}${f.brand ? ` (${f.brand})` : ''}${f.servings?.[0] ? `, ${f.servings[0].name} = ${Math.round(f.servings[0].grams)} g` : ''}`)
    .join('\n')
  return `A person in Austria says what they ate, in German, maybe dictated with errors: "${text.replace(/"/g, "'")}"
Foods in their pantry (use these exact names whenever the food fits):
${pantryLines(pantry)}
Other foods they log often:
${known || '(none)'}
List every food with its amount in grams. Convert pieces, slices, spoons and cups with the sizes given, otherwise with typical sizes. Do not invent foods that were not said.
Reply with JSON only: {"items":[{"name":"exact name from the lists, else a short German food name","grams":0,"confidence":0.0}]}`
}

// ---- matching and maths -------------------------------------------------------------

const key = (s: string) => normalizeTerm(s).replace(/\s+/g, ' ').trim()

const words = (s: string) => key(s).split(/[^a-z0-9]+/).filter((w) => w.length > 1)

/**
 * Share of the words of `said` found in `name`. German compounds count: "Toast" is in
 * "Buttertoast" and "Reis" in "Basmatireis" (from four letters on, so "Ei" is not in "Eis").
 */
export function nameFit(said: string, name: string): number {
  const a = words(said)
  const b = words(name)
  if (!a.length || !b.length) return 0
  const hit = (t: string) => b.some((u) => u === t || (t.length >= 4 && u.includes(t)) || (u.length >= 4 && t.includes(u)))
  return a.filter(hit).length / a.length
}

/** The pantry item an ingredient means: the exact name first, then the closest name. */
export function findPantryItem(ing: Pick<Ingredient, 'pantry' | 'name'>, items: readonly PantryItem[]): PantryItem | null {
  const names = [ing.pantry, ing.name].filter((n): n is string => !!n)
  for (const n of names) {
    const exact = items.find((i) => key(i.name) === key(n) || key(`${i.name} (${i.brand ?? ''})`) === key(n))
    if (exact) return exact
  }
  let best: { item: PantryItem; score: number } | null = null
  for (const n of names) {
    for (const item of items) {
      const score = Math.max(nameFit(n, `${item.name} ${item.brand ?? ''}`), matchScore({ name: n }, { name: item.name, brand: item.brand }))
      if (!best || score > best.score || (score === best.score && item.remaining > best.item.remaining)) best = { item, score }
    }
  }
  return best && best.score >= 0.5 ? best.item : null
}

export interface CheckedIngredient extends Ingredient {
  item: PantryItem | null
  food: Food | null
  /** How much is at home, in the item's unit. */
  have: number
  missing: boolean
}

export interface CheckedRecipe {
  recipe: IdeaRecipe
  ingredients: CheckedIngredient[]
  /** Macros of one portion from the pantry foods' own values; missing ingredients are left out. */
  macros: Nutrients
  missing: CheckedIngredient[]
  /** Share of the ingredients (by weight) that are at home, 0–1. */
  fromPantry: number
}

export function checkRecipe(recipe: IdeaRecipe, items: readonly PantryItem[], foods: ReadonlyMap<string, Food>): CheckedRecipe {
  let macros: Nutrients = { ...EMPTY_NUTRIENTS }
  let total = 0
  let home = 0
  const ingredients = recipe.ingredients.map((ing) => {
    const item = findPantryItem(ing, items)
    const food = item ? (foods.get(item.foodId) ?? null) : null
    const have = item?.remaining ?? 0
    const missing = !item || have + 0.5 < ing.grams
    if (food) macros = addNutrients(macros, scaleNutrients(food.per100, ing.grams))
    total += ing.grams
    if (item) home += Math.min(ing.grams, have)
    return { ...ing, item, food, have, missing }
  })
  return { recipe, ingredients, macros: roundNutrients(macros), missing: ingredients.filter((i) => i.missing), fromPantry: total > 0 ? home / total : 0 }
}

/** What to buy for a set of recipes: shortfalls of pantry items and everything not at home, summed by name. */
export function shoppingNeeds(recipes: readonly CheckedRecipe[]): { name: string; foodId: string | null; grams: number }[] {
  const need = new Map<string, { name: string; foodId: string | null; grams: number }>()
  const usedByItem = new Map<string, number>()
  for (const r of recipes) {
    for (const ing of r.ingredients) {
      if (ing.item) {
        const used = (usedByItem.get(ing.item.id) ?? 0) + ing.grams
        usedByItem.set(ing.item.id, used)
        const short = used - ing.item.remaining
        if (short > 0.5) {
          const k = `item:${ing.item.id}`
          need.set(k, { name: ing.item.name, foodId: ing.item.foodId, grams: Math.max(need.get(k)?.grams ?? 0, short) })
        }
      } else {
        const k = key(ing.name)
        need.set(k, { name: ing.name, foodId: null, grams: (need.get(k)?.grams ?? 0) + ing.grams })
      }
    }
  }
  return [...need.values()].map((n) => ({ ...n, grams: Math.round(n.grams) })).sort((a, b) => a.name.localeCompare(b.name, 'de'))
}

/**
 * How much longer (or shorter) this person takes than recipes say: the median of
 * measured ÷ estimated times, from two cooks on, kept between 0.7 and 2.
 */
export function timeFactor(ratios: readonly number[]): number {
  const r = ratios.filter((x) => Number.isFinite(x) && x > 0).slice(-20)
  if (r.length < 2) return 1
  const s = [...r].sort((a, b) => a - b)
  const mid = s.length / 2
  const median = s.length % 2 ? s[Math.floor(mid)] : (s[mid - 1] + s[mid]) / 2
  return Math.min(2, Math.max(0.7, median))
}

export function personalMinutes(recipe: Pick<IdeaRecipe, 'prepMinutes' | 'cookMinutes'>, ratios: readonly number[]): number {
  return Math.max(1, Math.round((recipe.prepMinutes + recipe.cookMinutes) * timeFactor(ratios)))
}

/** High-protein foods worth buying, fitting the diet and leaving out allergens. */
export function proteinIdeas(p: Pick<KitchenProfile, 'diet' | 'allergies'>): string[] {
  const base: Record<Diet, string[]> = {
    omnivore: ['Skyr', 'Magerquark', 'Hühnerbrust', 'Eier', 'Thunfisch', 'Linsen'],
    pescetarian: ['Skyr', 'Magerquark', 'Thunfisch', 'Lachs', 'Eier', 'Linsen'],
    vegetarian: ['Skyr', 'Magerquark', 'Eier', 'Linsen', 'Tofu', 'Kichererbsen'],
    vegan: ['Tofu', 'Linsen', 'Kichererbsen', 'Tempeh', 'Sojaschnetzel', 'Erbsenprotein'],
  }
  const blocked: Record<string, string[]> = {
    milk: ['Skyr', 'Magerquark'],
    eggs: ['Eier'],
    fish: ['Thunfisch', 'Lachs'],
    soy: ['Tofu', 'Tempeh', 'Sojaschnetzel'],
  }
  const out = new Set(base[p.diet])
  for (const a of p.allergies) for (const b of blocked[a] ?? []) out.delete(b)
  return [...out].slice(0, 4)
}
