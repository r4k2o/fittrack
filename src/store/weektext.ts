// The weekly summary's words, kept per week. The model is asked once per week and again
// only when the week's figures have changed; without a key or a connection the sentences
// come from the app itself.

import { aiConfig, askText } from '../adapters/vision'
import { db } from '../db'
import { addDays, localDay } from '../lib/dates'
import { hasFacts, localWeekText, parseWeekText, weekFactLines, weekTextPrompt, type WeekFacts } from '../lib/weektext'
import { targetLookup } from '../lib/progress'
import { activePlan } from './plans'
import { allTargets, dayIntakes, reviewForWeek, strengthState } from './progress'
import { getSetting, setSetting, type WeekText } from './settings'

/** The week's finished workouts and how many the plan had, if it was already in use then. */
export async function weekTraining(monday: string) {
  const end = addDays(monday, 6)
  const [sessions, plan] = await Promise.all([db.sessions.where('date').between(monday, end, true, true).filter((s) => !!s.endedAt).toArray(), activePlan(end)])
  return { sessions, planned: plan && localDay(new Date(plan.plan.createdAt)) <= end ? plan.days.length : null }
}

const mean = (xs: readonly number[]) => xs.reduce((n, x) => n + x, 0) / xs.length

export async function weekFacts(monday: string, today = localDay()): Promise<WeekFacts> {
  const end = addDays(monday, 6)
  const [review, training, strength, intakes, targets, goal] = await Promise.all([
    reviewForWeek(monday),
    weekTraining(monday),
    strengthState(end < today ? end : today),
    dayIntakes(monday, end),
    allTargets(),
    db.goals.where('active').equals(1).first(),
  ])
  const sets = await db.setLogs.where('sessionId').anyOf(training.sessions.map((s) => s.id)).filter((s) => s.kind === 'work').count()
  const logged = intakes.filter((d) => d.kcal > 0)
  const target = targetLookup(targets)(end)
  return {
    workouts: training.sessions.length,
    planned: training.planned,
    sets,
    strength: strength?.recent ?? null,
    goal: goal?.type ?? null,
    review,
    food: logged.length ? { days: logged.length, kcal: mean(logged.map((d) => d.kcal)), kcalTarget: target?.kcal ?? null, protein: mean(logged.map((d) => d.protein)), proteinTarget: target?.proteinG ?? null } : null,
  }
}

export interface WeekWords {
  text: string
  quote: string
  /** The model has not been asked about these figures yet. */
  stale: boolean
}

/** What to show for a week: the model's words while they fit the figures, else the app's own. Null when nothing was logged. */
export async function weekWords(monday: string, today = localDay()): Promise<(WeekWords & { facts: WeekFacts }) | null> {
  const [facts, texts] = await Promise.all([weekFacts(monday, today), getSetting('weekTexts')])
  if (!hasFacts(facts)) return null
  const saved = texts[monday]
  if (saved?.key === keyOf(facts)) return { text: saved.text, quote: saved.quote, stale: false, facts }
  return { ...localWeekText(facts, monday), stale: true, facts }
}

const keyOf = (f: WeekFacts) => weekFactLines(f).join('\n')

/** Asks the model for a week's words and keeps them. False without a key or a usable answer. */
export async function writeWeekWords(monday: string, facts: WeekFacts): Promise<boolean> {
  try {
    const cfg = await aiConfig()
    if (!cfg) return false
    const words = parseWeekText(await askText(cfg, weekTextPrompt(facts), true))
    if (!words) return false
    const row: WeekText = { key: keyOf(facts), ...words }
    // a year of weeks is plenty
    const kept = Object.entries({ ...(await getSetting('weekTexts')), [monday]: row }).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 52)
    await setSetting('weekTexts', Object.fromEntries(kept))
    return true
  } catch {
    return false
  }
}
