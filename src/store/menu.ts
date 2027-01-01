// The menu in the database: choosing dishes, cooking them, and the shopping list that
// follows. Everything lives in the settings table, which needs no new database version and
// is part of the backup.

import { db, newId, type DiaryEntry, type Meal, type Recipe } from '../db'
import { addDays, daysBetween, localDay } from '../lib/dates'
import { eatenFoods } from '../lib/dish'
import { isGood, isListed, mealIdeas, menuLeft, usualPortions, type Batch, type BatchLeft, type Budget, type Dish, type Idea, type Menu, type Pick, type PickLeft } from '../lib/menu'
import { sumNutrients } from '../lib/macros'
import { PORTION, recipeAsFood, recipeTotals } from '../lib/recipes'
import { shoppingLines, type ShopLine } from '../lib/shopping'
import { burnedKcal } from './cardio'
import { logFood, MEALS } from './diary'
import { targetFor } from './profile'
import { allDishes, getRecipe, ingredientFoods, keepRecipe } from './recipes'
import { changeSetting, getSetting } from './settings'

const localDayOf = (iso: string) => localDay(new Date(iso))

const changeMenu = (change: (m: Menu) => Menu) => changeSetting('menu', change)

async function dishesById(recipes: readonly Recipe[]): Promise<Map<string, Dish>> {
  const foods = await ingredientFoods(recipes)
  return new Map(recipes.map((r) => [r.id, { recipe: r, per: recipeTotals(r, foods).perServing }]))
}

/** Every dish there is, with the values of one portion. */
export async function dishes(): Promise<Map<string, Dish>> {
  return dishesById(await allDishes())
}

export interface MenuNow {
  picks: (PickLeft & Dish)[]
  batches: (BatchLeft & Dish)[]
}

/** What is chosen and cooked, with what is left of it. */
export async function menuNow(today: string): Promise<MenuNow> {
  const menu = await getSetting('menu')
  const ids = [...new Set([...menu.picks, ...menu.batches].map((x) => x.recipeId))]
  if (!ids.length) return { picks: [], batches: [] }
  const recipes = (await Promise.all(ids.map(getRecipe))).filter((r): r is Recipe => !!r)
  const foods = await ingredientFoods(recipes)
  const known = new Map(recipes.map((r) => [r.id, { recipe: r, totals: recipeTotals(r, foods) }]))
  const from = [...menu.picks.map((p) => localDayOf(p.at)), ...menu.batches.map((b) => b.day)].sort()[0]
  const entries = await db.diaryEntries.where('date').aboveOrEqual(from).toArray()
  const { picks, batches } = menuLeft(menu, eatenFoods(entries), (id) => known.get(id)?.totals.servingG ?? 0, localDayOf)
  const dish = <T extends { recipeId: string }>(x: T) => {
    const k = known.get(x.recipeId)
    return k ? [{ ...x, recipe: k.recipe, per: k.totals.perServing }] : []
  }
  return { picks: picks.flatMap(dish), batches: batches.filter((b) => isListed(b, today)).flatMap(dish) }
}

/** Drops what is eaten up or long gone, so the list does not grow for ever. */
async function tidy(): Promise<void> {
  const today = localDay()
  const now = await menuNow(today)
  const live = new Set([...now.picks, ...now.batches].map((x) => x.id))
  // kept for a few days, so an undone or corrected entry finds its dish again
  const recent = (iso: string) => daysBetween(localDayOf(iso), today) < 14
  await changeMenu((m) => ({ picks: m.picks.filter((p) => live.has(p.id) || recent(p.at)), batches: m.batches.filter((b) => live.has(b.id) || recent(b.at)) }))
}

/** Chooses dishes, each with the portions one usually cooks. One that is chosen already stays as it is. */
export async function choose(recipes: readonly Recipe[], portions?: number): Promise<string[]> {
  const today = localDay()
  await tidy()
  const { picks } = await menuNow(today)
  const have = new Set(picks.map((p) => p.recipeId))
  const at = new Date().toISOString()
  const rows = recipes.filter((r) => !have.has(r.id)).map((r): Pick => ({ id: newId(), recipeId: r.id, portions: portions ?? usualPortions(r), at }))
  if (rows.length) await changeMenu((m) => ({ ...m, picks: [...m.picks, ...rows] }))
  return rows.map((r) => r.id)
}

export const unchoose = (ids: readonly string[]) => changeMenu((m) => ({ ...m, picks: m.picks.filter((p) => !ids.includes(p.id)) }))

export async function restoreMenu(menu: Menu): Promise<void> {
  await changeMenu(() => menu)
}

/** Sets how many portions are still to come, on top of what was eaten already. */
export async function setPortions(pick: PickLeft, left: number): Promise<void> {
  const by = Math.max(1, left) - pick.left
  await changeMenu((m) => ({ ...m, picks: m.picks.map((p) => (p.id === pick.id ? { ...p, portions: p.portions + by } : p)) }))
}

/**
 * A dish was cooked: its portions are now in the fridge and it leaves the chosen ones.
 * With `eat`, a portion is logged on top. Returns the undo.
 */
export async function cooked(recipe: Recipe, portions: number, eat?: { meal: Meal; date: string; portion: number }): Promise<() => Promise<void>> {
  const before = await getSetting('menu')
  await keepRecipe(recipe.id)
  const at = new Date()
  const { servingG } = recipeTotals(recipe, await ingredientFoods([recipe]))
  const batch: Batch = { id: newId(), recipeId: recipe.id, portions, servingG, day: localDay(at), at: at.toISOString(), keepDays: recipe.keepDays ?? null }
  await changeMenu((m) => ({ picks: m.picks.filter((p) => p.recipeId !== recipe.id), batches: [...m.batches, batch] }))
  const entry = eat && (await eatPortion(recipe, eat.portion, eat.meal, eat.date))
  return async () => {
    if (entry) await db.diaryEntries.delete(entry.id)
    await changeMenu((m) => ({ picks: [...m.picks, ...before.picks.filter((p) => p.recipeId === recipe.id && !m.picks.some((x) => x.id === p.id))], batches: m.batches.filter((b) => b.id !== batch.id) }))
  }
}

