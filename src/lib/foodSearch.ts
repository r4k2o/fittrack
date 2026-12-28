// Search over everything that can be logged: own foods, recipes, the built-in foods and the
// packaged products. Each food that has the typed words is weighed by how well its name
// means them, how popular it is and how often the user eats it: "milch" is milk before
// Milchreis, "hafer" offers Haferflocken, and "milka" shows what Milka makes. The last word
// may be unfinished, other words for the same food count ("Topfen", "Quark"), a typo is put
// right against the words that exist, and near copies of one food are not listed twice over.
// Text search never goes to the network.

import type { Food } from '../db'
import { nameFit } from './foodMatch'
import { isPreparation, normalizeTerm, readName, sharedForm, type FoodName } from './foodWords'

export { normalizeTerm }

type Doc = Pick<Food, 'id' | 'name' | 'brand' | 'synonyms' | 'keywords' | 'popularity'>

interface Entry {
  id: string
  /** The name without the brand, for reading what the food is. */
  bare: string
  synonyms: readonly string[]
  /** Words with a space before and after each, as written and in the shared form. */
  name: string
  other: string
  brand: string
  kinds: string
  popularity: number
  /** One of the packaged products or a food with a brand. */
  branded: boolean
  read?: FoodName[]
  /** What the food is, whatever its preparation: equal for near copies. */
  what?: string
}

export interface FoodIndex {
  entries: Entry[]
  /** Every word with how often it is there, for typos. */
  words: Map<string, number>
  /** The words of the foods without a brand: "milch" is one, "hafer" only starts some. */
  plain: Set<string>
  /** The same without their other names, where "nutella" is one. */
  named: Set<string>
  /** Brands as one word: "redbull". */
  brands: Set<string>
}

const split = (normalized: string): string[] => normalized.split(/[^a-z0-9]+/).filter(Boolean)
const line = (words: Iterable<string>): string => ` ${[...new Set(words)].join(' ')} `

/** Popularity of a food that has none of its own. */
const USUAL = 45

function entryOf(doc: Doc): Entry {
  const plain = normalizeTerm(doc.name)
  const brand = normalizeTerm(doc.brand ?? '')
  const bare = brand && plain.startsWith(`${brand} `) ? doc.name.slice(doc.brand!.length + 1) : doc.name
  const synonyms = doc.synonyms ?? []
  return {
    id: doc.id,
    bare,
    synonyms,
    name: line([...split(plain), ...split(sharedForm(doc.name))]),
    other: synonyms.length ? line(synonyms.flatMap((s) => [...split(normalizeTerm(s)), ...split(sharedForm(s))])) : '',
    brand: brand ? line([...split(brand), split(brand).join('')]) : '',
    kinds: doc.keywords?.length ? line(doc.keywords.flatMap((k) => [...split(normalizeTerm(k)), ...split(sharedForm(k))])) : '',
    popularity: doc.popularity ?? USUAL,
    branded: !!doc.brand,
  }
}

const noIndex = (): FoodIndex => ({ entries: [], words: new Map(), plain: new Set(), named: new Set(), brands: new Set() })

function add(index: FoodIndex, doc: Doc): void {
  const e = entryOf(doc)
  index.entries.push(e)
  if (!e.branded) {
    for (const w of `${e.name}${e.other}`.split(' ')) if (w) index.plain.add(w)
    for (const w of split(normalizeTerm(doc.name))) index.named.add(w)
  }
  if (e.brand) index.brands.add(split(normalizeTerm(doc.brand!)).join(''))
  for (const w of `${e.name}${e.other}${e.brand}${e.kinds}`.split(' ')) if (w.length > 2) index.words.set(w, (index.words.get(w) ?? 0) + 1)
}

export function buildFoodIndex(foods: readonly Doc[]): FoodIndex {
  const index = noIndex()
  for (const f of foods) add(index, f)
  return index
}

