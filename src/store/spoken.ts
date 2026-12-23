// A spoken meal: the model lists foods and grams, and each is matched to what the user
// logs anyway first, then to all foods. That list is short, so "Toast" means the toast
// eaten every morning rather than one of thousands.

import { AiError, askText, type AiConfig } from '../adapters/vision'
import { db } from '../db'
import { knownFood, matchItems, parseItems, speechPrompt, type MatchedItem, type SeenItem } from '../lib/ai'
import { recentFoods } from './foods'

export async function readSpoken(cfg: AiConfig, text: string): Promise<MatchedItem[]> {
  const known = await recentFoods(40)
  const answer = await askText(cfg, speechPrompt(text, known), true)
  let seen: SeenItem[]
  try {
    seen = parseItems(answer)
  } catch {
    throw new AiError('Die Antwort hatte nicht die erwartete Form. Bitte nochmal versuchen.')
  }
  const all = await db.foods.toArray()
  return seen.map((s) => {
    const food = knownFood(s.name, known)
    return food ? { seen: s, food, alternatives: [] } : matchItems([s], all)[0]
  })
}
