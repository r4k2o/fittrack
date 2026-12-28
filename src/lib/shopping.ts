// The shopping list: what the chosen dishes still need, added up per food, in the order of
// the aisles. Nothing is kept twice: each chosen dish remembers which of its ingredients
// are bought, and for how many portions.

import { AISLES, SHOP_TEXT, type Aisle } from '../data/shop'
import type { Food, Recipe } from '../db'
import { fmtInt } from './format'
import { baseKey } from './baseFoods'
import { normalizeTerm } from './foodWords'

export interface ShopInfo {
  aisle: Aisle
  /** What it is called in a recipe and on the list: "Erdäpfel", not "Kartoffeln (roh)". */
  label: string
  pack?: { name: string; grams: number }
}

let info: Map<string, ShopInfo> | null = null
export function shopInfo(): ReadonlyMap<string, ShopInfo> {
  if (info) return info
  info = new Map()
  let aisle: Aisle = 'Sonstiges'
  for (const line of SHOP_TEXT.split('\n')) {
    if (line.startsWith('# ')) aisle = line.slice(2) as Aisle
    else if (line.trim()) {
      const [name, label, pack] = line.split('|')
      const [packName, grams] = (pack ?? '').split('=')
      info.set(`list:${baseKey(name)}`, { aisle, label: label || name, ...(Number(grams) > 0 ? { pack: { name: packName, grams: Number(grams) } } : {}) })
    }
  }
  return info
}

/** Foods the user brings along are sorted by what their name or kind says. */
const GUESS: readonly (readonly [RegExp, Aisle])[] = [
  [/\btk\b|tiefkuhl|gefroren|eis\b/, 'Tiefkühl'],
  [/vegan|vegetar|veggie|fleischersatz|tofu|tempeh|seitan|falafel|planted|beyond/, 'Fleischersatz & Tofu'],
  [/\bol\b|ol$|essig\b|senf|ketchup|soja ?(so|sauce)|mehl|zucker|salz|gewurz|honig|starke|backpulver|suppenwurze|erdnussbutter/, 'Vorrat'],
  [/dose|glas|passiert|bohnen|mais\b|oliven|pesto|kokosmilch|paste|sauce|sosse/, 'Dosen & Gläser'],
  [/milch|joghurt|topfen|quark|skyr|kase|rahm|obers|sahne|butter|\bei\b|\beier\b|mozzarella|feta|halloumi|frischkase|hummus/, 'Kühlregal'],
  [/brot|semmel|weckerl|toast|wrap|tortilla|baguette|naan|pita/, 'Brot'],
  [/nudel|spaghetti|penne|pasta|reis|couscous|bulgur|quinoa|linsen|hafer|musli|granola|flocken/, 'Nudeln, Reis & Müsli'],
  [/apfel|banane|beere|salat|tomate|gurke|paprika|zwiebel|karotte|kartoffel|erdapfel|zucchini|brokkoli|karfiol|spinat|kraut|kurbis|pilz|champignon|obst|gemuse|zitrone|avocado|ingwer|knoblauch|krauter/, 'Obst & Gemüse'],
]

export function shopInfoOf(food: Pick<Food, 'id' | 'name' | 'keywords' | 'packageAmount' | 'packageUnit'>): ShopInfo {
  const known = shopInfo().get(food.id)
  if (known) return known
  const text = normalizeTerm([food.name, ...(food.keywords ?? [])].join(' '))
  return {
    aisle: GUESS.find(([re]) => re.test(text))?.[1] ?? 'Sonstiges',
    label: food.name.replace(/ \((trocken|roh|Dose|TK|frisch)\)$/, ''),
    ...(food.packageAmount && food.packageUnit !== 'ml' ? { pack: { name: 'Packung', grams: food.packageAmount } } : {}),
  }
}

/** Sold and counted by the piece; everything else is weighed or comes in a package. */
const COUNTED = new Set(['Stück', 'Kopf', 'Kugel', 'Zehe', 'Stange', 'Rolle'])
const MANY: Record<string, string> = { Packung: 'Packungen', Dose: 'Dosen', Becher: 'Becher', Glas: 'Gläser', Flasche: 'Flaschen', Zehe: 'Zehen', Stange: 'Stangen', Rolle: 'Rollen', Kugel: 'Kugeln', Kopf: 'Köpfe', Tafel: 'Tafeln', Tasse: 'Tassen', Tube: 'Tuben', Topf: 'Töpfe' }
const packs = (n: number, name: string) => `${fmtInt(n)} ${n === 1 ? name : (MANY[name] ?? name)}`

