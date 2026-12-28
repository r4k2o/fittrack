// What to eat, without a timetable: a few dishes are chosen for the coming days, cooked
// portions are counted, and every empty meal gets suggestions sized to what the day still
// holds. No dish has a day, nothing is ever overdue, and eating out changes nothing.
//
// How much is left is never stored. It follows from the diary: a logged portion of a dish
// takes one from what was cooked, then from what was chosen. So an undo, a correction or a
// deleted entry puts it back by itself.

import type { DiaryEntry, Meal, Nutrients, Recipe } from '../db'
import { addDays, daysBetween } from './dates'
import { isMain, isPrep, suits } from './dishes'

/** A dish chosen for the coming days. */
export interface Pick {
  id: string
  recipeId: string
  portions: number
  /** When it was chosen; what was eaten before does not count. */
  at: string
  /** Bought ingredients by food, with the portions they were bought for. */
  bought?: Record<string, number>
}

/** Cooked portions, in the fridge or the freezer. */
export interface Batch {
  id: string
  recipeId: string
  portions: number
  /** Grams of one portion when it was cooked. */
  servingG: number
  day: string
  at: string
  keepDays: number | null
  frozen?: boolean
}

export interface Menu {
  picks: Pick[]
  batches: Batch[]
}

export const EMPTY_MENU: Menu = { picks: [], batches: [] }

export type PickLeft = Pick & { left: number }
export type BatchLeft = Batch & {
  left: number
  /** The last day it is good, null when frozen or when nobody said. */
  until: string | null
}

/** Less than this is a taste, not a portion. */
const CRUMBS = 0.2
/** Cooked dishes past their time are still listed this long, so they can be thrown out. */
const LISTED_AFTER = 2

const quarter = (n: number) => Math.round(n * 4) / 4

type Some<T, K extends keyof T> = { [P in K]: T[P] }
type Eaten = Some<DiaryEntry, 'recipeId' | 'grams' | 'date' | 'createdAt'>

/** What is left of everything chosen and cooked, after what was eaten. */
export function menuLeft(menu: Menu, entries: readonly Eaten[], servingG: (recipeId: string) => number, localDayOf: (iso: string) => string): { picks: PickLeft[]; batches: BatchLeft[] } {
  const batches = menu.batches.map((b) => ({ ...b, left: b.portions, until: b.frozen || !b.keepDays ? null : addDays(b.day, b.keepDays) })).sort((a, b) => a.at.localeCompare(b.at))
  const picks = menu.picks.map((p) => ({ ...p, left: p.portions }))
  const eaten = entries.filter((e) => e.recipeId && e.grams).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
  /** Eaten on a later day, or on the same day and written down afterwards. */
  const after = (e: Eaten, at: string) => {
    const day = localDayOf(at)
    return e.date > day || (e.date === day && e.createdAt >= at)
  }
  for (const e of eaten) {
    let grams = e.grams!
    for (const b of batches) {
      if (b.recipeId !== e.recipeId || b.left <= 0 || b.servingG <= 0 || !after(e, b.at)) continue
      const took = Math.min(b.left, grams / b.servingG)
      b.left -= took
      grams -= took * b.servingG
      // a bigger helping of the last portion is still that portion, not the start of another
      if (grams < b.servingG * 0.6) grams = 0
    }
    const size = servingG(e.recipeId!)
    if (size <= 0) continue
    for (const p of picks) {
      if (p.recipeId !== e.recipeId || p.left <= 0 || grams <= 0 || !after(e, p.at)) continue
      const took = Math.min(p.left, grams / size)
      p.left -= took
      grams -= took * size
    }
  }
  const some = <T extends { left: number }>(list: T[]) => list.map((x) => ({ ...x, left: quarter(x.left) })).filter((x) => x.left >= CRUMBS)
  return { picks: some(picks), batches: some(batches) }
}

/** Good to eat on that day. */
export const isGood = (b: Some<BatchLeft, 'until'>, day: string): boolean => !b.until || b.until >= day
export const isListed = (b: Some<BatchLeft, 'until'>, day: string): boolean => !b.until || addDays(b.until, LISTED_AFTER) >= day

const FRACTION: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' }
/** "2", "1½", "¾". */
export function portionNumber(n: number): string {
  const q = quarter(n)
  const whole = Math.floor(q)
  const rest = FRACTION[String(q - whole)] ?? ''
  return whole || !rest ? `${whole}${rest}` : rest
}
export const portionsText = (n: number): string => `${portionNumber(n)} ${quarter(n) > 0 && quarter(n) <= 1 ? 'Portion' : 'Portionen'}`

// ---- how much ------------------------------------------------------------------------------

/** How a day's food is usually spread; open meals share what is left in these proportions. */
const SHARE: Record<Meal, number> = { breakfast: 25, lunch: 30, dinner: 32, snacks: 13 }

