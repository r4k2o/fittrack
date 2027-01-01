// The optional vision and language model, as plain functions: request builders for
// Gemini, OpenRouter and Mistral, reply parsing with Zod, and matching what the model
// saw to the local food list. Calories and macros always come from that list, never
// from the model, and nothing is logged until the user confirms.

import { z } from 'zod'
import type { Food, Nutrients } from '../db'
import { energyGap, fittingFoods, readFood, SURE } from './foodMatch'
import { normalizeTerm, readName } from './foodWords'
import { DAYS_OPTIONS, EQUIPMENT_CHOICES, JOINTS, MINUTES_OPTIONS, PLAN_GOALS, type PlanAnswers } from './planner'
import { GROUPS } from './volume'

export type AiProvider = 'gemini' | 'openrouter' | 'mistral'

export const PROVIDERS: Record<AiProvider, { label: string; model: string; limit: number; keyUrl: string; allowance: string; keyHow: string }> = {
  gemini: {
    label: 'Gemini',
    model: 'gemini-flash-lite-latest',
    limit: 500,
    keyUrl: 'https://aistudio.google.com/apikey',
    allowance: 'Etwa 500 Anfragen am Tag, ohne Kreditkarte',
    keyHow: 'Mit Google anmelden, „API-Schlüssel erstellen“, kopieren, hier einfügen.',
  },
  openrouter: {
    label: 'OpenRouter',
    model: 'google/gemma-3-27b-it:free',
    limit: 50,
    keyUrl: 'https://openrouter.ai/keys',
    allowance: '50 Anfragen am Tag, mit 10 US$ Guthaben 1.000',
    keyHow: 'Konto anlegen, „Create Key“, kopieren, hier einfügen.',
  },
  mistral: {
    label: 'Mistral',
    model: 'mistral-small-latest',
    limit: 100,
    keyUrl: 'https://console.mistral.ai/api-keys',
    allowance: 'Kostenloser Tarif, Tageslimit nicht veröffentlicht',
    keyHow: 'Konto mit Telefonnummer bestätigen, „Create new key“, kopieren, hier einfügen.',
  },
}

/** What helps to find a food in a list that may call it something else, and to notice a wrong match. */
const FIND_FIELDS = `"also" (1 to 3 other German names for the same food, from close to general, the way a food table lists it, e.g. for "Penne gekocht": ["Nudeln gekocht", "Teigwaren gekocht"], for "Karfiol": ["Blumenkohl gekocht"]) and
"kcal" (the usual kcal per 100 g of this food as it is eaten; only used to check the match)`

/** Why an ingredient needs a look before it is logged, or null when it does not. */
export function doubtOf(m: Pick<MatchedItem, 'seen' | 'food' | 'unsure'>): string | null {
  if (!m.food) return 'nicht gefunden'
  if (m.seen.guess) return 'vermutet'
  if (m.unsure) return 'passt nur ungefähr'
  return m.seen.confidence < LOW_CONFIDENCE ? 'unsicher' : null
}

/** What goes along with a meal photo. All of it is optional. */
export interface PhotoContext {
  /** What the user wrote about this meal, and then about the first result. It beats the photo. */
  notes?: readonly string[]
  /** What holds for every photo, such as "Faschiertes ist bei mir immer vegan". */
  always?: string
  /** The result the last note is about, with what the user has changed in it. */
  before?: readonly { name: string; grams: number }[]
}

const quoted = (s: string) => `"${s.trim().replace(/\s+/g, ' ').replace(/"/g, "'").slice(0, 600)}"`

/**
 * The question to a meal photo. The steps are in the order in which they help each other:
 * what gives the scale comes before the sizes, the sizes before the grams. Measured on
 * weighed plates, see the README.
 */
