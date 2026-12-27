// Only what gym.ts builds the room from; the poses are JavaScript themselves.

import type { Shape, Vec } from './poses.js'

type Nested = Shape | Nested[]
interface More {
  tilt?: number
  turn?: number
  color?: string
  round?: number
}

export const FRAME: string
export const RUBBER: string
export const STEEL: string
export function rod(a: Vec, b: Vec, r?: number, color?: string): Shape
export function block(c: Vec, size: Vec, more?: More): Shape
export function bench(c: Vec, length?: number): Nested[]
export function dumbbell(c: Vec, axis?: Vec, more?: { size?: number }): Nested[]
export function loaded(p: Vec, out: Vec, r?: number, n?: number): Nested[]
export function stack(at: [number, number], face: Vec, more?: { lift?: number; high?: number }): Nested[]
