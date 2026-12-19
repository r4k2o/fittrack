// What the voice assistant knows and does: the user's day and the next two weeks of
// workouts as context, and each action the model asks for, run here with its undo and
// the calendar changes it causes.

import { aiConfig, askText, type AiConfig } from '../adapters/vision'
import { db } from '../db'
import { assistantPrompt, eventId, parseAssistantReply, sameWeek, shortcutUrl, workoutEvent, type AssistantAction, type AssistantContext, type AssistantReply, type CalendarOp, type ChatTurn } from '../lib/assistant'
import { addDays, localDay, relativeDay, weekStart } from '../lib/dates'
import { fmtInt } from '../lib/format'
import { sumNutrients } from '../lib/macros'
import { weekdayOf, slotsFromPlan } from '../lib/weekplan'
import { readSpoken } from './cooking'
import { deleteEntries, logFood, MEAL_LABEL, mealForNow } from './diary'
import { deleteMetric, latestMetric, upsertMetric } from './metrics'
import { activePlan, planAnswers, planWeek, updatePlanDay, type PlanBundle } from './plans'
import { targetFor } from './profile'
import { getSetting, setSetting } from './settings'
import { planForWeek } from './weekplan'

const STATUS: Record<string, string> = { done: 'erledigt', today: 'heute', next: 'als Nächstes', missed: 'verpasst', upcoming: 'geplant' }

const pad = (n: number) => String(n).padStart(2, '0')

/** Workouts of one week: plan day, date, minutes. */
function weekDays(bundle: PlanBundle, monday: string) {
  const slots = slotsFromPlan(bundle.days, planAnswers(bundle.plan))
  return bundle.days
    .filter((d) => d.weekday != null)
    .map((d) => ({ day: d, date: addDays(monday, d.weekday as number), minutes: slots.find((s) => s.weekday === d.weekday)?.minutes ?? 60 }))
}

export async function assistantContext(today = localDay(), now = new Date()): Promise<AssistantContext> {
  const target = await targetFor(today)
  const entries = await db.diaryEntries.where('date').equals(today).toArray()
  const eaten = sumNutrients(entries.map((e) => e.macros))
  const times = await getSetting('workoutTimes')
  const workouts: AssistantContext['workouts'] = []
  const monday = weekStart(today)
  const current = await activePlan(today)
  if (current) {
    const sessions = await db.sessions.where('date').between(monday, addDays(monday, 6), true, true).toArray()
    const status = new Map(planWeek(current, sessions, today).map((w) => [w.day.id, w.status]))
    for (const w of weekDays(current, monday)) workouts.push({ date: w.date, name: w.day.name, minutes: w.minutes, status: STATUS[status.get(w.day.id) ?? 'upcoming'], time: times[w.date] ?? null })
  }
  const nextMonday = addDays(monday, 7)
  const next = await planForWeek(nextMonday, today)
  if (next) for (const w of weekDays(next, nextMonday)) workouts.push({ date: w.date, name: w.day.name, minutes: w.minutes, status: 'geplant', time: times[w.date] ?? null })
  const meals = [...new Set(entries.map((e) => MEAL_LABEL[e.meal]))]
  return {
    today,
    now: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    nutrition: target
      ? { kcal: target.kcal, protein: target.proteinG, carbs: target.carbsG, fat: target.fatG, eaten: { kcal: Math.round(eaten.kcal), protein: Math.round(eaten.protein), carbs: Math.round(eaten.carbs), fat: Math.round(eaten.fat) }, meals }
      : null,
    workouts: workouts.sort((a, b) => a.date.localeCompare(b.date)),
    weightKg: (await latestMetric('weight'))?.value ?? null,
  }
}

/** One turn: the context and conversation go to the model, its JSON comes back checked. */
export async function askAssistant(cfg: AiConfig, history: readonly ChatTurn[], message: string): Promise<AssistantReply> {
  const prompt = assistantPrompt(await assistantContext(), history.slice(-10), message)
  return parseAssistantReply(await askText(cfg, prompt, true))
}

export interface ActionResult {
  ok: boolean
  /** One line for the chat: what was done, or why not. */
  label: string
  /** Calendar changes this action needs. */
  ops: CalendarOp[]
  /** Reverses the action and returns the calendar changes that takes. */
  undo?: () => Promise<CalendarOp[]>
}

const fail = (label: string): ActionResult => ({ ok: false, label, ops: [] })

async function findWorkout(date: string, today: string) {
  const monday = weekStart(date)
  const bundle = await planForWeek(monday, today)
  if (!bundle) return null
  const w = weekDays(bundle, monday).find((x) => x.date === date)
  return w ? { bundle, ...w } : null
}

