// Sound for the speech model: 16 kHz mono WAV, which every provider reads, and the ear
// that notices when somebody has finished speaking. Plain functions, no browser needed.

export const SPEECH_RATE = 16_000

/** Averages samples down to a lower rate; enough for speech. */
export function resample(input: Float32Array, from: number, to = SPEECH_RATE): Float32Array {
  if (from <= to) return input
  const ratio = from / to
  const out = new Float32Array(Math.floor(input.length / ratio))
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio)
    const end = Math.min(input.length, Math.floor((i + 1) * ratio))
    let sum = 0
    for (let j = start; j < end; j++) sum += input[j]
    out[i] = sum / Math.max(1, end - start)
  }
  return out
}

/** 16-bit mono WAV bytes. */
export function encodeWav(samples: Float32Array, rate: number): ArrayBuffer {
  const buf = new ArrayBuffer(44 + samples.length * 2)
  const v = new DataView(buf)
  const text = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i))
  }
  text(0, 'RIFF')
  v.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  text(36, 'data')
  v.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return buf
}

export const loudness = (samples: Float32Array): number => Math.sqrt(samples.reduce((n, s) => n + s * s, 0) / Math.max(1, samples.length))

export type Heard = 'wait' | 'done' | 'nothing'

/**
 * Tells speech from room noise by loudness: the floor follows the quietest moments, and
 * anything clearly above it is speech. Done after a pause, nothing after silence.
 */
export class PauseDetector {
  private floor = 0.015
  private spoken = 0
  private quiet = 0
  private total = 0
  private readonly limits: { pause: number; silence: number; longest: number }

  constructor(limits = { pause: 1500, silence: 8000, longest: 30_000 }) {
    this.limits = limits
  }

  /** At least a syllable was heard. */
  get spoke(): boolean {
    return this.spoken >= 180
  }

  feed(level: number, ms: number): Heard {
    this.total += ms
    this.floor = level < this.floor ? level : Math.min(0.015, this.floor + (level - this.floor) * 0.01)
    if (level > Math.max(0.01, this.floor * 3)) {
      this.spoken += ms
      this.quiet = 0
    } else this.quiet += ms
    if (this.total >= this.limits.longest) return this.spoke ? 'done' : 'nothing'
    if (this.spoke) return this.quiet >= this.limits.pause ? 'done' : 'wait'
    return this.total >= this.limits.silence ? 'nothing' : 'wait'
  }
}
