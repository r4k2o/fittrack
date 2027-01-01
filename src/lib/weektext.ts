// The words on top of the weekly summary: one to three sentences on the week and a line to
// carry on with. The app works out the figures and the model only puts them into words;
// without a model the same figures become sentences here. Nothing but the week's figures is
// sent, no name and no notes.

import { z } from 'zod'
import type { GoalType } from '../db'
import type { WeeklyReview } from './review'
import { GROUP_LABEL } from './volume'

export interface WeekFacts {
  workouts: number
  /** Workouts the plan had that week, or null without a plan. */
  planned: number | null
  sets: number
  /** Change of strength over the last four weeks in %, or null when it cannot be told yet. */
  strength: number | null
  goal: GoalType | null
  review: Pick<WeeklyReview, 'weightChangeKg' | 'status' | 'wait' | 'adherence' | 'lowGroups' | 'avgSteps' | 'cardioMin' | 'trained'>
  /** Averages over the days with food logged. */
  food: { days: number; kcal: number; kcalTarget: number | null; protein: number; proteinTarget: number | null } | null
}

const GOAL_TEXT: Record<GoalType, string> = { cut: 'Fett verlieren', maintain: 'Gewicht halten', bulk: 'Muskeln aufbauen' }

const n1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('de-DE')
const signed = (n: number, unit: string) => `${Math.round(n * 10) > 0 ? '+' : ''}${n1(n)} ${unit}`

const STATUS_TEXT: Record<NonNullable<WeeklyReview['status']>, string> = {
  on: 'im Zielbereich',
  below: 'unter dem Zielbereich',
  above: 'über dem Zielbereich',
  fast: 'schneller als empfohlen',
}

/** Whether there is anything to say about the week. */
export const hasFacts = (f: WeekFacts): boolean => f.workouts > 0 || !!f.food || f.review.weightChangeKg != null

export function weekFactLines(f: WeekFacts): string[] {
  const r = f.review
  const out: string[] = []
  if (f.goal) out.push(`Ziel: ${GOAL_TEXT[f.goal]}`)
  out.push(`Trainings: ${f.workouts}${f.planned ? ` von ${f.planned} geplanten` : ''}${f.sets ? `, ${f.sets} Sätze` : ''}`)
  if (f.strength != null) out.push(`Kraft in den letzten 4 Wochen: ${signed(f.strength, '%')}`)
  if (r.weightChangeKg != null) out.push(`Gewicht im Wochenschnitt, gegen die Vorwoche: ${signed(r.weightChangeKg, 'kg')}${r.status ? ` (${STATUS_TEXT[r.status]}${r.wait ? ', noch kein Grund, die Kalorien zu ändern' : ''})` : ''}`)
  if (f.food) {
    out.push(`Essen an ${f.food.days} von 7 Tagen erfasst, im Schnitt ${Math.round(f.food.kcal)} kcal${f.food.kcalTarget ? ` (Ziel ${Math.round(f.food.kcalTarget)})` : ''} und ${Math.round(f.food.protein)} g Eiweiß${f.food.proteinTarget ? ` (Ziel ${Math.round(f.food.proteinTarget)})` : ''}`)
    if (r.adherence) out.push(`Tage im Kalorienziel: ${r.adherence.onTarget} von ${r.adherence.logged}`)
  } else out.push('Essen: nichts erfasst')
  if (r.trained && r.lowGroups.length) out.push(`Zu wenig trainiert: ${r.lowGroups.map((g) => GROUP_LABEL[g.group]).join(', ')}`)
  if (r.avgSteps != null) out.push(`Schritte am Tag: ${Math.round(r.avgSteps)}`)
  if (r.cardioMin > 0) out.push(`Cardio: ${Math.round(r.cardioMin)} Minuten`)
  return out
}

export function weekTextPrompt(f: WeekFacts): string {
  return `Du schreibst den Wochenrückblick einer Fitness-App. Du sprichst die Person mit "du" an, auf Deutsch, ruhig und ehrlich.

Die Woche in Zahlen:
${weekFactLines(f)
  .map((l) => `- ${l}`)
  .join('\n')}

Aufgabe:
- "text": 1 bis 3 kurze Sätze. Zuerst das Wichtigste, das gut lief, dann höchstens eine Sache für die nächste Woche. Nur Zahlen von oben, nichts erfinden, keine medizinischen Ratschläge. Zähle nicht alles auf.
- "quote": ein kurzer motivierender Spruch, höchstens 12 Wörter, ohne Namen und ohne Anführungszeichen, passend zur Woche.

Antworte nur mit JSON: {"text":"…","quote":"…"}`
}

