import { describe, expect, it } from 'vitest'
import { assistantPrompt, matchByName, parseAssistantReply, sameWeek, type AssistantContext } from './assistant'

const ctx: AssistantContext = {
  today: '2026-12-19',
  now: '14:05',
  nutrition: { kcal: 2300, protein: 190, carbs: 250, fat: 60, eaten: { kcal: 1100, protein: 80, carbs: 120, fat: 30 }, meals: ['Frühstück', 'Mittagessen'] },
  workouts: [
    { date: '2026-12-21', name: 'Oberkörper A', minutes: 60, status: 'geplant', exercises: ['Bankdrücken', 'Rudern am Kabel'] },
    { date: '2026-12-22', name: 'Unterkörper A', minutes: 60, status: 'geplant' },
  ],
  weightKg: 81.4,
  exerciseChoices: ['Bankdrücken', 'Kniebeuge'],
}

describe('assistant prompt', () => {
  it('names today, the coming days, what is left to eat, the workouts and the conversation', () => {
    const p = assistantPrompt(ctx, [{ role: 'user', text: 'Hallo' }, { role: 'assistant', text: 'Hi!' }], 'Verschieb mein Training auf Dienstag')
    expect(p).toContain('Samstag, 2026-12-19, 14:05 Uhr')
    expect(p).toContain('Dienstag, 2026-12-22')
    expect(p).toContain('Noch übrig: 1200 kcal')
    expect(p).toContain('- Montag, 2026-12-21: Oberkörper A, 60 Min, geplant. Übungen: Bankdrücken, Rudern am Kabel')
    expect(p).toContain('- Dienstag, 2026-12-22: Unterkörper A, 60 Min, geplant')
    expect(p).toContain('Übungen zur Auswahl: Bankdrücken, Kniebeuge.')
    expect(p).toContain('Nutzer: Hallo\nDu: Hi!\nNutzer: Verschieb mein Training auf Dienstag')
  })
})

describe('assistant reply', () => {
  it('keeps valid actions and drops the rest', () => {
    const r = parseAssistantReply(
      '```json\n{"reply":"Mach ich.","actions":[{"type":"move_workout","from":"2026-12-21","to":"2026-12-22"},{"type":"log_weight","kg":900},{"type":"sync_calendar"},{"type":"delete_everything"}]}\n```',
    )
    expect(r.reply).toBe('Mach ich.')
    expect(r.actions).toEqual([{ type: 'move_workout', from: '2026-12-21', to: '2026-12-22' }])
    expect(r.unread).toBe(3)
  })

  it('reads food and weight actions', () => {
    const r = parseAssistantReply('{"reply":"Eingetragen.","actions":[{"type":"log_food","text":"zwei Eier und ein Toast","meal":"breakfast"},{"type":"log_weight","kg":81.2}]}')
    expect(r.actions.map((a) => a.type)).toEqual(['log_food', 'log_weight'])
  })

  it('reads foods with their grams, however the model writes them', () => {
    const r = parseAssistantReply('{"reply":"Ich trage ein.","actions":[{"type":"log_food","items":[{"name":"Ei","grams":"120"},{"name":"Vollkornbrot","grams":50.5}],"text":null,"meal":"Frühstück","date":""},{"type":"log_weight","kg":"81,4 kg"},{"type":"log_food","meal":"lunch"}]}')
    expect(r.actions).toEqual([
      { type: 'log_food', items: [{ name: 'Ei', grams: 120 }, { name: 'Vollkornbrot', grams: 50.5 }], meal: 'breakfast' },
      { type: 'log_weight', kg: 81.4 },
    ])
    expect(r.unread).toBe(1)
  })

  it('reads changes for one week, for good and the undo', () => {
    const r = parseAssistantReply('{"reply":"Ok.","actions":[{"type":"undo"},{"type":"move_workout","from":"2026-12-21","to":"2026-12-22","always":true},{"type":"short_week","days":["2026-12-22"],"minutes":10},{"type":"remove_workout","date":"2026-12-22","always":null}]}')
    expect(r.actions).toEqual([{ type: 'undo' }, { type: 'move_workout', from: '2026-12-21', to: '2026-12-22', always: true }, { type: 'short_week', days: ['2026-12-22'], minutes: 15 }, { type: 'remove_workout', date: '2026-12-22' }])
  })

  it('reads plan actions', () => {
    const r = parseAssistantReply(
      JSON.stringify({
        reply: 'Ich baue um.',
        actions: [
          { type: 'add_workout', date: '2026-12-26', focus: ['arms', 'shoulders'], minutes: 45 },
          { type: 'add_workout', date: '2026-12-26', focus: ['wings'] },
          { type: 'remove_workout', date: '2026-12-22' },
          { type: 'plan_week', days: [{ date: '2026-12-28', minutes: 60 }, { date: '2026-12-30' }] },
          { type: 'plan_week', days: [] },
          { type: 'swap_exercise', date: '2026-12-21', exercise: 'Bankdrücken' },
          { type: 'add_exercise', date: '2026-12-21', exercise: 'Kniebeuge', sets: 3 },
          { type: 'remove_exercise', date: '2026-12-21', exercise: 'Rudern' },
        ],
      }),
    )
    expect(r.actions.map((a) => a.type)).toEqual(['add_workout', 'remove_workout', 'plan_week', 'swap_exercise', 'add_exercise', 'remove_exercise'])
  })

  it('falls back to plain text and never throws', () => {
    expect(parseAssistantReply('Klar, gerne!')).toEqual({ reply: 'Klar, gerne!', actions: [], unread: 0 })
    expect(parseAssistantReply('{kaputt').actions).toEqual([])
    expect(parseAssistantReply('{"actions":[{"type":"log_weight","kg":80}]}').reply).toBe('Erledigt.')
  })
})

describe('weeks', () => {
  it('knows Monday to Sunday weeks', () => {
    expect(sameWeek('2026-12-21', '2026-12-27')).toBe(true)
    expect(sameWeek('2026-12-20', '2026-12-21')).toBe(false)
  })
})

describe('exercise names', () => {
  const items = ['Bankdrücken mit Langhantel', 'Schrägbankdrücken mit Kurzhanteln', 'Kniebeuge', 'Rudern am Kabel']
  it('finds the same name, a containing one, then the most shared words', () => {
    expect(matchByName('kniebeuge', items, (x) => x)).toBe('Kniebeuge')
    expect(matchByName('Bankdrücken', items, (x) => x)).toBe('Bankdrücken mit Langhantel')
    expect(matchByName('Rudern mit Kabel', items, (x) => x)).toBe('Rudern am Kabel')
    expect(matchByName('Klimmzüge', items, (x) => x)).toBeNull()
  })
})