export interface Budget {
  kcal: number
  protein: number
}

/** What one of the open meals may have, of all that is left today. */
export function mealBudget(left: Budget, meal: Meal, open: readonly Meal[]): Budget {
  const all = open.reduce((n, m) => n + SHARE[m], 0)
  const part = all > 0 ? SHARE[meal] / all : 1
  return { kcal: Math.max(0, left.kcal * part), protein: Math.max(0, left.protein * part) }
}

/** The portion that comes closest to the budget; a plain one unless another is clearly better. */
export function fittingPortion(kcal: number, budget: Budget | null, { whole = false, max = 1.5 }: { whole?: boolean; max?: number } = {}): number {
  if (!budget || kcal <= 0) return Math.min(1, max)
  const sizes = (whole ? [1, 2] : [0.75, 1, 1.25, 1.5]).filter((s) => s <= max)
  if (!sizes.length) return max
  const off = (s: number) => Math.abs(kcal * s - budget.kcal) + (s === 1 ? 0 : 0.1 * budget.kcal)
  return sizes.reduce((best, s) => (off(s) < off(best) ? s : best), sizes.includes(1) ? 1 : sizes[0])
}

// ---- today's ideas --------------------------------------------------------------------------

export interface Dish {
  recipe: Recipe
  /** Of one portion. */
  per: Nutrients
}

export interface Idea extends Dish {
  from: 'cooked' | 'chosen' | 'catalogue'
  portion: number
  /** What is left of it: cooked portions, or portions of the chosen dish. */
  left?: number
  until?: string | null
}

