import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db'
import { logFood } from './diary'
import { saveFood } from './foods'
import { readSpoken } from './spoken'

const replies: string[] = []
const prompts: string[] = []
vi.mock('../adapters/vision', async (orig) => ({
  ...(await orig<typeof import('../adapters/vision')>()),
  askText: vi.fn(async (_cfg: unknown, prompt: string) => {
    prompts.push(prompt)
    return replies.shift() ?? '{}'
  }),
}))

const cfg = { provider: 'gemini' as const, model: 'test', key: 'k', limit: 50 }
const per100 = { kcal: 250, protein: 8, carbs: 45, fat: 4 }

beforeEach(async () => {
  await db.delete()
  await db.open()
  replies.length = 0
  prompts.length = 0
})

describe('spoken meals', () => {
  it('means the food logged before when the name fits, and searches all foods otherwise', async () => {
    const own = await saveFood({ name: 'Buttertoast', brand: 'Ölz', source: 'custom', per100, servings: [] })
    await saveFood({ name: 'Toast Hawaii', source: 'custom', per100, servings: [] })
    const nutella = await saveFood({ name: 'Nutella', source: 'custom', per100, servings: [] })
    await logFood(own, { grams: 50 }, 'breakfast', '2026-11-16', 'search')
    replies.push(JSON.stringify({ items: [{ name: 'Toast', grams: 50, confidence: 0.9 }, { name: 'Nutella', grams: 30, confidence: 0.9 }] }))
    const items = await readSpoken(cfg, 'Ich habe 2 Toastscheiben mit 30g Nutella gegessen')
    expect(prompts[0]).toContain('Buttertoast (Ölz)')
    expect(items.map((i) => [i.food?.id, i.seen.grams])).toEqual([
      [own.id, 50],
      [nutella.id, 30],
    ])
  })
})
