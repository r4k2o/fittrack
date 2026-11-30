// Receipts: the user's model reads the photo into lines (lib/receipt.ts); each food line
// is then matched to a real product with brand, package size and nutrition, the person
// checks the list, and "Fertig" puts everything into the pantry and remembers each
// match for that store, so the next receipt from the same shop needs no checking.
//
// Matching runs in two passes, so most of the list is ready at once:
//   1. on the phone: learned lines, then the person's own foods and the food list;
//   2. online, one line at a time (Open Food Facts allows about ten searches a minute),
//      only for lines the first pass was not sure about.
// A line the person has set by hand is never overwritten by the background search.

import type MiniSearch from 'minisearch'
import { searchProducts } from '../adapters/openFoodFacts'
import { db, newRow, type Food } from '../db'
import { kitchen, type MatchSource, type Receipt, type ReceiptLine, type ReceiptMemory, type Unit } from '../kitchen/db'
import { localDay } from '../lib/dates'
import { buildFoodIndex, searchFoods } from '../lib/foodSearch'
import { lineAmount } from '../lib/pantry'
import { lineQuery, MAYBE_MATCH, matchConfidence, memoryKey, SURE_MATCH, type ReadReceipt } from '../lib/receipt'
import { saveFood, type NewFood } from './foods'
import { activeHouseholdId, householdOf } from './households'
import { addToPantry } from './pantry'

export async function createReceipt(read: ReadReceipt, kind: Receipt['kind'] = 'receipt'): Promise<Receipt> {
  const row = newRow<Receipt>({ householdId: await activeHouseholdId(), kind, takenAt: new Date().toISOString(), date: read.date, store: read.store, total: read.total, lines: read.lines, status: 'matching' })
  await kitchen.receipts.add(row)
  return row
}

/** Receipts that were read but not yet put into the pantry, newest first. */
export async function openReceipts(): Promise<Receipt[]> {
  const hid = await activeHouseholdId()
  const rows = await kitchen.receipts.toArray()
  return rows.filter((r) => r.status !== 'done' && householdOf(r) === hid).sort((a, b) => b.takenAt.localeCompare(a.takenAt))
}

export async function deleteReceipt(id: string): Promise<void> {
  await kitchen.receipts.delete(id)
}

const PERSON_SET: ReadonlySet<MatchSource> = new Set(['manual', 'barcode'])

/** Changes one line in a transaction, so concurrent edits to other lines are kept. */
export async function setLine(id: string, index: number, patch: Partial<ReceiptLine>, fromSearch = false): Promise<void> {
  await kitchen.transaction('rw', kitchen.receipts, async () => {
    const r = await kitchen.receipts.get(id)
    const line = r?.lines[index]
    if (!r || !line) return
    if (fromSearch && line.matchedBy && PERSON_SET.has(line.matchedBy)) return
    const lines = r.lines.slice()
    lines[index] = { ...line, ...patch }
    await kitchen.receipts.put({ ...r, lines, updatedAt: new Date().toISOString() })
  })
}

/** The person picked a product for a line (from search or by barcode). */
export async function chooseProduct(id: string, index: number, food: Food, how: 'manual' | 'barcode' = 'manual'): Promise<void> {
  const r = await kitchen.receipts.get(id)
  const line = r?.lines[index]
  if (!line) return
  await setLine(id, index, {
    foodId: food.id,
    candidate: null,
    matchedBy: how,
    confidence: 1,
    include: true,
    matchTried: true,
    packageAmount: line.weightKg ? null : (food.packageAmount ?? line.packageAmount ?? null),
    unit: food.packageUnit ?? line.unit ?? 'g',
  })
}

/** A product found online for a line, kept unsaved until the receipt is applied. */
export async function chooseCandidate(id: string, index: number, product: NewFood): Promise<void> {
  const r = await kitchen.receipts.get(id)
  const line = r?.lines[index]
  if (!line) return
  await setLine(id, index, {
    foodId: null,
    candidate: product,
    matchedBy: 'manual',
    confidence: 1,
    include: true,
    matchTried: true,
    packageAmount: line.weightKg ? null : (product.packageAmount ?? line.packageAmount ?? null),
    unit: product.packageUnit ?? line.unit ?? 'g',
  })
}