export function photoPrompt({ notes = [], always = '', before = [] }: PhotoContext = {}): string {
  const said = notes.filter((n) => n.trim())
  const known = [
    always.trim() && `What always holds for this person: ${quoted(always)}`,
    said.length && `What the person says about this meal: ${said.map(quoted).join(', then ')}`,
  ].filter(Boolean)
  return `You are a dietitian who estimates meals from photos as exactly as possible. The eater is in Austria.
${
  known.length
    ? `${known.join('\n')}
This is true even where the photo looks different. Take foods and kinds (vegan, light, wholegrain) from it exactly.
Amounts it gives count exactly too: convert spoons, pieces and cups to grams and set "confidence" to 1 for them. A weight is that of the food as it lies on the plate, so "200 g Reis" is "Reis gekocht". Only when it says "roh", "trocken" or "ungekocht", keep the weight and name the raw or dry food ("Reis roh").
A food it names without an amount is not more of it than the photo shows: estimate its grams from its size like those of every other food. What it does not mention but the photo shows is listed all the same.
If it names an oil, a butter or a dressing, that is all the added fat there is: list it once, with "guess": false, and do not assume another one.
`
    : ''
}${before.length ? `Your first result was: ${before.map((b) => `${b.name} ${Math.round(b.grams)} g`).join(', ')}. Change what the last thing said corrects, and keep the rest as it is.\n` : ''}Work in this order and write it into the JSON in this order:
1. "dish": a short German name for the whole meal, e.g. "Hähnchen mit Reis und Salat".
2. "scale": one short sentence on what shows the size: plate (dinner plate 26-28 cm, side plate 20 cm, bowl 15-18 cm), cutlery (fork 19-20 cm), hand, can, packaging; and how high the food is piled.
3. "items": every food and drink to be eaten. Go through the plate part by part: main part, sides, vegetables and salad, sauces, dressing, toppings (cheese, seeds, croutons, herbs only from 3 g), spreads, drinks. Split mixed dishes into their main ingredients when they can be told apart (bolognese: pasta, mince, tomato sauce); keep baked or blended foods whole (pizza, lasagne, bread, soup).
   Then think of what a photo hides but which carries energy: oil or butter used for frying or roasting, oil in the dressing, butter on bread, cream in sauces, sugar in drinks. Add it as an item of its own when this kind of dish normally contains it and the shine, colour or crust fits, with "guess": true and a moderate amount (a salad usually 5-10 g oil, roasted vegetables or pan-fried meat 3-8 g per portion). Do not add it when the food's name already includes it (pommes frites, fried schnitzel, mayonnaise).
For each item:
- "name": a short generic German food name with how it is prepared, e.g. "Reis gekocht", "Hähnchenbrust gebraten", "Balsamico-Dressing", "Olivenöl"
- "size": its visible size in a few words, e.g. "2 Stück, je 6 x 4 x 2 cm" or "Haufen 10 cm breit, 3 cm hoch"
- "grams": the edible weight that follows from that size and the density of the food (leafy salad is light: a handful is 20-30 g; cooked rice 0.8 g/ml; meat 1 g/ml; without bones, peel and pits)
- "confidence": 0 to 1, how sure you are of both food and grams
- "guess": true when it is assumed rather than seen, else false
- "also": 1 to 3 other German names for the same food, from close to general, the way a food table lists it, e.g. for "Penne gekocht": ["Nudeln gekocht", "Teigwaren gekocht"]
- "per100": its usual values per 100 g as eaten: {"kcal":0,"protein":0,"carbs":0,"fat":0}
Reply with JSON only: {"dish":"...","scale":"...","items":[{"name":"...","size":"...","grams":0,"confidence":0.8,"guess":false,"also":["..."],"per100":{"kcal":0,"protein":0,"carbs":0,"fat":0}}]}
If there is no food in the photo, reply {"dish":"","scale":"","items":[]}.`
}

const confidence = z.union([z.number(), z.string()]).transform((v) => {
  if (typeof v === 'number') return Math.max(0, Math.min(1, v > 1 ? v / 100 : v))
  const s = v.toLowerCase()
  if (s.startsWith('high')) return 0.85
  if (s.startsWith('med')) return 0.6
  if (s.startsWith('low')) return 0.3
  const n = Number(s.replace('%', ''))
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n > 1 ? n / 100 : n)) : 0.5
})

