import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// A phone made of fakes: `hear` only needs window, localStorage and the two ways to listen.
type Fake = { onresult?: (e: unknown) => void; onend?: () => void; onerror?: (e: { error: string }) => void; onaudiostart?: (() => void) | null; start: () => void; stop: () => void; abort: () => void }
let recogniser: Fake | null
let starts = 0
let behave: (r: Fake) => void
const store = new Map<string, string>()
const recorded = vi.fn()
let recordDone: (wav: Blob | null) => void
let recordError: (e: unknown) => void

vi.mock('./record', () => ({
  canRecord: () => true,
  record: (on: { live: () => void; done: (wav: Blob | null) => void; error: (e: unknown) => void }) => {
    recorded()
    recordDone = on.done
    recordError = on.error
    on.live()
    return { finish: () => on.done(new Blob(['x'])), cancel: () => undefined }
  },
}))

class Recogniser {
  onaudiostart: (() => void) | null = null
  onend?: () => void
  start() {
    starts++
    recogniser = this as unknown as Fake
    behave(recogniser)
  }
  stop() {
    this.onend?.()
  }
  abort() {
    this.onend?.()
  }
}

const listen = async (transcribe: ((w: Blob) => Promise<string>) | null = async () => 'aufgenommen') => {
  const { hear } = await import('./speech')
  const calls: string[] = []
  const ear = hear({
    transcribe,
    onLive: () => calls.push('live'),
    onText: (t) => calls.push(`text ${t}`),
    onReading: () => calls.push('reading'),
    onDone: (t) => calls.push(`done ${t}`),
    onError: (m) => calls.push(`error ${m}`),
  })
  return { calls, ear }
}
const results = (t: string) => ({ results: [[{ transcript: t }]] })

beforeEach(() => {
  vi.useFakeTimers()
  store.clear()
  starts = 0
  recorded.mockClear()
  behave = () => undefined
  vi.stubGlobal('window', { SpeechRecognition: Recogniser, setTimeout, clearTimeout })
  vi.stubGlobal('navigator', { userAgent: 'iPhone 27' })
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('hearing a sentence', () => {
  it('takes the words from the phone itself where that works', async () => {
    const { calls } = await listen()
    recogniser!.onaudiostart!()
    recogniser!.onresult!(results('zwei Eier'))
    recogniser!.onend!()
    expect(calls).toEqual(['live', 'text zwei Eier', 'done zwei Eier'])
    expect(recorded).not.toHaveBeenCalled()
  })

  it('records the same sentence when recognition is refused, and from then on at once', async () => {
    behave = (r) => queueMicrotask(() => r.onerror!({ error: 'service-not-allowed' }))
    const { calls } = await listen()
    await vi.advanceTimersByTimeAsync(400)
    expect(recorded).toHaveBeenCalledTimes(1)
    recordDone(new Blob(['x']))
    await vi.runAllTimersAsync()
    expect(calls).toEqual(['live', 'reading', 'done aufgenommen'])
    const second = await listen()
    expect(starts).toBe(1)
    second.ear.finish()
    await vi.runAllTimersAsync()
    expect(second.calls.at(-1)).toBe('done aufgenommen')
  })

  it('records when the microphone never opens, even if the end is never reported', async () => {
    const { calls } = await listen()
    recogniser!.abort = () => undefined
    await vi.advanceTimersByTimeAsync(4500)
    expect(recorded).toHaveBeenCalledTimes(1)
    expect(calls).toEqual(['live'])
  })

  it('records next time when recognition opened but never answered', async () => {
    const { calls } = await listen()
    recogniser!.onaudiostart!()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(calls).toEqual(['live', 'done null'])
    await listen()
    expect(recorded).toHaveBeenCalledTimes(1)
    // an iOS update may have repaired it
    vi.stubGlobal('navigator', { userAgent: 'iPhone 28' })
    await listen()
    expect(starts).toBe(2)
  })

  it('says why when nothing can listen', async () => {
    behave = (r) => queueMicrotask(() => r.onerror!({ error: 'not-allowed' }))
    const { calls } = await listen(null)
    await vi.advanceTimersByTimeAsync(400)
    expect(calls[0]).toMatch(/^error Mikrofon nicht erlaubt/)
    vi.stubGlobal('window', { setTimeout, clearTimeout })
    const none = await listen(null)
    expect(none.calls).toHaveLength(0 + 1)
    const { calls: denied } = await listen()
    recordError(new Error('x'))
    expect(denied.at(-1)).toMatch(/^error Das Mikrofon ist gerade nicht/)
  })

  it('stays silent after cancel', async () => {
    const { calls, ear } = await listen()
    recogniser!.onaudiostart!()
    ear.cancel()
    recogniser!.onresult!(results('zu spät'))
    await vi.runAllTimersAsync()
    expect(calls).toEqual(['live'])
  })
})
