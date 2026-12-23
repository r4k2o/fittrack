// The 3D picture of an exercise: a figure in its position with the trained muscle in
// colour. The pictures are drawn by scripts/build-exercise-icons.mjs, one per library
// exercise; own exercises borrow the one of a typical exercise for their muscle.

import type { CSSProperties } from 'react'
import type { Exercise, Muscle } from '../../db'
import { cx } from '../../ui/kit'

const TYPICAL: Record<Muscle, string> = {
  chest: 'Dumbbell_Bench_Press',
  lats: 'Wide-Grip_Lat_Pulldown',
  midBack: 'Seated_Cable_Rows',
  traps: 'Dumbbell_Shrug',
  shoulders: 'Side_Lateral_Raise',
  biceps: 'Dumbbell_Bicep_Curl',
  triceps: 'Triceps_Pushdown',
  forearms: 'Palms-Up_Barbell_Wrist_Curl_Over_A_Bench',
  quads: 'Barbell_Squat',
  hamstrings: 'Romanian_Deadlift',
  glutes: 'Barbell_Hip_Thrust',
  calves: 'Standing_Calf_Raises',
  abs: 'Crunches',
  lowerBack: 'Hyperextensions_Back_Extensions',
  abductors: 'Thigh_Abductor',
  adductors: 'Thigh_Adductor',
  neck: 'Barbell_Shrug',
}

type IconExercise = Pick<Exercise, 'id' | 'primary' | 'custom'>

/** File name of an exercise's picture, without folder and ending. */
export function exerciseIconName(ex: IconExercise): string {
  return ex.custom ? (TYPICAL[ex.primary[0]] ?? TYPICAL.chest) : ex.id.replace(/^\w+:/, '')
}

/** Decorative: the exercise's name always stands next to it. `onColor` is for gradient surfaces. */
export function ExerciseIcon({ ex, size = 52, onColor, className }: { ex?: IconExercise; size?: number; onColor?: boolean; className?: string }) {
  const style: CSSProperties = { width: size, height: size, borderRadius: size * 0.27 }
  return (
    <span className={cx('block shrink-0 overflow-hidden', onColor ? 'bg-white/20 ring-1 ring-inset ring-white/25' : '[background:var(--violet-base)]', className)} style={style} aria-hidden>
      {ex && <img src={`${import.meta.env.BASE_URL}exercises/${exerciseIconName(ex)}.webp`} alt="" loading="lazy" decoding="async" draggable={false} className="size-full" />}
    </span>
  )
}
