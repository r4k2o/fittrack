// The example in the training section: bench press with 60 kg, 8 and 8 reps the week
// before. What comes next is worked out by the app's own progression rules.

import { nextTarget, type NextTarget } from '../lib/progression'

const KG = 60
const LAST_WEEK = [8, 8]

export const MIN_REPS = 2
export const MAX_REPS = 12

const WHY: Record<NextTarget['reason'], string> = {
  top: 'Du bist oben im Zielbereich angekommen, also steigt das Gewicht.',
  improved: 'Du hast dich gesteigert, also kommt überall eine Wiederholung dazu.',
  matched: 'Gleich stark wie letzte Woche, also kommt beim schwächeren Satz eine dazu.',
  slipped: 'Ein schwacher Tag. Du holst dir erst die Leistung von letzter Woche zurück.',
  heavy: 'Das war zu schwer für den Zielbereich, also geht das Gewicht runter.',
  stall: 'Seit drei Trainings kein Fortschritt, also nimmst du neu Anlauf.',
  break: 'Nach der Pause steigst du leichter wieder ein.',
}

export function example(reps: readonly number[]): { kg: string; reps: string; why: string } {
  const sets = (list: readonly number[]) => list.map((r) => ({ weightKg: KG, reps: r }))
  const next = nextTarget(
    [
      { date: '2026-11-02', sets: sets(LAST_WEEK) },
      { date: '2026-11-09', sets: sets(reps) },
    ],
    { range: [6, 10], step: 2.5, today: '2026-11-16' },
  ) as NextTarget
  const [a, b] = next.sets.map((s) => s.reps)
  return {
    kg: next.sets[0].weightKg.toLocaleString('de-DE'),
    reps: a === b ? `2 Sätze mit je ${a} Wiederholungen` : `${a} und ${b} Wiederholungen`,
    why: WHY[next.reason],
  }
}
