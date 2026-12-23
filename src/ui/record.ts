// Records speech with the microphone until the speaker pauses, as a small WAV. Used where
// the phone's own speech recognition is missing or refuses to run, as in home-screen apps
// on some iOS versions.

import { encodeWav, loudness, PauseDetector, resample, SPEECH_RATE } from '../lib/wav'

export interface Recording {
  /** Stop now and hand over what was said so far. */
  finish: () => void
  /** Stop and forget it. */
  cancel: () => void
}

const Context = () => {
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }
  return w.AudioContext ?? w.webkitAudioContext ?? null
}

export const canRecord = (): boolean => typeof window !== 'undefined' && !!Context() && !!navigator.mediaDevices?.getUserMedia

export function record(on: {
  /** The microphone delivers sound. */
  live: () => void
  /** Loudness of the moment, 0 to 1. */
  level: (n: number) => void
  /** The recording, or null when nobody spoke. */
  done: (wav: Blob | null) => void
  error: (e: unknown) => void
}): Recording {
  let closed = false
  let stream: MediaStream | null = null
  let started = false
  let length = 0
  const chunks: Float32Array[] = []
  const detector = new PauseDetector()
  // made inside the tap, while the browser still allows sound to start
  const ctx = new (Context()!)()

  const close = () => {
    if (closed) return false
    closed = true
    window.clearTimeout(silent)
    stream?.getTracks().forEach((t) => t.stop())
    void ctx.close().catch(() => undefined)
    return true
  }
  const fail = (e: unknown) => {
    if (close()) on.error(e)
  }
  const finish = (heard: boolean) => {
    if (!close()) return
    if (!heard || !length) return on.done(null)
    const all = new Float32Array(length)
    let at = 0
    for (const c of chunks) {
      all.set(c, at)
      at += c.length
    }
    const rate = Math.min(ctx.sampleRate, SPEECH_RATE)
    on.done(new Blob([encodeWav(resample(all, ctx.sampleRate), rate)], { type: 'audio/wav' }))
  }
  let silent = 0

  void (async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      if (closed) return s.getTracks().forEach((t) => t.stop())
      stream = s
      if (ctx.state !== 'running') await ctx.resume()
      // a worklet would need its own file; this one runs everywhere and speech is light work
      const tap = ctx.createScriptProcessor(4096, 1, 1)
      tap.onaudioprocess = (e) => {
        if (closed) return
        const samples = new Float32Array(e.inputBuffer.getChannelData(0))
        if (!started) {
          started = true
          window.clearTimeout(silent)
          on.live()
        }
        chunks.push(samples)
        length += samples.length
        const level = loudness(samples)
        on.level(Math.min(1, level * 8))
        const heard = detector.feed(level, (samples.length / ctx.sampleRate) * 1000)
        if (heard !== 'wait') finish(heard === 'done')
      }
      ctx.createMediaStreamSource(s).connect(tap)
      tap.connect(ctx.destination)
      silent = window.setTimeout(() => fail(new Error('Das Mikrofon liefert keinen Ton.')), 5000)
    } catch (e) {
      fail(e)
    }
  })()

  return {
    // a tap on "done" counts as having spoken, also when it was very quiet
    finish: () => finish(detector.spoke || length / ctx.sampleRate > 0.8),
    cancel: () => void close(),
  }
}
