import { describe, expect, it } from 'vitest'
import { matchItems } from './ai'
import { builtInFoods } from './dishes'
import { ideaPrompt, parseIdea } from './recipeIdea'

const answer = {
  name: 'Räuchertofu-Pfanne',
  minutes: '15',
  servings: 2,
  keepDays: 0,
  meals: ['dinner', 'brunch'],
  spice: 'Salz, Paprika',
  steps: ['Reis kochen.', '', 'Tofu anbraten.'],
  items: [
    { name: 'Räuchertofu', grams: 200, also: ['Tofu geräuchert', 'Tofu'], kcal: 170 },
    { name: 'Reis trocken', grams: 150, also: ['Reis roh', 'Reis'], kcal: 350 },
    { name: 'Salz', grams: 0 },
  ],
}

describe('a recipe idea', () => {
  it('reads the answer, also from a code block, and drops what makes no sense', () => {
    const idea = parseIdea('```json\n' + JSON.stringify(answer) + '\n```')
    expect(idea).toMatchObject({ name: 'Räuchertofu-Pfanne', minutes: 15, servings: 2, keepDays: null, meals: ['dinner'], steps: ['Reis kochen.', 'Tofu anbraten.'] })
    expect(idea.items.map((i) => i.name)).toEqual(['Räuchertofu', 'Reis trocken'])
  })
  it('refuses an answer without a recipe', () => {
    expect(() => parseIdea('Leider nein.')).toThrow()
    expect(() => parseIdea('{"name":"Leer","items":[]}')).toThrow()
  })
  it('finds the foods for it', () => {
    const found = matchItems(parseIdea(JSON.stringify(answer)).items, [...builtInFoods().values()])
    expect(found.map((m) => m.food?.name)).toEqual([expect.stringMatching(/tofu/i), expect.stringMatching(/reis.*(trocken|roh)/i)])
  })
  it('passes on the wish and the kitchen, and what not to repeat', () => {
    const p = ideaPrompt({ wish: 'etwas "Schnelles"', note: 'Vegetarisch', avoid: ['Chili'] })
    expect(p).toContain("etwas 'Schnelles'")
    expect(p).toContain('Vegetarisch')
    expect(p).toContain('Chili')
  })
})
