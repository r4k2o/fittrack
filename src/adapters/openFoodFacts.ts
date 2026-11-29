// Open Food Facts: by barcode for scans, and a throttled full-text search for receipt
// lines (never search-as-you-type, which its documentation warns against). No key is
// needed; product reads are limited to about 15 and searches to 10 a minute per IP.

import { z } from 'zod'
import type { Nutrients, Serving } from '../db'
import type { NewFood } from '../store/foods'
import { parseQuantity } from '../lib/pantry'

const FIELDS = [
  'code',
  'product_name',
  'product_name_de',
  'product_name_en',
  'generic_name',
  'brands',
  'quantity',
  'product_quantity',
  'product_quantity_unit',
  'serving_size',
  'serving_quantity',
  'nutriments',
].join(',')

export const productUrl = (barcode: string) => `https://world.openfoodfacts.org/api/v3/product/${barcode}.json?fields=${FIELDS}`

const numberish = z.union([z.number(), z.string()]).optional().nullable()

const productSchema = z.looseObject({
  code: z.string().optional(),
  product_name: z.string().optional().nullable(),
  product_name_de: z.string().optional().nullable(),
  product_name_en: z.string().optional().nullable(),
  generic_name: z.string().optional().nullable(),
  brands: z.string().optional().nullable(),
  quantity: z.string().optional().nullable(),
  product_quantity: numberish,
  product_quantity_unit: z.string().optional().nullable(),
  serving_size: z.string().optional().nullable(),
  serving_quantity: numberish,
  nutriments: z.record(z.string(), z.unknown()).optional().nullable(),
})

const responseSchema = z.looseObject({
  status: z.string().optional(),
  product: productSchema.optional().nullable(),
  result: z.looseObject({ id: z.string().optional() }).optional().nullable(),
})

export type OffResult =
  | { status: 'found'; food: NewFood }
  | { status: 'incomplete'; partial: { barcode: string; name?: string; brand?: string } }
  | { status: 'notFound' }
  | { status: 'error'; message: string }

function toNumber(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.replace(',', '.'))
    return Number.isFinite(n) ? n : undefined
  }
  return undefined
}

const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d

/** Maps an Open Food Facts product to a food. Returns null without usable energy and macros. */
export function mapProduct(raw: unknown, barcode: string): { food: NewFood | null; name?: string; brand?: string } {
  const parsed = productSchema.safeParse(raw)
  if (!parsed.success) return { food: null }
  const p = parsed.data
  const name = [p.product_name, p.product_name_de, p.product_name_en, p.generic_name].map((s) => s?.trim()).find((s) => s) ?? undefined
  const brand = p.brands?.split(',')[0]?.trim() || undefined
  const n = p.nutriments ?? {}
  const get = (key: string) => toNumber(n[`${key}_100g`])

  let kcal = get('energy-kcal')
  if (kcal == null) {
    const kj = get('energy-kj') ?? get('energy')
    if (kj != null) kcal = kj / 4.184
  }
  const protein = get('proteins')
  const carbs = get('carbohydrates')
  const fat = get('fat')
  if (kcal == null || protein == null || carbs == null || fat == null) return { food: null, name, brand }

  const per100: Nutrients = { kcal: Math.round(kcal), protein: round(protein), carbs: round(carbs), fat: round(fat) }
  const fibre = get('fiber')
  const sugar = get('sugars')
  const satFat = get('saturated-fat')
  let salt = get('salt')
  if (salt == null) {
    const sodium = get('sodium')
    if (sodium != null) salt = sodium * 2.5
  }
  if (fibre != null) per100.fibre = round(fibre)
  if (sugar != null) per100.sugar = round(sugar)
  if (satFat != null) per100.satFat = round(satFat)
  if (salt != null) per100.salt = round(salt, 2)

  const servings: Serving[] = []
  const servingG = toNumber(p.serving_quantity)
  if (servingG && servingG > 0) servings.push({ name: p.serving_size?.trim() || '1 Portion', grams: round(servingG) })
  const pack = p.quantity?.match(/(\d+(?:[.,]\d+)?)\s*(g|ml)\b/i)
  if (pack) {
    const grams = Number(pack[1].replace(',', '.'))
    if (grams > 0 && !servings.some((s) => s.grams === grams)) servings.push({ name: `Ganze Packung (${p.quantity?.trim()})`, grams })
  }

  const pq = toNumber(p.product_quantity)
  const pu = p.product_quantity_unit?.toLowerCase()
  const fromText = parseQuantity(p.quantity)
  const packageInfo = pq && pq > 0 && (pu === 'g' || pu === 'ml') ? { amount: pq, unit: pu as 'g' | 'ml' } : fromText

  return {
    name,
    brand,
    food: {
      name: name ?? `Produkt ${barcode}`,
      ...(brand ? { brand } : {}),
      barcode,
      source: 'off',
      per100,
      servings,
      ...(packageInfo ? { packageAmount: packageInfo.amount, packageUnit: packageInfo.unit } : {}),
    },
  }
}