/** How much to buy: "3 Stück", "500 g · 2 Dosen", "20 g". */
export function buyAmount(grams: number, pack?: ShopInfo['pack']): string {
  const g = `${fmtInt(grams >= 20 ? Math.ceil(grams / 5) * 5 : Math.max(1, Math.round(grams)))} g`
  if (!pack) return g
  // a little more than a full pack still is that pack
  const n = Math.max(1, Math.ceil(grams / pack.grams - 0.15))
  return COUNTED.has(pack.name) ? packs(n, pack.name) : `${g} · ${packs(n, pack.name)}`
}

/** For the stove, where nobody weighs a clove of garlic: "160 g · 2 Stück", "150 g". */
export function cookAmount(grams: number, pack?: ShopInfo['pack']): string {
  const g = `${fmtInt(grams >= 50 ? Math.round(grams / 5) * 5 : Math.max(1, grams))} g`
  if (!pack || !COUNTED.has(pack.name)) return g
  const n = Math.max(0.5, Math.round((grams / pack.grams) * 2) / 2)
  const whole = Math.floor(n)
  return `${g} · ${n === whole ? packs(n, pack.name) : `${whole || ''}½ ${n < 1 ? pack.name : (MANY[pack.name] ?? pack.name)}`}`
}

/** A chosen dish as the list sees it: how many portions are still to be cooked, and what is bought for them. */
export interface ShopPick {
  id: string
  recipe: Pick<Recipe, 'name' | 'servings' | 'ingredients'>
  portions: number
  bought?: Record<string, number>
}

export interface ShopLine {
  foodId: string
  label: string
  aisle: Aisle
  amount: string
  grams: number
  /** The dishes it is for. */
  dishes: string[]
  done: boolean
}

export function shoppingLines(picks: readonly ShopPick[], foods: ReadonlyMap<string, Food>, staples: Readonly<Record<string, boolean>> = {}): ShopLine[] {
  interface Sum { grams: number; dishes: Set<string> }
  const open = new Map<string, Sum>()
  const done = new Map<string, Sum>()
  const put = (map: Map<string, Sum>, foodId: string, grams: number, dish: string) => {
    if (grams <= 0) return
    const s = map.get(foodId) ?? { grams: 0, dishes: new Set<string>() }
    s.grams += grams
    s.dishes.add(dish)
    map.set(foodId, s)
  }
  for (const p of picks) {
    for (const i of p.recipe.ingredients) {
      const each = i.grams / Math.max(1, p.recipe.servings)
      const have = Math.min(p.portions, p.bought?.[i.foodId] ?? 0)
      put(open, i.foodId, each * (p.portions - have), p.recipe.name)
      put(done, i.foodId, each * have, p.recipe.name)
    }
  }
  const lines = (map: Map<string, Sum>, isDone: boolean): ShopLine[] =>
    [...map].flatMap(([foodId, s]) => {
      const food = foods.get(foodId)
      if (!food) return []
      const { aisle, label, pack } = shopInfoOf(food)
      // the user's word on what is always at home counts, in both directions
      const own = staples[foodId]
      const at: Aisle = own ? 'Vorrat' : own === false && aisle === 'Vorrat' ? 'Sonstiges' : aisle
      return [{ foodId, label, aisle: at, amount: buyAmount(s.grams, pack), grams: s.grams, dishes: [...s.dishes], done: isDone }]
    })
  return [...lines(open, false), ...lines(done, true)].sort((a, b) => AISLES.indexOf(a.aisle) - AISLES.indexOf(b.aisle) || a.label.localeCompare(b.label, 'de'))
}

/** The open lines as text, to send or to keep in the notes. */
export function listAsText(lines: readonly ShopLine[], own: readonly string[]): string {
  const out: string[] = []
  for (const aisle of AISLES) {
    const here = lines.filter((l) => !l.done && l.aisle === aisle && aisle !== 'Vorrat')
    if (here.length) out.push(`${aisle}\n${here.map((l) => `- ${l.label}, ${l.amount}`).join('\n')}`)
  }
  if (own.length) out.push(`Außerdem\n${own.map((o) => `- ${o}`).join('\n')}`)
  return out.join('\n\n')
}
