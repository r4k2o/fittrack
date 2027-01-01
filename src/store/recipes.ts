// Recipes and saved meals. A recipe is logged through the same portion screen as a
// food (as a food with a `recipe:` id); a saved meal logs its items with the macro
// snapshots they had when it was saved. The dishes of the app's catalogue are recipes too,
// kept in the code; one is copied into the database once the user logs, cooks, likes or
// changes it.

import { db, newRow, type DiaryEntry, type Food, type Meal, type MealTemplate, type Picture, type Recipe } from '../db'
import { builtInFoods, catalogue } from '../lib/dishes'
import { recipeAsFood } from '../lib/recipes'
import { getSetting } from './settings'

export interface RecipeDraft {
  id?: string
  name: string
  servings: number
  cookedWeightG: number | null
  ingredients: { foodId: string; grams: number }[]
  picture?: Picture | null
  minutes?: number | null
  steps?: string[]
  spice?: string
  meals?: Meal[]
  keepDays?: number | null
}

export async function listRecipes(): Promise<Recipe[]> {
  const rows = await db.recipes.toArray()
  return rows.sort((a, b) => (b.lastUsedAt ?? '').localeCompare(a.lastUsedAt ?? '') || a.name.localeCompare(b.name))
}

/** A recipe of the user's, or a dish of the catalogue. */
export async function getRecipe(id: string): Promise<Recipe | undefined> {
  return (await db.recipes.get(id)) ?? catalogue().get(id)
}

/** The user's recipes and every dish of the catalogue they did not turn down. */
export async function allDishes(): Promise<Recipe[]> {
  const [own, hidden] = await Promise.all([listRecipes(), getSetting('hiddenDishes')])
  const have = new Set(own.map((r) => r.id))
  const off = new Set(hidden)
  return [...own, ...catalogue().values()].filter((r, i) => !off.has(r.id) && (i < own.length || !have.has(r.id)))
}

/** Puts a dish of the catalogue among the user's recipes, so what happens to it is remembered. */
export async function keepRecipe(id: string): Promise<void> {
  const dish = catalogue().get(id)
  if (!dish) return
  await db.transaction('rw', db.recipes, async () => {
    if (await db.recipes.get(id)) return
    const now = new Date().toISOString()
    await db.recipes.add({ ...dish, createdAt: now, updatedAt: now })
  })
}

export async function setFavorite(id: string, favorite: boolean): Promise<void> {
  await keepRecipe(id)
  await db.recipes.update(id, { favorite, updatedAt: new Date().toISOString() })
}

export async function saveRecipe(draft: RecipeDraft): Promise<Recipe> {
  const fields = {
    name: draft.name.trim(),
    servings: Math.max(1, Math.round(draft.servings)),
    cookedWeightG: draft.cookedWeightG && draft.cookedWeightG > 0 ? draft.cookedWeightG : null,
    ingredients: draft.ingredients.filter((i) => i.grams > 0),
    picture: draft.picture ?? null,
    minutes: draft.minutes && draft.minutes > 0 ? Math.round(draft.minutes) : null,
    steps: (draft.steps ?? []).map((s) => s.trim()).filter(Boolean),
    spice: draft.spice?.trim() || undefined,
    meals: draft.meals ?? [],
    keepDays: draft.keepDays && draft.keepDays > 0 ? Math.round(draft.keepDays) : null,
  }
  if (draft.id) {
    const prev = await getRecipe(draft.id)
    if (prev) {
      const row: Recipe = { ...prev, ...fields, updatedAt: new Date().toISOString() }
      await db.recipes.put(row)
      return row
    }
  }
  const row = newRow<Recipe>(fields)
  await db.recipes.add(row)
  return row
}

/** Deletes a recipe. A dish of the catalogue only loses its changes: the original is back. */
export async function deleteRecipe(id: string): Promise<Recipe | null> {
  const row = await db.recipes.get(id)
  if (row) await db.recipes.delete(id)
  return row ?? null
}

export async function restoreRecipe(row: Recipe): Promise<void> {
  await db.recipes.put(row)
}

export async function ingredientFoods(recipes: readonly Pick<Recipe, 'ingredients'>[]): Promise<Map<string, Food>> {
  const ids = [...new Set(recipes.flatMap((r) => r.ingredients.map((i) => i.foodId)))]
  const rows = await db.foods.bulkGet(ids)
  // dishes are made of built-in foods, which a list of the user's own may have replaced
  return new Map(ids.flatMap((id, i) => {
    const f = rows[i] ?? builtInFoods().get(id)
    return f ? [[id, f] as const] : []
  }))
}

/** The user's recipes as foods for search, lists and the portion screen; `all` adds the catalogue. */
export async function recipeFoods(all = false): Promise<Food[]> {
  const recipes = all ? await allDishes() : await listRecipes()
  const foods = await ingredientFoods(recipes)
  return recipes.map((r) => recipeAsFood(r, foods))
}

export async function recipeFood(recipeId: string): Promise<Food | null> {
  const r = await getRecipe(recipeId)
  if (!r) return null
  return recipeAsFood(r, await ingredientFoods([r]))
}

// ---- saved meals ------------------------------------------------------------------------

export async function listMealTemplates(): Promise<MealTemplate[]> {
  const rows = await db.mealTemplates.toArray()
  return rows.sort((a, b) => a.name.localeCompare(b.name))
}

export async function saveMealTemplate(name: string, entries: readonly DiaryEntry[]): Promise<MealTemplate> {
  const row = newRow<MealTemplate>({
    name: name.trim(),
    items: entries.map((e) => ({
      foodId: e.foodId ?? null,
      recipeId: e.recipeId ?? null,
      name: e.name,
      grams: e.grams ?? 0,
      macros: { ...e.macros },
      ...(e.servingName ? { servingName: e.servingName, servingCount: e.servingCount ?? 1 } : {}),
      ...(e.parts ? { parts: e.parts, share: e.share ?? 1 } : {}),
    })),
  })
  await db.mealTemplates.add(row)
  return row
}

export async function deleteMealTemplate(id: string): Promise<MealTemplate | null> {
  const row = await db.mealTemplates.get(id)
  if (row) await db.mealTemplates.delete(id)
  return row ?? null
}

export async function restoreMealTemplate(row: MealTemplate): Promise<void> {
  await db.mealTemplates.put(row)
}

/** Logs every item of a saved meal; returns the new entries so the log can be undone. */
export async function logMealTemplate(t: MealTemplate, meal: Meal, date: string): Promise<DiaryEntry[]> {
  const rows = t.items.map((it) =>
    newRow<DiaryEntry>({
      date,
      meal,
      foodId: it.foodId ?? null,
      recipeId: it.recipeId ?? null,
      name: it.name,
      grams: it.grams > 0 ? it.grams : null,
      servingName: it.servingName ?? null,
      servingCount: it.servingCount ?? null,
      macros: { ...it.macros },
      source: 'copy',
      ...(it.parts ? { parts: it.parts, share: it.share ?? 1 } : {}),
    }),
  )
  await db.diaryEntries.bulkAdd(rows)
  return rows
}
