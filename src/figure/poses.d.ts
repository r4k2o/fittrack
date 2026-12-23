export type Vec = [number, number, number]

export interface Shape {
  kind: 'cone' | 'rod' | 'box'
  color: string
  a?: Vec
  b?: Vec
  ra?: number
  rb?: number
  c?: Vec
  size?: Vec
  axes?: [Vec, Vec, Vec]
  round?: number
  /** Part of the body, soft and matt; equipment shines a little. */
  body?: boolean
  /** Coloured muscle, drawn over the skin. */
  weight?: number
  /** May run out of the picture, like the tower of a cable machine. */
  loose?: boolean
}

export interface Scene {
  shapes: Shape[]
  az?: number
  el?: number
  crop?: number | null
  floor?: number
}

export function pose(id: string, muscles: readonly string[], k?: number | null): Scene | null
