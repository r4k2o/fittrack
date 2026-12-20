// What the voice assistant knows and does: the user's day and the next two weeks of
// workouts as context, and each action the model asks for, run here with its undo and
// the calendar changes it causes.
//
// Plan changes are changes to the plan, so they hold from then on, every week, just like
// an edit in the plan editor. Calendar changes are worked out afresh from the state after
// each action or undo: for every date it touched, the event is written when that date has
// a workout and a time, and removed otherwise.

import { aiConfig, askText, type AiConfig } from '../adapters/vision'
import { db, type Exercise, type PlanExercise } from '../db'
import { assistantPrompt, eventId, matchByName, parseAssistantReply, sameWeek, shortcutUrl, workoutEvent, type AssistantAction, type AssistantContext, type AssistantReply, type CalendarOp, type ChatTurn } from '../lib/assistant'
import { addDays, localDay, relativeDay, weekStart } from '../lib/dates'
import { count, fmtInt } from '../lib/format'
import { sumNutrients } from '../lib/macros'
import { alternativesFor, exercisePool, generatePlan, REGION_LABEL, REGIONS, type PlanAnswers, type Region } from '../lib/planner'
import { cleanSlots, MAX_WEEK_DAYS, slotsFromPlan, weekdayOf, type WeekSlot } from '../lib/weekplan'
import { readSpoken } from './cooking'
import { deleteEntries, logFood, MEAL_LABEL, mealForNow } from './diary'
import { deleteMetric, latestMetric, upsertMetric } from './metrics'
import {
  activePlan,
  addGeneratedDay,
  addPlanExercise,
  defaultAnswers,
  libraryExercises,
  planAnswers,
  planWeek,
  removePlanDay,
  removePlanExercise,
  restorePlanDay,
  restorePlanExercises,
  updatePlanDay,
  updatePlanExercise,
  type PlanBundle,
} from './plans'
import { targetFor } from './profile'
import { getSetting, setSetting } from './settings'
import { adoptWeekPlan, buildWeekPlan, planForWeek, undoWeekPlan } from './weekplan'

const STATUS: Record<string, string> = { done: 'erledigt', today: 'heute', next: 'als Nächstes', missed: 'verpasst', upcoming: 'geplant' }
const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

const pad = (n: number) => String(n).padStart(2, '0')

/** Workouts of one week: plan day, date, minutes. */
function weekDays(bundle: PlanBundle, monday: string) {
  const slots = slotsFromPlan(bundle.days, planAnswers(bundle.plan))
  return bundle.days
    .filter((d) => d.weekday != null)
    .map((d) => ({ day: d, date: addDays(monday, d.weekday as number), minutes: slots.find((s) => s.weekday === d.weekday)?.minutes ?? 60 }))
}

async function exerciseNames(ids: readonly string[]): Promise<Map<string, string>> {
  const rows = await db.exercises.bulkGet([...new Set(ids)])
  return new Map(rows.filter((r): r is Exercise => !!r).map((r) => [r.id, r.name]))
}

export async function assistantContext(today = localDay(), now = new Date()): Promise<AssistantContext> {
  const target = await targetFor(today)
  const entries = await db.diaryEntries.where('date').equals(today).toArray()
  const eaten = sumNutrients(entries.map((e) => e.macros))
  const times = await getSetting('workoutTimes')
  const monday = weekStart(today)
  const current = await activePlan(today)
  const rows: { date: string; name: string; minutes: number; status: string; time: string | null; exerciseIds: string[] }[] = []
  if (current) {
    const sessions = await db.sessions.where('date').between(monday, addDays(monday, 6), true, true).toArray()
    const status = new Map(planWeek(current, sessions, today).map((w) => [w.day.id, w.status]))
    for (const w of weekDays(current, monday))
      rows.push({ date: w.date, name: w.day.name, minutes: w.minutes, status: STATUS[status.get(w.day.id) ?? 'upcoming'], time: times[w.date] ?? null, exerciseIds: w.day.exercises.map((e) => e.exerciseId) })
  }
  const nextMonday = addDays(monday, 7)
  const next = await planForWeek(nextMonday, today)
  if (next) for (const w of weekDays(next, nextMonday)) rows.push({ date: w.date, name: w.day.name, minutes: w.minutes, status: 'geplant', time: times[w.date] ?? null, exerciseIds: w.day.exercises.map((e) => e.exerciseId) })
  const names = await exerciseNames(rows.flatMap((r) => r.exerciseIds))
  const answers = (current && planAnswers(current.plan)) || (await defaultAnswers())
  const library = await libraryExercises()
  const meals = [...new Set(entries.map((e) => MEAL_LABEL[e.meal]))]
  return {
    today,
    now: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    nutrition: target
      ? { kcal: target.kcal, protein: target.proteinG, carbs: target.carbsG, fat: target.fatG, eaten: { kcal: Math.round(eaten.kcal), protein: Math.round(eaten.protein), carbs: Math.round(eaten.carbs), fat: Math.round(eaten.fat) }, meals }
      : null,
    workouts: rows
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(({ exerciseIds, ...r }) => ({ ...r, ...(r.date >= today ? { exercises: exerciseIds.map((id) => names.get(id) ?? id) } : {}) })),
    weightKg: (await latestMetric('weight'))?.value ?? null,
    calendarOn: !!(await getSetting('calendarShortcut'))?.on,
    exerciseChoices: exercisePool(answers, library)
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b, 'de')),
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