const gramsOf = z.coerce.number().min(0).max(100)

const itemSchema = z.object({
  name: z.string().trim().min(1).max(80),
  grams: z.coerce.number().positive().max(3000),
  confidence: confidence.optional().default(0.5),
  // only a help for finding the food: unusable values are left out, the item stays
  also: z.preprocess((v) => (typeof v === 'string' ? v.split(',') : v), z.array(z.string().trim().min(1).max(80)).max(10)).optional().catch(undefined),
  kcal: z.coerce.number().min(1).max(950).optional().catch(undefined),
  guess: z.preprocess((v) => v === true || v === 'true', z.boolean()),
  per100: z.object({ kcal: z.coerce.number().min(0).max(950), protein: gramsOf, carbs: gramsOf, fat: gramsOf }).optional().catch(undefined),
})

const itemsSchema = z.object({ items: z.array(z.looseObject({})).max(20) })

export interface SeenItem {
  name: string
  grams: number
  confidence: number
  /** Other names for it, from close to general. */
  also?: string[]
  /** The model's idea of its energy per 100 g: checks the match, is never logged. */
  kcal?: number
  /** Assumed, not seen: the oil in the pan, the butter under the jam. */
  guess?: boolean
  /** The model's idea of its values. Only used when the user takes them for a food the list does not have. */
  per100?: Pick<Nutrients, 'kcal' | 'protein' | 'carbs' | 'fat'>
}

/** What a photo shows: the dish by name and what it is made of. */
export interface SeenMeal {
  dish: string
  items: SeenItem[]
}

/** Pulls the JSON out of a reply that may be wrapped in a code fence or prose. */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  const body = (fenced ? fenced[1] : text).trim()
  const start = body.search(/[[{]/)
  if (start < 0) throw new Error('Das Modell hat nicht mit JSON geantwortet.')
  const open = body[start]
  const end = body.lastIndexOf(open === '{' ? '}' : ']')
  const json = body.slice(start, end + 1)
  try {
    return JSON.parse(json)
  } catch {
    return JSON.parse(closeBrackets(json))
  }
}

/** Adds brackets that were left out: now and then a small model forgets one in a long list. */
function closeBrackets(json: string): string {
  const open: string[] = []
  let out = ''
  let quoted = false
  for (let i = 0; i < json.length; i++) {
    const c = json[i]
    if (quoted) {
      if (c === '\\') out += json[i++]
      else if (c === '"') quoted = false
    } else if (c === '"') quoted = true
    else if (c === '{') open.push('}')
    else if (c === '[') open.push(']')
    else if (c === '}' || c === ']') {
      if (!open.includes(c)) continue
      while (open.at(-1) !== c) out += open.pop()
      open.pop()
    }
    out += json[i]
  }
  return out + open.reverse().join('')
}

/** Validates the items; unusable ones are dropped rather than failing the whole photo. */
export const parseItems = (text: string): SeenItem[] => readItems(extractJson(text))

export function parseMeal(text: string): SeenMeal {
  const raw = extractJson(text)
  const dish = (raw as { dish?: unknown }).dish
  return { dish: typeof dish === 'string' ? dish.trim().slice(0, 80) : '', items: readItems(raw) }
}

function readItems(raw: unknown): SeenItem[] {
  const obj = Array.isArray(raw) ? { items: raw } : raw
  const parsed = itemsSchema.parse(obj)
  const out: SeenItem[] = []
  for (const it of parsed.items) {
    const r = itemSchema.safeParse(it)
    if (!r.success) continue
    const { name, grams, confidence, also, guess, per100 } = r.data
    const kcal = r.data.kcal ?? per100?.kcal
    out.push({
      name,
      grams: Math.max(1, Math.round(grams)),
      confidence,
      ...(also?.length ? { also: also.slice(0, 3) } : {}),
      ...(kcal ? { kcal } : {}),
      ...(guess ? { guess } : {}),
      ...(per100 ? { per100 } : {}),
    })
  }
  return out
}

export interface AiRequest {
  url: string
  init: RequestInit
}

export interface AiInput {
  provider: AiProvider
  model: string
  key: string
  prompt: string
  /** Base64 JPEG, without the data: prefix. */
  image?: { data: string; mime: string }
  /** One image, or several in order. */
  images?: { data: string; mime: string }[]
  /** Base64 WAV; only Gemini takes it this way. */
  audio?: string
  /** Ask for a JSON reply. */
  json: boolean
}

export function buildRequest(i: AiInput): AiRequest {
  const imgs = i.images ?? (i.image ? [i.image] : [])
  if (i.provider === 'gemini') {
    const parts: unknown[] = [{ text: i.prompt }]
    for (const img of imgs) parts.push({ inline_data: { mime_type: img.mime, data: img.data } })
    if (i.audio) parts.push({ inline_data: { mime_type: 'audio/wav', data: i.audio } })
    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(i.model)}:generateContent`,
      init: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': i.key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: { temperature: 0.2, ...(i.json ? { responseMimeType: 'application/json' } : {}) },
        }),
      },
    }
  }
  const content: unknown[] = [{ type: 'text', text: i.prompt }]
  for (const img of imgs) {
    const url = `data:${img.mime};base64,${img.data}`
    content.push(i.provider === 'mistral' ? { type: 'image_url', image_url: url } : { type: 'image_url', image_url: { url } })
  }
  const base = i.provider === 'openrouter' ? 'https://openrouter.ai/api/v1/chat/completions' : 'https://api.mistral.ai/v1/chat/completions'
  return {
    url: base,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${i.key}`, ...(i.provider === 'openrouter' ? { 'X-Title': 'Balance' } : {}) },
      body: JSON.stringify({
        model: i.model,
        temperature: 0.2,
        messages: [{ role: 'user', content: imgs.length ? content : i.prompt }],
        ...(i.json ? { response_format: { type: 'json_object' } } : {}),
      }),
    },
  }
}

