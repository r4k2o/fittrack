import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { exercises } from '../data/exercises.json'
import { productUrl, searchUrl } from '../adapters/openFoodFacts'
import { buildRequest, PROVIDERS, type AiProvider } from '../lib/ai'
import { deviceOf, isInApp } from './device'
import { example, MAX_REPS, MIN_REPS } from './example'
import { MOVES } from './figure'

const file = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')

describe('website', () => {
  it('recognises the device, an iPad that calls itself a Mac included', () => {
    expect(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X)')).toBe('ios')
    expect(deviceOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('ios')
    expect(deviceOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe('desktop')
    expect(deviceOf('Mozilla/5.0 (Linux; Android 16; Pixel 9)')).toBe('android')
    expect(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('desktop')
    expect(isInApp('Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) Instagram 400.0')).toBe(true)
    expect(isInApp('Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) Version/18.6 Safari/604.1')).toBe(false)
  })

  it('shows what the app itself would set for the next workout', () => {
    expect(example([10, 10])).toMatchObject({ kg: '62,5' })
    expect(example([9, 8]).reps).toBe('10 und 9 Wiederholungen')
    expect(example([8, 8]).why).toContain('Gleich stark')
    expect(example([7, 7]).reps).toBe('2 Sätze mit je 8 Wiederholungen')
    expect(Number.parseFloat(example([3, 2]).kg)).toBeLessThan(60)
    for (let a = MIN_REPS; a <= MAX_REPS; a++) for (let b = MIN_REPS; b <= MAX_REPS; b++) expect(example([a, b]).why).toBeTruthy()
  })

  it('starts from the same numbers the page shows without JavaScript', () => {
    const html = file('start/index.html')
    const start = [...html.matchAll(/<output[^>]*>(\d+)<\/output>/g)].map((m) => Number(m[1]))
    const next = example(start)
    for (const text of [`<b id="next-kg">${next.kg}</b>`, next.reps, next.why]) expect(html).toContain(text)
    expect(html).toContain(`${exercises.length} Übungen`)
  })

  it('moves exercises of the library, with the same muscles in red', () => {
    const html = file('start/index.html')
    expect([...html.matchAll(/data-move="([^"]+)"/g)].map((m) => m[1])).toEqual(Object.keys(MOVES))
    for (const [id, { main, helping }] of Object.entries(MOVES)) {
      const e = exercises.find((x) => x.id.replace(/^\w+:/, '') === id)
      expect([e?.primary, e?.secondary], id).toEqual([main, helping])
    }
  })

  it('lets the app reach every server it needs through the security policy', () => {
    const config = file('vite.config.ts')
    const ai = (Object.keys(PROVIDERS) as AiProvider[]).map((provider) => buildRequest({ provider, model: 'm', key: 'k', prompt: 'p', json: true }).url)
    for (const url of ai) expect(config).toContain(`'${new URL(url).origin}'`)
    expect(config).toContain("'https://*.openfoodfacts.org'")
    for (const url of [productUrl('4000521006112'), searchUrl('skyr')]) expect(new URL(url).hostname).toMatch(/\.openfoodfacts\.org$/)
  })
})
