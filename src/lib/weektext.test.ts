import { describe, expect, it } from 'vitest'
import { hasFacts, localWeekText, parseWeekText, weekFactLines, weekTextPrompt, type WeekFacts } from './weektext'

const facts: WeekFacts = {
  workouts: 3,
  planned: 3,
  sets: 38,
  strength: 2.4,
  goal: 'bulk',
  review: { weightChangeKg: 0.2, status: 'on', wait: null, adherence: { logged: 6, onTarget: 4 }, lowGroups: [], avgSteps: 8200, cardioMin: 0, trained: true },
  food: { days: 6, kcal: 2710, kcalTarget: 2800, protein: 120, proteinTarget: 150 },
}
const empty: WeekFacts = { ...facts, workouts: 0, planned: null, sets: 0, strength: null, food: null, review: { ...facts.review, weightChangeKg: null, status: null, adherence: null, trained: false } }

describe('the week in words', () => {
  it('gives the model the figures and nothing else', () => {
    const prompt = weekTextPrompt(facts)
    expect(prompt).toContain('Trainings: 3 von 3 geplanten, 38 Sätze')
    expect(prompt).toContain('Kraft in den letzten 4 Wochen: +2,4 %')
    expect(prompt).toContain('120 g Eiweiß (Ziel 150)')
    expect(weekFactLines(empty)).toEqual(['Ziel: Muskeln aufbauen', 'Trainings: 0', 'Essen: nichts erfasst', 'Schritte am Tag: 8200'])
  })

  it('reads the reply, also wrapped in a fence, and keeps three sentences', () => {
    expect(parseWeekText('```json\n{"text":"Drei Trainings, stark. Die Kraft steigt um 2,4 %. Achte auf Eiweiß. Und noch etwas.","quote":"„Weiter so.“"}\n```')).toEqual({
      text: 'Drei Trainings, stark. Die Kraft steigt um 2,4 %. Achte auf Eiweiß.',
      quote: 'Weiter so.',
    })
    expect(parseWeekText('Gern!')).toBeNull()
    expect(parseWeekText('{"text":"kurz"}')).toBeNull()
  })

  it('writes its own sentences without a model', () => {
    const { text, quote } = localWeekText(facts, '2026-12-14')
    expect(text).toBe('Du hast alle 3 geplanten Trainings geschafft. Deine Kraft ist in vier Wochen um 2,4 % gestiegen. Beim Eiweiß fehlen im Schnitt 30 g am Tag.')
    expect(quote.length).toBeGreaterThan(5)
    expect(localWeekText(facts, '2026-12-14').quote).toBe(quote)
    expect(localWeekText({ ...facts, planned: 4, strength: null, review: { ...facts.review, status: 'fast', weightChangeKg: -0.9 } }, '2026-12-14').text).toContain('Du hast 3 von 4 geplanten Trainings geschafft. Dein Gewicht im Wochenschnitt (-0,9 kg) liegt über dem empfohlenen Tempo.')
  })

  it('has nothing to say about an empty week', () => {
    expect(hasFacts(empty)).toBe(false)
    expect(hasFacts(facts)).toBe(true)
  })
})