/** What a line is matched to, for display: a saved food or an online product. */
export function lineProduct(line: ReceiptLine, foods: ReadonlyMap<string, Food>): Pick<Food, 'name' | 'brand' | 'per100' | 'packageAmount' | 'packageUnit'> | null {
  if (line.foodId) return foods.get(line.foodId) ?? null
  const c = line.candidate as NewFood | null | undefined
  return c?.name ? c : null
}

// ---- matching -----------------------------------------------------------------------

interface Candidate {
  confidence: number
  patch: Partial<ReceiptLine>
}

function readingOf(line: ReceiptLine): { name: string; brand?: string | null; size?: string | null } {
  return line.guess?.name ? line.guess : { name: lineQuery(line) }
}

function fromFood(line: ReceiptLine, food: Food, source: MatchSource, confidence: number): Candidate {
  return {
    confidence,
    patch: {
      foodId: food.id,
      candidate: null,
      matchedBy: source,
      confidence,
      packageAmount: line.weightKg ? null : (line.packageAmount ?? food.packageAmount ?? null),
      unit: food.packageUnit ?? line.unit ?? 'g',
    },
  }
}

function fromProduct(line: ReceiptLine, product: NewFood, confidence: number): Candidate {
  return {
    confidence,
    patch: {
      foodId: null,
      candidate: product,
      matchedBy: 'off',
      confidence,
      packageAmount: line.weightKg ? null : (line.packageAmount ?? product.packageAmount ?? null),
      unit: product.packageUnit ?? line.unit ?? 'g',
    },
  }
}

export interface LocalMatcher {
  store: string | null
  foods: ReadonlyMap<string, Food>
  index: MiniSearch
}

export async function localMatcher(store: string | null): Promise<LocalMatcher> {
  const all = await db.foods.toArray()
  return { store, foods: new Map(all.map((f) => [f.id, f])), index: buildFoodIndex(all) }
}

/** Pass 1: what the phone knows. A learned line is certain; otherwise the best of the own foods. */
export async function matchOnPhone(line: ReceiptLine, m: LocalMatcher): Promise<Candidate | null> {
  const learned = await kitchen.memory.get(memoryKey(m.store, line.raw))
  const known = learned ? m.foods.get(learned.foodId) : undefined
  if (learned && known) {
    const c = fromFood(line, known, 'memory', 1)
    if (!line.weightKg && learned.packageAmount) c.patch.packageAmount = line.packageAmount ?? learned.packageAmount
    c.patch.unit = learned.unit
    return c
  }
  const reading = readingOf(line)
  let best: Candidate | null = null
  for (const id of searchFoods(m.index, lineQuery(line), new Map(), 8)) {
    const food = m.foods.get(id)
    if (!food) continue
    const conf = matchConfidence(reading, food)
    if (!best || conf > best.confidence) best = fromFood(line, food, food.source === 'list' ? 'list' : 'local', conf)
  }
  return best && best.confidence >= MAYBE_MATCH ? best : null
}

/** Pass 2: Open Food Facts, with a second try by name alone when brand and name find nothing. */
export async function matchOnline(line: ReceiptLine, search: (q: string) => Promise<NewFood[]> = searchProducts): Promise<Candidate | null> {
  const reading = readingOf(line)
  let products = await search(lineQuery(line))
  if (!products.length && reading.brand) products = await search(reading.name)
  let best: Candidate | null = null
  for (const p of products) {
    const conf = matchConfidence(reading, p)
    if (!best || conf > best.confidence) best = fromProduct(line, p, conf)
  }
  return best && best.confidence >= MAYBE_MATCH ? best : null
}

const running = new Set<string>()

export function isMatching(id: string): boolean {
  return running.has(id)
}

