// Apple Health arrives as a file: an Apple Shortcut writes plain lines, one per sample
// or day, and the app parses them. The parser is tolerant: ";", "," or tab between
// fields, ISO or day-first dates, decimal commas, units after the numbers. It returns one
// value per day and metric, workouts, and every line it could not use with a reason.
// Sleep lines from older Shortcuts are passed over in silence: the app no longer uses them.
//
//   steps;2026-11-16;8423[;source]       daily total (per-source totals: the largest wins)
//   weight;2026-11-16 07:02;80.4         first reading of the day; "lb" is converted
//   bodyfat;2026-11-16;0.182             fraction or percent; latest reading of the day
//   workout;2026-11-16 07:00;2026-11-16 07:45;Running;420;8.1    kcal and km optional

import type { CardioType } from '../db'
import { localDay } from './dates'
import { parseLocaleNumber } from './foodImport'

export type HealthMetric = 'steps' | 'weight' | 'bodyFat'

export interface DayMetric {
  type: HealthMetric
  date: string
  value: number
}

export interface HealthWorkout {
  externalId: string
  date: string
  startedAt: string
  durationMin: number
  type: CardioType
  kcal: number | null
  distanceKm: number | null
}

export interface ParsedHealth {
  metrics: DayMetric[]
  workouts: HealthWorkout[]
  skipped: { line: number; text: string; reason: string }[]
  /** Strength workouts are logged in the app itself, so the import leaves them out. */
  strengthWorkouts: number
  fromDate: string | null
  toDate: string | null
}

// ---- dates and numbers -----------------------------------------------------------------

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, mär: 3, mrz: 3, apr: 4, may: 5, mai: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, dez: 12,
}

/**
 * Reads the date (and time, if any) in an ISO string, "16.11.2026, 07:02",
 * "16/11/2026 07:02", "2026-11-16 07:02:11 +0100" or "16 Nov 2026 at 07:02".
 * Without an offset the time is local.
 */
export function parseHealthDate(raw: string): Date | null {
  const s = raw.trim().replace(/\s+at\s+|\s+um\s+|,\s*/gi, ' ')
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/)
  if (m) {
    const [, y, mo, d, h = '0', mi = '0', se = '0', tz] = m
    if (tz) {
      const off = tz === 'Z' ? 'Z' : `${tz.slice(0, 3)}:${tz.slice(-2)}`
      const iso = `${y}-${mo}-${d}T${h.padStart(2, '0')}:${mi}:${se.padStart(2, '0')}${off}`
      const dt = new Date(iso)
      return Number.isNaN(dt.getTime()) ? null : dt
    }
    return validLocal(+y, +mo, +d, +h, +mi, +se)
  }
  m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/)
  if (m) return validLocal(+m[3], +m[2], +m[1], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0))
  m = s.match(/^(\d{1,2})\.?\s+([A-Za-zäÄ]{3})[a-zäÄ]*\.?\s+(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?)?$/)
  if (m) {
    const mo = MONTHS[m[2].toLowerCase()]
    if (mo) return validLocal(+m[3], mo, +m[1], hour24(+(m[4] ?? 0), m[6]), +(m[5] ?? 0), 0)
  }
  // US order: "Nov 16 2026 7:02 AM" (the comma is already gone)
  m = s.match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})\s+(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?)?$/)
  if (m) {
    const mo = MONTHS[m[1].toLowerCase()]
    if (mo) return validLocal(+m[3], mo, +m[2], hour24(+(m[4] ?? 0), m[6]), +(m[5] ?? 0), 0)
  }
  return null
}

function hour24(h: number, ampm?: string): number {
  if (!ampm) return h
  const pm = ampm.toLowerCase() === 'pm'
  return h === 12 ? (pm ? 12 : 0) : pm ? h + 12 : h
}

function validLocal(y: number, mo: number, d: number, h: number, mi: number, s: number): Date | null {
  const dt = new Date(y, mo - 1, d, h, mi, s)
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? dt : null
}

/** "80,4 kg" → 80.4; "8 423" → 8423; "176 lb" → 79.8 when `lbToKg`; "8.423" → 8423 for counts. */
function parseValue(raw: string, opts: { lbToKg?: boolean; count?: boolean } = {}): number | null {
  const text = raw.trim().toLowerCase()
  const lb = /\b(lb|lbs|pound|pounds)\b/.test(text)
  let digits = text.replace(/[^\d.,\-\s]/g, '').trim().replace(/\s+/g, '')
  if (opts.count && /^\d{1,3}([.,]\d{3})+$/.test(digits)) digits = digits.replace(/[.,]/g, '')
  const num = parseLocaleNumber(digits)
  if (num == null || !Number.isFinite(num)) return null
  return lb && opts.lbToKg ? num * 0.45359237 : num
}

const WORKOUT_TYPES: [RegExp, CardioType | 'strength'][] = [
  [/strength|kraft|weightlifting|gewichtheben/, 'strength'],
  [/run|lauf|jog/, 'run'],
  [/cycl|bik|rad|spin/, 'cycle'],
  [/row|rud/, 'row'],
  [/swim|schwimm/, 'swim'],
  [/walk|hik|geh|wander/, 'walk'],
  [/ellipt|crosstrainer/, 'elliptical'],
  [/stair|trepp|step/, 'stairs'],
  [/soccer|football|fußball|fussball|basketball|tennis|squash|badminton|volley|handball|hockey|rugby|padel|sport/, 'sport'],
]

