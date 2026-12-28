// Reads the built-in food database (data/baseFoods.ts) into rows for the food list.

import { BASE_FOODS_TEXT, STAPLES } from '../data/baseFoods'
import type { ListFood } from '../store/foods'
import { normalizeTerm } from './foodSearch'

export const BASE_LIST_NAME = 'Standarddatenbank'

const num = (s: string | undefined): number | undefined => {
  if (s == null || s.trim() === '') return undefined
  const n = Number(s.replace(',', '.'))
  return Number.isFinite(n) ? n : undefined
}

/** A stable id part from the name, so a newer version of the database keeps links to old diary entries. */
export const baseKey = (name: string): string => `base-${normalizeTerm(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`

export function parseBaseFoods(text: string = BASE_FOODS_TEXT): ListFood[] {
  const out: ListFood[] = []
  for (const line of text.split('\n')) {
    const l = line.trim()
    if (!l || l.startsWith('#')) continue
    const [name, kcal, protein, carbs, fat, fibre, sugar, satFat, servings, synonyms] = l.split('|')
    const k = num(kcal)
    const p = num(protein)
    const c = num(carbs)
    const f = num(fat)
    if (!name || k == null || p == null || c == null || f == null) continue
    const fi = num(fibre)
    const su = num(sugar)
    const sa = num(satFat)
    out.push({
      key: baseKey(name),
      name: name.trim(),
      per100: { kcal: k, protein: p, carbs: c, fat: f, ...(fi != null ? { fibre: fi } : {}), ...(su != null ? { sugar: su } : {}), ...(sa != null ? { satFat: sa } : {}) },
      ...(synonyms?.trim() ? { synonyms: synonyms.split(',').map((s) => s.trim()).filter(Boolean) } : {}),
      servings: (servings ?? '')
        .split(';')
        .map((s) => s.split('='))
        .filter((p2) => p2.length === 2 && Number(p2[1]) > 0)
        .map(([n, g]) => ({ name: n.trim(), grams: Number(g) })),
      ...(STAPLES.has(name.trim()) ? { popularity: 90 } : {}),
      trusted: true,
    })
  }
  return out
}
