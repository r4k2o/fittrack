// The training plan model: seven answers become a split, a weekly schedule and a
// prescription per exercise. Deterministic, offline, and built on the evidence for
// muscle growth as of 2026 (sources in docs/trainingsmodell.md):
//
// 1. Few sets, done hard: two per exercise. Two to three sets build about as much as four
//    to six (Krieger 2010), and the first two are the ones a muscle still does fresh. At
//    most one exercise per session gets a third, never a heavy leg lift; with a strength
//    goal it is the heavy first lift.
// 2. Rest is 3 minutes on compounds and 2 on isolation, so the second set keeps its reps.
//    No supersets: they would take that rest away. Pairing by hand stays possible.
// 3. At most seven exercises, fewer when the time is short: about five in 45 minutes and
//    three in 30.
// 4. Volume has diminishing returns, so what is left after a day's fixed movements goes to
//    the muscle that gains most from it per minute. Growth follows the square root of
//    weekly sets; an assisting muscle gets half a set. The aim is 8 to 12 sets per muscle
//    and week, 4 more for a priority muscle; about 4 is the least that still builds.
// 5. Every muscle is trained at least twice a week where the days allow it.
// 6. Each day starts from its anchor movements (squat, hinge, pushes, pulls, then the
//    muscles compounds miss: side delts, hamstring curls, arms). Short days keep the
//    first ones, because compounds train more muscle per minute.
// 7. Exercises are ranked by how well they load the muscle, long muscle lengths first
//    where studies favour them (overhead triceps, seated leg curls), and by how easily
//    they progress. Free weights and machines build the same muscle, so beginners start
//    on the guided ones. Two exercises per muscle alternate over the week and then stay.
// 8. Effort does the work, not the load: 6–10 reps on the first lift, 8–12 on other
//    compounds, 10–15 or 12–20 on isolation, stopping one rep short of failure.

import type { Equipment, Exercise, Experience, Joint } from '../db'
import { DEFAULT_LOAD_STEP } from './training'
import {
  addCredits,
  countsAsCompound,
  emptyVolume,
  GROUP_LABEL,
  GROUPS,
  groupCredits,
  primaryGroups,
  sessionMinutes,
  setMinutes,
  VOLUME_CEILING,
  VOLUME_MINIMUM,
  weekdayGap,
  type Credits,
  type Group,
  type Volume,
} from './volume'

export const GENERATOR_VERSION = 3

export type EquipmentChoice = 'full' | 'barbell' | 'dumbbell' | 'machines' | 'bodyweight'
export type PlanGoal = 'muscle' | 'strength' | 'cut'
export type DayKind = 'full' | 'upper' | 'lower' | 'push' | 'pull' | 'legs'
/** The movements a session is built from: compounds first, then single-muscle work. */
export type Movement =
  | 'squat'
  | 'lunge'
  | 'hinge'
  | 'hip'
  | 'hpush'
  | 'incline'
  | 'vpush'
  | 'hpull'
  | 'vpull'
  | 'fly'
  | 'lateral'
  | 'rear'
  | 'curl'
  | 'triceps'
  | 'legext'
  | 'legcurl'
  | 'calves'
  | 'abs'
export type SplitKey = 'full-body' | 'upper-lower' | 'upper-lower-ppl' | 'ppl' | 'upper' | 'push-pull' | 'lower'
/** Body regions a plan can leave out entirely, e.g. no legs gives an upper-body plan. */
export type Region = 'legs' | 'chest' | 'back' | 'shoulders' | 'arms' | 'abs'
export type Role = 'main' | 'compound' | 'accessory'

export interface PlanAnswers {
  daysPerWeek: number
  minutes: number
  experience: Experience
  equipment: EquipmentChoice
  injuries: Joint[]
  goal: PlanGoal
  /** Up to two groups that get extra weekly sets. */
  priority: Group[]
  /** Regions to leave out: no target, no direct work, and a split without them. */
  exclude?: Region[]
  /** One weekday per training day, 0 = Monday. The default spreads the days 48 hours apart. */
  weekdays?: number[]
  /**
   * Minutes per training day, in the order of the sorted weekdays (set by the weekly
   * planning). Without it every day gets `minutes`.
   */
  dayMinutes?: number[]
}

export type PlannerExercise = Pick<
  Exercise,
  'id' | 'name' | 'primary' | 'secondary' | 'equipment' | 'pattern' | 'jointStress' | 'compound' | 'unit' | 'level'
>

export interface PlannedExercise {
  /** Identifies the row within the generated plan. */
  key: string
  exerciseId: string
  sets: number
  repMin: number
  repMax: number
  targetRir: number
  restSec: number
  role: Role
}

export interface PlannedDay {
  name: string
  kind: DayKind
  weekday: number
  exercises: PlannedExercise[]
  minutes: number
}

export type NoteKind = 'shortfall' | 'cut' | 'injury' | 'strength'

export interface PlanNote {
  kind: NoteKind
  group?: Group
  text: string
}

export interface GeneratedPlan {
  name: string
  split: SplitKey
  daysPerWeek: number
  answers: PlanAnswers
  generatorVersion: number
  days: PlannedDay[]
  volume: Volume
  targets: Volume
  notes: PlanNote[]
}

// ---- Questionnaire options ------------------------------------------------------------

export const DAYS_OPTIONS = [2, 3, 4, 5, 6] as const
export const MINUTES_OPTIONS = [30, 45, 60] as const
/** Time choices per day in the weekly planning: a short day is allowed there. */
export const DAY_MINUTES_OPTIONS = [20, 30, 45, 60] as const

export const EXPERIENCE_OPTIONS: readonly { value: Experience; label: string }[] = [
  { value: 'beginner', label: 'Unter 1 Jahr' },
  { value: 'intermediate', label: '1–3 Jahre' },
  { value: 'advanced', label: 'Über 3 Jahre' },
]

export const EQUIPMENT_CHOICES: Record<EquipmentChoice, { label: string; hint: string; allowed: readonly Equipment[] }> = {
  full: {
    label: 'Gym',
    hint: 'Alles da: Hanteln, Kabelzug und Maschinen',
    allowed: ['barbell', 'ezbar', 'trapbar', 'dumbbell', 'kettlebell', 'cable', 'machine', 'smith', 'bodyweight', 'band', 'other'],
  },
  barbell: { label: 'Home-Gym mit Langhantel', hint: 'Langhantel, Rack und Bank', allowed: ['barbell', 'ezbar', 'bodyweight', 'band'] },
  dumbbell: { label: 'Zuhause mit Kurzhanteln', hint: 'Kurzhanteln und Bank, gern auch Kettlebells', allowed: ['dumbbell', 'kettlebell', 'bodyweight', 'band'] },
  machines: { label: 'Nur Maschinen', hint: 'Zum Beispiel ein Studio ohne freie Gewichte', allowed: ['machine', 'cable', 'smith'] },
  bodyweight: { label: 'Ohne Geräte', hint: 'Nur Körpergewicht, gern mit Bändern', allowed: ['bodyweight', 'band'] },
}

