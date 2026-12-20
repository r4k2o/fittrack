import { describe, expect, it } from 'vitest'
import { assistantPrompt, matchByName, parseAssistantReply, sameWeek, shortcutUrl, workoutEvent, type AssistantContext } from './assistant'

const ctx: AssistantContext = {
  today: '2026-12-19',
  now: '14:05',
  nutrition: { kcal: 2300, protein: 190, carbs: 250, fat: 60, eaten: { kcal: 1100, protein: 80, carbs: 120, fat: 30 }, meals: ['Frühstück', 'Mittagessen'] },
  workouts: [
    { date: '2026-12-21', name: 'Oberkörper A', minutes: 60, status: 'geplant', time: '18:00', exercises: ['Bankdrücken', 'Rudern am Kabel'] },
    { date: '2026-12-22', name: 'Unterkörper A', minutes: 60, status: 'geplant', time: null },
  ],
  weightKg: 81.4,
  calendarOn: false,
  exerciseChoices: ['Bankdrücken', 'Kniebeuge'],
}

describe('assistant prompt', () => {
  it('names today, the calendar, what is left to eat, the workouts and the conversation', () => {
    const p = assistantPrompt(ctx, [{ role: 'user', text: 'Hallo' }, { role: 'assistant', text: 'Hi!' }], 'Verschieb mein Training auf Dienstag')
    expect(p).toContain('Samstag, 2026-12-19, 14:05 Uhr')
    expect(p).toContain('Dienstag, 2026-12-22')
    expect(p).toContain('Noch übrig: 1200 kcal')
    expect(p).toContain('- Montag, 2026-12-21: Oberkörper A, 60 Min, geplant, 18:00 Uhr. Übungen: Bankdrücken, Rudern am Kabel')
    expect(p).toContain('- Dienstag, 2026-12-22: Unterkörper A, 60 Min, geplant, ohne Uhrzeit')
    expect(p).toContain('Kalender-Abgleich: aus')
    expect(p).toContain('Übungen zur Auswahl: Bankdrücken, Kniebeuge.')
    expect(p).toContain('Nutzer: Hallo\nDu: Hi!\nNutzer: Verschieb mein Training auf Dienstag')
  })
})

describe('assistant reply', () => {
  it('keeps valid actions and drops the rest', () => {
    const r = parseAssistantReply(
      '```json\n{"reply":"Mach ich.","actions":[{"type":"move_workout","from":"2026-12-21","to":"2026-12-22","time":"19:30"},{"type":"set_workout_time","date":"2026-12-22","time":"25:00"},{"type":"delete_everything"}]}\n```',
    )
    expect(r.reply).toBe('Mach ich.')
    expect(r.actions).toEqual([{ type: 'move_workout', from: '2026-12-21', to: '2026-12-22', time: '19:30' }])
  })

  it('reads food and weight actions', () => {
    const r = parseAssistantReply('{"reply":"Eingetragen.","actions":[{"type":"log_food","text":"zwei Eier und ein Toast","meal":"breakfast"},{"type":"log_weight","kg":81.2}]}')
    expect(r.actions.map((a) => a.type)).toEqual(['log_food', 'log_weight'])
  })

  it('reads plan actions', () => {
    const r = parseAssistantReply(
      JSON.stringify({
        reply: 'Ich baue um.',
        actions: [
          { type: 'add_workout', date: '2026-12-26', focus: ['arms', 'shoulders'], minutes: 45, time: '10:00' },
          { type: 'add_workout', date: '2026-12-26', focus: ['wings'] },
          { type: 'remove_workout', date: '2026-12-22' },
          { type: 'plan_week', days: [{ date: '2026-12-28', minutes: 60 }, { date: '2026-12-30' }] },
          { type: 'plan_week', days: [] },
          { type: 'swap_exercise', date: '2026-12-21', exercise: 'Bankdrücken' },
          { type: 'add_exercise', date: '2026-12-21', exercise: 'Kniebeuge', sets: 3 },
          { type: 'remove_exercise', date: '2026-12-21', exercise: 'Rudern' },
          { type: 'sync_calendar' },
        ],
      }),
    )
    expect(r.actions.map((a) => a.type)).toEqual(['add_workout', 'remove_workout', 'plan_week', 'swap_exercise', 'add_exercise', 'remove_exercise', 'sync_calendar'])
  })

  it('falls back to plain text and never throws', () => {
    expect(parseAssistantReply('Klar, gerne!')).toEqual({ reply: 'Klar, gerne!', actions: [] })
    expect(parseAssistantReply('{kaputt').actions).toEqual([])
    expect(parseAssistantReply('{"actions":[{"type":"log_weight","kg":80}]}').reply).toBe('Erledigt.')
  })
})

describe('calendar', () => {
  it('builds the event from start time and minutes, across midnight too', () => {
    expect(workoutEvent('2026-12-21', '18:00', 75, 'Oberkörper A')).toEqual({ id: 'balance-2026-12-21', action: 'upsert', title: 'Training: Oberkörper A', start: '2026-12-21 18:00', end: '2026-12-21 19:15' })
    expect(workoutEvent('2026-12-21', '23:30', 60, 'Spät').end).toBe('2026-12-22 00:30')
    expect(workoutEvent('2026-12-21', '18:00', 45, 'Arme', 30).end).toBe('2026-12-21 19:15')
  })

  it('passes the changes to the named Shortcut as JSON text', () => {
    const url = shortcutUrl('Balance Kalender', [{ id: 'balance-2026-12-21', action: 'delete' }])
    expect(url.startsWith('shortcuts://run-shortcut?name=Balance%20Kalender&input=text&text=')).toBe(true)
    expect(JSON.parse(decodeURIComponent(url.split('&text=')[1]))).toEqual({ events: [{ id: 'balance-2026-12-21', action: 'delete' }] })
  })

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