// ---- speech to text ------------------------------------------------------------------------

/** Providers that turn a recording into text with the user's key. */
export const TRANSCRIBES: Record<AiProvider, boolean> = { gemini: true, mistral: true, openrouter: false }

export const TRANSCRIBE_PROMPT = `Schreib wörtlich auf, was in der Aufnahme gesagt wird. Die Person spricht Deutsch (Österreich) über Essen, Mengen, Training oder ihr Gewicht.
Zahlen als Ziffern. Antworte nur mit dem Gesagten, ohne Anführungszeichen. Wird nichts gesagt, antworte nur mit: -`

/** The spoken words out of a transcription, "" when nothing was said. */
export const spokenText = (answer: string): string => {
  const t = answer.trim().replace(/^["„“]+|["”“]+$/g, '').trim()
  return /[\p{L}\p{N}]/u.test(t) ? t : ''
}

/** Mistral has its own address for recordings. */
export function buildMistralTranscription(key: string, wav: Blob): AiRequest {
  const body = new FormData()
  body.append('model', 'voxtral-mini-latest')
  body.append('language', 'de')
  body.append('file', wav, 'sprache.wav')
  return { url: 'https://api.mistral.ai/v1/audio/transcriptions', init: { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body } }
}

/** The reply text from each provider's response body. */
export function replyText(provider: AiProvider, body: unknown): string {
  const b = body as {
    candidates?: { content?: { parts?: { text?: string }[] } }[]
    choices?: { message?: { content?: string | { type?: string; text?: string }[] } }[]
  }
  if (provider === 'gemini') {
    const text = b.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
    if (!text) throw new Error('Das Modell hat leer geantwortet.')
    return text
  }
  const c = b.choices?.[0]?.message?.content
  const text = typeof c === 'string' ? c : Array.isArray(c) ? c.map((p) => p.text ?? '').join('') : ''
  if (!text) throw new Error('Das Modell hat leer geantwortet.')
  return text
}