export const PLAN_GOALS: Record<PlanGoal, { label: string; hint: string }> = {
  muscle: { label: 'Muskelaufbau', hint: 'Etwa 8–12 Sätze pro Muskel und Woche' },
  strength: { label: 'Kraft', hint: 'Zuerst eine schwere Übung mit 3–6 Wiederholungen' },
  cut: { label: 'Muskeln halten in der Diät', hint: 'Etwa 8 Sätze pro Muskel und Woche' },
}

export const JOINTS: readonly Joint[] = ['shoulder', 'elbow', 'wrist', 'lowerBack', 'hip', 'knee']

export const JOINT_LABEL: Record<Joint, string> = {
  shoulder: 'Schulter',
  elbow: 'Ellbogen',
  wrist: 'Handgelenk',
  lowerBack: 'Unterer Rücken',
  hip: 'Hüfte',
  knee: 'Knie',
}

export const REGIONS: readonly Region[] = ['legs', 'chest', 'back', 'shoulders', 'arms', 'abs']

export const REGION_LABEL: Record<Region, string> = {
  legs: 'Beine',
  chest: 'Brust',
  back: 'Rücken',
  shoulders: 'Schultern',
  arms: 'Arme',
  abs: 'Bauch',
}

export const REGION_GROUPS: Record<Region, readonly Group[]> = {
  legs: ['quads', 'hamstrings', 'glutes', 'calves'],
  chest: ['chest'],
  back: ['back'],
  shoulders: ['shoulders'],
  arms: ['biceps', 'triceps'],
  abs: ['abs'],
}

export function excludedGroups(exclude: readonly Region[] | undefined): Set<Group> {
  return new Set((exclude ?? []).flatMap((r) => REGION_GROUPS[r]))
}

/** Default weekdays (0 = Monday): every pair of sessions for the same muscle 48 hours apart. */
export const DEFAULT_WEEKDAYS: Record<number, readonly number[]> = {
  1: [2],
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 4, 5],
  6: [0, 1, 2, 3, 4, 5],
}

export const PRIORITY_EXTRA_SETS = 4
/** Sets per exercise, and the one exercise per session that may get another. */
export const SETS_PER_EXERCISE = 2
export const MOST_SETS = 3
/** More exercises than this and the last ones are done tired. */
export const MAX_EXERCISES = 7

// ---- Splits ---------------------------------------------------------------------------

interface DayTemplate {
  name: string
  kind: DayKind
  /** The day's movements in order of importance; a short day keeps the first ones. */
  anchors: readonly Movement[]
}

const FULL_A: DayTemplate = { name: 'Ganzkörper A', kind: 'full', anchors: ['squat', 'hpush', 'hpull', 'legcurl', 'lateral', 'triceps', 'calves'] }
const FULL_B: DayTemplate = { name: 'Ganzkörper B', kind: 'full', anchors: ['hinge', 'incline', 'vpull', 'legext', 'vpush', 'curl', 'abs'] }
const FULL_C: DayTemplate = { name: 'Ganzkörper C', kind: 'full', anchors: ['lunge', 'hpush', 'hpull', 'hip', 'legext', 'curl', 'triceps'] }
const UPPER_A: DayTemplate = { name: 'Oberkörper A', kind: 'upper', anchors: ['hpush', 'hpull', 'vpush', 'vpull', 'lateral', 'triceps', 'fly'] }
const LOWER_A: DayTemplate = { name: 'Unterkörper A', kind: 'lower', anchors: ['squat', 'hinge', 'legext', 'legcurl', 'calves', 'abs'] }
const UPPER_B: DayTemplate = { name: 'Oberkörper B', kind: 'upper', anchors: ['incline', 'vpull', 'hpull', 'curl', 'triceps', 'lateral', 'fly'] }
const LOWER_B: DayTemplate = { name: 'Unterkörper B', kind: 'lower', anchors: ['hinge', 'lunge', 'hip', 'legcurl', 'calves', 'abs'] }
const PUSH_A: DayTemplate = { name: 'Push A', kind: 'push', anchors: ['hpush', 'vpush', 'fly', 'lateral', 'triceps'] }
const PULL_A: DayTemplate = { name: 'Pull A', kind: 'pull', anchors: ['vpull', 'hpull', 'rear', 'curl'] }
const LEGS_A: DayTemplate = { name: 'Beine A', kind: 'legs', anchors: ['squat', 'hinge', 'legext', 'legcurl', 'calves', 'abs'] }
const PUSH_B: DayTemplate = { name: 'Push B', kind: 'push', anchors: ['incline', 'vpush', 'lateral', 'triceps'] }
const PULL_B: DayTemplate = { name: 'Pull B', kind: 'pull', anchors: ['hpull', 'vpull', 'rear', 'curl'] }
const LEGS_B: DayTemplate = { name: 'Beine B', kind: 'legs', anchors: ['hinge', 'lunge', 'hip', 'legcurl', 'calves', 'abs'] }
const UPPER_C: DayTemplate = { name: 'Oberkörper C', kind: 'upper', anchors: ['incline', 'hpull', 'vpush', 'vpull', 'curl', 'lateral', 'triceps'] }
const LOWER_C: DayTemplate = { name: 'Unterkörper C', kind: 'lower', anchors: ['squat', 'hip', 'legcurl', 'legext', 'calves'] }
const PUSH_C: DayTemplate = { name: 'Push C', kind: 'push', anchors: ['hpush', 'incline', 'lateral', 'triceps'] }

export const SPLITS: Record<number, { key: SplitKey; label: string; days: readonly DayTemplate[] }> = {
  1: { key: 'full-body', label: 'Ganzkörper', days: [{ ...FULL_A, name: 'Ganzkörper' }] },
  2: { key: 'full-body', label: 'Ganzkörper', days: [FULL_A, FULL_B] },
  3: { key: 'full-body', label: 'Ganzkörper', days: [FULL_A, FULL_B, FULL_C] },
  4: { key: 'upper-lower', label: 'Ober- / Unterkörper', days: [UPPER_A, LOWER_A, UPPER_B, LOWER_B] },
  5: {
    key: 'upper-lower-ppl',
    label: 'Ober-, Unterkörper, Push, Pull, Beine',
    days: [
      { ...UPPER_A, name: 'Oberkörper' },
      { ...LOWER_A, name: 'Unterkörper' },
      { ...PUSH_B, name: 'Push' },
      { ...PULL_A, name: 'Pull' },
      { ...LEGS_B, name: 'Beine' },
    ],
  },
  6: { key: 'ppl', label: 'Push, Pull, Beine', days: [PUSH_A, PULL_A, LEGS_A, PUSH_B, PULL_B, LEGS_B] },
}