/** Logs portions of a dish; what was cooked or chosen goes down by itself. */
export async function eatPortion(recipe: Recipe, portion: number, meal: Meal, date: string): Promise<DiaryEntry> {
  await keepRecipe(recipe.id)
  const food = recipeAsFood(recipe, await ingredientFoods([recipe]))
  const size = food.servings[0]?.grams ?? 100
  return logFood(food, { grams: size * portion, servingName: PORTION, servingCount: portion }, meal, date, 'recipe')
}

export const removeBatch = (id: string) => changeMenu((m) => ({ ...m, batches: m.batches.filter((b) => b.id !== id) }))

/** Into the freezer, where it keeps; out of it, it is good for two more days. */
export async function setFrozen(id: string, frozen: boolean, today: string): Promise<void> {
  await changeMenu((m) => ({
    ...m,
    batches: m.batches.map((b) => (b.id === id ? { ...b, frozen, ...(frozen ? {} : { keepDays: Math.max(0, daysBetween(b.day, today)) + 2 }) } : b)),
  }))
}

/** Days since each dish was last eaten, over the last two weeks. */
export async function eatenLately(today: string): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  await db.diaryEntries
    .where('date')
    .between(addDays(today, -14), today, true, true)
    .each((e) => {
      const ago = daysBetween(e.date, today)
      for (const { recipeId } of eatenFoods([e])) if (recipeId && ago < (out.get(recipeId) ?? 99)) out.set(recipeId, ago)
    })
  return out
}

/** Below this the day is as good as full, and nobody needs an idea for more. */
const FULL = 90

/** Ideas for the meals of today that are still empty, from the one that is due now on. */
export async function ideasForToday(today: string, due: Meal): Promise<Map<Meal, Idea[]>> {
  const entries = await db.diaryEntries.where('date').equals(today).toArray()
  const open = MEALS.slice(MEALS.indexOf(due)).filter((m) => !entries.some((e) => e.meal === m))
  if (!open.length) return new Map()
  const target = (await targetFor(today)) ?? (await db.nutritionTargets.orderBy('effectiveFrom').first())
  const eatenToday = sumNutrients(entries.map((e) => e.macros))
  const burned = target && (await getSetting('addBurnedCalories')) ? await burnedKcal(today) : 0
  const left: Budget | null = target ? { kcal: target.kcal + burned - eatenToday.kcal, protein: Math.max(0, target.proteinG - eatenToday.protein) } : null
  if (left && left.kcal < FULL) return new Map()
  const [now, all, eaten] = await Promise.all([menuNow(today), dishes(), eatenLately(today)])
  // chosen or cooked dishes count even when they were hidden from the catalogue since
  for (const x of [...now.picks, ...now.batches]) if (!all.has(x.recipeId)) all.set(x.recipeId, x)
  return mealIdeas({ day: today, open, left, picks: now.picks, batches: now.batches.filter((b) => isGood(b, today)), dishes: all, eaten })
}

// ---- shopping ----------------------------------------------------------------------------------

export async function shoppingNow(today: string): Promise<ShopLine[]> {
  const [{ picks }, staples] = await Promise.all([menuNow(today), getSetting('staples')])
  const foods = await ingredientFoods(picks.map((p) => p.recipe))
  return shoppingLines(picks.map((p) => ({ id: p.id, recipe: p.recipe, portions: p.left, bought: p.bought })), foods, staples)
}

/** Ticks a food off for every chosen dish that needs it, or puts it back on the list. */
export async function setBought(foodId: string, bought: boolean, today: string): Promise<void> {
  const left = new Map((await menuNow(today)).picks.map((p) => [p.id, p.left]))
  await changeMenu((m) => ({
    ...m,
    picks: m.picks.map((p) => {
      if (!left.has(p.id)) return p
      const { [foodId]: _, ...rest } = p.bought ?? {}
      return { ...p, bought: bought ? { ...rest, [foodId]: left.get(p.id)! } : rest }
    }),
  }))
}

/** What the kitchen has to say in one line on the food page. */
export async function kitchenCounts(today: string): Promise<{ cooked: number; chosen: number; toBuy: number }> {
  const [now, lines, own] = await Promise.all([menuNow(today), shoppingNow(today), getSetting('shoppingOwn')])
  return {
    cooked: now.batches.filter((b) => isGood(b, today)).reduce((n, b) => n + b.left, 0),
    chosen: now.picks.length,
    toBuy: lines.filter((l) => !l.done && l.aisle !== 'Vorrat').length + own.filter((i) => !i.done).length,
  }
}

export const setStaple = (foodId: string, always: boolean) => changeSetting('staples', (s) => ({ ...s, [foodId]: always }))

export const addOwnItem = (name: string) => changeSetting('shoppingOwn', (l) => (name.trim() ? [...l, { id: newId(), name: name.trim(), done: false }] : l))
export const toggleOwnItem = (id: string) => changeSetting('shoppingOwn', (l) => l.map((i) => (i.id === id ? { ...i, done: !i.done } : i)))
export const removeOwnItem = (id: string) => changeSetting('shoppingOwn', (l) => l.filter((i) => i.id !== id))
export const clearOwnDone = () => changeSetting('shoppingOwn', (l) => l.filter((i) => !i.done))
