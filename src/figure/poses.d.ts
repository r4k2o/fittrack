export type Vec = [number, number, number]

/** glow: a lamp or a window, only in the gym around the figure. */
export type Finish = 'paint' | 'steel' | 'rubber' | 'pad' | 'band' | 'glow'

export interface Shape {
  /** cone: a round-ended tube; rod: a cylinder; box: a rounded block; plate and bell: turned on a lathe. */
  kind: 'cone' | 'rod' | 'box' | 'plate' | 'bell'
  color: string
  finish: Finish
  a?: Vec
  b?: Vec
  ra?: number
  rb?: number
  c?: Vec
  size?: Vec
  axes?: [Vec, Vec, Vec]
  round?: number
  /** May run out of the picture, like the tower of a cable machine. */
  loose?: boolean
  /** A hand can close around it. */
  grip?: boolean
}

export interface Hand {
  shoulder: Vec
  elbow: Vec
  /** The middle of what the hand holds. */
  at: Vec
  /** Along the bar or handle, to the thumb. */
  thumb: Vec
  holds: boolean
  /** Lies on something instead: where the palm and the fingers point. */
  flat?: { palm: Vec; fingers: Vec } | null
}

export interface Foot {
  at: Vec
  knee: Vec
  toes: Vec
  /** Stands on the ball of the foot. */
  tiptoe: boolean
}

/** How the body stands: first the left side of the body (+x), then the right. */
export interface Stance {
  hip: Vec
  hipLat: Vec
  hipU: Vec
  hipF: Vec
  lat: Vec
  u: Vec
  f: Vec
  /** Degrees the head tips forward. */
  look: number
  shrug: number
  hands: [Hand, Hand]
  feet: [Foot, Foot]
}

export interface Scene {
  body: Stance
  shapes: Shape[]
  az?: number
  el?: number
  /** The icon shows the figure from this height up. */
  crop?: number | null
  floor?: number
}

export function pose(id: string, k?: number | null): Scene | null
