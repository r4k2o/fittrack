// Sample data for the preview build only (VITE_DEMO=1): twelve weeks of someone who
// uses the app every day. Never part of the real app's build: main.tsx imports this
// module only behind the flag, so the bundler leaves it out otherwise.

import { db, newRow, type CardioSession, type DiaryEntry, type Food, type Meal, type MealTemplate, type Metric, type Session, type SetLog } from '../db'
import { addDays, localDay, weekStart } from '../lib/dates'
import { scaleNutrients } from '../lib/macros'
import { buildInputs, completeOnboarding, saveProfileAndTargets } from '../store/profile'
import { adoptPlan, defaultAnswers, libraryExercises, loadPlan } from '../store/plans'
import { generatePlan } from '../lib/planner'
import { seedExercises } from '../store/seed'
import { seedBaseFoods } from '../store/foods'
import { setSetting } from '../store/settings'

const WEEKS = 12

/** Small seeded random numbers, so every preview shows the same history. */
function rng(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const FOODS: { name: string; brand?: string; per100: [number, number, number, number]; portion: number; meal: Meal[] }[] = [
  { name: 'Haferflocken', brand: 'Kölln', per100: [372, 13.5, 58.7, 7], portion: 70, meal: ['breakfast'] },
  { name: 'Skyr Natur', brand: 'Arla', per100: [63, 11, 4, 0.2], portion: 250, meal: ['breakfast', 'snacks'] },
  { name: 'Banane', per100: [93, 1.1, 20, 0.2], portion: 120, meal: ['breakfast', 'snacks'] },
  { name: 'Heidelbeeren', per100: [42, 0.6, 7.4, 0.6], portion: 100, meal: ['breakfast'] },
  { name: 'Vollkornbrot', per100: [216, 7.5, 38, 1.5], portion: 100, meal: ['breakfast', 'dinner'] },
  { name: 'Rührei (3 Eier)', per100: [154, 12.5, 1.2, 11], portion: 165, meal: ['breakfast'] },
  { name: 'Hähnchenbrust', per100: [110, 23.5, 0, 1.5], portion: 200, meal: ['lunch', 'dinner'] },
  { name: 'Basmatireis, gekocht', per100: [130, 2.7, 28, 0.3], portion: 250, meal: ['lunch', 'dinner'] },
  { name: 'Brokkoli', per100: [35, 3, 4, 0.4], portion: 200, meal: ['lunch', 'dinner'] },
  { name: 'Lachsfilet', per100: [202, 20, 0, 13.5], portion: 150, meal: ['dinner'] },
  { name: 'Süßkartoffel', per100: [86, 1.6, 20, 0.1], portion: 250, meal: ['dinner'] },
  { name: 'Vollkornnudeln, gekocht', per100: [150, 5.8, 28, 1.1], portion: 250, meal: ['lunch', 'dinner'] },
  { name: 'Rinderhack 5 %', per100: [121, 21, 0, 4.5], portion: 180, meal: ['lunch', 'dinner'] },
  { name: 'Tomatensoße', per100: [45, 1.5, 7, 1], portion: 150, meal: ['lunch', 'dinner'] },
  { name: 'Magerquark', per100: [67, 12, 4, 0.2], portion: 250, meal: ['snacks'] },
  { name: 'Whey Protein Vanille', brand: 'ESN', per100: [380, 76, 6, 6], portion: 30, meal: ['snacks'] },
  { name: 'Mandeln', per100: [610, 24, 5.7, 54], portion: 30, meal: ['snacks'] },
  { name: 'Apfel', per100: [54, 0.3, 12, 0.2], portion: 180, meal: ['snacks'] },
  { name: 'Proteinriegel Cookie', brand: 'Barebells', per100: [360, 36, 30, 14], portion: 55, meal: ['snacks'] },
  { name: 'Wrap mit Hähnchen', per100: [190, 13, 20, 6], portion: 280, meal: ['lunch'] },
]

const MEALS: Record<Meal, string[][]> = {
  breakfast: [
    ['Haferflocken', 'Skyr Natur', 'Heidelbeeren'],
    ['Haferflocken', 'Banane', 'Skyr Natur'],
    ['Vollkornbrot', 'Rührei (3 Eier)'],
  ],
  lunch: [
    ['Hähnchenbrust', 'Basmatireis, gekocht', 'Brokkoli'],
    ['Vollkornnudeln, gekocht', 'Rinderhack 5 %', 'Tomatensoße'],
    ['Wrap mit Hähnchen', 'Apfel'],
  ],
  dinner: [
    ['Lachsfilet', 'Süßkartoffel', 'Brokkoli'],
    ['Hähnchenbrust', 'Vollkornnudeln, gekocht', 'Tomatensoße'],
    ['Vollkornbrot', 'Magerquark'],
  ],
  snacks: [['Whey Protein Vanille', 'Banane'], ['Magerquark', 'Heidelbeeren'], ['Proteinriegel Cookie'], ['Mandeln', 'Apfel']],
}

/** A plausible working weight for an exercise, from its movement and equipment. */
function startWeight(pattern: string, equipment: string, compound: boolean): number {
  if (equipment === 'bodyweight' || equipment === 'band') return 0
  const base: Record<string, number> = { squat: 80, hinge: 90, hpush: 65, vpush: 40, hpull: 55, vpull: 55, isolation: 14 }
  let w = base[pattern] ?? 20
  if (equipment === 'dumbbell' || equipment === 'kettlebell') w = compound ? w * 0.38 : w
  if (equipment === 'cable' || equipment === 'machine') w = compound ? w * 0.9 : w * 1.6
  return Math.round(w / 2.5) * 2.5
}

/** An ISO time on a local day; minutes past 59 roll over into the next hour. */
const at = (day: string, hh: number, mm: number) => new Date(new Date(`${day}T00:00:00`).getTime() + (hh * 60 + mm) * 60_000).toISOString()

export async function seedDemo(): Promise<void> {
  if (await db.settings.get('demoSeededAt')) return
  await seedExercises()
  await seedBaseFoods()
  const r = rng(42)
  const today = localDay()
  const start = addDays(weekStart(today), -7 * WEEKS)

  // Profile, goal and targets as on the first day: a cut from 86 kg.
  const about = { sex: 'male' as const, birthDate: '1996-03-14', heightCm: 181, weightKg: 86.4, bodyFatPct: null }
  await saveProfileAndTargets(about, buildInputs(about, 1.55, 'cut', { useLeanMass: false }, start), start)

  // Weight down about 0.45 kg a week with day-to-day water noise; steps and sleep every day.
  const metrics: Metric[] = []
  const days: string[] = []
  for (let d = start; d <= today; d = addDays(d, 1)) days.push(d)
  days.forEach((d, i) => {
    const trend = 86.4 - (i / 7) * 0.45
    if (d !== start && r() < 0.85) metrics.push(newRow<Metric>({ date: d, type: 'weight', value: Math.round((trend + (r() - 0.5) * 1.1) * 10) / 10, source: 'manual' }))
    if (d < today) {
      metrics.push(newRow<Metric>({ date: d, type: 'steps', value: Math.round(6500 + r() * 6500), source: 'health' }))
      metrics.push(newRow<Metric>({ date: d, type: 'sleepMin', value: Math.round(390 + r() * 90), source: 'health' }))
    }
    if (i % 14 === 0) metrics.push(newRow<Metric>({ date: d, type: 'waist', value: Math.round((92 - i * 0.05) * 10) / 10, source: 'manual' }))
  })
  await db.metrics.bulkPut(metrics)

  // Foods, then four meals a day; today only breakfast and lunch so far.
  const foods = new Map<string, Food>()
  for (const f of FOODS) {
    const [kcal, protein, carbs, fat] = f.per100
    foods.set(f.name, newRow<Food>({ name: f.name, ...(f.brand ? { brand: f.brand } : {}), source: 'custom', per100: { kcal, protein, carbs, fat }, servings: [], lastPortionG: f.portion, lastUsedAt: at(today, 7, 30) }))
  }
  await db.foods.bulkPut([...foods.values()])
  const portionOf = (name: string) => FOODS.find((f) => f.name === name)?.portion ?? 100
  const entries: DiaryEntry[] = []
  const times: Record<Meal, number> = { breakfast: 7, lunch: 12, dinner: 19, snacks: 16 }
  for (const d of days) {
    const meals: Meal[] = d === today ? ['breakfast', 'lunch'] : r() < 0.8 ? ['breakfast', 'lunch', 'dinner', 'snacks'] : ['breakfast', 'lunch', 'dinner']
    for (const meal of meals) {
      const combo = MEALS[meal][Math.floor(r() * MEALS[meal].length)]
      for (const name of combo) {
        const food = foods.get(name)
        if (!food) continue
        const grams = Math.round((portionOf(name) * (0.85 + r() * 0.3)) / 5) * 5
        entries.push({ ...newRow<DiaryEntry>({ date: d, meal, foodId: food.id, name: food.name, ...(food.brand ? { brand: food.brand } : {}), grams, macros: scaleNutrients(food.per100, grams), source: r() < 0.6 ? 'recent' : 'search' }), createdAt: at(d, times[meal], Math.floor(r() * 50)) })
      }
    }
  }
  await db.diaryEntries.bulkPut(entries)

  const tpl = (name: string, items: [string, number][]) =>
    newRow<MealTemplate>({
      name,
      items: items.map(([n, g]) => {
        const f = foods.get(n) as Food
        return { foodId: f.id, name: f.name, grams: g, macros: scaleNutrients(f.per100, g) }
      }),
    })
  await db.mealTemplates.bulkPut([
    tpl('Overnight Oats', [
      ['Haferflocken', 70],
      ['Skyr Natur', 250],
      ['Heidelbeeren', 100],
    ]),
    tpl('Nach dem Training', [
      ['Whey Protein Vanille', 30],
      ['Banane', 120],
    ]),
  ])

  // A four-day plan, and every planned workout of the past weeks with slowly rising weights.
  const answers = { ...(await defaultAnswers()), daysPerWeek: 4, minutes: 60, experience: 'intermediate' as const, goal: 'muscle' as const, equipment: 'full' as const }
  const library = await libraryExercises()
  const planId = await adoptPlan(generatePlan(answers, library))
  const bundle = await loadPlan(planId)
  if (bundle) {
    await db.plans.update(planId, { createdAt: at(start, 8, 0) })
    const byId = new Map(library.map((e) => [e.id, e]))
    const sessions: Session[] = []
    const sets: SetLog[] = []
    for (let w = 0; w <= WEEKS; w++) {
      const monday = addDays(start, 7 * w)
      for (const day of bundle.days) {
        if (day.weekday == null) continue
        const date = addDays(monday, day.weekday)
        if (date >= today || r() < 0.1) continue
        const hour = 17 + Math.floor(r() * 3)
        const minutes = 50 + Math.floor(r() * 20)
        const session = newRow<Session>({ date, startedAt: at(date, hour, 10), endedAt: at(date, hour + 1, 10 + minutes - 60 + 5), planDayId: day.id, name: day.name, exerciseIds: day.exercises.map((x) => x.exerciseId) })
        sessions.push(session)
        day.exercises.forEach((px, xi) => {
          const ex = byId.get(px.exerciseId)
          if (!ex) return
          const seconds = ex.unit === 'seconds'
          const base = startWeight(ex.pattern, ex.equipment, ex.compound)
          const weight = base === 0 ? 0 : Math.round((base * (1 + 0.012 * w)) / 2.5) * 2.5
          for (let s = 0; s < px.sets; s++) {
            const reps = seconds ? 30 + 5 * Math.floor(r() * 4) : Math.max(px.repMin, Math.min(px.repMax, px.repMax - s - Math.floor(r() * 2) + (w % 3 === 2 ? 1 : 0)))
            sets.push({ ...newRow<SetLog>({ sessionId: session.id, exerciseId: ex.id, date, kind: 'work', weightKg: weight, reps, rir: Math.max(0, px.targetRir - (s === px.sets - 1 ? 1 : 0)), setIndex: s }), createdAt: at(date, hour, 15 + xi * 8 + s * 2) })
          }
        })
      }
    }
    await db.sessions.bulkPut(sessions)
    await db.setLogs.bulkPut(sets)
  }

  // A run or a walk most weeks.
  const cardio: CardioSession[] = []
  for (let w = 0; w < WEEKS; w++) {
    const date = addDays(start, 7 * w + 5)
    if (date >= today) continue
    const run = r() < 0.6
    const durationMin = run ? 28 + Math.floor(r() * 15) : 45 + Math.floor(r() * 30)
    cardio.push(newRow<CardioSession>({ date, startedAt: at(date, 9, 30), type: run ? 'run' : 'walk', durationMin, distanceKm: Math.round((run ? durationMin / 5.8 : durationMin / 11) * 10) / 10, kcal: run ? durationMin * 11 : durationMin * 5, kcalEstimated: true, source: 'manual' }))
  }
  await db.cardioSessions.bulkPut(cardio)

  // Weekly reviews for the past weeks.
  const notes = ['Gute Woche, Bankdrücken lief leicht.', 'Viel Stress im Job, trotzdem alle Einheiten geschafft.', 'Abends oft Hunger, mehr Gemüse eingeplant.', 'Schlaf war besser, Energie im Training hoch.', '']
  const checkins: Record<string, unknown> = {}
  for (let w = 0; w < WEEKS; w++) {
    const week = addDays(start, 7 * w)
    if (addDays(week, 6) >= today) continue
    checkins[week] = { week, feeling: 3 + Math.floor(r() * 3), energy: 3 + Math.floor(r() * 3), hunger: 2 + Math.floor(r() * 3), note: notes[w % notes.length], plannedWeek: addDays(week, 7), slots: null, savedAt: at(addDays(week, 6), 19, 0) }
  }
  await setSetting('weekCheckins', checkins as never)

  await setSetting('firstRunAt', at(start, 8, 0))
  await db.settings.put({ key: 'demoSeededAt', value: true, updatedAt: new Date().toISOString() })
  await completeOnboarding(at(start, 8, 0))
}