// ---- search (for receipt lines) ---------------------------------------------------------

const SEARCH_GAP_MS = 6_500
let lastSearchAt = 0

/** Waits so that searches stay under the limit of 10 a minute. */
async function searchSlot(): Promise<void> {
  const wait = lastSearchAt + SEARCH_GAP_MS - Date.now()
  lastSearchAt = Math.max(Date.now(), lastSearchAt + SEARCH_GAP_MS)
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
}

export const searchUrl = (query: string) =>
  `https://world.openfoodfacts.org/cgi/search.pl?${new URLSearchParams({
    search_terms: query,
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: '6',
    lc: 'de',
    cc: 'de',
    fields: FIELDS,
  })}`

/** Products for a free-text query (brand and name), with complete nutrition only. */
export async function searchProducts(query: string, fetchImpl: typeof fetch = fetch, opts: { throttle?: boolean } = {}): Promise<NewFood[]> {
  const q = query.trim()
  if (q.length < 3) return []
  if (opts.throttle !== false) await searchSlot()
  let res: Response
  try {
    res = await fetchImpl(searchUrl(q), { headers: { Accept: 'application/json' } })
  } catch {
    return []
  }
  if (!res.ok) return []
  const body = (await res.json().catch(() => null)) as { products?: unknown[] } | null
  const out: NewFood[] = []
  for (const raw of body?.products ?? []) {
    const code = typeof (raw as { code?: unknown })?.code === 'string' ? (raw as { code: string }).code : ''
    const mapped = mapProduct(raw, code)
    if (mapped.food && code) out.push(mapped.food)
  }
  return out
}

export async function fetchProduct(barcode: string, fetchImpl: typeof fetch = fetch, signal?: AbortSignal): Promise<OffResult> {
  let res: Response
  try {
    res = await fetchImpl(productUrl(barcode), { headers: { Accept: 'application/json' }, signal })
  } catch (e) {
    if ((e as Error).name === 'AbortError') return { status: 'error', message: 'Abfrage abgebrochen.' }
    return { status: 'error', message: 'Keine Verbindung zu Open Food Facts. Netz prüfen oder das Produkt vom Etikett eintragen.' }
  }
  if (res.status === 404) return { status: 'notFound' }
  if (res.status === 429) return { status: 'error', message: 'Open Food Facts bremst gerade Anfragen. In einer Minute nochmal versuchen.' }
  if (!res.ok) return { status: 'error', message: `Open Food Facts antwortet mit HTTP ${res.status}.` }

  let body: unknown
  try {
    body = await res.json()
  } catch {
    return { status: 'error', message: 'Open Food Facts hat unlesbar geantwortet.' }
  }
  const parsed = responseSchema.safeParse(body)
  if (!parsed.success) return { status: 'error', message: 'Open Food Facts hat unerwartet geantwortet.' }
  const { product, result, status } = parsed.data
  if (!product || result?.id === 'product_not_found' || status === 'failure') return { status: 'notFound' }
  const mapped = mapProduct(product, barcode)
  if (!mapped.food) return { status: 'incomplete', partial: { barcode, name: mapped.name, brand: mapped.brand } }
  return { status: 'found', food: mapped.food }
}