type Split = { key: SplitKey; label: string; days: readonly DayTemplate[]; weekdays: readonly number[]; note?: string }

/** Upper body only (legs left out): full upper days up to three a week, then push and pull alternating. */
const UPPER_SPLITS: Record<number, Split> = {
  1: { key: 'upper', label: 'Oberkörper', days: [{ ...UPPER_A, name: 'Oberkörper' }], weekdays: [2] },
  2: { key: 'upper', label: 'Oberkörper', days: [UPPER_A, UPPER_B], weekdays: [0, 3] },
  3: { key: 'upper', label: 'Oberkörper', days: [UPPER_A, UPPER_B, UPPER_C], weekdays: [0, 2, 4] },
  4: { key: 'push-pull', label: 'Push / Pull', days: [PUSH_A, PULL_A, PUSH_B, PULL_B], weekdays: [0, 1, 3, 4] },
  5: { key: 'push-pull', label: 'Push / Pull', days: [PUSH_A, PULL_A, PUSH_B, PULL_B, PUSH_C], weekdays: [0, 1, 2, 3, 4] },
  6: { key: 'push-pull', label: 'Push / Pull', days: [PUSH_A, PULL_A, PUSH_B, PULL_B, PUSH_C, { ...PULL_A, name: 'Pull C' }], weekdays: [0, 1, 2, 3, 4, 5] },
}

/** Legs only: more than three days a week leave no 48 hours between sessions. */
const LOWER_SPLITS: Record<number, Split> = {
  1: { key: 'lower', label: 'Unterkörper', days: [{ ...LOWER_A, name: 'Unterkörper' }], weekdays: [2] },
  2: { key: 'lower', label: 'Unterkörper', days: [LOWER_A, LOWER_B], weekdays: [0, 3] },
  3: { key: 'lower', label: 'Unterkörper', days: [LOWER_A, LOWER_B, LOWER_C], weekdays: [0, 2, 4] },
}

/** The split for the answers: full, upper-only when legs are left out, lower-only when the upper body is. */
export function splitFor(a: Pick<PlanAnswers, 'daysPerWeek' | 'exclude'>): Split {
  const out = new Set(a.exclude ?? [])
  const upperOut = out.has('chest') && out.has('back') && out.has('shoulders') && out.has('arms')
  if (out.has('legs') && !upperOut) return UPPER_SPLITS[a.daysPerWeek]
  if (upperOut && !out.has('legs')) {
    const s = LOWER_SPLITS[Math.min(3, a.daysPerWeek)]
    return a.daysPerWeek > 3 ? { ...s, note: 'Nur Beine: Mehr als 3 Einheiten pro Woche ließen keine 48 Stunden Pause, daher 3.' } : s
  }
  return { ...SPLITS[a.daysPerWeek], weekdays: DEFAULT_WEEKDAYS[a.daysPerWeek] }
}

/** Which group a movement is for; it is skipped when that group is left out. */
const MOVEMENT_GROUP: Record<Movement, Group> = {
  squat: 'quads',
  lunge: 'quads',
  hinge: 'hamstrings',
  hip: 'glutes',
  hpush: 'chest',
  incline: 'chest',
  vpush: 'shoulders',
  hpull: 'back',
  vpull: 'back',
  fly: 'chest',
  lateral: 'shoulders',
  rear: 'shoulders',
  curl: 'biceps',
  triceps: 'triceps',
  legext: 'quads',
  legcurl: 'hamstrings',
  calves: 'calves',
  abs: 'abs',
}

const UPPER_MOVES: readonly Movement[] = ['hpush', 'incline', 'vpush', 'hpull', 'vpull', 'fly', 'lateral', 'rear', 'curl', 'triceps', 'abs']
const LOWER_MOVES: readonly Movement[] = ['squat', 'lunge', 'hinge', 'hip', 'legext', 'legcurl', 'calves', 'abs']

/** What may be added to a day beyond its anchors. */
const KIND_MOVES: Record<DayKind, readonly Movement[]> = {
  full: [...new Set([...LOWER_MOVES, ...UPPER_MOVES])],
  upper: UPPER_MOVES,
  lower: LOWER_MOVES,
  push: ['hpush', 'incline', 'vpush', 'fly', 'lateral', 'triceps', 'abs'],
  pull: ['hpull', 'vpull', 'rear', 'curl', 'abs'],
  legs: LOWER_MOVES,
}

// ---- Exercise ranking -------------------------------------------------------------------

const ids = (list: readonly string[]): readonly string[] => list.map((id) => (id.startsWith('ft:') ? id : `fedb:${id}`))