/** What the calendar should hold for these dates now: the workout at its time, or nothing. */
export async function calendarOps(dates: readonly string[], today = localDay()): Promise<CalendarOp[]> {
  const times = await getSetting('workoutTimes')
  const buffer = await getSetting('calendarBufferMin')
  const ops: CalendarOp[] = []
  for (const date of [...new Set(dates)].sort()) {
    const w = await findWorkout(date, today)
    const time = times[date]
    ops.push(w && time ? workoutEvent(date, time, w.minutes, w.day.name, buffer) : { id: eventId(date), action: 'delete' })
  }
  return ops
}

type Step = () => Promise<unknown>

/** Rewrites the plan's days and minutes in its answers, so each day keeps its own time. */
async function saveSlots(bundle: PlanBundle, change: (slots: WeekSlot[]) => WeekSlot[]): Promise<Step> {
  const answers = planAnswers(bundle.plan)
  if (!answers) return async () => {}
  const before = bundle.plan.answers
  const slots = cleanSlots(change(slotsFromPlan(bundle.days, answers)))
  const next: PlanAnswers = { ...answers, daysPerWeek: slots.length, weekdays: slots.map((s) => s.weekday), dayMinutes: slots.map((s) => s.minutes) }
  await db.plans.update(bundle.plan.id, { answers: next })
  return () => db.plans.update(bundle.plan.id, { answers: before })
}

/** Changes workout times; returns the step that puts them back. */
async function editTimes(edit: (t: Record<string, string>) => Record<string, string>): Promise<Step> {
  const before = await getSetting('workoutTimes')
  await setSetting('workoutTimes', edit({ ...before }))
  return () => setSetting('workoutTimes', before)
}

const without = (t: Record<string, string>, ...dates: string[]) => {
  for (const d of dates) delete t[d]
  return t
}

const dayText = (date: string, today: string) => relativeDay(date, today)

/** Runs undo steps in reverse order and returns the calendar for the dates. */
const undoAll =
  (steps: Step[], dates: string[], today: string): (() => Promise<CalendarOp[]>) =>
  async () => {
    for (const s of [...steps].reverse()) await s()
    return dates.length ? calendarOps(dates, today) : []
  }