const Schema = z.object({ text: z.string().trim().min(10).max(500), quote: z.string().trim().min(5).max(140) })

/** The model's reply, or null when it does not hold what was asked for. */
export function parseWeekText(answer: string): { text: string; quote: string } | null {
  const start = answer.indexOf('{')
  const end = answer.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const { text, quote } = Schema.parse(JSON.parse(answer.slice(start, end + 1)))
    // three sentences at most, whatever the model wrote
    const sentences = text.match(/.*?[.!?…]+(?=\s+[A-ZÄÖÜ]|\s*$)/gs)
    return { text: (sentences ? sentences.slice(0, 3).join('') : text).trim(), quote: quote.replace(/^["„“‚']+|["“”‘']+$/g, '').trim() }
  } catch {
    return null
  }
}

const QUOTES = {
  good: ['Dranbleiben schlägt perfekt.', 'Kleine Schritte, jede Woche, werden groß.', 'Stark wird, wer wiederkommt.', 'Du baust gerade etwas auf, das bleibt.', 'Gute Wochen entstehen aus gewöhnlichen Tagen.', 'Weiter so: Der nächste Satz zählt.'],
  low: ['Eine ruhige Woche ist kein Rückschritt.', 'Der beste Moment weiterzumachen ist jetzt.', 'Nicht perfekt, nur wieder anfangen.', 'Neue Woche, neue Chance.', 'Ein Training ist immer besser als keins.', 'Es zählt, was du als Nächstes tust.'],
} as const

/** The same sayings every time a week is opened, another one the week after. */
const pickBy = <T>(list: readonly T[], week: string): T => list[Math.floor(Date.parse(`${week}T00:00:00Z`) / 604_800_000) % list.length]

/** The week in words without a model. */
export function localWeekText(f: WeekFacts, week: string): { text: string; quote: string } {
  const r = f.review
  const all = f.planned != null && f.workouts >= f.planned
  const quote = pickBy(f.workouts > 0 && (all || f.planned == null || f.workouts / f.planned >= 0.6) ? QUOTES.good : QUOTES.low, week)
  const s: string[] = []
  if (f.workouts === 0) s.push(f.planned ? 'Diese Woche gab es kein Training.' : 'Diese Woche hast du kein Training erfasst.')
  else if (f.planned && all) s.push(f.planned === 1 ? 'Du hast dein geplantes Training geschafft.' : `Du hast alle ${f.planned} geplanten Trainings geschafft.`)
  else if (f.planned) s.push(`Du hast ${f.workouts} von ${f.planned} geplanten Trainings geschafft.`)
  else s.push(f.workouts === 1 ? 'Du hast einmal trainiert.' : `Du hast ${f.workouts} Mal trainiert.`)

  if (f.strength != null && f.strength >= 1) s.push(`Deine Kraft ist in vier Wochen um ${n1(f.strength)} % gestiegen.`)
  else if (r.status === 'on') s.push('Dein Gewicht entwickelt sich genau nach Plan.')
  else if (r.weightChangeKg != null && r.status) s.push(`Dein Gewicht im Wochenschnitt (${signed(r.weightChangeKg, 'kg')}) liegt ${STATUS_TEXT[r.status].replace('schneller als empfohlen', 'über dem empfohlenen Tempo')}.`)

  const food = f.food
  if (!food) s.push('Trag nächste Woche dein Essen ein, dann siehst du, ob Kalorien und Eiweiß passen.')
  else if (food.proteinTarget && food.protein < food.proteinTarget * 0.9) s.push(`Beim Eiweiß fehlen im Schnitt ${Math.round(food.proteinTarget - food.protein)} g am Tag.`)
  else if (r.trained && r.lowGroups.length && !all) s.push(`${GROUP_LABEL[r.lowGroups[0].group]} kam zu kurz.`)
  else if (r.adherence) s.push(`An ${r.adherence.onTarget} von ${r.adherence.logged} erfassten Tagen lagst du im Kalorienziel.`)
  return { text: s.slice(0, 3).join(' '), quote }
}
