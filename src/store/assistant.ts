// What the voice assistant knows and does: the user's day and the next two weeks of
// workouts as context, and each action the model asks for, run here with its undo.
//
// A workout is moved or dropped for that week alone, unless the user wants it for good;
// changes to exercises and new workouts are changes to the plan, like in the plan editor.

import { AiError, aiConfig, askText, type AiConfig } from '../adapters/vision'
import { db, type Exercise, type PlanExercise } from '../db'
import { assistantPrompt, matchByName, parseAssistantReply, sameWeek, type AssistantAction, type AssistantContext, type AssistantReply, type ChatTurn } from '../lib/assistant'
import { addDays, localDay, relativeDay, weekStart } from '../lib/dates'
import { count, fmtInt } from '../lib/format'
import { sumNutrients } from '../lib/macros'
import { alternativesFor, exercisePool, generatePlan, REGION_LABEL, REGIONS, type PlanAnswers, type Region } from '../lib/planner'
import { dayMinutes, type WeekChange } from '../lib/shortweek'
import { cleanSlots, MAX_WEEK_DAYS, slotsFromPlan, weekdayOf, type WeekSlot } from '../lib/weekplan'
import { deleteEntries, logFood, MEAL_LABEL, mealForNow } from './diary'
import { recentFoods } from './foods'
import { deleteMetric, latestMetric, upsertMetric } from './metrics'
import {
  activePlan,
  addGeneratedDay,
  addPlanExercise,
  defaultAnswers,
  libraryExercises,
  planAnswers,
  planWeek,
  regularPlan,
  removePlanDay,
  removePlanExercise,
  restorePlanDay,
  restorePlanExercises,
  updatePlanDay,
  updatePlanExercise,
  type PlanBundle,
} from './plans'
import { targetFor } from './profile'
import { exerciseMap } from './progress'
import { getSetting } from './settings'
import { KNOWN_FOODS, matchSpoken, readSpoken } from './spoken'
import { isOwnPlan } from './ownplan'
import { adoptWeekPlan, buildWeekPlan, changeWeekDays, planForWeek, setShortWeek, undoWeekPlan, weekAhead } from './weekplan'

const STATUS: Record<string, string> = { done: 'erledigt', today: 'heute', next: 'als Nächstes', missed: 'verpasst', upcoming: 'geplant' }
const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

const pad = (n: number) => String(n).padStart(2, '0')

/** Workouts of one week: plan day, date, minutes. */
function weekDays(bundle: PlanBundle, monday: string, library: ReadonlyMap<string, Exercise>) {
  return bundle.days
    .filter((d) => d.weekday != null)
    .map((d) => ({ day: d, date: addDays(monday, d.weekday as number), minutes: dayMinutes(d, library) }))
}

async function exerciseNames(ids: readonly string[]): Promise<Map<string, string>> {
  const rows = await db.exercises.bulkGet([...new Set(ids)])
  return new Map(rows.filter((r): r is Exercise => !!r).map((r) => [r.id, r.name]))
}

export async function assistantContext(today = localDay(), now = new Date()): Promise<AssistantContext> {
  const target = await targetFor(today)
  const entries = await db.diaryEntries.where('date').equals(today).toArray()
  const eaten = sumNutrients(entries.map((e) => e.macros))
  const monday = weekStart(today)
  const current = await activePlan(today)
  const rows: { date: string; name: string; minutes: number; status: string; exerciseIds: string[] }[] = []
  const byId = await exerciseMap()
  if (current) {
    const sessions = await db.sessions.where('date').between(monday, addDays(monday, 6), true, true).toArray()
    const status = new Map(planWeek(current, sessions, today).map((w) => [w.day.id, w.status]))
    for (const w of weekDays(current, monday, byId))
      rows.push({ date: w.date, name: w.day.name, minutes: w.minutes, status: STATUS[status.get(w.day.id) ?? 'upcoming'], exerciseIds: w.day.exercises.map((e) => e.exerciseId) })
  }
  const nextMonday = addDays(monday, 7)
  const next = await planForWeek(nextMonday, today)
  if (next) for (const w of weekDays(next, nextMonday, byId)) rows.push({ date: w.date, name: w.day.name, minutes: w.minutes, status: 'geplant', exerciseIds: w.day.exercises.map((e) => e.exerciseId) })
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
    foods: (await recentFoods(KNOWN_FOODS)).map((f) => `${f.name}${f.servings[0] ? ` (${f.servings[0].name} = ${Math.round(f.servings[0].grams)} g)` : ''}`),
    exerciseChoices: exercisePool(answers, library)
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b, 'de')),
  }
}