async function findPlanExercise(day: { exercises: PlanExercise[] }, said: string) {
  const names = await exerciseNames(day.exercises.map((e) => e.exerciseId))
  return matchByName(said, day.exercises, (e) => names.get(e.exerciseId) ?? e.exerciseId)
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
        label: `${MEAL_LABEL[meal]}${date !== today ? ` (${dayText(date, today)})` : ''}: ${ready.map((m) => `${m.food!.name} ${fmtInt(m.seen.grams)} g`).join(', ')} · ${fmtInt(kcal)} kcal${missing.length ? ` (nicht gefunden: ${missing.join(', ')})` : ''}`,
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
        label: `Gewicht ${String(row.value).replace('.', ',')} kg${date !== today ? ` · ${dayText(date, today)}` : ''}`,
        ops: [],
        undo: async () => {
          if (before) await upsertMetric('weight', date, before.value, 'manual')
          else await deleteMetric(row.id)
          return []
        },
      }
    }
    case 'set_workout_time': {
      const w = await findWorkout(a.date, today)
      if (!w) return fail(`${dayText(a.date, today)} ist kein Training geplant.`)
      const back = await editTimes((t) => ({ ...t, [a.date]: a.time }))
      return {
        ok: true,
        label: `${w.day.name}: ${dayText(a.date, today)}, ${a.time} Uhr`,
        ops: await calendarOps([a.date], today),
        undo: undoAll([back], [a.date], today),
      }
    }
    case 'move_workout': {
      if (a.from === a.to) return fail('Das Training liegt schon auf diesem Tag.')
      if (!sameWeek(a.from, a.to)) return fail('Verschieben geht nur innerhalb einer Woche. Für einen Umbau sag mir die neuen Trainingstage.')
      if (a.to < today) return fail('Auf einen vergangenen Tag kann ich nicht verschieben.')
      const w = await findWorkout(a.from, today)
      if (!w) return fail(`${dayText(a.from, today)} ist kein Training geplant.`)
      const other = await findWorkout(a.to, today)
      const from = weekdayOf(a.from)
      const to = weekdayOf(a.to)
      const steps: Step[] = []
      steps.push(await saveSlots(w.bundle, (slots) => slots.map((s) => ({ ...s, weekday: s.weekday === from ? to : s.weekday === to ? from : s.weekday }))))
      await updatePlanDay(w.day.id, { weekday: to })
      steps.push(() => updatePlanDay(w.day.id, { weekday: from }))
      if (other) {
        await updatePlanDay(other.day.id, { weekday: from })
        steps.push(() => updatePlanDay(other.day.id, { weekday: to }))
      }
      steps.push(
        await editTimes((t) => {
          const mine = a.time ?? t[a.from]
          const theirs = t[a.to]
          without(t, a.from, a.to)
          if (mine) t[a.to] = mine
          if (other && theirs) t[a.from] = theirs
          return t
        }),
      )
      const time = (await getSetting('workoutTimes'))[a.to]
      return {
        ok: true,
        label: other
          ? `Getauscht: ${w.day.name} jetzt ${WD[to]}, ${other.day.name} jetzt ${WD[from]}`
          : `${w.day.name}: ${dayText(a.from, today)} → ${dayText(a.to, today)}${time ? `, ${time} Uhr` : ''} · ab jetzt jeden ${WD[to]}`,
        ops: await calendarOps([a.from, a.to], today),
        undo: undoAll(steps, [a.from, a.to], today),
      }
    }
    case 'add_workout': {
      if (a.date < today) return fail('An einem vergangenen Tag kann ich kein Training anlegen.')
      if (await findWorkout(a.date, today)) return fail(`${dayText(a.date, today)} ist schon ein Training. Soll ich es tauschen oder umbauen?`)
      const bundle = await planForWeek(weekStart(a.date), today)
      if (!bundle) return fail('Du hast noch keinen Trainingsplan. Leg zuerst einen unter Training an.')
      if (bundle.days.filter((d) => d.weekday != null).length >= MAX_WEEK_DAYS) return fail(`Mehr als ${MAX_WEEK_DAYS} Trainingstage pro Woche gehen nicht.`)
      const answers = planAnswers(bundle.plan) ?? (await defaultAnswers())
      const focus = (a.focus ?? []) as Region[]
      const wd = weekdayOf(a.date)
      const minutes = a.minutes ?? answers.minutes
      const gen = generatePlan(
        { ...answers, daysPerWeek: 1, priority: [], exclude: focus.length ? REGIONS.filter((r) => !focus.includes(r)) : (answers.exclude ?? []), weekdays: [wd], dayMinutes: [minutes] },
        await libraryExercises(),
        { prefer: bundle.days.flatMap((d) => d.exercises.map((e) => e.exerciseId)) },
      )
      const planned = gen.days[0]
      if (!planned?.exercises.length) return fail('Dafür habe ich mit deiner Ausrüstung keine passenden Übungen gefunden.')
      const name = focus.length ? focus.map((r) => REGION_LABEL[r]).join(' & ') : 'Ganzkörper'
      const steps: Step[] = []
      steps.push(await saveSlots(bundle, (slots) => [...slots, { weekday: wd, minutes }]))
      const day = await addGeneratedDay(bundle.plan.id, { ...planned, weekday: wd }, name)
      steps.push(() => removePlanDay(day.id))
      if (a.time) steps.push(await editTimes((t) => ({ ...t, [a.date]: a.time! })))
      const dates = a.time ? [a.date] : []
      return {
        ok: true,
        label: `Neues Training: ${name} · ${dayText(a.date, today)}${a.time ? `, ${a.time} Uhr` : ''} · ${count(planned.exercises.length, 'Übung', 'Übungen')}, ${minutes} Min · ab jetzt jeden ${WD[wd]}`,
        ops: dates.length ? await calendarOps(dates, today) : [],
        undo: undoAll(steps, dates, today),
      }
    }
    case 'remove_workout': {
      if (a.date < today) return fail('Ein vergangenes Training kann ich nicht streichen.')
      const w = await findWorkout(a.date, today)
      if (!w) return fail(`${dayText(a.date, today)} ist kein Training geplant.`)
      if (w.bundle.days.filter((d) => d.weekday != null).length <= 1) return fail('Das ist dein einziges Training. Ein Tag bleibt im Plan.')
      const wd = weekdayOf(a.date)
      const steps: Step[] = []
      steps.push(await saveSlots(w.bundle, (slots) => slots.filter((s) => s.weekday !== wd)))
      const saved = await removePlanDay(w.day.id)
      if (saved) steps.push(() => restorePlanDay(saved))
      const dates = (await getSetting('workoutTimes'))[a.date] ? [a.date] : []
      steps.push(await editTimes((t) => without(t, a.date)))
      return {
        ok: true,
        label: `${w.day.name} gestrichen · ${dayText(a.date, today)} und ab jetzt jeden ${WD[wd]} frei`,
        ops: dates.length ? await calendarOps(dates, today) : [],
        undo: undoAll(steps, dates, today),
      }
    }
    case 'plan_week': {
      const dates = [...new Set(a.days.map((d) => d.date))].sort()
      const week = weekStart(dates[0])
      if (dates.some((d) => weekStart(d) !== week)) return fail('Alle Trainingstage müssen in derselben Woche liegen.')
      if (week < weekStart(today)) return fail('Eine vergangene Woche kann ich nicht mehr planen.')
      if (week === weekStart(today)) {
        if (dates.some((d) => d < today)) return fail('Tage in der Vergangenheit gehen nicht. Ich kann den Plan ab nächster Woche umbauen.')
        const done = await db.sessions
          .where('date')
          .between(week, addDays(week, 6), true, true)
          .filter((s) => !!s.endedAt && !!s.planDayId)
          .count()
        if (done) return fail('Diese Woche hast du schon trainiert. Ich kann den Plan ab nächster Woche umbauen.')
      }
      const old = await planForWeek(week, today)
      const oldSlots = old ? slotsFromPlan(old.days, planAnswers(old.plan)) : []
      const fallback = (old && planAnswers(old.plan)?.minutes) ?? 60
      const slots = a.days.map((d) => {
        const wd = weekdayOf(d.date)
        return { weekday: wd, minutes: d.minutes ?? oldSlots.find((s) => s.weekday === wd)?.minutes ?? fallback }
      })
      const gen = await buildWeekPlan(slots, today)
      const u = await adoptWeekPlan(gen, week, today)
      const weekDates = Array.from({ length: 7 }, (_, i) => addDays(week, i))
      const keep = new Set(gen.days.map((d) => addDays(week, d.weekday)))
      const before = await getSetting('workoutTimes')
      const timed = weekDates.filter((d) => before[d])
      const back = await editTimes((t) => without(t, ...weekDates.filter((d) => !keep.has(d))))
      return {
        ok: true,
        label: `Plan ${week === weekStart(today) ? 'ab dieser Woche' : `ab ${dayText(week, today)}`}: ${gen.days.map((d) => `${WD[d.weekday]} ${d.name}`).join(', ')}`,
        ops: timed.length ? await calendarOps(timed, today) : [],
        undo: undoAll([() => undoWeekPlan(u), back], timed, today),
      }
    }
    case 'swap_exercise': {
      const w = await findWorkout(a.date, today)
      if (!w) return fail(`${dayText(a.date, today)} ist kein Training geplant.`)
      const row = await findPlanExercise(w.day, a.exercise)
      if (!row) return fail(`„${a.exercise}“ ist nicht in ${w.day.name}.`)
      const library = await db.exercises.toArray()
      const current = library.find((e) => e.id === row.exerciseId)
      const answers = planAnswers(w.bundle.plan) ?? undefined
      const inDay = new Set(w.day.exercises.map((e) => e.exerciseId))
      const next = a.to ? matchByName(a.to, library, (e) => e.name) : current ? (alternativesFor(current, library, answers).find((e) => !inDay.has(e.id)) ?? null) : null
      if (!next) return fail(a.to ? `„${a.to}“ kenne ich nicht.` : `Für ${current?.name ?? a.exercise} habe ich keine passende Alternative.`)
      if (inDay.has(next.id)) return fail(`${next.name} ist schon in ${w.day.name}.`)
      await updatePlanExercise(row.id, { exerciseId: next.id })
      return {
        ok: true,
        label: `${w.day.name}: ${current?.name ?? a.exercise} → ${next.name}`,
        ops: [],
        undo: async () => {
          await updatePlanExercise(row.id, { exerciseId: row.exerciseId })
          return []
        },
      }
    }
    case 'add_exercise': {
      const w = await findWorkout(a.date, today)
      if (!w) return fail(`${dayText(a.date, today)} ist kein Training geplant.`)
      const ex = matchByName(a.exercise, await db.exercises.toArray(), (e) => e.name)
      if (!ex) return fail(`„${a.exercise}“ kenne ich nicht.`)
      if (w.day.exercises.some((e) => e.exerciseId === ex.id)) return fail(`${ex.name} ist schon in ${w.day.name}.`)
      const row = await addPlanExercise(w.day.id, ex)
      if (a.sets) await updatePlanExercise(row.id, { sets: a.sets })
      return {
        ok: true,
        label: `${w.day.name}: + ${ex.name}, ${a.sets ?? row.sets} Sätze`,
        ops: [],
        undo: async () => {
          await removePlanExercise(row.id)
          return []
        },
      }
    }
    case 'remove_exercise': {
      const w = await findWorkout(a.date, today)
      if (!w) return fail(`${dayText(a.date, today)} ist kein Training geplant.`)
      const row = await findPlanExercise(w.day, a.exercise)
      if (!row) return fail(`„${a.exercise}“ ist nicht in ${w.day.name}.`)
      if (w.day.exercises.length <= 1) return fail('Das ist die letzte Übung in diesem Training.')
      const name = (await exerciseNames([row.exerciseId])).get(row.exerciseId) ?? a.exercise
      const saved = await removePlanExercise(row.id)
      return {
        ok: true,
        label: `${w.day.name}: − ${name}`,
        ops: [],
        undo: async () => {
          await restorePlanExercises(saved)
          return []
        },
      }
    }
    case 'sync_calendar': {
      if (!(await getSetting('calendarShortcut'))?.on) return fail('Der Kalender-Abgleich ist aus. Schalte ihn unter Mehr → Kalender ein.')
      const ops = await upcomingCalendar(today)
      if (!ops.length) return fail('Es gibt keine kommenden Trainings mit Uhrzeit.')
      return { ok: true, label: `${count(ops.length, 'Training', 'Trainings')} an den Kalender geschickt`, ops }
    }
  }
}

