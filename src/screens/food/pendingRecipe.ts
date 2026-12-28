// A recipe handed to the editor to look over before it is saved: from the AI, for now.

import type { RecipeDraft } from '../../store/recipes'

export interface PendingRecipe {
  draft: RecipeDraft
  /** Ingredients no food was found for, to be searched by hand. */
  open: { name: string; grams: number }[]
}

let pending: PendingRecipe | null = null

export function setPendingRecipe(p: PendingRecipe): void {
  pending = p
}

export function takePendingRecipe(): PendingRecipe | null {
  const p = pending
  pending = null
  return p
}
