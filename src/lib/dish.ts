// A dish that is one line in the diary but knows its ingredients. Its energy and macros are
// always the sum of the ingredients, each with the values of its own food, times the share
// that was eaten. So a wrong ingredient can be corrected later without touching the rest.

import type { DiaryEntry, DishPart, Food, Nutrients } from '../db'
import { roundNutrients, scaleNutrients, sumNutrients } from './macros'
import { recipeIdOf } from './recipes'

/** An ingredient from a food and its amount. */
export function partOf(food: Food, grams: number): DishPart {
  const recipeId = recipeIdOf(food.id)
  return {
    foodId: recipeId ? null : food.id,
    ...(recipeId ? { recipeId } : {}),
    name: food.name,
    ...(food.brand ? { brand: food.brand } : {}),
    grams,
    macros: roundNutrients(scaleNutrients(food.per100, grams)),
  }
}

/** What the dish comes to for the share that was eaten. */
export function dishTotals(parts: readonly DishPart[], share = 1): { grams: number; macros: Nutrients } {
  return {
    grams: Math.round(parts.reduce((n, p) => n + p.grams, 0) * share),
    macros: roundNutrients(scaleNutrients(sumNutrients(parts.map((p) => p.macros)), share * 100)),
  }
}

/** Everything eaten by itself: a dish gives its ingredients, in the share that was eaten. */
export function eatenFoods<T extends Pick<DiaryEntry, 'foodId' | 'recipeId' | 'grams' | 'parts' | 'share'>>(entries: readonly T[]): T[] {
  return entries.flatMap((e) =>
    e.parts ? e.parts.map((p) => ({ ...e, foodId: p.foodId ?? null, recipeId: p.recipeId ?? null, grams: p.grams * (e.share ?? 1), parts: undefined, share: undefined })) : [e],
  )
}

/** The shares to choose from with one tap. */
export const SHARES = [0.25, 0.5, 0.75, 1] as const

const SHARE_TEXT: Record<number, string> = { 0.25: '¼', 0.5: '½', 0.75: '¾' }
/** "¾" or "60 %"; the whole dish is "Alles". */
export const shareText = (share: number): string => (share === 1 ? 'Alles' : (SHARE_TEXT[share] ?? `${Math.round(share * 100)} %`))
