// Finds the food a name means in the local list. What the food is has to fit; how it is
// prepared only decides between foods that do. So "Penne gekocht" becomes cooked pasta and
// never "Gekochte Zwiebelwurst", and with no fitting food there is no match at all.

import type { Food } from '../db'
import { readName, stem, type FoodName, type Zone } from './foodWords'

/** Below this the name means something else: better no match than a wrong one. */
export const FITS = 0.5
/** Below this the match is worth a second look. */
export const SURE = 0.7

const ZONE_WEIGHT: Record<Zone, number> = { head: 1, remark: 0.92, brackets: 0.75, from: 0.45, with: 0.45, inner: 0.45 }
/** What a word that was not asked for costs, by where it stands. */
const EXTRA_COST: Record<Zone, number> = { head: 0.1, remark: 0.04, brackets: 0.015, from: 0.04, with: 0.08, inner: 0.015 }
/** "Reis mit Pilzsauce" is another dish than rice; rolls with milk are still rolls. */
const WITH_COST = 0.2
const PLAIN_ADDITION = /^(milch|wass|wasser|hagelsalz|schal|salzwasser)$/
/** Special versions nobody means without saying so. */
const SPECIAL = /^(glutenfrei|laktosefrei|vegan|vegetarisch|eiweissarm|fettreduziert|kohlenhydratreduziert|alkoholfrei|entkoffeiniert|koffeinreduziert|konserv|gezuckert|gesusst|mariniert|paniert|suppeneinlag|mehlmischung|koffeinfrei|blatterteig|gefullter|herz|leber|mag|nier|lung|zung|innerei|haut|gerauchert|gepokelt|schokoliert|kandiert)$/
/** Made from it, but another food: Hühnersuppe for "Huhn". */
const MADE_FROM = /(supp|bruh|salat|wurst|wurstch|ragout|curry|gulasch|fett|schmalz|pastet|sulz|burger|nugget)$/
/** What such a version costs on top. */
const SPECIAL_COST = 0.25
/** The same food in pieces: Lachsfilet, Apfelspalten, Toastscheibe. */
const PIECE = /(filet|stuck|scheib|spalt|wurfel|streif|rosch|blatt|blatter|schnitz)$/

