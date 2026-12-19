// Two short tones that say when the microphone opens and closes, the way voice
// assistants do: rising when you can speak, falling when it stopped listening. The
// audio context has to start inside a tap on iOS; after that it may play at any time.

let ctx: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  ctx ??= new Ctor()
  return ctx
}

/** Call from a tap so later tones may play without one. */
export function unlockChime() {
  const c = audio()
  if (c?.state === 'suspended') void c.resume()
}

export function chime(kind: 'open' | 'close') {
  const c = audio()
  if (!c || c.state !== 'running') return
  const notes = kind === 'open' ? [660, 990] : [880, 587]
  notes.forEach((f, i) => {
    const t = c.currentTime + i * 0.09
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = 'sine'
    osc.frequency.value = f
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12)
    osc.connect(gain).connect(c.destination)
    osc.start(t)
    osc.stop(t + 0.13)
  })
}