/** Best first. A movement takes the first exercise that fits; the week's days alternate. */
const MOVEMENT_EXERCISES: Record<Movement, readonly string[]> = {
  squat: ids(['Barbell_Squat', 'Leg_Press', 'Hack_Squat', 'Smith_Machine_Squat', 'Goblet_Squat', 'Dumbbell_Squat', 'Front_Barbell_Squat', 'Box_Squat', 'Squats_-_With_Bands', 'Bodyweight_Squat']),
  lunge: ids([
    'ft:bulgarian_split_squat',
    'Leg_Press',
    'Hack_Squat',
    'Split_Squat_with_Dumbbells',
    'Dumbbell_Rear_Lunge',
    'Dumbbell_Lunges',
    'Barbell_Lunge',
    'Barbell_Walking_Lunge',
    'Dumbbell_Step_Ups',
    'ft:leg_press_single_leg',
    'ft:bodyweight_split_squat',
    'ft:bodyweight_reverse_lunge',
  ]),
  // Stretch under load and less fatigue than pulling from the floor.
  hinge: ids([
    'Romanian_Deadlift',
    'Stiff-Legged_Dumbbell_Deadlift',
    'Stiff-Legged_Barbell_Deadlift',
    'Good_Morning',
    'Pull_Through',
    'ft:kettlebell_swing',
    'ft:single_leg_rdl',
    'Band_Good_Morning',
    'Hyperextensions_Back_Extensions',
    'Barbell_Deadlift',
    'Trap_Bar_Deadlift',
  ]),
  hip: ids(['Barbell_Hip_Thrust', 'ft:machine_hip_thrust', 'ft:dumbbell_hip_thrust', 'Barbell_Glute_Bridge', 'Pull_Through', 'One-Legged_Cable_Kickback', 'Single_Leg_Glute_Bridge', 'Butt_Lift_Bridge']),
  hpush: ids([
    'Barbell_Bench_Press_-_Medium_Grip',
    'Dumbbell_Bench_Press',
    'Machine_Bench_Press',
    'Leverage_Chest_Press',
    'Smith_Machine_Bench_Press',
    'Cable_Chest_Press',
    'Pushups',
    'Dips_-_Chest_Version',
    'Dumbbell_Bench_Press_with_Neutral_Grip',
    'Push-Ups_With_Feet_Elevated',
    'Bench_Press_-_With_Bands',
    'Incline_Push-Up',
    'Dumbbell_Floor_Press',
    'Floor_Press',
  ]),
  incline: ids(['Incline_Dumbbell_Press', 'Barbell_Incline_Bench_Press_-_Medium_Grip', 'Leverage_Incline_Chest_Press', 'Smith_Machine_Incline_Bench_Press', 'Push-Ups_With_Feet_Elevated']),
  vpush: ids([
    'Dumbbell_Shoulder_Press',
    'Machine_Shoulder_Military_Press',
    'Seated_Barbell_Military_Press',
    'Standing_Military_Press',
    'Smith_Machine_Overhead_Shoulder_Press',
    'Arnold_Dumbbell_Press',
    'Standing_Dumbbell_Press',
    'ft:landmine_press',
    'ft:pike_push_up',
    'Shoulder_Press_-_With_Bands',
    'Handstand_Push-Ups',
  ]),
  // Supported rows first: the back works, not the lower back.
  hpull: ids([
    'Seated_Cable_Rows',
    'Dumbbell_Incline_Row',
    'Leverage_Iso_Row',
    'Lying_T-Bar_Row',
    'Bent_Over_Barbell_Row',
    'One-Arm_Dumbbell_Row',
    'T-Bar_Row_with_Handle',
    'Seated_One-arm_Cable_Pulley_Rows',
    'ft:pendlay_row',
    'Smith_Machine_Bent_Over_Row',
    'Inverted_Row_with_Straps',
    'ft:band_row',
    'Bent_Over_Two-Dumbbell_Row',
    'Leverage_High_Row',
  ]),
  vpull: ids([
    'Wide-Grip_Lat_Pulldown',
    'Pullups',
    'Close-Grip_Front_Lat_Pulldown',
    'Chin-Up',
    'ft:assisted_pull_up_machine',
    'Underhand_Cable_Pulldowns',
    'V-Bar_Pulldown',
    'One_Arm_Lat_Pulldown',
    'Band_Assisted_Pull-Up',
    'ft:band_lat_pulldown',
    'Weighted_Pull_Ups',
    'Straight-Arm_Pulldown',
  ]),
  fly: ids(['Butterfly', 'Cable_Crossover', 'Incline_Cable_Flye', 'Dumbbell_Flyes', 'Low_Cable_Crossover', 'Incline_Dumbbell_Flyes', 'Flat_Bench_Cable_Flyes', 'Cross_Over_-_With_Bands']),
  lateral: ids(['Side_Lateral_Raise', 'Cable_Seated_Lateral_Raise', 'ft:machine_lateral_raise', 'Lateral_Raise_-_With_Bands']),
  rear: ids(['Reverse_Machine_Flyes', 'Cable_Rear_Delt_Fly', 'Face_Pull', 'Reverse_Flyes', 'ft:band_face_pull', 'Back_Flyes_-_With_Bands', 'Band_Pull_Apart']),
  curl: ids([
    'Incline_Dumbbell_Curl',
    'Preacher_Curl',
    'Machine_Preacher_Curls',
    'Standing_Biceps_Cable_Curl',
    'Dumbbell_Bicep_Curl',
    'EZ-Bar_Curl',
    'Hammer_Curls',
    'Cable_Hammer_Curls_-_Rope_Attachment',
    'Barbell_Curl',
    'ft:band_curl',
    'Concentration_Curls',
    'Spider_Curl',
  ]),
  // Overhead first: the long head grew clearly more there than in pushdowns.
  triceps: ids([
    'Cable_Rope_Overhead_Triceps_Extension',
    'Triceps_Pushdown_-_Rope_Attachment',
    'Standing_Dumbbell_Triceps_Extension',
    'EZ-Bar_Skullcrusher',
    'Lying_Dumbbell_Tricep_Extension',
    'Machine_Triceps_Extension',
    'Triceps_Pushdown',
    'ft:band_overhead_triceps',
    'ft:band_pushdown',
    'Tricep_Dumbbell_Kickback',
    'Close-Grip_Barbell_Bench_Press',
    'Dumbbell_Floor_Press',
    'Floor_Press',
    'Dips_-_Triceps_Version',
    'Bench_Dips',
  ]),
  legext: ids(['Leg_Extensions']),
  legcurl: ids(['Seated_Leg_Curl', 'Lying_Leg_Curls', 'Standing_Leg_Curl', 'Glute_Ham_Raise', 'ft:band_leg_curl', 'Natural_Glute_Ham_Raise']),
  calves: ids([
    'Standing_Calf_Raises',
    'Calf_Press_On_The_Leg_Press_Machine',
    'Standing_Dumbbell_Calf_Raise',
    'Standing_Barbell_Calf_Raise',
    'Seated_Calf_Raise',
    'ft:single_leg_calf_raise',
    'Calf_Raises_-_With_Bands',
  ]),
  abs: ids(['Cable_Crunch', 'Ab_Crunch_Machine', 'Hanging_Leg_Raise', 'Reverse_Crunch', 'Crunches', 'Plank', 'Dead_Bug', 'Ab_Roller', 'Side_Bridge']),
}

