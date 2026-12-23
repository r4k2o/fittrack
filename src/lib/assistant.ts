// The voice assistant, as plain functions: the prompt that gives the model the user's
// day and week, and the reply it must send back (a spoken answer plus actions). The model
// never touches data itself: the app runs each action, and every action can be undone.

import { z } from 'zod'
import { addDays, parseDay, weekStart } from './dates'

export const WEEKDAY_NAMES = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']

export interface AssistantContext {
  today: string
  /** Local time now, "14:05". */
  now: string
  nutrition: { kcal: number; protein: number; carbs: number; fat: number; eaten: { kcal: number; protein: number; carbs: number; fat: number }; meals: string[] } | null
  /** Planned workouts of this week and next, with their status and, from today on, their exercises. */
  workouts: { date: string; name: string; minutes: number; status: string; exercises?: string[] }[]
  weightKg: number | null
  /** Foods logged often, with the size of a serving, as the names to log by. */
  foods?: string[]
  /** Exercises that suit the plan's equipment, for adding and swapping. */
  exerciseChoices: string[]
}

export interface ChatTurn {
  role: 'user' | 'assistant'
  text: string
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const MEALS = ['breakfast', 'lunch', 'dinner', 'snacks'] as const
export const FOCUS = ['legs', 'chest', 'back', 'shoulders', 'arms', 'abs'] as const

const date = z.string().regex(DATE)
// models write 81.4, "81.4" and "81,4"
const number = z.preprocess((v) => (typeof v === 'string' ? Number(v.replace(',', '.').replace(/[^\d.-]+$/, '')) : v), z.number())
const minutes = number.pipe(z.number().min(5).max(300)).transform((m) => Math.min(180, Math.max(15, Math.round(m))))
const MEAL_WORDS: Record<string, (typeof MEALS)[number]> = { frühstück: 'breakfast', mittagessen: 'lunch', mittag: 'lunch', abendessen: 'dinner', abend: 'dinner', snack: 'snacks' }
const meal = z.preprocess((v) => (typeof v === 'string' ? (MEAL_WORDS[v.toLowerCase()] ?? v.toLowerCase()) : v), z.enum(MEALS))
const spokenFood = z.object({ name: z.string().trim().min(1).max(80), grams: number.pipe(z.number().positive().max(5000)) })

const ActionSchema = z.discriminatedUnion('type', [
  // the foods with their grams, or as it was said when the model did not split it up
  z.object({ type: z.literal('log_food'), items: z.array(spokenFood).min(1).max(20).optional(), text: z.string().min(1).optional(), meal: meal.optional(), date: date.optional() }),
  z.object({ type: z.literal('log_weight'), kg: number.pipe(z.number().min(25).max(350)), date: date.optional() }),
  z.object({ type: z.literal('move_workout'), from: date, to: date, always: z.boolean().optional() }),
  z.object({ type: z.literal('add_workout'), date, focus: z.array(z.enum(FOCUS)).max(6).optional(), minutes: minutes.optional() }),
  z.object({ type: z.literal('remove_workout'), date, always: z.boolean().optional() }),
  z.object({ type: z.literal('short_week'), days: z.array(date).min(1).max(6), minutes: minutes.optional() }),
  z.object({ type: z.literal('plan_week'), days: z.array(z.object({ date, minutes: minutes.optional() })).min(1).max(6) }),
  z.object({ type: z.literal('swap_exercise'), date, exercise: z.string().min(2), to: z.string().min(2).optional() }),
  z.object({ type: z.literal('add_exercise'), date, exercise: z.string().min(2), sets: number.pipe(z.number().int().min(1).max(8)).optional() }),
  z.object({ type: z.literal('remove_exercise'), date, exercise: z.string().min(2) }),
  z.object({ type: z.literal('undo') }),
])

export type AssistantAction = z.infer<typeof ActionSchema>

export interface AssistantReply {
  reply: string
  actions: AssistantAction[]
  /** Actions asked for in a form the app cannot read. */
  unread: number
}

const fmtDay = (d: string) => `${WEEKDAY_NAMES[(parseDay(d).getDay() + 6) % 7]}, ${d}`

/** What the model is told: who it is, what it may do, the user's day and week, and the conversation. */
export function assistantPrompt(ctx: AssistantContext, history: readonly ChatTurn[], message: string): string {
  const n = ctx.nutrition
  const days = Array.from({ length: 14 }, (_, i) => addDays(weekStart(ctx.today), i))
  const workout = (w: AssistantContext['workouts'][number]) =>
    `- ${fmtDay(w.date)}: ${w.name}, ${w.minutes} Min, ${w.status}${w.exercises?.length ? `. Übungen: ${w.exercises.join(', ')}` : ''}`
  return `Du bist der Sprachassistent der Fitness-App "Balance". Du sprichst Deutsch, in Du-Form, kurz und freundlich: höchstens zwei Sätze, denn deine Antwort wird vorgelesen.
Du steuerst die App, indem du Aktionen zurückgibst. Die App führt sie der Reihe nach aus und zeigt jede mit "Rückgängig"; erfinde keine Ergebnisse.

Aktionen:
- {"type":"log_food","items":[{"name":"<Lebensmittel>","grams":120}],"meal":"breakfast|lunch|dinner|snacks","date":"YYYY-MM-DD"}  Essen eintragen. Jedes Lebensmittel einzeln mit seiner Menge in Gramm: Stück, Scheiben, Löffel und Tassen mit den Größen aus der Liste umrechnen, sonst mit üblichen Größen (1 Ei = 60 g). name genau aus der Liste, wenn es passt, sonst ein kurzer deutscher Name. Nur, was gesagt wurde. meal und date nur, wenn klar.
- {"type":"log_weight","kg":81.4,"date":"YYYY-MM-DD"}  Gewicht eintragen.
- {"type":"move_workout","from":"YYYY-MM-DD","to":"YYYY-MM-DD"}  Ein Training auf einen anderen Tag derselben Woche legen. Gilt nur für diese Woche; mit "always":true ab dann jede Woche. Ist dort schon ein Training, werden die beiden getauscht.
- {"type":"add_workout","date":"YYYY-MM-DD","focus":["legs","chest","back","shoulders","arms","abs"],"minutes":45}  Ein neues, komplettes Training an einem freien Tag; die App wählt die Übungen. focus = Schwerpunkt (weglassen = Ganzkörper). Es kommt in den Plan, also ab dann jede Woche.
- {"type":"remove_workout","date":"YYYY-MM-DD"}  Das Training an dem Tag fällt aus. Gilt nur für diese Woche; mit "always":true kommt es ganz aus dem Plan.
- {"type":"short_week","days":["YYYY-MM-DD"],"minutes":30}  Eine Woche mit weniger Zeit: nur an diesen Tagen trainieren, minutes = höchstens so lang (weglassen = wie geplant). Danach geht der Plan normal weiter.
- {"type":"plan_week","days":[{"date":"YYYY-MM-DD","minutes":60}]}  Den Plan neu aufbauen mit genau diesen Trainingstagen (alle in einer Woche, höchstens 6); die App verteilt die Muskelgruppen neu (Split). Für dauerhafte Umbauten: andere Tage, mehr oder weniger Tage, andere Dauer. Gilt ab der Woche dieser Daten.
- {"type":"swap_exercise","date":"YYYY-MM-DD","exercise":"<Übung im Training>","to":"<Übung aus der Liste>"}  Eine Übung tauschen. Ohne "to" wählt die App eine passende Alternative.
- {"type":"add_exercise","date":"YYYY-MM-DD","exercise":"<Übung aus der Liste>","sets":3}  Eine Übung zum Training hinzufügen.
- {"type":"remove_exercise","date":"YYYY-MM-DD","exercise":"<Übung im Training>"}  Eine Übung aus dem Training streichen.
- {"type":"undo"}  Das zuletzt Gemachte rückgängig machen.

Regeln:
- Antworte nur mit JSON: {"reply":"<was du sagst>","actions":[...]}. Ohne Aktion: "actions":[]. Mehrere Aktionen sind erlaubt.
- Rechne Wörter wie "morgen", "Donnerstag" oder "nächste Woche" mit den Daten unten in echte Daten um.
- Formuliere "reply" als das, was du jetzt tust ("Ich lege …"), nicht als etwas, das schon feststeht.
- Uhrzeiten, Erinnerungen und Kalendereinträge kann die App nicht. Fragt der Nutzer danach, sag das kurz.
- Ein Training an einem neuen Tag (zusätzlich): add_workout. Ein Training auf einen anderen Tag: move_workout. Weniger Zeit in einer Woche: short_week mit den Tagen, die bleiben. Den Plan auf Dauer umbauen (andere Tage oder Anzahl): plan_week mit allen Tagen der Woche.
- "always":true nur, wenn der Nutzer es so sagt ("ab jetzt", "immer", "jede Woche").
- Will der Nutzer etwas korrigieren ("nein, drei Eier"), zuerst undo, dann die richtige Aktion.
- Übungsnamen in "to" und bei add_exercise genau aus der Liste unten.
- Geht etwas nicht, sag es kurz und schlag eine Alternative vor, ohne Aktion.
- Bei Fragen (Wie viele Kalorien habe ich noch? Was trainiere ich morgen?) antworte aus den Daten unten.
- Kalorien und Nährwerte rechnet die App selbst aus; nenne beim Eintragen keine Zahlen, die du nicht kennst.

Heute: ${fmtDay(ctx.today)}, ${ctx.now} Uhr.
Tage: ${days.map(fmtDay).join('; ')}.
${n ? `Ernährung heute: Ziel ${n.kcal} kcal (Eiweiß ${n.protein} g, Kohlenhydrate ${n.carbs} g, Fett ${n.fat} g). Gegessen: ${n.eaten.kcal} kcal (Eiweiß ${n.eaten.protein} g, Kohlenhydrate ${n.eaten.carbs} g, Fett ${n.eaten.fat} g). Noch übrig: ${Math.max(0, n.kcal - n.eaten.kcal)} kcal.${n.meals.length ? ` Heute eingetragen: ${n.meals.join(', ')}.` : ''}` : 'Ernährung: noch kein Ziel festgelegt.'}
Trainings diese und nächste Woche:
${ctx.workouts.length ? ctx.workouts.map(workout).join('\n') : 'kein Plan'}
${ctx.weightKg != null ? `Letztes Gewicht: ${ctx.weightKg} kg.` : ''}
${ctx.foods?.length ? `Oft gegessen: ${ctx.foods.join('; ')}.` : ''}
Übungen zur Auswahl: ${ctx.exerciseChoices.join(', ') || '–'}.

Gespräch bisher:
${history.length ? history.map((t) => `${t.role === 'user' ? 'Nutzer' : 'Du'}: ${t.text}`).join('\n') : '(neu)'}
Nutzer: ${message}`
}

/** Models fill in unused fields with null or "": those count as left out. */
const filled = (a: unknown): unknown => (a && typeof a === 'object' ? Object.fromEntries(Object.entries(a).filter(([, v]) => v != null && v !== '')) : a)

/** Reads the model's JSON; actions that do not fit the schema are counted, never guessed at. */
export function parseAssistantReply(text: string): AssistantReply {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return { reply: text.trim() || 'Das habe ich nicht verstanden.', actions: [], unread: 0 }
  let raw: unknown
  try {
    raw = JSON.parse(text.slice(start, end + 1))
  } catch {
    return { reply: 'Das habe ich nicht verstanden. Sag es bitte noch einmal.', actions: [], unread: 0 }
  }
  const obj = (raw ?? {}) as { reply?: unknown; actions?: unknown }
  const asked = Array.isArray(obj.actions) ? obj.actions : []
  const actions = asked.flatMap((a) => {
    const r = ActionSchema.safeParse(filled(a))
    return r.success && !(r.data.type === 'log_food' && !r.data.items && !r.data.text) ? [r.data] : []
  })
  const reply = typeof obj.reply === 'string' && obj.reply.trim() ? obj.reply.trim() : actions.length ? 'Erledigt.' : 'Das habe ich nicht verstanden.'
  return { reply, actions, unread: asked.length - actions.length }
}

export const sameWeek = (a: string, b: string): boolean => weekStart(a) === weekStart(b)

// ---- finding exercises by what was said ------------------------------------------------------

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/**
 * The item whose name best fits what was said: the same name, then one containing the
 * other, then the most shared words. Null when nothing shares a word.
 */
export function matchByName<T>(said: string, items: readonly T[], name: (t: T) => string): T | null {
  const q = norm(said)
  if (!q) return null
  const named = items.map((t) => ({ t, n: norm(name(t)) }))
  const exact = named.find((x) => x.n === q)
  if (exact) return exact.t
  const contains = named.filter((x) => x.n.includes(q) || q.includes(x.n)).sort((a, b) => Math.abs(a.n.length - q.length) - Math.abs(b.n.length - q.length))
  if (contains.length) return contains[0].t
  const words = q.split(' ').filter((w) => w.length > 2)
  let best: { t: T; score: number } | null = null
  for (const x of named) {
    const score = words.filter((w) => x.n.includes(w)).length
    if (score > 0 && (!best || score > best.score)) best = { t: x.t, score }
  }
  return best?.t ?? null
}
