import { describe, expect, it } from 'vitest'
import { encodeWav, loudness, PauseDetector, resample } from './wav'

describe('sound for the speech model', () => {
  it('writes a WAV header and 16-bit samples', () => {
    const v = new DataView(encodeWav(new Float32Array([0, 1, -1, 2]), 16_000))
    const text = (at: number, n: number) => Array.from({ length: n }, (_, i) => String.fromCharCode(v.getUint8(at + i))).join('')
    expect(text(0, 4)).toBe('RIFF')
    expect(text(8, 8)).toBe('WAVEfmt ')
    expect(v.getUint32(24, true)).toBe(16_000)
    expect(v.getUint32(40, true)).toBe(8)
    expect([44, 46, 48, 50].map((i) => v.getInt16(i, true))).toEqual([0, 32767, -32768, 32767])
  })

  it('brings the rate down without changing the length in time', () => {
    const out = resample(new Float32Array(48_000).fill(0.5), 48_000)
    expect(out).toHaveLength(16_000)
    expect(out[100]).toBeCloseTo(0.5)
    expect(loudness(out)).toBeCloseTo(0.5)
    expect(resample(new Float32Array(10), 8000)).toHaveLength(10)
  })
})

describe('the end of speech', () => {
  const run = (d: PauseDetector, level: number, ms: number) => {
    let last = 'wait'
    for (let t = 0; t < ms && last === 'wait'; t += 85) last = d.feed(level, 85)
    return last
  }

  it('is a pause after something was said, not a gap between words', () => {
    const d = new PauseDetector()
    expect(run(d, 0.004, 900)).toBe('wait')
    expect(run(d, 0.08, 1200)).toBe('wait')
    expect(run(d, 0.004, 700)).toBe('wait')
    expect(run(d, 0.06, 800)).toBe('wait')
    expect(run(d, 0.004, 3000)).toBe('done')
  })

  it('gives up when nobody speaks', () => {
    expect(run(new PauseDetector(), 0.005, 9000)).toBe('nothing')
  })

  it('also ends in a noisy room', () => {
    const d = new PauseDetector()
    expect(run(d, 0.014, 1000)).toBe('wait')
    expect(run(d, 0.12, 1500)).toBe('wait')
    expect(run(d, 0.014, 3000)).toBe('done')
  })

  it('stops after half a minute', () => {
    expect(run(new PauseDetector(), 0.1, 40_000)).toBe('done')
  })
})
