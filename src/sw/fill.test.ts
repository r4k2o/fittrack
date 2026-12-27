import { describe, expect, it } from 'vitest'
import { fill, type Entry } from './fill'

const entries = (n: number): Entry[] => Array.from({ length: n }, (_, i) => ({ url: `f${i}`, key: `https://x.test/f${i}?__WB_REVISION__=1`, fresh: true }))
const store = (keys: string[] = []) => {
  const kept = new Set(keys)
  return { kept, keys: async () => [...kept].map((url) => ({ url }) as Request), put: async (key: RequestInfo | URL) => void kept.add(String(key)) }
}

describe('loading a new version', () => {
  it('takes several files at a time, but not all at once', async () => {
    const cache = store()
    let open = 0
    let most = 0
    await fill(entries(50), cache, async () => {
      most = Math.max(most, ++open)
      await new Promise((r) => setTimeout(r, 1))
      open--
      return new Response('x')
    })
    expect(cache.kept.size).toBe(50)
    expect(most).toBe(8)
  })

  it('goes on where an interrupted update stopped, and loads nothing twice', async () => {
    const all = entries(10)
    const cache = store(all.slice(0, 7).map((f) => f.key))
    const loaded: string[] = []
    const steps: string[] = []
    await fill([...all, all[9]], cache, async (f) => (loaded.push(f.url), new Response('x')), (done, total) => steps.push(`${done}/${total}`))
    expect(loaded).toEqual(['f7', 'f8', 'f9'])
    expect(steps).toEqual(['0/3', '1/3', '2/3', '3/3'])
  })

  it('leaves out what does not load', async () => {
    const cache = store()
    await fill(entries(3), cache, async (f) => {
      if (f.url === 'f0') throw new TypeError('offline')
      return new Response('x', { status: f.url === 'f1' ? 404 : 200 })
    })
    expect([...cache.kept]).toEqual(['https://x.test/f2?__WB_REVISION__=1'])
  })
})
