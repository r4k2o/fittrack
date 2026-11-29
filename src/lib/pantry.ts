// Pantry arithmetic: package sizes from label text, what counts as running low, and
// amounts in words. Everything here is pure, so it is tested without a database.

import type { Recipe } from '../db'
import type { PantryItem, ReceiptLine, Unit } from '../kitchen/db'
import { fmt1, fmtInt } from './format'

const UNIT_FACTOR: Record<string, { f: number; unit: Unit }> = {
  kg: { f: 1000, unit: 'g' },
  g: { f: 1, unit: 'g' },
  gr: { f: 1, unit: 'g' },
  l: { f: 1000, unit: 'ml' },
  ltr: { f: 1000, unit: 'ml' },
  ml: { f: 1, unit: 'ml' },
  cl: { f: 10, unit: 'ml' },
}

/**
 * A package size from label or receipt text: "500 g", "1 l", "1,5L", "6 x 1,5 l",
 * "4x125g", "250ml". Returns the total in g or ml, or null when there is none.
 */
export function parseQuantity(text: string | null | undefined): { amount: number; unit: Unit } | null {
  if (!text) return null
  const t = text.toLowerCase().replace(/(\d),(\d)/g, '$1.$2')
  const multi = t.match(/(\d+)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(kg|gr|g|ltr|l|ml|cl)\b/)
  const single = t.match(/(\d+(?:\.\d+)?)\s*(kg|gr|g|ltr|l|ml|cl)\b/)
  const m = multi ? { n: Number(multi[1]), v: Number(multi[2]), u: multi[3] } : single ? { n: 1, v: Number(single[1]), u: single[2] } : null
  if (!m || !(m.v > 0) || !(m.n > 0)) return null
  const { f, unit } = UNIT_FACTOR[m.u]
  const amount = Math.round(m.n * m.v * f * 10) / 10
  return amount > 0 && amount < 100_000 ? { amount, unit } : null
}

export type StockStatus = 'ok' | 'low' | 'empty'

/** Running low: the user's own mark, else a fifth of a package (at least one piece). */
export function lowThreshold(item: Pick<PantryItem, 'lowAt' | 'packageAmount' | 'pieceG'>): number {
  if (item.lowAt != null) return item.lowAt
  if (item.packageAmount) return Math.max(item.packageAmount * 0.2, item.pieceG ?? 0)
  return 0
}

export function stockStatus(item: Pick<PantryItem, 'remaining' | 'lowAt' | 'packageAmount' | 'pieceG'>): StockStatus {
  if (item.remaining < 1) return 'empty'
  return item.remaining <= lowThreshold(item) ? 'low' : 'ok'
}

/** "320 g", "1,5 kg", "750 ml", "1 l". */
export function fmtAmount(amount: number, unit: Unit): string {
  const a = Math.max(0, amount)
  if (a >= 1000) return `${fmt1(Math.round(a / 100) / 10)} ${unit === 'g' ? 'kg' : 'l'}`
  return `${fmtInt(a)} ${unit}`
}

/** Share of one package left, 0–1, or null without a package size. More than one package reads 1. */
export function fillOf(item: Pick<PantryItem, 'remaining' | 'packageAmount'>): number | null {
  if (!item.packageAmount) return null
  return Math.max(0, Math.min(1, item.remaining / item.packageAmount))
}

/** "2 Packungen + 120 g" style summary for whole packages. */
export function packagesText(item: Pick<PantryItem, 'remaining' | 'packageAmount' | 'unit'>): string {
  if (!item.packageAmount || item.remaining < item.packageAmount * 1.5) return fmtAmount(item.remaining, item.unit)
  const n = Math.floor(item.remaining / item.packageAmount)
  return `${n} × ${fmtAmount(item.packageAmount, item.unit)}`
}

/** How much a receipt line adds: weighed goods by their weight, packaged goods by count × size. */
export function lineAmount(line: Pick<ReceiptLine, 'qty' | 'weightKg' | 'packageAmount' | 'unit'>): { amount: number; unit: Unit } | null {
  if (line.weightKg && line.weightKg > 0) return { amount: Math.round(line.weightKg * 1000), unit: 'g' }
  if (line.packageAmount && line.packageAmount > 0) return { amount: Math.max(1, line.qty) * line.packageAmount, unit: line.unit ?? 'g' }
  return null
}

/** Grams of each ingredient that a portion of a recipe uses, scaled by the dish weight. */
export function recipeUse(recipe: Pick<Recipe, 'ingredients' | 'cookedWeightG'>, portionG: number): { foodId: string; amount: number }[] {
  const rawG = recipe.ingredients.reduce((n, i) => n + (i.grams > 0 ? i.grams : 0), 0)
  const dishG = recipe.cookedWeightG && recipe.cookedWeightG > 0 ? recipe.cookedWeightG : rawG
  if (!(dishG > 0) || !(portionG > 0)) return []
  const f = portionG / dishG
  return recipe.ingredients.filter((i) => i.grams > 0).map((i) => ({ foodId: i.foodId, amount: Math.round(i.grams * f * 10) / 10 }))
}

/** When the app suggests buying more: as soon as an item runs low, only once it is empty, or never. */
export type WarnMode = 'low' | 'empty' | 'off'

export function needsRestock(item: Pick<PantryItem, 'remaining' | 'lowAt' | 'packageAmount' | 'pieceG'>, mode: WarnMode): boolean {
  if (mode === 'off') return false
  const s = stockStatus(item)
  return mode === 'low' ? s !== 'ok' : s === 'empty'
}

/** "320 g von 500 g", or just the amount without a package size. */
export function remainingText(item: Pick<PantryItem, 'remaining' | 'packageAmount' | 'unit'>): string {
  if (item.remaining < 1) return 'leer'
  if (item.packageAmount && item.remaining <= item.packageAmount * 1.05) return `${fmtAmount(item.remaining, item.unit)} von ${fmtAmount(item.packageAmount, item.unit)}`
  return packagesText(item)
}
