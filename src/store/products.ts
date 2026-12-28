// The packaged products that come with the app: loaded once when a search, the scanner or a
// picker needs them, then kept in memory. Only what is picked goes into the user's foods.

import type { Food } from '../db'
import { buildFoodIndexCalmly, type FoodIndex } from '../lib/foodSearch'
import { isProduct, parseProducts } from '../lib/products'
import { recipeIdOf } from '../lib/recipes'
import { saveFood, type NewFood } from './foods'
import { keepRecipe } from './recipes'

export interface Products {
  foods: ReadonlyMap<string, Food>
  byBarcode: ReadonlyMap<string, Food>
  index: FoodIndex
}

let loading: Promise<Products> | null = null

const pause = () => new Promise<void>((done) => setTimeout(done))

export function loadProducts(): Promise<Products> {
  loading ??= import('../data/products.txt?raw')
    .then(async ({ default: text }) => {
      const list = parseProducts(text)
      return {
        foods: new Map(list.map((f) => [f.id, f])),
        byBarcode: new Map(list.map((f) => [f.barcode!, f])),
        index: await buildFoodIndexCalmly(list, pause),
      }
    })
    .catch((e: unknown) => {
      // not on the phone yet and no network: the next search tries again
      loading = null
      throw e
    })
  return loading
}

/** What of a product goes into the user's foods. */
export function productInput({ name, brand, barcode, per100, servings, packageAmount, packageUnit }: Food): NewFood {
  return { name, brand, barcode, source: 'off', per100, servings, ...(packageAmount ? { packageAmount, packageUnit } : {}) }
}

/** A product as a food of the user's own, a dish of the catalogue as a recipe of theirs; anything else stays as it is. */
export async function keepFood(food: Food): Promise<Food> {
  const recipeId = recipeIdOf(food.id)
  if (recipeId) await keepRecipe(recipeId)
  return isProduct(food.id) ? saveFood(productInput(food)) : food
}