/** The heavy first lift of a strength-focus session: barbell lifts before the rest. */
const STRENGTH_MAIN: Partial<Record<Movement, readonly string[]>> = {
  squat: ids(['Barbell_Squat', 'Box_Squat', 'Front_Barbell_Squat', 'Smith_Machine_Squat']),
  lunge: ids(['Barbell_Squat', 'Box_Squat', 'Front_Barbell_Squat', 'Smith_Machine_Squat']),
  hinge: ids(['Barbell_Deadlift', 'Trap_Bar_Deadlift', 'Sumo_Deadlift']),
  hip: ids(['Barbell_Hip_Thrust']),
  hpush: ids(['Barbell_Bench_Press_-_Medium_Grip', 'Smith_Machine_Bench_Press']),
  incline: ids(['Barbell_Incline_Bench_Press_-_Medium_Grip', 'Smith_Machine_Incline_Bench_Press']),
  vpush: ids(['Standing_Military_Press', 'Seated_Barbell_Military_Press', 'Smith_Machine_Overhead_Shoulder_Press']),
  hpull: ids(['Bent_Over_Barbell_Row', 'ft:pendlay_row']),
  vpull: ids(['Weighted_Pull_Ups']),
}

const HEAVY_LIFTS: ReadonlySet<string> = new Set(Object.values(STRENGTH_MAIN).flat())

/** When nothing fits a movement, the next one that trains the same muscle. */
const FALLBACK: Record<Movement, readonly Movement[]> = {
  squat: ['lunge', 'legext'],
  lunge: ['squat', 'legext'],
  hinge: ['legcurl', 'hip'],
  hip: ['hinge'],
  hpush: ['incline', 'fly'],
  incline: ['hpush', 'fly'],
  vpush: ['lateral', 'incline', 'hpush'],
  hpull: ['vpull', 'rear'],
  vpull: ['hpull', 'rear'],
  fly: ['hpush', 'incline'],
  lateral: ['vpush', 'rear'],
  rear: ['hpull'],
  curl: [],
  triceps: [],
  legext: ['lunge', 'squat'],
  legcurl: ['hinge'],
  calves: [],
  abs: [],
}

/** Every ranked list, best first within each, for choosing replacements outside the generator. */
export const RANKING: readonly string[] = [...new Set(Object.values(MOVEMENT_EXERCISES).flat())]

const REAR_DELTS: ReadonlySet<string> = new Set(MOVEMENT_EXERCISES.rear)

/**
 * The groups that want two days before the next direct work. Rear delts are left out:
 * they belong to the shoulders, but the presses of the day before did not tire them.
 */
export function groupsToRest(e: Pick<PlannerExercise, 'id' | 'primary'>): Group[] {
  return REAR_DELTS.has(e.id) ? [] : primaryGroups(e)
}

/** How soon a beginner can push an exercise hard: guided ones first, barbells last. */
const LEARNING: Record<Equipment, number> = {
  machine: 0,
  cable: 0,
  dumbbell: 1,
  smith: 1,
  ezbar: 1,
  bodyweight: 1,
  band: 1,
  other: 1,
  barbell: 2,
  trapbar: 2,
  kettlebell: 2,
}

/**
 * How much a muscle's growth counts when time is short. Calves and abs come last, a
 * priority muscle first.
 */
const GROUP_WEIGHT: Record<Group, number> = {
  chest: 1,
  back: 1.1,
  shoulders: 1,
  quads: 1.05,
  hamstrings: 0.95,
  glutes: 0.7,
  biceps: 0.7,
  triceps: 0.7,
  calves: 0.4,
  abs: 0.35,
}
const PRIORITY_WEIGHT = 2.5

/** Growth against weekly sets: steep at first, then flattening out (Pelland et al. 2025). */
const growth = (sets: number) => Math.sqrt(sets + 2)

/** Groups that get a hint when the plan leaves them short; calves and abs only as a priority. */
const MINOR_GROUPS: ReadonlySet<Group> = new Set(['calves', 'abs'])

/** Pressing and rowing always involve the shoulders, so assisting work may go a little over. */
export const ASSISTED_CEILING = VOLUME_CEILING + 4

// ---- Helpers ------------------------------------------------------------------------------

/** Weekly sets per group the plan works towards; more would add little for the time it takes. */
export function weeklyTargets(a: Pick<PlanAnswers, 'experience' | 'goal' | 'priority' | 'exclude'>): Volume {
  const base = a.goal === 'cut' || a.experience === 'beginner' ? 8 : a.experience === 'intermediate' ? 10 : 12
  const out = excludedGroups(a.exclude)
  const v = emptyVolume()
  for (const g of GROUPS) {
    const own = g === 'calves' || g === 'abs' ? 4 : base
    v[g] = out.has(g) ? 0 : Math.min(VOLUME_CEILING, own + (a.priority.includes(g) ? PRIORITY_EXTRA_SETS : 0))
  }
  return v
}