/** The same in small steps, so that a phone stays smooth meanwhile. */
export async function buildFoodIndexCalmly(foods: readonly Doc[], pause: () => Promise<void>, step = 250): Promise<FoodIndex> {
  const index = noIndex()
  for (let i = 0; i < foods.length; i += step) {
    if (i) await pause()
    for (const f of foods.slice(i, i + step)) add(index, f)
  }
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

/** What eating it counts for, 0 to about 0.6, next to a fit of at most about 1. */
export function usageBoost(u: Usage | undefined): number {
  if (!u) return 0
  const recency = u.daysAgo == null ? 0 : u.daysAgo <= 3 ? 0.2 : u.daysAgo <= 14 ? 0.13 : 0.07
  return recency + Math.min(0.25, Math.log1p(u.count) * 0.09) + (u.own ? 0.15 : 0)
}

/** Whether every word of the query starts a word of the name (for the few saved meals). */
export function matchesName(name: string, query: string): boolean {
  const words = normalizeTerm(name).split(/\s+/)
  const terms = normalizeTerm(query).split(/\s+/).filter(Boolean)
  return terms.length > 0 && terms.every((t) => words.some((w) => w.startsWith(t)))
}

// ---- one word -----------------------------------------------------------------------------

type Where = 'name' | 'synonym' | 'brand' | 'brandPart' | 'kind'

const starts = (words: string, w: string) => words.includes(` ${w}`)

/** Where a food has a word: at the start of one, or from four letters on also inside ("Vollkornnudeln"). */
function whereIs(e: Entry, w: string, afterBrand = false): Where | null {
  if (e.brand) {
    // "milka" is Milka, "milk" may become it; "ursprung" goes on from "zurück zum"
    if (e.brand.startsWith(` ${w} `) || (e.brand.includes(` ${w} `) && (afterBrand || e.brand.endsWith(` ${w} `)))) return 'brand'
  }
  if (starts(e.name, w)) return 'name'
  if (e.other && starts(e.other, w)) return 'synonym'
  if (e.kinds && starts(e.kinds, w)) return 'kind'
  if (w.length >= 4 && e.name.includes(w)) return 'name'
  if (w.length >= 4 && e.other.includes(w)) return 'synonym'
  if (e.brand && w.length >= 3 && (e.brand.startsWith(` ${w}`) || e.brand.includes(` ${w} `) || (afterBrand && starts(e.brand, w)))) return 'brandPart'
  return null
}

/** The word of a food that a typed beginning stands for: "hafer" → haferflocken. */
function completed(e: Entry, w: string): string {
  if (e.name.includes(` ${w} `) || e.other.includes(` ${w} `)) return w
  let best = ''
  for (const words of [e.name, e.other]) {
    let at = words.indexOf(` ${w}`)
    while (at >= 0) {
      const word = words.slice(at + 1, words.indexOf(' ', at + 1))
      if (!best || word.length < best.length) best = word
      at = words.indexOf(` ${w}`, at + 1)
    }
    if (best) return best
  }
  return w
}

/** Letters to change, add, leave out or swap to get from one word to the other, at most `max` + 1. */
function edits(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let before: number[] = []
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1]
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (same ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1)
    }
    if (Math.min(...next) > max) return max + 1
    before = row
    row = next
  }
  return row[b.length]
}

/** The word somebody meant by one that no food has. */
function corrected(indexes: readonly FoodIndex[], typed: string): string | null {
  if (typed.length < 4) return null
  const max = typed.length >= 7 ? 2 : 1
  let best: { word: string; cost: number } | null = null
  for (const { words } of indexes) {
    for (const [word, count] of words) {
      if (word[0] !== typed[0] && word[1] !== typed[0]) continue
      // the typed word may not be finished
      const part = word.length > typed.length + 1 ? word.slice(0, typed.length) : word
      const n = edits(typed, part, max)
      if (n > max) continue
      const cost = n + (part === word ? 0 : 0.4) - Math.min(0.35, Math.log10(count) * 0.15)
      if (!best || cost < best.cost) best = { word: part === word ? word : part, cost }
    }
  }
  return best?.word ?? null
}

// ---- all words ----------------------------------------------------------------------------

