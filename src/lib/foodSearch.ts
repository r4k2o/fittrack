// Search over the local food list and everything scanned or created, in memory.
// Matching is by prefix and tolerant of typos, across name, synonyms and brand, and knows
// other words for the same food ("Nudeln" finds "Teigwaren"). Foods that are what was typed
// come before dishes containing it; recent and frequent foods rank first. Text search never
// goes to the network.

import MiniSearch, { type Query } from 'minisearch'
import type { Food } from '../db'
import { nameFit } from './foodMatch'
import { isPreparation, normalizeTerm, readName, sharedForm } from './foodWords'

export { normalizeTerm }

type Doc = Pick<Food, 'id' | 'name' | 'brand' | 'synonyms'>

export function buildFoodIndex(foods: readonly Doc[]): MiniSearch<Doc> {
  const index = new MiniSearch<Doc>({
    fields: ['name', 'synonyms', 'brand', 'shared'],
    storeFields: ['name', 'synonyms'],
    processTerm: (t) => normalizeTerm(t) || null,
    extractField: (doc, field) => {
      if (field === 'synonyms') return (doc.synonyms ?? []).join(' ')
      // the name in the words shared by all lists
      if (field === 'shared') return sharedForm(doc.name)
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

/** Only this many hits are put in order by what the food is; the rest could not come first anyway. */
const RANKED = 400

export function searchFoods(index: MiniSearch<Doc>, query: string, usage: ReadonlyMap<string, Usage>, limit = 40): string[] {
  const q = query.trim()
  if (!q) return []
  const opts = {
    prefix: true,
    fuzzy: (term: string) => (term.length > 3 ? 0.2 : false),
    boost: { name: 3, synonyms: 2, brand: 1, shared: 1 },
    boostDocument: (id: unknown) => usageBoost(usage.get(String(id))),
  }
  // the words as typed, or the same food by its other name
  const find = (text: string, combineWith: 'AND' | 'OR') => {
    const either: Query = { combineWith: 'OR', queries: [{ combineWith, queries: [text] }, { combineWith, queries: [sharedForm(text)], fields: ['shared'] }] }
    return index.search(either, opts)
  }
  // "gekocht" alone says nothing: when not every word is found, what the food is counts
  const what = q.split(/\s+/).filter((w) => !isPreparation(w)).join(' ') || q
  let hits = find(q, 'AND')
  if (!hits.length && what !== q) hits = find(what, 'AND')
  if (!hits.length) hits = find(what, 'OR')

  const asked = readName(what)
  const rank = (h: (typeof hits)[number]) => {
    const names = [h.name as string, ...((h.synonyms as string[] | undefined) ?? [])]
    return h.score * (0.3 + Math.max(0, ...names.map((n) => nameFit(asked, readName(n)))))
  }
  const top = hits.slice(0, RANKED).map((h) => ({ id: String(h.id), rank: rank(h) }))
  return top
    .sort((a, b) => b.rank - a.rank)
    .slice(0, limit)
    .map((h) => h.id)
}
