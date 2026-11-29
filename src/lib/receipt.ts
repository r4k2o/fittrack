// Reading a supermarket receipt: the prompt for the vision model, validation of its
// answer, line keys for what the app learns, and how well a product matches a line.
// Receipts carry abbreviated names and prices, never nutrition, so every line is
// matched to a real product afterwards and the person confirms the list.

import { z } from 'zod'
import type { LineKind, ReceiptLine } from '../kitchen/db'
import { extractJson } from './ai'
import { normalizeTerm } from './foodSearch'
import { parseQuantity } from './pantry'

export const RECEIPT_PROMPT = `You see one or more photos of the same German supermarket receipt (Kassenbon), in order from top to bottom.
Return every purchased line exactly once, in order. For each line give:
- "raw": the article text exactly as printed, without price and VAT letters
- "qty": how many were bought (from "2 x" or "2 Stk"; default 1)
- "price": the line total in euros as a number (negative for discounts)
- "weightKg": the weight in kg when the line is sold by weight, else null
- "kind": "food" for food and drinks, "nonfood" for everything else (household, cosmetics, bags), "deposit" for Pfand or Leergut, "discount" for rebates and coupons
- "name": what the product most likely is, as a short German product name (e.g. "Buttertoast", "H-Milch 1,5 %", "Spaghetti")
- "brand": the brand when printed or clear from the chain's own brands (e.g. ja!, Gut & Günstig, Milbona, K-Classic, REWE Beste Wahl), else null
- "size": the package size only when printed on the line (e.g. "500 g", "1 l"), else null
Also give "store" (the chain, e.g. "REWE"), "date" (YYYY-MM-DD) and "total" (the sum in euros).
Reply with JSON only: {"store":"...","date":"...","total":0,"items":[...]}. If the photo is not a receipt, reply {"items":[]}.`

const num = z.union([z.number(), z.string()]).transform((v) => (typeof v === 'number' ? v : Number(String(v).replace(',', '.'))))

const itemSchema = z.object({
  raw: z.string().trim().min(1).max(120),
  qty: num.optional().nullable(),
  price: num.optional().nullable(),
  weightKg: num.optional().nullable(),
  kind: z.string().optional().nullable(),
  name: z.string().trim().max(120).optional().nullable(),
  brand: z.string().trim().max(80).optional().nullable(),
  size: z.string().trim().max(40).optional().nullable(),
})

const receiptSchema = z.object({
  store: z.string().trim().max(60).optional().nullable(),
  date: z.string().optional().nullable(),
  total: num.optional().nullable(),
  items: z.array(z.looseObject({})).max(150),
})

export interface ReadReceipt {
  store: string | null
  date: string | null
  total: number | null
  lines: ReceiptLine[]
}

const DEPOSIT = /\b(pfand|leergut|einweg|mehrweg)\b/i
const NONFOOD = /\b(tüte|tuete|tasche|tragetasche|beutel|spülmittel|spuelmittel|toilettenpapier|küchenrolle|kuechenrolle|zahnpasta|shampoo|duschgel|waschmittel|batterie|deo)\b/i
const DISCOUNT = /\b(rabatt|coupon|nachlass|aktion|preisvorteil|sie sparen|gutschein)\b/i

/** The kind of a line: the model's answer, corrected by obvious words and negative prices. */
export function classifyLine(raw: string, kind: string | null | undefined, price: number | null | undefined): LineKind {
  if (DEPOSIT.test(raw)) return 'deposit'
  if (price != null && price < 0) return 'discount'
  // "AKTION" also marks ordinary items on offer; with a positive price it is a product
  if (DISCOUNT.test(raw) && (price == null || price === 0)) return 'discount'
  if (NONFOOD.test(raw)) return 'nonfood'
  if (kind === 'nonfood' || kind === 'deposit' || kind === 'discount') return kind
  return 'food'
}

const finite = (n: number | null | undefined) => (n != null && Number.isFinite(n) ? n : null)