export function workoutType(raw: string): CardioType | 'strength' {
  const k = raw.toLowerCase().replace(/^hkworkoutactivitytype/, '')
  for (const [re, t] of WORKOUT_TYPES) if (re.test(k)) return t
  return 'other'
}

// ---- parsing ---------------------------------------------------------------------------

const KIND: Record<string, 'steps' | 'weight' | 'bodyFat' | 'sleep' | 'workout'> = {
  steps: 'steps', schritte: 'steps', stepcount: 'steps',
  weight: 'weight', gewicht: 'weight', bodymass: 'weight',
  bodyfat: 'bodyFat', körperfett: 'bodyFat', korperfett: 'bodyFat', bodyfatpercentage: 'bodyFat', fat: 'bodyFat',
  sleep: 'sleep', schlaf: 'sleep', sleepanalysis: 'sleep',
  workout: 'workout', training: 'workout',
  sleepscore: 'sleep', schlafwert: 'sleep',
}

function splitLine(line: string): string[] {
  const sep = line.includes(';') ? ';' : line.includes('\t') ? '\t' : ','
  return line.split(sep).map((x) => x.trim().replace(/^"(.*)"$/, '$1'))
}

/** A stable id for a workout, so importing the same period twice adds nothing. */
function workoutId(start: Date, type: string): string {
  return `health:${start.toISOString().slice(0, 16)}:${type}`
}

export function parseHealthLines(text: string): ParsedHealth {
  const skipped: ParsedHealth['skipped'] = []
  const steps = new Map<string, Map<string, number>>() // date → source → sum
  const weights = new Map<string, { at: number; order: number; value: number }>()
  const fats = new Map<string, { at: number; order: number; value: number }>()
  const workouts = new Map<string, HealthWorkout>()
  let strength = 0
  let order = 0

  const lines = text.replace(/^﻿/, '').split(/\r?\n/)
  lines.forEach((raw, i) => {
    const line = raw.trim()
    if (!line || line.startsWith('#')) return
    const parts = splitLine(line)
    const kind = KIND[parts[0].toLowerCase().replace(/[^a-zäöü]/g, '')]
    const skip = (reason: string) => skipped.push({ line: i + 1, text: line.slice(0, 80), reason })
    if (!kind) {
      if (i === 0 && /type|metric|typ/i.test(parts[0])) return // a header row
      return skip('unbekannter Wert')
    }
    order++
    if (kind === 'sleep') return
    if (kind === 'workout') {
      const start = parseHealthDate(parts[1] ?? '')
      const end = parseHealthDate(parts[2] ?? '')
      if (!start || !end || end <= start) return skip('Trainingszeiten nicht lesbar')
      const t = workoutType(parts[3] ?? '')
      if (t === 'strength') {
        strength++
        return
      }
      const kcal = parts[4] ? parseValue(parts[4]) : null
      const km = parts[5] ? parseValue(parts[5]) : null
      const id = workoutId(start, t)
      workouts.set(id, {
        externalId: id,
        date: localDay(start),
        startedAt: start.toISOString(),
        durationMin: Math.round((end.getTime() - start.getTime()) / 60000),
        type: t,
        kcal: kcal != null && kcal > 0 ? Math.round(kcal) : null,
        distanceKm: km != null && km > 0 ? Math.round(km * 100) / 100 : null,
      })
      return
    }
    const at = parseHealthDate(parts[1] ?? '')
    if (!at) return skip('Datum nicht lesbar')
    const date = localDay(at)
    const value = parseValue(parts[2] ?? '', { lbToKg: kind === 'weight', count: kind === 'steps' })
    if (value == null) return skip('Wert nicht lesbar')
    if (kind === 'steps') {
      if (value < 0 || value > 200000) return skip('Schritte außerhalb des Bereichs')
      const source = parts[3] ?? ''
      const bySource = steps.get(date) ?? new Map<string, number>()
      bySource.set(source, (bySource.get(source) ?? 0) + value)
      steps.set(date, bySource)
    } else if (kind === 'weight') {
      if (value < 20 || value > 400) return skip('Gewicht außerhalb des Bereichs')
      const prev = weights.get(date)
      // first reading of the day: earliest time, or the first line when times tie
      if (!prev || at.getTime() < prev.at) weights.set(date, { at: at.getTime(), order, value })
    } else if (kind === 'bodyFat') {
      const pct = value <= 1 ? value * 100 : value
      if (pct < 2 || pct > 70) return skip('Körperfett außerhalb des Bereichs')
      const prev = fats.get(date)
      if (!prev || at.getTime() >= prev.at) fats.set(date, { at: at.getTime(), order, value: pct })
    }
  })

  const metrics: DayMetric[] = []
  for (const [date, bySource] of steps) metrics.push({ type: 'steps', date, value: Math.round(Math.max(...bySource.values())) })
  for (const [date, w] of weights) metrics.push({ type: 'weight', date, value: Math.round(w.value * 100) / 100 })
  for (const [date, f] of fats) metrics.push({ type: 'bodyFat', date, value: Math.round(f.value * 10) / 10 })
  metrics.sort((a, b) => a.date.localeCompare(b.date) || a.type.localeCompare(b.type))

  const dates = [...metrics.map((m) => m.date), ...[...workouts.values()].map((w) => w.date)].sort()
  return {
    metrics,
    workouts: [...workouts.values()].sort((a, b) => a.startedAt.localeCompare(b.startedAt)),
    skipped,
    strengthWorkouts: strength,
    fromDate: dates[0] ?? null,
    toDate: dates.at(-1) ?? null,
  }
}