export async function runAction(a: AssistantAction, today = localDay()): Promise<ActionResult> {
  switch (a.type) {
    case 'log_food': {
      const cfg = await aiConfig()
      if (!cfg) return fail('Kein KI-Zugang eingerichtet.')
      const items = await readSpoken(cfg, a.text)
      const ready = items.filter((m) => m.food && m.seen.grams > 0)
      const missing = items.filter((m) => !m.food).map((m) => m.seen.name)
      if (!ready.length) return fail(missing.length ? `Nicht gefunden: ${missing.join(', ')}. Bitte über die Suche eintragen.` : 'Darin habe ich kein Essen erkannt.')
      const meal = a.meal ?? mealForNow()
      const date = a.date ?? today
      const ids: string[] = []
      let kcal = 0
      for (const m of ready) {
        const e = await logFood(m.food!, { grams: m.seen.grams }, meal, date, 'search')
        ids.push(e.id)
        kcal += e.macros.kcal
      }
      return {
        ok: true,
        label: `${MEAL_LABEL[meal]}${date !== today ? ` (${relativeDay(date, today)})` : ''}: ${ready.map((m) => `${m.food!.name} ${fmtInt(m.seen.grams)} g`).join(', ')} · ${fmtInt(kcal)} kcal${missing.length ? ` (nicht gefunden: ${missing.join(', ')})` : ''}`,
        ops: [],
        undo: async () => {
          await deleteEntries(ids)
          return []
        },
      }
    }
    case 'log_weight': {
      const date = a.date ?? today
      const before = await db.metrics.where('[type+date+source]').equals(['weight', date, 'manual']).first()
      const row = await upsertMetric('weight', date, Math.round(a.kg * 10) / 10, 'manual')
      return {
        ok: true,
        label: `Gewicht ${String(row.value).replace('.', ',')} kg${date !== today ? ` · ${relativeDay(date, today)}` : ''}`,
        ops: [],
        undo: async () => {
          if (before) await upsertMetric('weight', date, before.value, 'manual')
          else await deleteMetric(row.id)
          return []
        },
      }
    }
    case 'move_workout': {
      if (!sameWeek(a.from, a.to)) return fail('Verschieben geht nur innerhalb einer Woche.')
      if (a.to < today) return fail('Auf einen vergangenen Tag kann ich nicht verschieben.')
      const w = await findWorkout(a.from, today)
      if (!w) return fail('An dem Tag ist kein Training geplant.')
      if (await findWorkout(a.to, today)) return fail('An dem Tag ist schon ein Training.')
      const times = await getSetting('workoutTimes')
      const time = a.time ?? times[a.from] ?? null
      const { [a.from]: _old, ...rest } = times
      await updatePlanDay(w.day.id, { weekday: weekdayOf(a.to) })
      await setSetting('workoutTimes', time ? { ...rest, [a.to]: time } : rest)
      const ops: CalendarOp[] = [{ id: eventId(a.from), action: 'delete' }]
      if (time) ops.push(workoutEvent(a.to, time, w.minutes, w.day.name))
      return {
        ok: true,
        label: `${w.day.name}: ${relativeDay(a.from, today)} → ${relativeDay(a.to, today)}${time ? `, ${time} Uhr` : ''}`,
        ops,
        undo: async () => {
          await updatePlanDay(w.day.id, { weekday: weekdayOf(a.from) })
          await setSetting('workoutTimes', times)
          const back: CalendarOp[] = [{ id: eventId(a.to), action: 'delete' }]
          if (times[a.from]) back.push(workoutEvent(a.from, times[a.from], w.minutes, w.day.name))
          return back
        },
      }
    }
    case 'set_workout_time': {
      const w = await findWorkout(a.date, today)
      if (!w) return fail('An dem Tag ist kein Training geplant. Soll ich eins dorthin verschieben?')
      const times = await getSetting('workoutTimes')
      await setSetting('workoutTimes', { ...times, [a.date]: a.time })
      return {
        ok: true,
        label: `${w.day.name}: ${relativeDay(a.date, today)}, ${a.time} Uhr`,
        ops: [workoutEvent(a.date, a.time, w.minutes, w.day.name)],
        undo: async () => {
          await setSetting('workoutTimes', times)
          return [times[a.date] ? workoutEvent(a.date, times[a.date], w.minutes, w.day.name) : { id: eventId(a.date), action: 'delete' }]
        },
      }
    }
  }
}

/** Opens the user's Shortcut with the changes; false when it is not set up. */
export async function syncCalendar(ops: readonly CalendarOp[]): Promise<boolean> {
  const sc = await getSetting('calendarShortcut')
  if (!sc?.on || !ops.length) return false
  window.location.href = shortcutUrl(sc.name, ops)
  return true
}

/** A test event tomorrow at 18:00, to check the Shortcut end to end. */
export function testOps(today = localDay()): CalendarOp[] {
  return [{ ...workoutEvent(addDays(today, 1), '18:00', 15, 'Balance-Test'), id: 'balance-test' }]
}
