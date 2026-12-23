// Package sizes: read from label text, written in words.

import { fmt1, fmtInt } from './format'

export type Unit = 'g' | 'ml'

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
 * A package size from label text: "500 g", "1 l", "1,5L", "6 x 1,5 l", "4x125g",
 * "250ml". Returns the total in g or ml, or null when there is none.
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

/** "320 g", "1,5 kg", "750 ml", "1 l". */
export function fmtAmount(amount: number, unit: Unit): string {
  const a = Math.max(0, amount)
  if (a >= 1000) return `${fmt1(Math.round(a / 100) / 10)} ${unit === 'g' ? 'kg' : 'l'}`
  return `${fmtInt(a)} ${unit}`
}