/** Plain words for failed calls. */
export function describeHttpError(status: number, body: string): string {
  if (status === 400 && /api key|API_KEY/i.test(body)) return 'Der Schlüssel wurde abgelehnt. Prüf ihn unter Account → KI-Funktionen.'
  if (status === 401 || status === 403) return 'Der Schlüssel wurde abgelehnt. Prüf ihn unter Account → KI-Funktionen.'
  if (status === 404) return 'Modell nicht gefunden. Prüf den Modellnamen in den Einstellungen.'
  if (status === 429) return 'Das Limit des Anbieters ist gerade erreicht. Versuch es in einer Minute noch einmal.'
  if (status >= 500) return 'Der Anbieter hat gerade Probleme. Versuch es gleich noch einmal.'
  return `Der Anbieter hat die Anfrage abgelehnt (${status}).`
}

// ---- matching ---------------------------------------------------------------------------

export interface MatchedItem {
  seen: SeenItem
  /** Best local food, or null when nothing fits. */
  food: Food | null
  /** Other fitting foods to switch to. */
  alternatives: Food[]
  /** The food fits only roughly, or its energy is far from what the model expects. */
  unsure?: boolean
}

export const LOW_CONFIDENCE = 0.6

/** How many foods each item offers besides the best one. */
const ALTERNATIVES = 5
/** Foods this much behind the best one are something else: no butter as another peanut butter. */
const FAR_BEHIND = 0.35
/** What each further name costs: the first one is what was seen, the last ones are general. */
const OTHER_NAME = 0.06

/** Another food first (Eiernudeln, Vollkornnudeln), then the same one prepared differently. */
function othersFirst(top: Food, foods: readonly Food[]): Food[] {
  const what = (f: Food) => readName(f.name).food.map((w) => w.word).sort().join(' ')
  const shown = new Set([what(top)])
  const again: Food[] = []
  const other = foods.filter((f) => {
    const w = what(f)
    if (!shown.has(w)) return shown.add(w)
    again.push(f)
    return false
  })
  return [...other, ...again]
}

/** The energies of what was seen and of the food found for it are this far apart: one of them is wrong. */
const FAR_OFF = 0.45

/** What a food is for says nothing about what it is: "Olivenöl für den Salat", "Öl zum Braten". */
const withoutPurpose = (name: string) => name.replace(/\s+(zum|zur|für|fürs)\s.*$/i, '')

export function matchItems(items: readonly SeenItem[], foods: readonly Food[]): MatchedItem[] {
  const read = foods.map(readFood)
  return items.map((seen) => {
    const rank = (names: readonly string[]) => {
      const best = new Map<string, { food: Food; score: number }>()
      names.forEach((name, i) => {
        for (const { food, score } of fittingFoods(name, read, seen.kcal)) {
          const s = score - i * OTHER_NAME
          if (s > (best.get(food.id)?.score ?? 0)) best.set(food.id, { food, score: s })
        }
      })
      return [...best.values()].sort((a, b) => b.score - a.score)
    }
    const names = [seen.name, ...(seen.also ?? [])].map(withoutPurpose)
    let ranked = rank(names)
    // "Chiapudding mit Milch": without what comes after "mit", a part is missing, so it is worth a look
    const lacking = !ranked.length && names.some((n) => / mit /.test(n))
    if (lacking) ranked = rank(names.map((n) => n.replace(/ mit .*$/, '')))
    const top = ranked[0]
    if (!top) return { seen, food: null, alternatives: [] }
    return {
      seen,
      food: top.food,
      alternatives: othersFirst(top.food, ranked.slice(1, 30).filter((r) => r.score > top.score - FAR_BEHIND).map((r) => r.food)).slice(0, ALTERNATIVES),
      ...(lacking || top.score < SURE || (seen.kcal != null && energyGap(seen.kcal, top.food.per100.kcal) > FAR_OFF) ? { unsure: true } : {}),
    }
  })
}

// ---- spoken meals --------------------------------------------------------------------------

const foodKey = (s: string) => normalizeTerm(s).replace(/\s+/g, ' ').trim()
const foodWords = (s: string) => foodKey(s).split(/[^a-z0-9]+/).filter((w) => w.length > 1)