/** Every workout from today to the end of next week that has a time, as calendar events. */
export async function upcomingCalendar(today = localDay()): Promise<CalendarOp[]> {
  const times = await getSetting('workoutTimes')
  const end = addDays(weekStart(today), 13)
  const dates = Object.keys(times).filter((d) => d >= today && d <= end)
  return (await calendarOps(dates, today)).filter((o) => o.action === 'upsert')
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

/**
 * After a plan day is removed elsewhere (the plan editor): its coming times are dropped
 * and their events deleted. `restore` puts both back for the editor's undo.
 */
export async function forgetDayTimes(weekday: number, today = localDay()): Promise<{ ops: CalendarOp[]; restore: () => Promise<CalendarOp[]> }> {
  const monday = weekStart(today)
  const before = await getSetting('workoutTimes')
  const dates = [addDays(monday, weekday), addDays(monday, weekday + 7)].filter((d) => d >= today && before[d])
  if (!dates.length) return { ops: [], restore: async () => [] }
  await setSetting('workoutTimes', without({ ...before }, ...dates))
  return {
    ops: await calendarOps(dates, today),
    restore: async () => {
      const now = await getSetting('workoutTimes')
      await setSetting('workoutTimes', { ...now, ...Object.fromEntries(dates.map((d) => [d, before[d]])) })
      return calendarOps(dates, today)
    },
  }
}
