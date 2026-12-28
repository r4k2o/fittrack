// Reads the packaged products that come with the app (data/products.txt, built by
// scripts/build-products.mjs from Open Food Facts) into foods. They are kept apart from the
// user's data: a product becomes a food of the user's own once it is logged or cooked with.

import type { Food, Nutrients, Serving } from '../db'
import { normalizeTerm } from './foodWords'

const PREFIX = 'product:'
export const isProduct = (id: string): boolean => id.startsWith(PREFIX)

const num = (s: string | undefined): number | undefined => (s ? Number(s) : undefined)

export function parseProducts(text: string): Food[] {
  const out: Food[] = []
  for (const line of text.split('\n')) {
    if (!line) continue
    const [code, name, brand, kcal, protein, carbs, fat, fibre, sugar, satFat, salt, serving, pack, keywords, popularity] = line.split('|')
    const per100: Nutrients = { kcal: Number(kcal), protein: Number(protein), carbs: Number(carbs), fat: Number(fat) }
    const more = { fibre: num(fibre), sugar: num(sugar), satFat: num(satFat), salt: num(salt) }
    for (const [k, v] of Object.entries(more)) if (v != null) per100[k as keyof typeof more] = v
    const servings: Serving[] = []
    if (serving) {
      const [label, grams] = serving.split('=')
      servings.push({ name: label, grams: Number(grams) })
    }
    out.push({
      id: `${PREFIX}${code}`,
      // EAN-13, as the scanner reads it
      barcode: code.length === 12 ? `0${code}` : code,
      name,
      brand,
      source: 'off',
      per100,
      servings,
      ...(pack ? { packageAmount: parseInt(pack, 10), packageUnit: pack.endsWith('ml') ? ('ml' as const) : ('g' as const) } : {}),
      ...(keywords ? { keywords: keywords.split(',') } : {}),
      popularity: Number(popularity ?? 0),
      createdAt: '',
      updatedAt: '',
    })
  }
  return out
}

/** The brand as a second line, unless the name says it already ("Nutella", "Milka Oreo"). */
export function brandLine({ name, brand }: { name: string; brand?: string }): string | undefined {
  return brand && !normalizeTerm(name).startsWith(normalizeTerm(brand)) ? brand : undefined
}
