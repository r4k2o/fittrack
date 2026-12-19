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
  /** Planned workouts of this week and next, with their status and start time. */
  workouts: { date: string; name: string; minutes: number; status: string; time: string | null }[]
  weightKg: number | null
}

export interface ChatTurn {
  role: 'user' | 'assistant'
  text: string
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const MEALS = ['breakfast', 'lunch', 'dinner', 'snacks'] as const

const ActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('log_food'), text: z.string().min(1), meal: z.enum(MEALS).optional(), date: z.string().regex(DATE).optional() }),
  z.object({ type: z.literal('log_weight'), kg: z.number().min(25).max(350), date: z.string().regex(DATE).optional() }),
  z.object({ type: z.literal('move_workout'), from: z.string().regex(DATE), to: z.string().regex(DATE), time: z.string().regex(TIME).optional() }),
  z.object({ type: z.literal('set_workout_time'), date: z.string().regex(DATE), time: z.string().regex(TIME) }),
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
  return `Du bist der Sprachassistent der Fitness-App "Balance". Du sprichst Deutsch, in Du-Form, kurz und freundlich: höchstens zwei Sätze, denn deine Antwort wird vorgelesen.
Du kannst die App steuern, indem du Aktionen zurückgibst. Die App führt sie aus; erfinde keine Ergebnisse.

Aktionen:
- {"type":"log_food","text":"<was gegessen wurde, mit Mengen, wie gesagt>","meal":"breakfast|lunch|dinner|snacks","date":"YYYY-MM-DD"}  Essen eintragen. meal und date nur, wenn klar; sonst weglassen.
- {"type":"log_weight","kg":81.4,"date":"YYYY-MM-DD"}  Gewicht eintragen.
- {"type":"move_workout","from":"YYYY-MM-DD","to":"YYYY-MM-DD","time":"HH:MM"}  Ein geplantes Training auf einen anderen Tag derselben Woche legen; time nur, wenn genannt.
- {"type":"set_workout_time","date":"YYYY-MM-DD","time":"HH:MM"}  Uhrzeit für ein geplantes Training festlegen. Trainings mit Uhrzeit landen im Kalender.

Regeln:
- Antworte nur mit JSON: {"reply":"<was du sagst>","actions":[...]}. Ohne Aktion: "actions":[].
- Rechne Wörter wie "morgen", "Donnerstag" oder "heute Abend" mit den Daten unten in echte Daten und Uhrzeiten um ("abends" ohne Zeit: 18:00).
- Verschieben geht nur auf einen Tag ohne Training in derselben Woche (Montag bis Sonntag). Geht etwas nicht, sag es und schlag eine Alternative vor, ohne Aktion.
- Bei Fragen (Wie viele Kalorien habe ich noch? Was trainiere ich morgen?) antworte aus den Daten unten.
- Kalorien und Nährwerte rechnet die App selbst aus; nenne beim Eintragen keine Zahlen, die du nicht kennst.

Heute: ${fmtDay(ctx.today)}, ${ctx.now} Uhr.
Kalender: ${days.map(fmtDay).join('; ')}.
${n ? `Ernährung heute: Ziel ${n.kcal} kcal (Eiweiß ${n.protein} g, Kohlenhydrate ${n.carbs} g, Fett ${n.fat} g). Gegessen: ${n.eaten.kcal} kcal (Eiweiß ${n.eaten.protein} g, Kohlenhydrate ${n.eaten.carbs} g, Fett ${n.eaten.fat} g). Noch übrig: ${Math.max(0, n.kcal - n.eaten.kcal)} kcal.${n.meals.length ? ` Heute eingetragen: ${n.meals.join(', ')}.` : ''}` : 'Ernährung: noch kein Ziel festgelegt.'}
Trainings: ${ctx.workouts.length ? ctx.workouts.map((w) => `${fmtDay(w.date)}: ${w.name}, ${w.minutes} Min, ${w.status}${w.time ? `, ${w.time} Uhr` : ''}`).join('; ') : 'kein Plan'}.
${ctx.weightKg != null ? `Letztes Gewicht: ${ctx.weightKg} kg.` : ''}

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

/** The event for a workout on a date: from its start time for its planned minutes. */
export function workoutEvent(date: string, time: string, minutes: number, name: string): CalendarOp {
  const [h, m] = time.split(':').map(Number)
  const endMin = h * 60 + m + minutes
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