/** One turn: the context and conversation go to the model, its JSON comes back checked. */
export async function askAssistant(cfg: AiConfig, history: readonly ChatTurn[], message: string): Promise<AssistantReply> {
  const prompt = assistantPrompt(await assistantContext(), history.slice(-10), message)
  const reply = parseAssistantReply(await askText(cfg, prompt, true))
  // Now and then a model breaks the form: once more usually settles it.
  return reply.unread && !reply.actions.length ? parseAssistantReply(await askText(cfg, prompt, true)) : reply
}

export interface ActionResult {
  ok: boolean
  /** One line for the chat: what was done, or why not. */
  label: string
  /** Reverses the action. */
  undo?: () => Promise<void>
}

const fail = (label: string): ActionResult => ({ ok: false, label })

async function findWorkout(date: string, today: string) {
  const monday = weekStart(date)
  const bundle = await planForWeek(monday, today)
  if (!bundle) return null
  const w = weekDays(bundle, monday, await exerciseMap()).find((x) => x.date === date)
  if (!w) return null
  // what is changed for good is changed in the plan itself, not in this week's version of it
  const plan = (await regularPlan(monday > today ? monday : today)) ?? bundle
  return { bundle: plan, week: monday, ...w, regular: plan.days.find((d) => d.id === w.day.id)?.weekday ?? weekdayOf(date) }
}

const trained = async (dayId: string, week: string) =>
  (await db.sessions.where('date').between(week, addDays(week, 6), true, true).filter((s) => s.planDayId === dayId && !!s.endedAt).count()) > 0

