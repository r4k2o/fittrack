// The voice assistant, as plain functions: the prompt that gives the model the user's
// day and week, the reply it must send back (a spoken answer plus actions), and the
// Shortcuts link that writes workouts into the iPhone calendar. The model never touches
// data itself: the app runs each action, and every action can be undone.

import { z } from 'zod'
import { addDays, parseDay, weekStart } from './dates'

export const WEEKDAY_NAMES = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']

export interface AssistantContext {
  today: string
  /** Local time now, "14:05". */
  now: string
  nutrition: { kcal: number; protein: number; carbs: number; fat: number; eaten: { kcal: number; protein: number; carbs: number; fat: number }; meals: string[] } | null
  /** Planned workouts of this week and next, with their status, start time and, from today on, their exercises. */
  workouts: { date: string; name: string; minutes: number; status: string; time: string | null; exercises?: string[] }[]
  weightKg: number | null
  /** Whether workout times go to the iPhone calendar. */
  calendarOn: boolean
  /** Exercises that suit the plan's equipment, for adding and swapping. */
  exerciseChoices: string[]
}

export interface ChatTurn {
  role: 'user' | 'assistant'
  text: string
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const MEALS = ['breakfast', 'lunch', 'dinner', 'snacks'] as const
export const FOCUS = ['legs', 'chest', 'back', 'shoulders', 'arms', 'abs'] as const

const date = z.string().regex(DATE)
const time = z.string().regex(TIME)
const minutes = z.number().int().min(15).max(180)

const ActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('log_food'), text: z.string().min(1), meal: z.enum(MEALS).optional(), date: date.optional() }),
  z.object({ type: z.literal('log_weight'), kg: z.number().min(25).max(350), date: date.optional() }),
  z.object({ type: z.literal('move_workout'), from: date, to: date, time: time.optional() }),
  z.object({ type: z.literal('set_workout_time'), date, time }),
  z.object({ type: z.literal('add_workout'), date, focus: z.array(z.enum(FOCUS)).max(6).optional(), minutes: minutes.optional(), time: time.optional() }),
  z.object({ type: z.literal('remove_workout'), date }),
  z.object({ type: z.literal('plan_week'), days: z.array(z.object({ date, minutes: minutes.optional() })).min(1).max(6) }),
  z.object({ type: z.literal('swap_exercise'), date, exercise: z.string().min(2), to: z.string().min(2).optional() }),
  z.object({ type: z.literal('add_exercise'), date, exercise: z.string().min(2), sets: z.number().int().min(1).max(8).optional() }),
  z.object({ type: z.literal('remove_exercise'), date, exercise: z.string().min(2) }),
  z.object({ type: z.literal('sync_calendar') }),
])

export type AssistantAction = z.infer<typeof ActionSchema>

export interface AssistantReply {
  reply: string
  actions: AssistantAction[]
}

const fmtDay = (d: string) => `${WEEKDAY_NAMES[(parseDay(d).getDay() + 6) % 7]}, ${d}`