/** Weekdays only count when there is one per training day, each 0–6 and none repeated. */
export function validWeekdays(weekdays: readonly number[] | undefined, daysPerWeek: number): number[] | undefined {
  if (!weekdays || weekdays.length !== daysPerWeek) return undefined
  const set = new Set(weekdays)
  if (set.size !== weekdays.length || weekdays.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return undefined
  return [...weekdays].sort((a, b) => a - b)
}

/** The nearest allowed time for one day. */
export function snapDayMinutes(m: number): number {
  return DAY_MINUTES_OPTIONS.reduce((best, o) => (Math.abs(o - m) < Math.abs(best - m) ? o : best), 60 as number)
}

export function normalizeAnswers(a: PlanAnswers): PlanAnswers {
  // One day a week only comes from the weekly planning; the questionnaire offers 2 to 6.
  const daysPerWeek = Math.min(6, Math.max(1, Math.round(a.daysPerWeek || 3)))
  const minutes = MINUTES_OPTIONS.reduce((best, m) => (Math.abs(m - a.minutes) < Math.abs(best - a.minutes) ? m : best), 60 as number)
  const injuries = JOINTS.filter((j) => a.injuries.includes(j))
  let exclude = REGIONS.filter((r) => a.exclude?.includes(r))
  // Leaving out both the legs and the whole upper body would leave nothing to train.
  if (exclude.includes('legs') && ['chest', 'back', 'shoulders', 'arms'].every((r) => exclude.includes(r as Region))) exclude = []
  const out = excludedGroups(exclude)
  const priority = GROUPS.filter((g) => a.priority.includes(g) && !out.has(g)).slice(0, 2)
  const split = splitFor({ daysPerWeek, exclude })
  const weekdays = validWeekdays(a.weekdays, split.days.length)
  // Per-day minutes stay paired with their weekday, so they follow it through the sort.
  let dayMinutes: number[] | undefined
  if (weekdays && a.weekdays && a.dayMinutes && a.dayMinutes.length === a.weekdays.length && a.dayMinutes.every((m) => Number.isFinite(m) && m > 0)) {
    const byDay = new Map(a.weekdays.map((d, i) => [d, snapDayMinutes(a.dayMinutes![i])]))
    dayMinutes = weekdays.map((d) => byDay.get(d)!)
  }
  return {
    daysPerWeek,
    minutes,
    experience: EXPERIENCE_OPTIONS.some((o) => o.value === a.experience) ? a.experience : 'intermediate',
    equipment: a.equipment in EQUIPMENT_CHOICES ? a.equipment : 'full',
    injuries,
    goal: a.goal in PLAN_GOALS ? a.goal : 'muscle',
    priority,
    ...(exclude.length ? { exclude } : {}),
    ...(weekdays ? { weekdays } : {}),
    ...(dayMinutes ? { dayMinutes } : {}),
  }
}

/** Exercises that suit the equipment, avoid flagged joints and, for beginners, are not expert lifts. */
export function exercisePool<T extends PlannerExercise>(answers: Pick<PlanAnswers, 'equipment' | 'injuries' | 'experience'>, library: readonly T[]): T[] {
  const allowed = new Set<Equipment>(EQUIPMENT_CHOICES[answers.equipment].allowed)
  const flagged = new Set(answers.injuries)
  return library.filter(
    (e) => allowed.has(e.equipment) && !e.jointStress.some((j) => flagged.has(j)) && !(answers.experience === 'beginner' && e.level === 'expert'),
  )
}

/** Swaps for an exercise: same movement pattern and a shared main muscle group. */
export function alternativesFor<T extends PlannerExercise>(ex: PlannerExercise, library: readonly T[], answers?: Pick<PlanAnswers, 'equipment' | 'injuries' | 'experience'>): T[] {
  const pool = answers ? exercisePool(answers, library) : [...library]
  const groups = primaryGroups(ex)
  return pool
    .filter((e) => e.id !== ex.id && e.pattern === ex.pattern && primaryGroups(e).some((g) => groups.includes(g)))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** Exercises that take load in small steps; a strength focus needs one. */
function loadable(e: PlannerExercise): boolean {
  return DEFAULT_LOAD_STEP[e.equipment] > 0 || e.id === 'fedb:Weighted_Pull_Ups'
}

const HIGH_REP_GROUPS: ReadonlySet<Group> = new Set(['calves', 'abs'])

/** Small muscles moved with light weights: one load step is a big jump, so the range is wide. */
function highRep(e: PlannerExercise): boolean {
  if (countsAsCompound(e)) return false
  return e.equipment === 'band' || e.equipment === 'bodyweight' || primaryGroups(e).some((g) => HIGH_REP_GROUPS.has(g) || g === 'shoulders')
}

export function prescriptionFor(e: PlannerExercise, role: Role, strength: boolean): Pick<PlannedExercise, 'repMin' | 'repMax' | 'targetRir' | 'restSec'> {
  const compound = countsAsCompound(e)
  const rest = { targetRir: 1, restSec: compound ? 180 : 120 }
  if (e.unit === 'seconds') return { repMin: 30, repMax: 60, ...rest }
  if (role === 'main' && strength && loadable(e)) return { repMin: 3, repMax: 6, ...rest }
  if (compound && !(DEFAULT_LOAD_STEP[e.equipment] > 0)) return { repMin: 8, repMax: 15, ...rest }
  if (role === 'main' && compound) return { repMin: 6, repMax: 10, ...rest }
  if (compound) return { repMin: 8, repMax: 12, ...rest }
  if (highRep(e)) return { repMin: 12, repMax: 20, ...rest }
  return { repMin: 10, repMax: 15, ...rest }
}

/** Squats, deadlifts and their kin: two hard sets are plenty. */
export const isHeavyLegLift = (e: Pick<PlannerExercise, 'compound' | 'pattern'>): boolean => countsAsCompound(e) && (e.pattern === 'squat' || e.pattern === 'hinge')

const fmtSets = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

function listText(items: readonly string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} und ${items[items.length - 1]}`
}

// ---- The generator -------------------------------------------------------------------------

interface WorkItem extends PlannedExercise {
  ex: PlannerExercise
  credits: Credits
  movement: Movement
}

interface WorkDay {
  name: string
  kind: DayKind
  weekday: number
  /** The time this day may take. */
  limit: number
  items: WorkItem[]
  /** Sets per group in this session, kept in step with `items`. */
  load: Volume
}

export interface GenerateOptions {
  /** Shifts the choice among the top candidates, so "Regenerate" offers a different mix. */
  variant?: number
  /**
   * Exercises to keep where they fit a movement (the ones of the plan in use), so a new
   * week's plan keeps its lifts and their progression instead of starting over with new ones.
   */
  prefer?: readonly string[]
}

export function generatePlan(input: PlanAnswers, library: readonly PlannerExercise[], options: GenerateOptions = {}): GeneratedPlan {
  const answers = normalizeAnswers(input)
  const { minutes, experience, goal, priority } = answers
  const variant = Math.max(0, Math.floor(options.variant ?? 0))
  const strength = goal === 'strength'
  const beginner = experience === 'beginner'
  const out = excludedGroups(answers.exclude)
  // Nothing whose main muscle is left out, so no movement can bring it back.
  const pool = exercisePool(answers, library).filter((e) => !primaryGroups(e).some((g) => out.has(g)))
  const byId = new Map(pool.map((e) => [e.id, e]))
  const creditsOf = new Map(pool.map((e) => [e.id, groupCredits(e)]))
  const split = splitFor(answers)
  const weekdays = answers.weekdays ?? [...split.weekdays]
  const targets = weeklyTargets(answers)
  const weight = (g: Group) => (priority.includes(g) ? PRIORITY_WEIGHT : GROUP_WEIGHT[g])
  const preferred = new Set(options.prefer ?? [])
  const usage = new Map<string, number>()
  let seq = 0

  const days: WorkDay[] = split.days.map((t, i) => ({ name: t.name, kind: t.kind, weekday: weekdays[i], limit: answers.dayMinutes?.[i] ?? minutes, items: [], load: emptyVolume() }))

  // -- choosing an exercise ----------------------------------------------------------------

  /** A movement's exercises that fit the answers, best first for this lifter. */
  const candidatesFor = (() => {
    const cache = new Map<string, PlannerExercise[]>()
    return (m: Movement, heavy: boolean): PlannerExercise[] => {
      const key = `${m}${heavy ? '!' : ''}`
      let list = cache.get(key)
      if (!list) {
        const ranked = heavy ? [...(STRENGTH_MAIN[m] ?? []), ...MOVEMENT_EXERCISES[m]] : MOVEMENT_EXERCISES[m]
        list = [...new Set(ranked)].flatMap((id) => byId.get(id) ?? [])
        if (beginner && !strength) {
          // No machine teaches the hip hinge; dumbbells are the easiest way in.
          const order = (e: PlannerExercise) => (m === 'hinge' && e.equipment === 'dumbbell' ? -1 : LEARNING[e.equipment])
          list.sort((a, b) => order(a) - order(b))
        }
        cache.set(key, list)
      }
      return list
    }
  })()

  /** First fitting exercise; the least used of the top choices wins, so days differ. */
  const pick = (m: Movement, d: WorkDay, heavy: boolean): PlannerExercise | undefined => {
    let list = candidatesFor(m, heavy).filter((e) => !d.items.some((it) => it.exerciseId === e.id))
    if (list.length === 0) return undefined
    // Lifts from the plan in use come first, and only they rotate among each other.
    const kept = list.filter((e) => preferred.has(e.id))
    if (kept.length) list = kept
    if (heavy) return list[0]
    // A lift trained heavy is not also done for more reps: its progression needs one goal.
    const others = strength ? list.filter((e) => !HEAVY_LIFTS.has(e.id)) : []
    if (others.length) list = others
    if (variant > 0) {
      list = [...list]
      list.unshift(...list.splice(variant % Math.min(3, list.length), 1))
    }
    // Beginners repeat the same lifts: practice makes them stronger sooner.
    if (beginner) return list[0]
    let best = list[0]
    for (const e of list.slice(0, 4)) if ((usage.get(e.id) ?? 0) < (usage.get(best.id) ?? 0)) best = e
    return best
  }

  const pickFor = (m: Movement, d: WorkDay, heavy: boolean): { ex: PlannerExercise; movement: Movement } | undefined => {
    for (const move of [m, ...FALLBACK[m]]) {
      if (out.has(MOVEMENT_GROUP[move])) continue
      // A stand-in must not double a movement the day already has.
      if (move !== m && d.items.some((it) => it.movement === move)) continue
      const ex = pick(move, d, heavy)
      if (ex) return { ex, movement: move }
    }
    return undefined
  }

  // -- time ------------------------------------------------------------------------------------

  const isHeavy = (it: WorkItem) => strength && it.role === 'main'
  const minutesOf = (d: WorkDay) => sessionMinutes(d.items.map((it) => ({ id: it.key, compound: countsAsCompound(it.ex), sets: it.sets, restSec: it.restSec })))

  // -- volume --------------------------------------------------------------------------------

  const weekly = emptyVolume()
  const restOf = new Map(pool.map((e) => [e.id, groupsToRest(e)]))
  const trainsDirectly = (d: WorkDay, g: Group) => d.items.some((it) => restOf.get(it.exerciseId)!.includes(g))
  /** A muscle trained yesterday gets no more direct work today. */
  const rested = (d: WorkDay, g: Group) => trainsDirectly(d, g) || days.every((o) => o === d || !trainsDirectly(o, g) || weekdayGap(o.weekday, d.weekday) >= 2)

  /** What more sets of an exercise add: the gain in √(weekly sets), up to each muscle's target. */
  const gainOf = (credits: Credits, sets: number, d: WorkDay): number => {
    let gain = 0
    for (const g of GROUPS) {
      const c = credits[g]
      if (!c || weekly[g] >= targets[g]) continue
      const before = growth(weekly[g])
      const after = growth(Math.min(targets[g], weekly[g] + c * sets))
      // Sets late in a session for the same muscle are worth less than on another day.
      gain += weight(g) * (after - before) * (1 - d.load[g] / 22)
    }
    return gain
  }
  const allowed = (ex: PlannerExercise, credits: Credits, sets: number, d: WorkDay): boolean =>
    restOf.get(ex.id)!.every((g) => rested(d, g)) &&
    GROUPS.every((g) => {
      const c = credits[g]
      if (!c) return true
      return weekly[g] + c * sets <= (c < 1 ? ASSISTED_CEILING : VOLUME_CEILING)
    })

  /** Enough different exercises for one muscle in a session; a priority muscle takes one more. */
  const crowded = (d: WorkDay, ex: PlannerExercise): boolean =>
    primaryGroups(ex).some((g) => {
      const most = (d.kind === 'full' || d.kind === 'upper' ? 2 : 3) + (priority.includes(g) ? 1 : 0)
      return d.items.filter((it) => primaryGroups(it.ex).includes(g)).length >= most
    })

  /** Applies a change to a day and keeps it only if the day still fits its time. */
  const commit = (d: WorkDay, credits: Credits, sets: number, apply: () => void): boolean => {
    const snapshot = d.items.map((it) => ({ ...it }))
    apply()
    if (minutesOf(d) > d.limit) {
      d.items = snapshot
      return false
    }
    addCredits(weekly, credits, sets)
    addCredits(d.load, credits, sets)
    return true
  }
  const add = (d: WorkDay, ex: PlannerExercise, movement: Movement, sets: number, role: Role): boolean => {
    const credits = creditsOf.get(ex.id)!
    const ok = commit(d, credits, sets, () =>
      d.items.push({ key: `p${seq++}`, exerciseId: ex.id, ex, credits, movement, sets, ...prescriptionFor(ex, role, strength), role }),
    )
    if (ok) usage.set(ex.id, (usage.get(ex.id) ?? 0) + 1)
    return ok
  }

  // 1. The anchors: two sets of each of the day's movements, the most important first.
  const nonLoadable = new Set<string>()
  for (const [i, t] of split.days.entries()) {
    const d = days[i]
    for (const m of t.anchors) {
      if (out.has(MOVEMENT_GROUP[m]) || d.items.length >= MAX_EXERCISES) continue
      const heavy = strength && d.items.length === 0
      const choice = pickFor(m, d, heavy)
      if (!choice) continue
      const compound = countsAsCompound(choice.ex)
      const credits = creditsOf.get(choice.ex.id)!
      const role: Role = d.items.length === 0 ? 'main' : compound ? 'compound' : 'accessory'
      if (role !== 'main' && gainOf(credits, SETS_PER_EXERCISE, d) <= 0 && m !== 'lateral' && m !== 'rear') continue
      if (role === 'accessory' && !restOf.get(choice.ex.id)!.every((g) => rested(d, g))) continue
      // The heavy lift of a strength day gets the session's third set.
      if (!(heavy && add(d, choice.ex, choice.movement, MOST_SETS, role))) add(d, choice.ex, choice.movement, SETS_PER_EXERCISE, role)
      if (heavy && !loadable(choice.ex)) nonLoadable.add(d.name)
    }
  }

  // 2. The rest of the time: another exercise where it adds the most per minute.
  const fillUp = () => {
    const blocked = new Set<string>()
    for (;;) {
      let best: { score: number; id: string; run: () => boolean } | null = null
      for (const [di, d] of days.entries()) {
        if (d.items.length >= MAX_EXERCISES) continue
        for (const m of KIND_MOVES[d.kind]) {
          const id = `${di}*${m}`
          const there = d.items.filter((it) => it.movement === m).length
          if (blocked.has(id) || out.has(MOVEMENT_GROUP[m]) || there > 1) continue
          const ex = pick(m, d, false)
          if (!ex || crowded(d, ex)) continue
          const credits = creditsOf.get(ex.id)!
          if (!allowed(ex, credits, SETS_PER_EXERCISE, d)) continue
          const compound = countsAsCompound(ex)
          const role: Role = d.items.length === 0 ? 'main' : compound ? 'compound' : 'accessory'
          const minutes = SETS_PER_EXERCISE * setMinutes({ compound })
          // A new movement beats a second similar one.
          const score = (gainOf(credits, SETS_PER_EXERCISE, d) / minutes) * (there ? 0.7 : 1)
          if (score > 0 && (!best || score > best.score + 1e-12)) best = { score, id, run: () => add(d, ex, m, SETS_PER_EXERCISE, role) }
        }
      }
      if (!best) return
      if (!best.run()) blocked.add(best.id)
    }
  }
  fillUp()

  // 3. One third set per session, where a muscle is still short of its target.
  for (const d of days) {
    const options = d.items
      .filter((it) => !isHeavyLegLift(it.ex) && allowed(it.ex, it.credits, 1, d))
      .map((it) => ({ it, gain: gainOf(it.credits, 1, d) }))
      .filter((o) => o.gain > 0)
      .sort((a, b) => b.gain - a.gain)
    for (const { it } of options) {
      if (d.items.some((o) => o.sets >= MOST_SETS)) break
      commit(d, it.credits, 1, () => {
        d.items.find((o) => o.key === it.key)!.sets++
      })
    }
  }

  // 4. An exercise done on several days keeps one rep range, so its progression has one goal.
  const prescribed = new Map<string, WorkItem>()
  for (const d of days)
    for (const it of d.items) {
      const first = prescribed.get(it.exerciseId)
      if (!first) prescribed.set(it.exerciseId, it)
      else if (!isHeavy(first) && !isHeavy(it)) Object.assign(it, { repMin: first.repMin, repMax: first.repMax, targetRir: first.targetRir })
    }

  // 5. Compounds before isolation.
  const rank: Record<Role, number> = { main: 0, compound: 1, accessory: 2 }
  for (const d of days) d.items.sort((a, b) => rank[a.role] - rank[b.role])

  // -- what the plan has to say about itself: only what the user can act on ------------------

  const notes: PlanNote[] = []
  for (const g of GROUPS) {
    if (targets[g] === 0 || weekly[g] >= Math.min(VOLUME_MINIMUM, targets[g])) continue
    if (MINOR_GROUPS.has(g) && !priority.includes(g)) continue
    const reachable = pool.some((e) => primaryGroups(e).includes(g))
    const why = reachable
      ? ' Mehr Zeit, ein Tag mehr oder als Schwerpunkt wählen hilft.'
      : answers.injuries.length
        ? ' Mit deinen Geräten trainiert sie nichts direkt, ohne ein markiertes Gelenk zu belasten.'
        : ' Mit deinen Geräten trainiert sie nichts direkt.'
    notes.push({ kind: 'shortfall', group: g, text: `${GROUP_LABEL[g]}: ${fmtSets(weekly[g])} Sätze pro Woche.${why}` })
  }
  if (split.note) notes.push({ kind: 'cut', text: split.note })
  if (nonLoadable.size) notes.push({ kind: 'strength', text: 'Für Kraft braucht es eine Übung mit Zusatzgewicht. Mit Körpergewicht und Bändern steigerst du die Wiederholungen.' })
  if (answers.injuries.length)
    notes.push({
      kind: 'injury',
      text: `Übungen, die ${listText(answers.injuries.map((j) => (j === 'lowerBack' ? 'den unteren Rücken' : j === 'hip' ? 'die Hüfte' : j === 'wrist' ? 'das Handgelenk' : j === 'knee' ? 'das Knie' : j === 'elbow' ? 'den Ellbogen' : 'die Schulter')))} belasten, sind weggelassen. Das ersetzt keine Diagnose: Hör bei Schmerzen auf und lass dich untersuchen.`,
    })

  return {
    name: `${split.label}, ${days.length} ${days.length === 1 ? 'Tag' : 'Tage'}`,
    split: split.key,
    daysPerWeek: days.length,
    answers,
    generatorVersion: GENERATOR_VERSION,
    days: days.map((d) => ({
      name: d.name,
      kind: d.kind,
      weekday: d.weekday,
      minutes: minutesOf(d),
      exercises: d.items.map((it) => ({
        key: it.key,
        exerciseId: it.exerciseId,
        sets: it.sets,
        repMin: it.repMin,
        repMax: it.repMax,
        targetRir: it.targetRir,
        restSec: it.restSec,
        role: it.role,
      })),
    })),
    volume: weekly,
    targets,
    notes,
  }
}

export interface PlanFix {
  /** What changes, as the user would say it: "75 statt 60 Minuten pro Einheit". */
  text: string
  answers: PlanAnswers
}

/**
 * The smallest change to the answers that gives every muscle enough weekly sets to
 * grow: 15 more minutes, then one more day, then 30 more minutes, then two more days.
 * Null when the plan already does or none of these would.
 */
export function suggestFix(plan: GeneratedPlan, library: readonly PlannerExercise[], options: GenerateOptions = {}): PlanFix | null {
  if (!plan.notes.some((n) => n.kind === 'shortfall')) return null
  const a = plan.answers
  const minutes = (n: number): PlanFix | null => {
    const m = a.minutes + 15 * n
    return (MINUTES_OPTIONS as readonly number[]).includes(m) ? { text: `${m} statt ${a.minutes} Minuten pro Einheit`, answers: { ...a, minutes: m } } : null
  }
  const days = (n: number): PlanFix | null => {
    const d = a.daysPerWeek + n
    return (DAYS_OPTIONS as readonly number[]).includes(d) ? { text: `${d} statt ${a.daysPerWeek} Tage pro Woche`, answers: { ...a, daysPerWeek: d, weekdays: undefined } } : null
  }
  for (const fix of [minutes(1), days(1), minutes(2), days(2)]) {
    if (fix && !generatePlan(fix.answers, library, options).notes.some((n) => n.kind === 'shortfall')) return fix
  }
  return null
}

