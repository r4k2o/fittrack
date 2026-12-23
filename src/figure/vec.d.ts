import type { Vec } from './poses.js'

export function sub(a: Vec, b: Vec): Vec
export function add(a: Vec, b: Vec): Vec
export function mul(a: Vec, k: number): Vec
export function dot(a: Vec, b: Vec): number
export function cross(a: Vec, b: Vec): Vec
export function len(a: Vec): number
export function norm(a: Vec): Vec
export function lerp(a: Vec, b: Vec, t: number): Vec
