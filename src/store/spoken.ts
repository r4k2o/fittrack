// A spoken meal: the model lists foods and grams, and each is matched to what the user
// logs anyway first, then to all foods. That list is short, so "Toast" means the toast
// eaten every morning rather than one of thousands.

import { AiError, askText, type AiConfig } from '../adapters/vision'
import { db, type Food } from '../db'
import { knownFood, matchItems, parseItems, speechPrompt, type MatchedItem, type SeenItem } from '../lib/ai'
import { recentFoods } from './foods'

/** How many of the foods logged last the model gets to know. */
export const KNOWN_FOODS = 40

export async function readSpoken(cfg: AiConfig, text: string): Promise<MatchedItem[]> {
  const known = await recentFoods(KNOWN_FOODS)
  const answer = await askText(cfg, speechPrompt(text, known), true)
  let seen: SeenItem[]
  try {
    seen = parseItems(answer)
  } catch {
    throw new AiError('Die Antwort hatte nicht die erwartete Form. Bitte nochmal versuchen.')
  }
  return matchSpoken(seen, known)
}

/** The foods meant by names: what is logged often first, then every food. */
export async function matchSpoken(seen: readonly SeenItem[], recent?: readonly Food[]): Promise<MatchedItem[]> {
  const [known, all] = await Promise.all([recent ?? recentFoods(KNOWN_FOODS), db.foods.toArray()])
  return seen.map((s) => {
    const food = knownFood(s.name, known)
    return food ? { seen: s, food, alternatives: [] } : matchItems([s], all)[0]
  })
}
