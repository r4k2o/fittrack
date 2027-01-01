// One search for every place a food is chosen: the user's foods, recipes if wanted, the
// built-in foods and the packaged products, best first.

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { db, type Food } from '../../db'
import { addDays, daysBetween } from '../../lib/dates'
import { eatenFoods } from '../../lib/dish'
import { buildFoodIndex, searchFoods, type Usage } from '../../lib/foodSearch'
import { recipeFoods } from '../../store/recipes'
import { loadProducts, type Products } from '../../store/products'

/** How often each food was eaten in the last 60 days, and which ones are the user's own. */
async function readUsage(today: string): Promise<Map<string, Usage>> {
  const map = new Map<string, Usage>()
  await db.foods.where('source').anyOf('off', 'custom').each((f) => map.set(f.id, { count: 0, own: true }))
  await db.diaryEntries
    .where('date')
    .between(addDays(today, -60), today, true, true)
    .each((e) => {
      const ago = daysBetween(e.date, today)
      for (const x of eatenFoods([e])) {
        const key = x.foodId ?? (x.recipeId ? `recipe:${x.recipeId}` : null)
        if (!key) continue
        const u = map.get(key) ?? { count: 0 }
        u.count += 1
        if (u.daysAgo == null || ago < u.daysAgo) u.daysAgo = ago
        map.set(key, u)
      }
    })
  return map
}

export interface FoodSearch {
  /** The hits, or null without a query or before the foods are read. */
  results: Food[] | null
  /** The products are still being read: more hits may come. */
  loading: boolean
}

export function useFoodSearch(query: string, { today, recipes = false, active = true }: { today: string; recipes?: boolean; active?: boolean }): FoodSearch {
  const foods = useLiveQuery(async () => (active ? [...(await db.foods.toArray()), ...(recipes ? await recipeFoods(true) : [])] : []), [active, recipes])
  const usage = useLiveQuery(async () => (active ? readUsage(today) : new Map<string, Usage>()), [active, today])
  const [products, setProducts] = useState<Products | null | 'failed'>(null)

  useEffect(() => {
    if (!active) return
    let gone = false
    loadProducts().then(
      (p) => !gone && setProducts(p),
      () => !gone && setProducts('failed'),
    )
    return () => {
      gone = true
    }
  }, [active])

  const index = useMemo(() => (foods ? buildFoodIndex(foods) : null), [foods])
  const byId = useMemo(() => new Map((foods ?? []).map((f) => [f.id, f])), [foods])
  // a product the user has already is not listed a second time
  const owned = useMemo(() => new Set((foods ?? []).flatMap((f) => (f.barcode ? [f.barcode] : []))), [foods])

  const results = useMemo(() => {
    if (!index || !query.trim()) return null
    const more = products && products !== 'failed' ? products : null
    return searchFoods(more ? [index, more.index] : index, query, usage ?? new Map())
      .map((id) => byId.get(id) ?? more?.foods.get(id))
      .filter((f): f is Food => !!f && (byId.has(f.id) || !owned.has(f.barcode!)))
  }, [index, query, usage, byId, products, owned])

  return { results, loading: products === null }
}