/** A number between 0 and 1 that stays the same for the same text: ideas change by the day, not by the minute. */
export function steady(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

/** 1 when a portion can be made to fit the budget, less the further off it is. */
function fits(d: Dish, portion: number, budget: Budget | null): number {
  if (!budget || budget.kcal <= 0) return 0.5
  const kcal = d.per.kcal * portion
  const off = Math.min(1, Math.abs(kcal - budget.kcal) / budget.kcal)
  // too little is easily added to, too much is not a snack any more
  const energy = kcal > budget.kcal ? 0.5 - off : 0.5 - off / 2
  // protein still missing counts for more than protein there is plenty of
  const protein = budget.protein > 0 ? Math.min(1, (d.per.protein * portion) / budget.protein) : 1
  return energy + protein * 0.5
}

export interface IdeasInput {
  day: string
  /** The empty meals still to come today, in their order. */
  open: readonly Meal[]
  left: Budget | null
  picks: readonly PickLeft[]
  batches: readonly BatchLeft[]
  dishes: ReadonlyMap<string, Dish>
  /** Days since a dish was last eaten, for those eaten lately. */
  eaten: ReadonlyMap<string, number>
  count?: number
}

/**
 * Up to three ideas for every open meal: what is cooked and has to be eaten first, then what
 * was chosen, then quick dishes from the catalogue that were not on the table lately.
 */
export function mealIdeas({ day, open, left, picks, batches, dishes, eaten, count = 3 }: IdeasInput): Map<Meal, Idea[]> {
  const out = new Map<Meal, Idea[]>()
  const shown = new Set<string>()
  for (const meal of open) {
    const budget = left && mealBudget(left, meal, open)
    const ideas: Idea[] = []
    const has = (id: string) => ideas.some((i) => i.recipe.id === id)
    // a recipe of the user's own may not say when it suits: then it is a main dish
    const ok = (r: Recipe) => (r.meals?.length ? suits(r, meal) : meal === 'lunch' || meal === 'dinner')
    const cooked = batches.filter((b) => isGood(b, day)).sort((a, b) => (a.until ?? '9').localeCompare(b.until ?? '9'))
    for (const b of cooked) {
      const d = dishes.get(b.recipeId)
      if (!d || !ok(d.recipe) || has(b.recipeId) || ideas.length >= count) continue
      ideas.push({ ...d, from: 'cooked', left: b.left, until: b.until, portion: fittingPortion(d.per.kcal, budget, { whole: d.recipe.whole, max: Math.min(1.5, b.left) }) })
    }
    const sized = (d: Dish) => fittingPortion(d.per.kcal, budget, { whole: d.recipe.whole, max: d.recipe.whole ? 2 : 1.5 })
    const best = (list: { d: Dish; score: number; left?: number }[], from: 'chosen' | 'catalogue') => {
      for (const { d, left: l } of list.sort((a, b) => b.score - a.score)) {
        if (ideas.length >= count) return
        if (has(d.recipe.id)) continue
        ideas.push({ ...d, from, portion: sized(d), ...(l != null ? { left: l } : {}) })
        if (from === 'catalogue') shown.add(d.recipe.id)
      }
    }
    best(
      picks.flatMap((p) => {
        const d = dishes.get(p.recipeId)
        return d && ok(d.recipe) ? [{ d, left: p.left, score: fits(d, sized(d), budget) + steady(`${day}${meal}${p.recipeId}`) * 0.2 }] : []
      }),
      'chosen',
    )
    best(
      [...dishes.values()]
        .filter(({ recipe: r }) => suits(r, meal) && r.servings <= 2 && (r.minutes ?? 99) <= 20 && !shown.has(r.id) && (eaten.get(r.id) ?? 99) > 2)
        .map((d) => ({ d, score: fits(d, sized(d), budget) + (d.recipe.favorite ? 0.35 : 0) + steady(`${day}${meal}${d.recipe.id}`) * 0.7 })),
      'catalogue',
    )
    out.set(meal, ideas)
  }
  return out
}

// ---- a proposal for the coming days ------------------------------------------------------------

export interface ProposeInput {
  dishes: ReadonlyMap<string, Dish>
  /** How many main dishes. */
  count: number
  /** Whether a breakfast comes along. */
  breakfast?: boolean
  eaten: ReadonlyMap<string, number>
  /** Already chosen, cooked or turned down: not proposed. */
  skip?: ReadonlySet<string>
  /** Dishes that stay, when only others are to be swapped. */
  keep?: readonly string[]
  random?: () => number
}

/** What one cooks for one person: the whole pot of a dish that keeps, else as it is written. */
export const usualPortions = (r: Recipe): number => (isMain(r) || r.servings > 1 ? r.servings : 3)

/**
 * Main dishes for a few days that go well together: at least one to cook ahead but not more
 * than half of them, no two of a kind if it can be helped, favourites sooner, last week's
 * dishes later, and with ingredients that serve twice.
 */
export function proposeMenu({ dishes, count, breakfast = false, eaten, skip = new Set(), keep = [], random = Math.random }: ProposeInput): string[] {
  const chosen = keep.map((id) => dishes.get(id)).filter((d): d is Dish => !!d)
  const luck = new Map([...dishes.keys()].map((id) => [id, random()]))
  const free = (d: Dish) => !skip.has(d.recipe.id) && !chosen.includes(d)
  const score = (d: Dish): number => {
    const r = d.recipe
    const others = chosen.filter((c) => isMain(c.recipe) === isMain(r))
    const same = others.filter((c) => c.recipe.kind && c.recipe.kind === r.kind).length
    const shared = r.ingredients.filter((i) => others.some((c) => c.recipe.ingredients.some((j) => j.foodId === i.foodId))).length
    const ago = eaten.get(r.id)
    return (
      luck.get(r.id)! +
      (r.favorite ? 0.5 : 0) +
      Math.min(3, shared) * 0.12 -
      same * 0.7 -
      (ago != null && ago < 8 ? 0.8 : 0) +
      // dishes that fill up on protein, up to 40 % of their energy
      Math.min(0.4, (d.per.protein * 4) / Math.max(1, d.per.kcal)) * 0.8
    )
  }
  const take = (from: Dish[]) => {
    const best = from.filter(free).sort((a, b) => score(b) - score(a))[0]
    if (best) chosen.push(best)
    return !!best
  }
  const mains = [...dishes.values()].filter((d) => isMain(d.recipe) && !suits(d.recipe, 'breakfast'))
  const ahead = mains.filter((d) => isPrep(d.recipe) && d.recipe.servings >= 3)
  const quick = mains.filter((d) => (d.recipe.minutes ?? 99) <= 25 && d.recipe.servings <= 2)
  const mainsChosen = () => chosen.filter((d) => isMain(d.recipe) && !suits(d.recipe, 'breakfast'))
  while (mainsChosen().length < count) {
    const big = mainsChosen().filter((d) => ahead.includes(d)).length
    const more = big < 1 ? ahead : big < Math.floor(count / 2) && random() < 0.4 ? ahead : quick
    if (!take(more) && !take(mains)) break
  }
  if (breakfast && !chosen.some((d) => suits(d.recipe, 'breakfast'))) take([...dishes.values()].filter((d) => d.recipe.meals?.[0] === 'breakfast' && !isMain(d.recipe)))
  return chosen.map((d) => d.recipe.id)
}

/** The day a dish keeps until, in words: "bis heute", "bis Donnerstag", "bis 3. Jänner". */
export function untilText(until: string, today: string, weekday: (day: string) => string, date: (day: string) => string): string {
  const n = daysBetween(today, until)
  if (n < 0) return `war gut bis ${n === -1 ? 'gestern' : weekday(until)}`
  return `gut bis ${n === 0 ? 'heute' : n === 1 ? 'morgen' : n < 7 ? weekday(until) : date(until)}`
}
