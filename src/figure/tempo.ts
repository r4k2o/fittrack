// The pace of a repetition: one way, a short hold, back a little slower, a short hold, in
// seconds. Shared by the app (ExerciseMotion.tsx) and the website (src/site/figure.ts).

const THERE = 1.4
const HOLD = 0.3
const BACK = 1.8
const REP = THERE + HOLD + BACK + HOLD
const ease = (t: number) => 0.5 - Math.cos(Math.PI * Math.min(1, Math.max(0, t))) / 2

/** How far into the movement the figure is after `s` seconds, 0 to 1. */
export const phase = (s: number): number => {
  const t = s % REP
  return t < THERE + HOLD ? ease(t / THERE) : 1 - ease((t - THERE - HOLD) / BACK)
}