/** Validates the model's answer; unusable lines are dropped instead of failing the receipt. */
export function parseReceipt(text: string): ReadReceipt {
  const raw = extractJson(text)
  const parsed = receiptSchema.parse(Array.isArray(raw) ? { items: raw } : raw)
  const lines: ReceiptLine[] = []
  for (const it of parsed.items) {
    const r = itemSchema.safeParse(it)
    if (!r.success) continue
    const d = r.data
    const price = finite(d.price)
    const kind = classifyLine(d.raw, d.kind, price)
    const qty = Math.max(1, Math.round(finite(d.qty) ?? 1))
    const weightKg = finite(d.weightKg)
    const size = d.size ?? null
    const pack = parseQuantity(size) ?? parseQuantity(d.raw)
    lines.push({
      raw: d.raw,
      qty,
      price,
      weightKg: weightKg && weightKg > 0 && weightKg < 50 ? weightKg : null,
      kind,
      guess: d.name ? { name: d.name, brand: d.brand ?? null, size } : null,
      foodId: null,
      matchedBy: null,
      confidence: 0,
      packageAmount: pack?.amount ?? null,
      unit: pack?.unit ?? 'g',
      include: kind === 'food',
    })
  }
  const date = parsed.date && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : null
  return { store: parsed.store?.trim() || null, date, total: finite(parsed.total), lines }
}

/** A line's text without prices, VAT letters, multipliers and spacing quirks. */
export function normalizeLine(raw: string): string {
  return normalizeTerm(
    raw
      .replace(/\d+[.,]\d{2}\s*(€|eur)?\s*[ab12]?\s*$/i, '')
      .replace(/^\s*\d+\s*[x×*]\s*/i, '')
      .replace(/\s+[ab12]\s*$/i, ''),
  )
    .replace(/\s+/g, ' ')
    .trim()
}

/** The key under which a confirmed match is remembered: store plus the normalised line. */
export function memoryKey(store: string | null | undefined, raw: string): string {
  return `${normalizeTerm(store ?? '').replace(/\s+/g, '') || 'laden'}|${normalizeLine(raw)}`
}

const tokens = (s: string | null | undefined) =>
  new Set(
    normalizeTerm(s ?? '')
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 1),
  )

/**
 * How well a product fits a receipt line, 0–1: name words in common (half), the
 * brand (a quarter) and the package size (a quarter, when both are known).
 */
export function matchScore(
  line: { name: string; brand?: string | null; size?: string | null },
  product: { name: string; brand?: string | null; packageAmount?: number | null },
): number {
  const a = tokens(line.name)
  const b = tokens(`${product.name} ${product.brand ?? ''}`)
  if (!a.size || !b.size) return 0
  let common = 0
  for (const t of a) if ([...b].some((u) => u === t || (t.length > 3 && (u.startsWith(t) || t.startsWith(u))))) common++
  const nameScore = common / a.size
  let brandScore = 0.5
  if (line.brand) {
    const lb = tokens(line.brand)
    const pb = tokens(product.brand)
    brandScore = [...lb].some((t) => pb.has(t) || b.has(t)) ? 1 : 0
  }
  let sizeScore = 0.5
  const want = parseQuantity(line.size)
  if (want && product.packageAmount) sizeScore = Math.abs(want.amount - product.packageAmount) / want.amount < 0.05 ? 1 : 0
  return Math.round((nameScore * 0.5 + brandScore * 0.25 + sizeScore * 0.25) * 100) / 100
}

/** A match this good is taken without asking; below it the line is marked "prüfen". */
export const SURE_MATCH = 0.8

/** Below this a found product is not even suggested; the line waits for the person. */
export const MAYBE_MATCH = 0.5

/**
 * How sure a match is, 0–1. Like matchScore, but measured against what the line can
 * tell: "BANANEN" names no brand or size, so a generic banana is a full match. A
 * branded product for a line without a brand stays "prüfen", since the receipt
 * does not say which brand it was.
 */
export function matchConfidence(
  line: { name: string; brand?: string | null; size?: string | null },
  product: { name: string; brand?: string | null; packageAmount?: number | null },
): number {
  const score = matchScore(line, product)
  const sizeKnown = !!parseQuantity(line.size) && !!product.packageAmount
  const max = 0.5 + (line.brand ? 0.25 : 0.125) + (sizeKnown ? 0.25 : 0.125)
  let c = score / max
  if (!line.brand && product.brand) c = Math.min(c, 0.7)
  return Math.round(Math.min(1, c) * 100) / 100
}

/** Search text for a line: the model's reading when there is one, else the printed text. */
export function lineQuery(line: Pick<ReceiptLine, 'raw' | 'guess'>): string {
  const g = line.guess
  if (g?.name) return [g.brand, g.name].filter(Boolean).join(' ')
  return normalizeLine(line.raw).replace(/\b\d+([.,]\d+)?\s*(g|kg|ml|l)\b/gi, '').trim()
}
