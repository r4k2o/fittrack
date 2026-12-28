// A recipe from the user's own AI provider: the wish and what the kitchen has go in, a dish
// with weighed ingredients comes back. The numbers never come from the model: each
// ingredient is matched to a food of the app, and that has the values.

import { z } from 'zod'
import type { Meal } from '../db'
import { extractJson, type SeenItem } from './ai'

export interface RecipeIdea {
  name: string
  minutes: number | null
  servings: number
  keepDays: number | null
  meals: Meal[]
  spice: string
  steps: string[]
  items: SeenItem[]
}

export function ideaPrompt({ wish, note, avoid }: { wish: string; note: string; avoid: readonly string[] }): string {
  const clean = (s: string) => s.replace(/"/g, "'").trim()
  return `You suggest one simple everyday recipe to a person in Austria who counts calories and protein.
What they wish for: "${clean(wish) || 'something quick'}"
Their kitchen and diet (always respect this): "${clean(note)}"
Rules: few steps, ingredients from an Austrian supermarket, usually under 25 minutes unless they ask for something else, 450 to 800 kcal and at least 25 g protein per portion for a main dish.
${avoid.length ? `Not one of these, they have them already: ${avoid.map(clean).join(', ')}.\n` : ''}Give every ingredient that has calories with its raw weight in grams for all portions together. Salt, spices and herbs go into "spice".
Name ingredients the way they are weighed, e.g. "Nudeln trocken", "Reis trocken", "Kartoffeln roh", "Kidneybohnen Dose".
For every ingredient also give "also" (1 to 3 other German names for the same food, from close to general, the way a food table lists it) and "kcal" (its usual kcal per 100 g as weighed; only used to check the match).
Write in German, informal "du", short sentences.
Reply with JSON only: {"name":"...","minutes":0,"servings":2,"keepDays":0,"meals":["breakfast"|"lunch"|"dinner"|"snacks"],"spice":"...","steps":["..."],"items":[{"name":"German food name","grams":0,"also":["..."],"kcal":0}]}`
}

const MEALS = ['breakfast', 'lunch', 'dinner', 'snacks'] as const
const number = z.coerce.number().catch(0)
const Idea = z.object({
  name: z.string().trim().min(1),
  minutes: number,
  servings: number,
  keepDays: number,
  meals: z.array(z.string()).catch([]),
  spice: z.string().trim().catch(''),
  steps: z.array(z.string().trim()).catch([]),
  items: z.array(z.looseObject({ name: z.string().trim().min(1), grams: number, also: z.array(z.string()).catch([]), kcal: number })).min(1),
})

const within = (n: number, low: number, high: number) => Math.min(high, Math.max(low, Math.round(n)))

/** Reads the answer; throws when there is no recipe in it. */
export function parseIdea(text: string): RecipeIdea {
  const r = Idea.parse(extractJson(text))
  return {
    name: r.name.slice(0, 80),
    minutes: r.minutes > 0 ? within(r.minutes, 1, 600) : null,
    servings: within(r.servings || 1, 1, 12),
    keepDays: r.keepDays > 0 ? within(r.keepDays, 1, 14) : null,
    meals: MEALS.filter((m) => r.meals.includes(m)),
    spice: r.spice.slice(0, 200),
    steps: r.steps.filter(Boolean).slice(0, 12),
    items: r.items
      .filter((i) => i.grams > 0)
      .slice(0, 25)
      .map((i) => ({ name: i.name, grams: within(i.grams, 1, 5000), confidence: 1, also: i.also.slice(0, 4), ...(i.kcal > 0 ? { kcal: i.kcal } : {}) })),
  }
}