/** Only this many hits are read closely; the rest is far behind anyway. */
const READ = 500
/** A brand somebody typed, one begun, and a word that only names the kind ("Käse" for Bergbaron). */
const BY_BRAND = 0.86
const BY_BRAND_PART = 0.62
const BY_KIND = 0.6
/** Words not typed but meant ("Penne" → Nudeln), and a food whose other name is a brand that was typed. */
const BY_MEANING = 0.94
const BRAND_IS_MEANT = 0.8
/** With no brand typed, the plain food comes before one maker's version of it. */
const MAKER = 0.84
/** How often one food may be there in versions that hardly differ. */
const COPIES = 3

interface Hit {
  entry: Entry
  words: readonly string[]
  where: (Where | null)[]
  missing: number
  /** Found by the shared form of the words. */
  meant: boolean
}

function find(indexes: readonly FoodIndex[], variants: readonly (readonly string[])[], allowed: number): Hit[] {
  const hits: Hit[] = []
  for (const { entries } of indexes)
    for (const entry of entries) {
      let best: Hit | null = null
      for (const [i, words] of variants.entries()) {
        let missing = 0
        const where: (Where | null)[] = []
        for (const w of words) {
          const before = where.at(-1)
          const at = whereIs(entry, w, before === 'brand' || before === 'brandPart')
          if (!at && ++missing > allowed) break
          where.push(at)
        }
        if (missing <= allowed && missing < words.length && (!best || missing < best.missing)) best = { entry, words, where, missing, meant: i > 0 }
      }
      if (best) hits.push(best)
    }
  return hits
}

/** The words of the query as typed and in the shared form ("Penne" → nudeln). */
function variantsOf(text: string): string[][] {
  const typed = split(normalizeTerm(text))
  const shared = split(sharedForm(text))
  return shared.join(' ') === typed.join(' ') ? [typed] : [typed, shared]
}

const asks = new Map<string, FoodName>()
function readAsked(text: string): FoodName {
  let name = asks.get(text)
  if (!name) {
    if (asks.size > 2000) asks.clear()
    name = readName(text)
    asks.set(text, name)
  }
  return name
}

/** "karotte" typed and Karotten found: the same word. */
const ENDING = /^(n|e|er|en|s)$/

function fitOf({ entry, words, where, missing, meant }: Hit, known: ReadonlySet<string>, named: ReadonlySet<string>): number {
  const inName: string[] = []
  let sure = meant ? BY_MEANING : 1
  let sum = 0
  words.forEach((w, i) => {
    const at = where[i]
    // "burger" is rather a food than something by Bürger
    if (at === 'brand') sum += named.has(w) && entry.brand === ` ${w} ` ? BY_BRAND_PART : BY_BRAND
    else if (at === 'brandPart') sum += BY_BRAND_PART
    else if (at === 'kind') sum += BY_KIND
    else if (at) {
      const word = completed(entry, w)
      // "milch" is a food of its own, so Milchreis is a guess; "haferfl" can only go on
      if (word !== w && !(w.length > 3 && ENDING.test(word.slice(w.length)))) sure = Math.min(sure, (known.has(w) ? 0.74 : 0.86 + 0.1 * (w.length / word.length)) * (at === 'synonym' ? 0.85 : 1))
      inName.push(word)
    }
  })
  if (inName.length) {
    entry.read ??= [entry.bare, ...entry.synonyms].map(readName)
    const asked = readAsked(inName.join(' '))
    // only a preparation or a filler: "gekocht", "in"
    const fit = asked.food.length ? Math.max(...entry.read.map((n, i) => nameFit(asked, n) - (i ? 0.02 : 0))) : 0.4
    sum += Math.max(0.12, fit) * sure * inName.length
  }
  return (sum / words.length) * (1 - missing * 0.15)
}

/** The parts of the query that are a brand in full: "red bull" in "red bull zero". */
function hasBrand(indexes: readonly FoodIndex[], words: readonly string[]): boolean {
  for (let i = 0; i < words.length; i++) for (let j = i + 1; j <= Math.min(words.length, i + 4); j++) if (words.slice(i, j).join('').length > 2 && indexes.some((x) => x.brands.has(words.slice(i, j).join('')))) return true
  return false
}

