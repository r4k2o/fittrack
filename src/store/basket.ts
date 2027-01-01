// The basket: what has been picked but not yet written to the diary. Food is collected
// item by item (search, scan, Quick-Add, a saved meal) and logged all at once. It is kept
// on the phone, so closing the app halfway does not lose it; it never goes into a backup.

import { useSyncExternalStore } from 'react'
import { newRow, type DiaryEntry, type DiarySource, type Food, type Meal, type MealTemplate } from '../db'
import { scaleNutrients } from '../lib/macros'
import { logFood, logQuickAdd, type PortionChoice, type QuickAdd } from './diary'
import { keepFood } from './products'
import { logMealTemplate } from './recipes'

export type BasketContent =
  | { kind: 'food'; food: Food; portion: PortionChoice; source: DiarySource }
  | { kind: 'quick'; quick: QuickAdd }
  | { kind: 'meal'; template: MealTemplate }

export type BasketItem = BasketContent & { key: string; date: string; meal: Meal }

const KEY = 'basket'

function load(): BasketItem[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(rows) ? (rows as BasketItem[]) : []
  } catch {
    return []
  }
}

let items: BasketItem[] = load()
const listeners = new Set<() => void>()

function set(next: BasketItem[]): void {
  items = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // without storage the basket lasts as long as the app is open
  }
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

export const basketItems = (): readonly BasketItem[] => items

/** A dish's photo is left out: it is not needed to log it and would not survive storage. */
function slim(c: BasketContent): BasketContent {
  if (c.kind !== 'food') return c
  const food = { ...c.food }
  delete food.picture
  return { ...c, food }
}

export function addToBasket(content: BasketContent, meal: Meal, date: string): void {
  set([...items, { ...slim(content), key: crypto.randomUUID(), date, meal }])
}

export function changeInBasket(key: string, content: BasketContent, meal: Meal): void {
  set(items.map((i) => (i.key === key ? { ...slim(content), key, date: i.date, meal } : i)))
}

export function removeFromBasket(keys: readonly string[]): void {
  set(items.filter((i) => !keys.includes(i.key)))
}

export function restoreToBasket(rows: readonly BasketItem[]): void {
  set([...items.filter((i) => !rows.some((r) => r.key === i.key)), ...rows])
}

/** What is waiting for a day, in the order it was picked. */
export function useBasket(date: string): BasketItem[] {
  const all = useSyncExternalStore(subscribe, basketItems)
  return all.filter((i) => i.date === date)
}

export function itemName(i: BasketContent): string {
  if (i.kind === 'food') return i.food.name
  if (i.kind === 'meal') return i.template.name
  return i.quick.name?.trim() || 'Quick-Add'
}

export function itemKcal(i: BasketContent): number {
  if (i.kind === 'food') return scaleNutrients(i.food.per100, i.portion.grams).kcal
  if (i.kind === 'meal') return i.template.items.reduce((n, e) => n + e.macros.kcal, 0)
  return i.quick.kcal
}

/**
 * Writes the items to the diary and returns the entries. They leave the basket first, so a
 * second tap cannot log them twice; whatever fails to be written goes back in.
 */
export async function logBasket(rows: readonly BasketItem[]): Promise<DiaryEntry[]> {
  const waiting = rows.filter((r) => items.some((i) => i.key === r.key))
  removeFromBasket(waiting.map((r) => r.key))
  const out: DiaryEntry[] = []
  for (const [n, i] of waiting.entries()) {
    try {
      if (i.kind === 'food') out.push(await logFood(await keepFood(i.food), i.portion, i.meal, i.date, i.source))
      else if (i.kind === 'meal') out.push(...(await logMealTemplate(i.template, i.meal, i.date)))
      else out.push(await logQuickAdd(i.quick, i.meal, i.date))
    } catch (e) {
      restoreToBasket(waiting.slice(n))
      throw e
    }
  }
  return out
}

/** A stand-in entry, for screens that edit what is in the basket like something logged. */
export function asEntry(i: BasketItem & { kind: 'food' }): DiaryEntry {
  return newRow<DiaryEntry>({ date: i.date, meal: i.meal, name: i.food.name, grams: i.portion.grams, servingName: i.portion.servingName ?? null, servingCount: i.portion.servingCount ?? null, macros: scaleNutrients(i.food.per100, i.portion.grams), source: i.source })
}