/** What the model is told: who it is, what it may do, the user's day and week, and the conversation. */
export function assistantPrompt(ctx: AssistantContext, history: readonly ChatTurn[], message: string): string {
  const n = ctx.nutrition
  const days = Array.from({ length: 14 }, (_, i) => addDays(weekStart(ctx.today), i))
  const workout = (w: AssistantContext['workouts'][number]) =>
    `- ${fmtDay(w.date)}: ${w.name}, ${w.minutes} Min, ${w.status}${w.time ? `, ${w.time} Uhr` : ', ohne Uhrzeit'}${w.exercises?.length ? `. Übungen: ${w.exercises.join(', ')}` : ''}`
  return `Du bist der Sprachassistent der Fitness-App "Balance". Du sprichst Deutsch, in Du-Form, kurz und freundlich: höchstens zwei Sätze, denn deine Antwort wird vorgelesen.
Du steuerst die App, indem du Aktionen zurückgibst. Die App führt sie der Reihe nach aus und zeigt jede mit "Rückgängig"; erfinde keine Ergebnisse.

Aktionen:
- {"type":"log_food","text":"<was gegessen wurde, mit Mengen, wie gesagt>","meal":"breakfast|lunch|dinner|snacks","date":"YYYY-MM-DD"}  Essen eintragen. meal und date nur, wenn klar.
- {"type":"log_weight","kg":81.4,"date":"YYYY-MM-DD"}  Gewicht eintragen.
- {"type":"set_workout_time","date":"YYYY-MM-DD","time":"HH:MM"}  Uhrzeit für ein geplantes Training. Trainings mit Uhrzeit kommen in den Kalender.
- {"type":"move_workout","from":"YYYY-MM-DD","to":"YYYY-MM-DD","time":"HH:MM"}  Ein Training auf einen anderen Tag derselben Woche legen, ab dann jede Woche an diesem Wochentag. Ist dort schon ein Training, werden die beiden getauscht. time nur, wenn genannt.
- {"type":"add_workout","date":"YYYY-MM-DD","focus":["legs","chest","back","shoulders","arms","abs"],"minutes":45,"time":"HH:MM"}  Ein neues, komplettes Training an einem freien Tag; die App wählt die Übungen. focus = Schwerpunkt (weglassen = Ganzkörper). Es kommt in den Plan, also ab dann jede Woche.
- {"type":"remove_workout","date":"YYYY-MM-DD"}  Das Training an dem Tag aus dem Plan nehmen.
- {"type":"plan_week","days":[{"date":"YYYY-MM-DD","minutes":60}]}  Den Plan neu aufbauen mit genau diesen Trainingstagen (alle in einer Woche, höchstens 6); die App verteilt die Muskelgruppen neu (Split). Für größere Umbauten: andere Tage, mehr oder weniger Tage, andere Dauer. Gilt ab der Woche dieser Daten.
- {"type":"swap_exercise","date":"YYYY-MM-DD","exercise":"<Übung im Training>","to":"<Übung aus der Liste>"}  Eine Übung tauschen. Ohne "to" wählt die App eine passende Alternative.
- {"type":"add_exercise","date":"YYYY-MM-DD","exercise":"<Übung aus der Liste>","sets":3}  Eine Übung zum Training hinzufügen.
- {"type":"remove_exercise","date":"YYYY-MM-DD","exercise":"<Übung im Training>"}  Eine Übung aus dem Training streichen.
- {"type":"sync_calendar"}  Alle kommenden Trainings mit Uhrzeit (neu) in den Kalender schreiben.

Regeln:
- Antworte nur mit JSON: {"reply":"<was du sagst>","actions":[...]}. Ohne Aktion: "actions":[]. Mehrere Aktionen sind erlaubt.
- Rechne Wörter wie "morgen", "Donnerstag" oder "heute Abend" mit den Daten unten in echte Daten und Uhrzeiten um ("abends" ohne Zeit: 18:00).
- Formuliere "reply" als das, was du jetzt tust ("Ich lege …"), nicht als etwas, das schon feststeht.
- Du siehst den Kalender nicht. Behaupte nie, etwas stehe schon darin. Nennt der Nutzer eine Uhrzeit, gib immer set_workout_time zurück, auch wenn sie schon gespeichert ist. Sagt er, im Kalender fehle etwas, nutze sync_calendar.
- Ein Training an einem neuen Tag (zusätzlich): add_workout. Ein Training auf einen anderen Tag: move_workout. Den ganzen Plan umbauen (andere Tage oder Anzahl): plan_week mit allen Tagen der Woche.
- Übungsnamen in "to" und bei add_exercise genau aus der Liste unten.
- Geht etwas nicht, sag es kurz und schlag eine Alternative vor, ohne Aktion.
- Bei Fragen (Wie viele Kalorien habe ich noch? Was trainiere ich morgen?) antworte aus den Daten unten.
- Kalorien und Nährwerte rechnet die App selbst aus; nenne beim Eintragen keine Zahlen, die du nicht kennst.

Heute: ${fmtDay(ctx.today)}, ${ctx.now} Uhr.
Kalender: ${days.map(fmtDay).join('; ')}.
${n ? `Ernährung heute: Ziel ${n.kcal} kcal (Eiweiß ${n.protein} g, Kohlenhydrate ${n.carbs} g, Fett ${n.fat} g). Gegessen: ${n.eaten.kcal} kcal (Eiweiß ${n.eaten.protein} g, Kohlenhydrate ${n.eaten.carbs} g, Fett ${n.eaten.fat} g). Noch übrig: ${Math.max(0, n.kcal - n.eaten.kcal)} kcal.${n.meals.length ? ` Heute eingetragen: ${n.meals.join(', ')}.` : ''}` : 'Ernährung: noch kein Ziel festgelegt.'}
Trainings diese und nächste Woche:
${ctx.workouts.length ? ctx.workouts.map(workout).join('\n') : 'kein Plan'}
Kalender-Abgleich: ${ctx.calendarOn ? 'an' : 'aus (Uhrzeiten werden nur in der App gespeichert)'}.
${ctx.weightKg != null ? `Letztes Gewicht: ${ctx.weightKg} kg.` : ''}
Übungen zur Auswahl: ${ctx.exerciseChoices.join(', ') || '–'}.

Gespräch bisher:
${history.length ? history.map((t) => `${t.role === 'user' ? 'Nutzer' : 'Du'}: ${t.text}`).join('\n') : '(neu)'}
Nutzer: ${message}`
}

