// Weekly volume in hard sets per muscle group, and the spacing rule between sessions.
//
// A set counts 1 for each group its exercise mainly trains and 0.5 for each group that
// assists: a bench press set is 1 for chest and 0.5 each for triceps and shoulders.
// Counting assisting sets as half fitted the data best in Pelland et al., Sports
// Medicine 2025. Calves and abs get no half credit: squats and presses list them as
// helpers, but nobody trains them there.

import type { Exercise, Muscle } from '../db'

export type Group = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'abs'

/** Bigger groups first; also the order of the volume bars. */
export const GROUPS: readonly Group[] = ['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes', 'biceps', 'triceps', 'calves', 'abs']

export const GROUP_LABEL: Record<Group, string> = {
  chest: 'Brust',
  back: 'Rücken',
  shoulders: 'Schultern',
  biceps: 'Bizeps',
  triceps: 'Trizeps',
  quads: 'Quadrizeps',
  hamstrings: 'Beinbeuger',
  glutes: 'Gesäß',
  calves: 'Waden',
  abs: 'Bauch',
}

/** Hard sets per muscle and week past which more adds little. */
export const VOLUME_CEILING = 20
/** About the least that still builds muscle (Pelland et al. 2025, Iversen et al. 2021); below it is worth a hint. */
export const VOLUME_MINIMUM = 4

const MUSCLE_GROUP: Partial<Record<Muscle, Group>> = {
  chest: 'chest',
  lats: 'back',
  midBack: 'back',
  shoulders: 'shoulders',
  biceps: 'biceps',
  triceps: 'triceps',
  quads: 'quads',
  hamstrings: 'hamstrings',
  glutes: 'glutes',
  calves: 'calves',
  abs: 'abs',
}

const NO_HALF_CREDIT: ReadonlySet<Group> = new Set(['calves', 'abs'])

export type Credits = Partial<Record<Group, number>>
export type Volume = Record<Group, number>

/** Credit per set for each group the exercise trains: 1 for primary, 0.5 for assisting. */
export function groupCredits(ex: Pick<Exercise, 'primary' | 'secondary'>): Credits {
  const out: Credits = {}
  for (const m of ex.primary) {
    const g = MUSCLE_GROUP[m]
    if (g) out[g] = 1
  }
  for (const m of ex.secondary) {
    const g = MUSCLE_GROUP[m]
    if (g && !NO_HALF_CREDIT.has(g) && out[g] == null) out[g] = 0.5
  }
  return out
}

/** Groups the exercise trains directly; these decide spacing. */
export function primaryGroups(ex: Pick<Exercise, 'primary'>): Group[] {
  const out: Group[] = []
  for (const m of ex.primary) {
    const g = MUSCLE_GROUP[m]
    if (g && !out.includes(g)) out.push(g)
  }
  return out
}

export function emptyVolume(): Volume {
  return { chest: 0, back: 0, shoulders: 0, biceps: 0, triceps: 0, quads: 0, hamstrings: 0, glutes: 0, calves: 0, abs: 0 }
}

export function addCredits(v: Volume, credits: Credits, sets: number): Volume {
  for (const g of GROUPS) {
    const c = credits[g]
    if (c) v[g] += c * sets
  }
  return v
}

/** Weekly sets per group for a list of (exercise, sets) pairs. */
export function volumeOf(items: Iterable<{ exercise: Pick<Exercise, 'primary' | 'secondary'> | undefined; sets: number }>): Volume {
  const v = emptyVolume()
  for (const it of items) if (it.exercise) addCredits(v, groupCredits(it.exercise), it.sets)
  return v
}

/** Days between two weekdays (0 = Monday) going round the week: 0 to 3. */
export function weekdayGap(a: number, b: number): number {
  const d = Math.abs(a - b) % 7
  return Math.min(d, 7 - d)
}

export const WEEKDAY_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
export const WEEKDAY_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']

export interface SpacingIssue {
  group: Group
  /** Indices of the two plan days. */
  days: [number, number]
}

/**
 * Sessions that train the same group directly less than 48 hours apart, i.e. on
 * neighbouring weekdays or the same one. Days without a weekday are left out.
 */
export function spacingIssues(days: readonly { weekday?: number | null; groups: ReadonlySet<Group> }[]): SpacingIssue[] {
  const out: SpacingIssue[] = []
  for (let i = 0; i < days.length; i++) {
    for (let j = i + 1; j < days.length; j++) {
      const a = days[i]
      const b = days[j]
      if (a.weekday == null || b.weekday == null || weekdayGap(a.weekday, b.weekday) >= 2) continue
      for (const g of GROUPS) if (a.groups.has(g) && b.groups.has(g)) out.push({ group: g, days: [i, j] })
    }
  }
  return out
}

// ---- Time ---------------------------------------------------------------------------
//
// The plan's time model: a set takes a minute of work and set-up plus its rest, so 4
// minutes on a compound with 3 minutes of rest and 3 on isolation with 2, plus 5 minutes
// of warm-up. In a superset the two sets follow each other and share the longer rest.

export const WARM_UP_MIN = 5

export function countsAsCompound(ex: Pick<Exercise, 'compound' | 'pattern'>): boolean {
  return ex.compound && ex.pattern !== 'isolation'
}

export interface TimedItem {
  id: string
  compound: boolean
  sets: number
  pairWith?: string | null
  restSec?: number
}

/** Seconds of rest where nothing else is set. */
const restOf = (it: Pick<TimedItem, 'compound' | 'restSec'>): number => it.restSec ?? (it.compound ? 180 : 120)

/** Minutes one set takes, rest included. */
export function setMinutes(it: Pick<TimedItem, 'compound' | 'restSec'>): number {
  return 1 + restOf(it) / 60
}

export function sessionMinutes(items: readonly TimedItem[]): number {
  if (items.length === 0) return 0
  const byId = new Map(items.map((i) => [i.id, i]))
  const done = new Set<string>()
  let total = WARM_UP_MIN
  for (const it of items) {
    if (done.has(it.id)) continue
    done.add(it.id)
    const per = setMinutes(it)
    const partner = it.pairWith ? byId.get(it.pairWith) : undefined
    if (partner && !done.has(partner.id) && partner.pairWith === it.id) {
      done.add(partner.id)
      const perB = setMinutes(partner)
      const rounds = Math.min(it.sets, partner.sets)
      total += rounds * (Math.max(per, perB) + 1) + (it.sets - rounds) * per + (partner.sets - rounds) * perB
    } else {
      total += it.sets * per
    }
  }
  return Math.round(total)
}
