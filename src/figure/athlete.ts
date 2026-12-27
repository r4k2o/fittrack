// The athlete's files: body, skin and muscles, made by scripts/build-body.mjs from the CC0
// base mesh of MakeHuman. They load once and serve every figure on the page.

import { unzlibSync } from 'fflate'
import type { Vec } from './poses.js'
import type { Rest } from './skeleton'

export interface Athlete extends Rest {
  corners: number
  triangles: number
  /** The box the vertex positions are counted in. */
  lo: Vec
  hi: Vec
  /** STRIDE bytes per corner; see scripts/build-body.mjs. */
  vertices: Uint8Array
  index: Uint16Array
  skin: HTMLImageElement
  relief: HTMLImageElement
  /** Which muscle lies under each point of the skin, and how far from its edge the point is. */
  map: ImageData
  /** Names of the muscles in `map`. */
  muscles: string[]
}

export const STRIDE = 24

async function picture(url: URL): Promise<HTMLImageElement> {
  const img = new Image()
  img.src = url.href
  await img.decode()
  return img
}

async function load(): Promise<Athlete> {
  const [bytes, skin, relief, muscles] = await Promise.all([
    fetch(new URL('./assets/body.bin', import.meta.url)).then(async (r) => {
      if (!r.ok) throw new Error(`The body did not load: ${r.status}`)
      return unzlibSync(new Uint8Array(await r.arrayBuffer()))
    }),
    picture(new URL('./assets/skin.webp', import.meta.url)),
    picture(new URL('./assets/relief.webp', import.meta.url)),
    picture(new URL('./assets/muscles.webp', import.meta.url)),
  ])
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length))) as Omit<Athlete, 'vertices' | 'index' | 'skin' | 'relief' | 'map'>
  const from = 4 + length
  const vertices = bytes.slice(from, from + head.corners * STRIDE)
  const index = new Uint16Array(bytes.slice(from + vertices.length, from + vertices.length + head.triangles * 6).buffer)

  const canvas = document.createElement('canvas')
  canvas.width = muscles.naturalWidth
  canvas.height = muscles.naturalHeight
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  c.drawImage(muscles, 0, 0)
  return { ...head, vertices, index, skin, relief, map: c.getImageData(0, 0, canvas.width, canvas.height) }
}

let loading: Promise<Athlete> | undefined
export const athlete = () =>
  (loading ??= load().catch((e) => {
    loading = undefined
    throw e
  }))

/** Muscles that work along with the one an exercise names, as the library has no name for them. */
const ALONG: Record<string, Record<string, number>> = {
  abs: { obliques: 0.55, serratus: 0.35 },
  midBack: { trapsLow: 0.8 },
  traps: { trapsLow: 0.7 },
  biceps: { brachialis: 0.6 },
  calves: { soleus: 0.8 },
}

/** How strongly each point of the skin glows, 0 to 255, for the main and the helping muscles. */
export function glow({ map, muscles }: Athlete, main: readonly string[], helping: readonly string[] = []): Uint8Array {
  const strength = new Float32Array(muscles.length)
  const raise = (name: string, by: number) => {
    for (const [m, share] of [[name, 1] as const, ...Object.entries(ALONG[name] ?? {})]) {
      const i = muscles.indexOf(m)
      if (i > 0) strength[i] = Math.max(strength[i], by * share)
    }
  }
  for (const m of helping) raise(m, 0.38)
  for (const m of main) raise(m, 1)
  const out = new Uint8Array(map.width * map.height)
  for (let i = 0; i < out.length; i++) {
    const depth = Math.min(1, map.data[i * 4 + 1] / 90)
    out[i] = 255 * strength[Math.round(map.data[i * 4] / 10)] * (0.35 + 0.65 * depth)
  }
  return out
}
