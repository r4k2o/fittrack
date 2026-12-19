// The browser's own speech: recognition for what the user says, synthesis for what the
// assistant answers. Both are missing in some places (recognition in some home-screen
// apps, either one in tests), so every caller copes with null.

export type Recognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  start: () => void
  stop: () => void
  abort?: () => void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onstart?: (() => void) | null
  /** The microphone delivers audio (not in every browser). */
  onaudiostart?: (() => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
}

export function speechApi(): (new () => Recognition) | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null)

export const canSpeak = () => synth() != null

/** iOS only lets a page speak once speaking started inside a tap: call this from one. */
export function unlockSpeech() {
  const s = synth()
  if (!s) return
  const u = new SpeechSynthesisUtterance('')
  u.volume = 0
  s.speak(u)
}

function germanVoice() {
  const voices = synth()?.getVoices() ?? []
  return voices.find((v) => v.lang === 'de-DE' && v.localService) ?? voices.find((v) => v.lang.startsWith('de'))
}

/** Reads the text aloud; onEnd runs once when it is done, cut off or impossible. */
export function speak(text: string, onEnd?: () => void) {
  const s = synth()
  if (!s || !text.trim()) {
    onEnd?.()
    return
  }
  s.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'de-DE'
  const voice = germanVoice()
  if (voice) u.voice = voice
  u.rate = 1.05
  let done = false
  const end = () => {
    if (done) return
    done = true
    onEnd?.()
  }
  u.onend = end
  u.onerror = end
  // A voice that never starts (iOS before the first tap) would leave the caller waiting.
  let started = false
  u.onstart = () => {
    started = true
  }
  setTimeout(() => {
    if (!started) {
      s.cancel()
      end()
    }
  }, 2500)
  s.speak(u)
}

export function stopSpeaking() {
  synth()?.cancel()
}
