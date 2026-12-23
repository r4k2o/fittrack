// Search over the local food list and everything scanned or created, in memory.
// Matching is by prefix and tolerant of typos, across name, synonyms and brand;
// recent and frequent foods rank first. Text search never goes to the network.

import MiniSearch from 'minisearch'
import type { Food } from '../db'

/** Lowercase, no accents, ß → ss: "Käse" matches "kase" and "kaese" matches loosely. */
export function normalizeTerm(term: string): string {
  return term
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
}

type Doc = Pick<Food, 'id' | 'name' | 'brand' | 'synonyms'>

export function buildFoodIndex(foods: readonly Doc[]): MiniSearch<Doc> {
  const index = new MiniSearch<Doc>({
    fields: ['name', 'synonyms', 'brand'],
    storeFields: [],
    processTerm: (t) => normalizeTerm(t) || null,
    extractField: (doc, field) => {
      if (field === 'synonyms') return (doc.synonyms ?? []).join(' ')
      return (doc as unknown as Record<string, string | undefined>)[field] ?? ''
    },
  })
  index.addAll(foods as Doc[])
  return index
}

export interface Usage {
  /** Uses in the last 60 days. */
  count: number
  /** Days since last use, if any. */
  daysAgo?: number
  /** Scanned or made by the user: comes before the same thing from the food list. */
  own?: boolean
}

export function usageBoost(u: Usage | undefined): number {
  if (!u) return 1
  const recency = u.daysAgo == null ? 0 : u.daysAgo <= 3 ? 1 : u.daysAgo <= 14 ? 0.5 : 0.2
  return 1 + recency + Math.log1p(u.count) * 0.5 + (u.own ? 0.6 : 0)
}

/** Whether every word of the query starts a word of the name (for the few saved meals). */
export function matchesName(name: string, query: string): boolean {
  const words = normalizeTerm(name).split(/\s+/)
  const terms = normalizeTerm(query).split(/\s+/).filter(Boolean)
  return terms.length > 0 && terms.every((t) => words.some((w) => w.startsWith(t)))
}

export function searchFoods(index: MiniSearch<Doc>, query: string, usage: ReadonlyMap<string, Usage>, limit = 40): string[] {
  const q = query.trim()
  if (!q) return []
  const opts = {
    prefix: true,
    fuzzy: (term: string) => (term.length > 3 ? 0.2 : false),
    boost: { name: 3, synonyms: 2, brand: 1 },
    boostDocument: (id: unknown) => usageBoost(usage.get(String(id))),
  }
  let hits = index.search(q, { ...opts, combineWith: 'AND' })
  if (hits.length === 0) hits = index.search(q, { ...opts, combineWith: 'OR' })
  return hits.slice(0, limit).map((h) => String(h.id))
}