/** The end of a compound nobody has: "Tiefkühlpizza" → pizza. */
function lastPart(indexes: readonly FoodIndex[], word: string): string | null {
  for (let i = 3; i <= word.length - 4; i++) if (indexes.some((x) => x.plain.has(word.slice(i)))) return word.slice(i)
  return null
}

const whatIs = (e: Entry): string => {
  e.what ??= [...new Set((e.read?.[0] ?? readName(e.bare)).food.map((f) => f.word))].sort().join(' ') || normalizeTerm(e.bare)
  return e.what
}

export function searchFoods(index: FoodIndex | readonly FoodIndex[], query: string, usage: ReadonlyMap<string, Usage>, limit = 40): string[] {
  const indexes = Array.isArray(index) ? (index as readonly FoodIndex[]) : [index as FoodIndex]
  let text = query.trim()
  if (!split(normalizeTerm(text)).length) return []

  let hits = find(indexes, variantsOf(text), 0)
  if (!hits.length) {
    // a typo: the word that nothing has, by the closest one there is
    const fixed = split(normalizeTerm(text)).map((w) => (indexes.some((x) => x.entries.some((e) => whereIs(e, w))) ? w : (corrected(indexes, w) ?? lastPart(indexes, w) ?? w)))
    text = fixed.join(' ')
    hits = find(indexes, variantsOf(text), 0)
  }
  if (!hits.length) {
    // "gekocht" alone says nothing: when not every word is found, what the food is counts
    const what = text.split(/\s+/).filter((w) => !isPreparation(w)).join(' ') || text
    if (what !== text) hits = find(indexes, variantsOf(what), 0)
    for (let miss = 1; !hits.length && miss < split(normalizeTerm(what)).length; miss++) hits = find(indexes, variantsOf(what), miss)
  }

  const eaten = (e: Entry) => usageBoost(usage.get(e.id))
  if (hits.length > READ) {
    const rough = (h: Hit) => h.where.filter((w) => w === 'name').length * 0.5 + (h.entry.name.startsWith(` ${h.words[0]}`) ? 0.5 : 0) + h.entry.popularity / 200 + (h.entry.branded ? 0 : 0.4) + eaten(h.entry) * 3
    hits = hits
      .map((h) => ({ h, r: rough(h) }))
      .sort((a, b) => b.r - a.r)
      .slice(0, READ)
      .map((x) => x.h)
  }

  const typed = split(normalizeTerm(text))
  const known = new Set(typed.filter((w) => indexes.some((x) => x.plain.has(w))))
  const named = new Set(typed.filter((w) => indexes.some((x) => x.named.has(w))))
  const brandAsked = hasBrand(indexes, typed)
  const ranked = hits
    .map((h) => {
      const { entry, where } = h
      const byOtherName = brandAsked && !entry.branded && !typed.some((w) => normalizeTerm(entry.bare).includes(w))
      const factor = entry.branded && !where.includes('brand') && !usage.get(entry.id)?.count ? MAKER : byOtherName ? BRAND_IS_MEANT : 1
      return { h, score: fitOf(h, known, named) * factor + (entry.popularity / 100) * 0.2 + eaten(entry) }
    })
    .sort((a, b) => b.score - a.score || a.h.entry.bare.length - b.h.entry.bare.length)

  const seen = new Map<string, number>()
  const out: string[] = []
  const later: string[] = []
  for (const { h } of ranked) {
    const { entry } = h
    // the user's own foods are all wanted
    if (!usage.has(entry.id)) {
      const key = `${entry.branded ? (h.where.includes('brand') ? entry.brand : 'maker') : 'plain'}|${whatIs(entry)}`
      const n = (seen.get(key) ?? 0) + 1
      seen.set(key, n)
      if (n > COPIES) {
        later.push(entry.id)
        continue
      }
    }
    out.push(entry.id)
    if (out.length >= limit) break
  }
  // rather more of the same than an empty list
  return out.length < 5 ? [...out, ...later].slice(0, Math.min(limit, 8)) : out
}