/** A lasting change also holds in a week that already differs from the plan. */
async function alsoInChanged(week: string, change: (days: WeekChange['days']) => WeekChange['days'], today: string): Promise<Step[]> {
  return (await getSetting('weekChanges'))[week] ? [await changeWeekDays(week, change, today)] : []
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

const dayText = (date: string, today: string) => relativeDay(date, today)

/** Runs undo steps in reverse order. */
const undoAll =
  (steps: Step[]): (() => Promise<void>) =>
  async () => {
    for (const s of [...steps].reverse()) await s()
  }

async function findPlanExercise(day: { exercises: PlanExercise[] }, said: string) {
  const names = await exerciseNames(day.exercises.map((e) => e.exerciseId))
  return matchByName(said, day.exercises, (e) => names.get(e.exerciseId) ?? e.exerciseId)
}

/** An action the app runs itself; undoing is up to the caller, which holds the undos. */
export type RunnableAction = Exclude<AssistantAction, { type: 'undo' }>

/** Runs one action. It never throws: whatever goes wrong comes back as a failed result. */
export async function runAction(a: RunnableAction, today = localDay()): Promise<ActionResult> {
  try {
    return await run(a, today)
  } catch (e) {
    return fail(e instanceof AiError ? e.message : 'Das hat nicht geklappt. Bitte noch einmal versuchen.')
  }
}

async function run(a: RunnableAction, today: string): Promise<ActionResult> {
  switch (a.type) {
    case 'log_food': {
      const cfg = await aiConfig()
      if (!a.items && !cfg) return fail('Kein KI-Zugang eingerichtet.')
      if ((a.date ?? today) > addDays(today, 7)) return fail('So weit im Voraus trage ich nichts ein.')
      const items = a.items ? await matchSpoken(a.items.map((i) => ({ ...i, confidence: 1 }))) : await readSpoken(cfg!, a.text ?? '')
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
        undo: async () => {
          await deleteEntries(ids)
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
        undo: async () => {
          if (before) await upsertMetric('weight', date, before.value, 'manual')
          else await deleteMetric(row.id)
        },
      }
    }
    case 'move_workout': {
      if (a.from === a.to) return fail('Das Training liegt schon auf diesem Tag.')
      if (!sameWeek(a.from, a.to)) return fail('Verschieben geht nur innerhalb einer Woche. Für einen Umbau sag mir die neuen Trainingstage.')
      if (a.to < today) return fail('Auf einen vergangenen Tag kann ich nicht verschieben.')
      const w = await findWorkout(a.from, today)
      if (!w) return fail(`${dayText(a.from, today)} ist kein Training geplant.`)
      if (await trained(w.day.id, w.week)) return fail(`${w.day.name} ist schon erledigt.`)
      const other = await findWorkout(a.to, today)
      if (other && (await trained(other.day.id, w.week))) return fail(`${dayText(a.to, today)} hast du schon trainiert.`)
      const to = weekdayOf(a.to)
      const steps: Step[] = []
      const swapDays = (days: WeekChange['days']) => days.map((d) => (d.id === w.day.id ? { ...d, weekday: to } : d.id === other?.day.id ? { ...d, weekday: weekdayOf(a.from) } : d))
      if (a.always) {
        const from = w.regular
        const taken = w.bundle.days.find((d) => d.weekday === to && d.id !== w.day.id)
        steps.push(await saveSlots(w.bundle, (slots) => slots.map((s) => ({ ...s, weekday: s.weekday === from ? to : s.weekday === to ? from : s.weekday }))))
        await updatePlanDay(w.day.id, { weekday: to })
        steps.push(() => updatePlanDay(w.day.id, { weekday: from }))
        if (taken) {
          await updatePlanDay(taken.id, { weekday: from })
          steps.push(() => updatePlanDay(taken.id, { weekday: to }))
        }
        steps.push(...(await alsoInChanged(w.week, swapDays, today)))
      } else steps.push(await changeWeekDays(w.week, swapDays, today))
      return {
        ok: true,
        label: `${other ? `Getauscht: ${w.day.name} ${WD[to]}, ${other.day.name} ${WD[weekdayOf(a.from)]}` : `${w.day.name}: ${dayText(a.from, today)} → ${dayText(a.to, today)}`} · ${a.always ? 'ab jetzt jede Woche' : 'nur diese Woche'}`,
        undo: undoAll(steps),
      }
    }
    case 'add_workout': {
      if (a.date < today) return fail('An einem vergangenen Tag kann ich kein Training anlegen.')
      if (await findWorkout(a.date, today)) return fail(`${dayText(a.date, today)} ist schon ein Training. Soll ich es tauschen oder umbauen?`)
      const week = weekStart(a.date)
      const bundle = await regularPlan(week > today ? week : today)
      if (!bundle) return fail('Du hast noch keinen Trainingsplan. Leg zuerst einen unter Training an.')
      if (bundle.days.filter((d) => d.weekday != null).length >= MAX_WEEK_DAYS) return fail(`Mehr als ${MAX_WEEK_DAYS} Trainingstage pro Woche gehen nicht.`)
      if (bundle.days.some((d) => d.weekday === weekdayOf(a.date))) return fail(`Am ${WD[weekdayOf(a.date)]} liegt in deinem Plan schon ein Training.`)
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
      steps.push(...(await alsoInChanged(week, (days) => [...days, { id: day.id, weekday: wd }], today)))
      return {
        ok: true,
        label: `Neues Training: ${name} · ${dayText(a.date, today)} · ${count(planned.exercises.length, 'Übung', 'Übungen')}, ${minutes} Min · ab jetzt jeden ${WD[wd]}`,
        undo: undoAll(steps),
      }
    }
    case 'remove_workout': {
      if (a.date < today) return fail('Ein vergangenes Training kann ich nicht streichen.')
      const w = await findWorkout(a.date, today)
      if (!w) return fail(`${dayText(a.date, today)} ist kein Training geplant.`)
      if (await trained(w.day.id, w.week)) return fail(`${w.day.name} ist schon erledigt.`)
      if (!a.always)
        return {
          ok: true,
          label: `${w.day.name} fällt aus · ${dayText(a.date, today)}, danach geht es normal weiter`,
          undo: await changeWeekDays(w.week, (days) => days.filter((d) => d.id !== w.day.id), today),
        }
      if (w.bundle.days.filter((d) => d.weekday != null).length <= 1) return fail('Das ist dein einziges Training. Ein Tag bleibt im Plan.')
      const wd = w.regular
      const steps: Step[] = []
      steps.push(await saveSlots(w.bundle, (slots) => slots.filter((s) => s.weekday !== wd)))
      const saved = await removePlanDay(w.day.id)
      if (saved) steps.push(() => restorePlanDay(saved))
      return {
        ok: true,
        label: `${w.day.name} gestrichen · ${dayText(a.date, today)} und ab jetzt jeden ${WD[wd]} frei`,
        undo: undoAll(steps),
      }
    }
    case 'short_week': {
      const dates = [...new Set(a.days)].sort()
      const week = weekStart(dates[0])
      if (dates.some((d) => weekStart(d) !== week)) return fail('Alle Tage müssen in derselben Woche liegen.')
      if (dates[0] < today) return fail('Tage in der Vergangenheit gehen nicht.')
      const choice = { weekdays: dates.map(weekdayOf), minutes: a.minutes ?? null }
      const ahead = await weekAhead(week, choice, today)
      if (!ahead) return fail('Du hast noch keinen Trainingsplan. Leg zuerst einen unter Training an.')
      const rows = ahead.rows.filter((r) => !r.done)
      if (!rows.length) return fail('Diese Woche ist schon alles erledigt.')
      return {
        ok: true,
        label: `Woche gekürzt: ${rows.map((r) => `${WD[r.weekday ?? 0]} ${r.name}, ${r.minutes} Min`).join(' · ')}. Danach wie geplant`,
        undo: await setShortWeek(week, choice, today),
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
      if (old && isOwnPlan(old.plan)) return fail('Deinen Plan hast du selbst zusammengestellt, den ersetze ich nicht. Einzelne Trainings und Übungen kann ich ändern.')
      const oldSlots = old ? slotsFromPlan(old.days, planAnswers(old.plan)) : []
      const fallback = (old && planAnswers(old.plan)?.minutes) ?? 60
      const slots = a.days.map((d) => {
        const wd = weekdayOf(d.date)
        return { weekday: wd, minutes: d.minutes ?? oldSlots.find((s) => s.weekday === wd)?.minutes ?? fallback }
      })
      const gen = await buildWeekPlan(slots, today)
      const u = await adoptWeekPlan(gen, week, today)
      return {
        ok: true,
        label: `Plan ${week === weekStart(today) ? 'ab dieser Woche' : `ab ${dayText(week, today)}`}: ${gen.days.map((d) => `${WD[d.weekday]} ${d.name}`).join(', ')}`,
        undo: () => undoWeekPlan(u),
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
        undo: async () => {
          await updatePlanExercise(row.id, { exerciseId: row.exerciseId })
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
        undo: async () => {
          await removePlanExercise(row.id)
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
        undo: async () => {
          await restorePlanExercises(saved)
        },
      }
    }
  }
}