/** Reads the model's JSON; actions that do not fit the schema are dropped, never guessed at. */
export function parseAssistantReply(text: string): AssistantReply {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return { reply: text.trim() || 'Das habe ich nicht verstanden.', actions: [] }
  let raw: unknown
  try {
    raw = JSON.parse(text.slice(start, end + 1))
  } catch {
    return { reply: 'Das habe ich nicht verstanden. Sag es bitte noch einmal.', actions: [] }
  }
  const obj = (raw ?? {}) as { reply?: unknown; actions?: unknown }
  const actions = (Array.isArray(obj.actions) ? obj.actions : []).flatMap((a) => {
    const r = ActionSchema.safeParse(a)
    return r.success ? [r.data] : []
  })
  const reply = typeof obj.reply === 'string' && obj.reply.trim() ? obj.reply.trim() : actions.length ? 'Erledigt.' : 'Das habe ich nicht verstanden.'
  return { reply, actions }
}

export const sameWeek = (a: string, b: string): boolean => weekStart(a) === weekStart(b)

// ---- calendar via Shortcuts -------------------------------------------------------------

export interface CalendarOp {
  /** Stable per date, written into the event's notes so the Shortcut can find it again. */
  id: string
  action: 'upsert' | 'delete'
  title?: string
  /** Local time, "2026-12-21 18:00". */
  start?: string
  end?: string
}

export const eventId = (date: string): string => `balance-${date}`

/**
 * The event for a workout on a date: from its start time for its planned minutes, plus a
 * buffer for the way there, back and the shower, so the calendar shows when you are free again.
 */
export function workoutEvent(date: string, time: string, minutes: number, name: string, bufferMin = 0): CalendarOp {
  const [h, m] = time.split(':').map(Number)
  const endMin = h * 60 + m + minutes + bufferMin
  const endDate = endMin >= 24 * 60 ? addDays(date, 1) : date
  const e = endMin % (24 * 60)
  const pad = (x: number) => String(x).padStart(2, '0')
  return { id: eventId(date), action: 'upsert', title: `Training: ${name}`, start: `${date} ${time}`, end: `${endDate} ${pad(Math.floor(e / 60))}:${pad(e % 60)}` }
}

/** The link that runs the user's Shortcut with the changes as JSON text. */
export function shortcutUrl(name: string, ops: readonly CalendarOp[]): string {
  return `shortcuts://run-shortcut?name=${encodeURIComponent(name)}&input=text&text=${encodeURIComponent(JSON.stringify({ events: ops }))}`
}

export const DEFAULT_SHORTCUT_NAME = 'Balance Kalender'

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