/** One letter more, less or different: a typo, or Schmarren and Schmarrn. */
function oneEdit(a: string, b: string): boolean {
  if (a.length > b.length) return oneEdit(b, a)
  if (b.length - a.length > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return a.slice(a.length === b.length ? i + 1 : i) === b.slice(i + 1)
}

/** How well one word means the other, 0 to 1. In German compounds the last part is the food. */
export function wordFit(asked: string, word: string): number {
  if (asked === word) return 1
  const a = stem(asked.replace(PIECE, ''))
  if (a.length > 2 && a === stem(word.replace(PIECE, ''))) return 0.9
  // asked for "Nudeln", found Reisnudeln (but not Rucola for "Cola")
  if (asked.length >= 4 && word.endsWith(asked) && (asked.length > 4 || word.length >= asked.length + 3)) return 0.74
  // asked for "Basmatireis", found Reis: something is lost
  if (word.length >= 4 && asked.length >= word.length + 3 && asked.endsWith(word) && !PIECE.test(word)) return 0.64
  if (asked[0] === word[0] && asked.length >= 5 && oneEdit(asked, word)) return 0.75
  // Bananenchips are no bananas
  if (asked.length >= 4 && word.startsWith(asked)) return 0.3
  return 0
}

/** The name and each other name of a food, read once for all items of a photo. */
export interface ReadFood {
  food: Food
  names: FoodName[]
}

export const readFood = (food: Food): ReadFood => ({ food, names: [food.name, ...(food.synonyms ?? [])].map(readName) })

/** How well a name means what was asked for, 0 to about 1, whatever the preparation. */
export function nameFit(asked: FoodName, name: FoodName): number {
  const { food } = name
  if (!food.length || !asked.food.length) return 0
  const used = new Set<number>()
  const find = (word: string) => {
    let best = { fit: 0, zone: 'with' as Zone }
    food.forEach((f, i) => {
      let fit = wordFit(word, f.word)
      let to = i
      // "Hähnchenbrust" is "Hähnchen Brustfilet" in some tables
      const next = food[i + 1]
      if (fit < 0.9 && next && next.zone === f.zone && word.startsWith(f.word)) {
        const joined = wordFit(word, f.word + next.word) * 0.97
        if (joined > fit) {
          fit = joined
          to = i + 1
        }
      }
      // the first word of a name says what it is
      const weighed = fit * ZONE_WEIGHT[f.zone] * (f.zone === 'head' && food[0].group !== f.group ? 0.95 : 1)
      if (weighed > best.fit * ZONE_WEIGHT[best.zone]) best = { fit, zone: f.zone }
      if (fit >= FITS) for (let n = i; n <= to; n++) used.add(food[n].group)
    })
    return best
  }
  const nouns = asked.food.filter((f) => !f.soft)
  const hits = (nouns.length ? nouns : asked.food).map((f) => find(f.word))
  const missedColours = nouns.length ? asked.food.filter((f) => f.soft && !find(f.word).fit).length : 0
  // once the main part fits, the rest may come after "mit": "Spaghetti Bolognese"
  const main = hits.some((h) => h.zone === 'head' && h.fit >= FITS)
  const fits = hits.map((h) => h.fit * (main && (h.zone === 'with' || h.zone === 'from' || h.zone === 'inner') ? 0.9 : ZONE_WEIGHT[h.zone]))
  const mean = fits.reduce((n, f) => n + f, 0) / fits.length
  let score = mean * 0.6 + Math.min(...fits) * 0.4 - missedColours * 0.08

  // "Spätzle mit Käse (Käsespätzle)": the bracket names the whole thing in one word
  if (hits.length === 1 && hits[0].zone === 'brackets' && hits[0].fit >= 0.9 && food.some((f) => f.zone === 'head' && asked.food[0].word.endsWith(f.word))) return 0.95
  let extra = 0
  let special = 0
  let withs = 0
  const counted = new Set<number>()
  for (const f of food) {
    if (used.has(f.group) || counted.has(f.group)) continue
    counted.add(f.group)
    if (SPECIAL.test(f.word) || (f.zone === 'head' && MADE_FROM.test(f.word))) special += SPECIAL_COST
    if (f.zone === 'with' && PLAIN_ADDITION.test(f.word)) extra += 0.02
    else extra += EXTRA_COST[f.zone] + (f.zone === 'with' && !withs++ ? WITH_COST : 0)
  }
  // who names two things, such as "Spaghetti Bolognese", means a dish: more words are expected
  score -= Math.min(0.36, extra) / Math.min(2, hits.filter((h) => h.fit >= FITS).length || 1) + Math.min(0.4, special)
  // the word itself before others for the same food
  if ([...asked.written].some((w) => w.length > 3 && name.written.has(w) && !asked.cooked.includes(w))) score += 0.03
  return score
}

/** Dry pasta, rice, pulses and the like: more than twice the energy of what is on a plate. */
const isDry = (f: Food, name: FoodName) => name.uncooked.length > 0 && !name.cooked.length && (f.per100.kcal > 230 || name.uncooked.some((s) => /pulver|produkt/.test(s)))
/** Raw meat and fish: much protein, no carbohydrates. */
const isRawMeat = (f: Food, name: FoodName) => name.uncooked.includes('roh') && !name.cooked.length && f.per100.protein > 14 && f.per100.carbs < 1.5

const merged = (a: string[], b: string[]) => [...new Set([...a, ...b])]

function stateFit(asked: FoodName, name: FoodName, food: Food): number {
  const same = (a: string[], b: string[]) => a.some((s) => b.includes(s))
  if (asked.cooked.length) {
    if (name.uncooked.length && !name.cooked.length) return isDry(food, name) ? -0.4 : -0.12
    if (!name.cooked.length) return -0.03
    return (same(asked.cooked, name.cooked) ? 0.06 : 0) - 0.03 * name.cooked.filter((s) => !asked.cooked.includes(s)).length
  }
  if (asked.uncooked.length) return same(asked.uncooked, name.uncooked) ? 0.06 : name.cooked.length ? -0.2 : -0.05
  // nothing said: as it is eaten
  if (isDry(food, name)) return -0.3
  if (isRawMeat(food, name)) return -0.08
  return name.cooked.length > 1 ? -0.04 : 0
}

/** How far apart two energies are: 0 the same, 0.7 double or half. Water and tea count as alike. */
export const energyGap = (a: number, b: number) => Math.abs(Math.log((a + 20) / (b + 20)))

export interface Fit {
  food: Food
  /** 0 to about 1: how well the name fits, with the energy when it is known. */
  score: number
}

/** All foods the name can mean, best first. `kcal` is the usual energy per 100 g, as a check. */
export function fittingFoods(name: string, foods: readonly ReadFood[], kcal?: number): Fit[] {
  const asked = readName(name)
  // only a preparation, such as "Gebratenes": that is no food
  if (!asked.food.length) return []
  const out: Fit[] = []
  for (const { food, names } of foods) {
    let best = 0
    names.forEach((n, i) => {
      const fit = nameFit(asked, n)
      // a second name is as good as the first, but says less about the preparation
      if (fit > 0.2) best = Math.max(best, fit + stateFit(asked, { ...n, cooked: merged(n.cooked, names[0].cooked), uncooked: merged(n.uncooked, names[0].uncooked) }, food) - (i ? 0.01 : 0))
    })
    if (best <= 0) continue
    const gap = kcal == null ? 0 : energyGap(kcal, food.per100.kcal)
    let score = best - Math.min(0.4, Math.max(0, gap - 0.15) * 0.4)
    // between equals, what the user eats anyway
    if (food.lastUsedAt) score += 0.04
    if (food.source !== 'list') score += 0.02
    if (score >= FITS) out.push({ food, score })
  }
  return out.sort((a, b) => b.score - a.score || a.food.name.length - b.food.name.length)
}