/**
 * Matches every food line of a receipt that has not been tried yet. Safe to call again
 * after the app was closed: it carries on where it stopped.
 */
export async function matchReceipt(id: string, opts: { online?: boolean; search?: (q: string) => Promise<NewFood[]> } = {}): Promise<void> {
  if (running.has(id)) return
  running.add(id)
  try {
    const r = await kitchen.receipts.get(id)
    if (!r) return
    const m = await localMatcher(r.store ?? null)
    const open = (line: ReceiptLine) => line.kind === 'food' && !line.matchTried && !(line.matchedBy && PERSON_SET.has(line.matchedBy))
    const done = async () => (await kitchen.receipts.get(id))?.status === 'done'
    for (const [i, line] of r.lines.entries()) {
      if (!open(line)) continue
      const found = await matchOnPhone(line, m)
      const sure = !!found && found.confidence >= SURE_MATCH
      if (found) await setLine(id, i, { ...found.patch, matchTried: sure }, true)
      else if (opts.online === false) await setLine(id, i, { matchTried: true }, true)
    }
    if (opts.online !== false) {
      const now = await kitchen.receipts.get(id)
      for (const [i, line] of (now?.lines ?? []).entries()) {
        if (!open(line)) continue
        if (await done()) return
        const found = await matchOnline(line, opts.search)
        const better = found && found.confidence > (line.confidence ?? 0)
        await setLine(id, i, better ? { ...found.patch, matchTried: true } : { matchTried: true }, true)
      }
    }
    await kitchen.transaction('rw', kitchen.receipts, async () => {
      const cur = await kitchen.receipts.get(id)
      if (cur?.status === 'matching') await kitchen.receipts.put({ ...cur, status: 'review', updatedAt: new Date().toISOString() })
    })
  } finally {
    running.delete(id)
  }
}

// ---- applying -----------------------------------------------------------------------

async function learn(store: string | null | undefined, raw: string, foodId: string, packageAmount: number | null, unit: Unit): Promise<void> {
  const key = memoryKey(store, raw)
  const prev = await kitchen.memory.get(key)
  const now = new Date().toISOString()
  await kitchen.memory.put(
    prev
      ? { ...prev, foodId, packageAmount, unit, uses: prev.foodId === foodId ? prev.uses + 1 : 1, updatedAt: now }
      : newRow<ReceiptMemory>({ id: key, foodId, packageAmount, unit, uses: 1 }),
  )
}

export interface ApplyResult {
  added: number
  /** Ticked lines without a product or an amount; they were left out. */
  skipped: number
}

/** Puts every ticked line into the pantry, saves products found online and learns each match. */
export async function applyReceipt(id: string): Promise<ApplyResult> {
  const r = await kitchen.receipts.get(id)
  if (!r || r.status === 'done') return { added: 0, skipped: 0 }
  const boughtAt = r.date ?? localDay(new Date(r.takenAt))
  let added = 0
  let skipped = 0
  for (const line of r.lines) {
    if (!line.include || line.kind !== 'food') continue
    let food = line.foodId ? await db.foods.get(line.foodId) : undefined
    if (!food && line.candidate) food = await saveFood(line.candidate as NewFood)
    if (!food) {
      skipped++
      continue
    }
    const packageAmount = line.weightKg ? null : (line.packageAmount ?? food.packageAmount ?? null)
    const amt = lineAmount({ qty: line.qty, weightKg: line.weightKg, packageAmount, unit: line.unit ?? food.packageUnit ?? 'g' })
    if (!amt) {
      skipped++
      continue
    }
    await addToPantry(food, amt.amount, { household: householdOf(r), packageAmount, unit: amt.unit, boughtAt })
    if (packageAmount && !food.packageAmount) await db.foods.update(food.id, { packageAmount, packageUnit: amt.unit })
    if (r.kind !== 'shelf') await learn(r.store, line.raw, food.id, packageAmount, amt.unit)
    added++
  }
  await kitchen.receipts.update(id, { status: 'done', updatedAt: new Date().toISOString() })
  return { added, skipped }
}