/** The meal the user said, with the foods they log often as the names to use. */
export function speechPrompt(text: string, known: readonly Pick<Food, 'name' | 'brand' | 'servings'>[]): string {
  const list = known.map((f) => `- ${f.name}${f.brand ? ` (${f.brand})` : ''}${f.servings?.[0] ? `, ${f.servings[0].name} = ${Math.round(f.servings[0].grams)} g` : ''}`).join('\n')
  return `A person in Austria says what they ate, in German, maybe dictated with errors: "${text.replace(/"/g, "'")}"
Foods they log often (use these exact names whenever the food fits):
${list || '(none)'}
List every food with its amount in grams. Convert pieces, slices, spoons and cups with the sizes given, otherwise with typical sizes. Do not invent foods that were not said.
For foods that are not in the list also give ${FIND_FIELDS}.
Reply with JSON only: {"items":[{"name":"exact name from the list, else a short German food name","grams":0,"confidence":0.0,"also":["..."],"kcal":0}]}`
}

/**
 * The known food a name means: the same name, else the first one holding all its words.
 * German compounds count: "Toast" is in "Buttertoast" (from four letters on, so "Ei" is
 * not in "Eis").
 */
export function knownFood(name: string, foods: readonly Food[]): Food | null {
  const exact = foods.find((f) => foodKey(f.name) === foodKey(name) || foodKey(`${f.name} (${f.brand ?? ''})`) === foodKey(name))
  if (exact) return exact
  const said = foodWords(name)
  if (!said.length) return null
  return (
    foods.find((f) => {
      const own = foodWords(`${f.name} ${f.brand ?? ''}`)
      return said.every((w) => own.some((o) => o === w || (w.length >= 4 && o.includes(w))))
    }) ?? null
  )
}

// ---- plan assistant ------------------------------------------------------------------------

export const EXPLAIN_PROMPT = (planJson: string) => `You are a strength coach. Explain this training plan to its user in plain German (Du-Form), under 180 words:
what the split is, why the exercises and weekly sets are where they are, and one thing to watch.
Do not invent numbers; use only what is in the JSON.
${planJson}`

export const ADAPT_PROMPT = (answersJson: string, request: string) => `A rule engine builds training plans from these questionnaire answers:
${answersJson}
Allowed values: daysPerWeek ${DAYS_OPTIONS.join('|')}; minutes ${MINUTES_OPTIONS.join('|')}; equipment ${Object.keys(EQUIPMENT_CHOICES).join('|')};
injuries any of ${JOINTS.join('|')}; goal ${Object.keys(PLAN_GOALS).join('|')}; priority up to two of ${GROUPS.join('|')}.
The user asks: "${request.replace(/"/g, "'").slice(0, 300)}"
Change only the answers the request needs. Reply with JSON only: {"answers":{...only changed fields...},"note":"one sentence in German (Du-Form) on what changed and why"}`

const answersPatch = z
  .object({
    daysPerWeek: z.coerce.number().refine((n) => (DAYS_OPTIONS as readonly number[]).includes(n)),
    minutes: z.coerce.number().refine((n) => (MINUTES_OPTIONS as readonly number[]).includes(n)),
    equipment: z.enum(Object.keys(EQUIPMENT_CHOICES) as [string, ...string[]]),
    injuries: z.array(z.enum(JOINTS as unknown as [string, ...string[]])),
    goal: z.enum(Object.keys(PLAN_GOALS) as [string, ...string[]]),
    priority: z.array(z.enum(GROUPS as unknown as [string, ...string[]])).max(2),
  })
  .partial()

/** The model's change to the answers, validated field by field; the engine then builds the plan. */
export function parseAdapt(text: string, current: PlanAnswers): { answers: PlanAnswers; note: string } {
  const raw = extractJson(text) as { answers?: unknown; note?: unknown }
  const patch = answersPatch.parse(raw.answers ?? {})
  const note = typeof raw.note === 'string' ? raw.note.slice(0, 300) : ''
  return { answers: { ...current, ...(patch as Partial<PlanAnswers>), weekdays: undefined }, note }
}
