// Listening and speaking. `hear` takes one spoken sentence: with the browser's own speech
// recognition where it works, else by recording it and having the user's model write it
// down. Home-screen apps on iOS have recognition in some versions only, and in others it
// starts and never answers; once that happened, this phone records from then on.

import { canRecord, record, type Recording } from './record'

type Recognition = {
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

function speechApi(): (new () => Recognition) | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

// ---- listening ------------------------------------------------------------------------------

export interface Hearing {
  /** Writes down a recording; null when the provider cannot. */
  transcribe: ((wav: Blob) => Promise<string>) | null
  /** The microphone is open: the user can speak. */
  onLive: () => void
  /** The words so far, where the phone recognises them itself. */
  onText: (text: string) => void
  /** Loudness, 0 to 1, while recording. */
  onLevel?: (n: number) => void
  /** Finished speaking; the recording is being written down. */
  onReading?: () => void
  /** What was said, or null when nothing was understood. Comes once, unless onError does. */
  onDone: (text: string | null) => void
  onError: (message: string) => void
}

export interface Ear {
  /** The user is done speaking. */
  finish: () => void
  /** Stop listening and forget it: no more calls. */
  cancel: () => void
}

const PREFER = 'balance-ear'
/** Recognition failed here before. An iOS update changes the user agent and gets another try. */
const recordsHere = () => localStorage.getItem(PREFER) === navigator.userAgent
const recordFromNowOn = () => localStorage.setItem(PREFER, navigator.userAgent)

/** Whether this phone can listen at all; else the keyboard's microphone has to do. */
export const canHear = (transcribes: boolean): boolean => !!speechApi() || (transcribes && canRecord())

const DENIED = 'Mikrofon nicht erlaubt. Erlaube es, wenn dein Gerät danach fragt, oder in den Einstellungen.'

/** Listens for one sentence. Call it inside a tap: iOS opens the microphone only then. */
export function hear(h: Hearing): Ear {
  const Api = speechApi()
  const mayRecord = !!h.transcribe && canRecord()
  let over = false
  let stop: () => void = () => undefined
  let abort: () => void = () => undefined

  const end = (then: () => void) => {
    if (over) return
    over = true
    then()
  }

  const byRecording = () => {
    if (over) return
    const r: Recording = record({
      live: h.onLive,
      level: (n) => h.onLevel?.(n),
      error: (e) => end(() => h.onError(e instanceof DOMException && e.name === 'NotAllowedError' ? DENIED : 'Das Mikrofon ist gerade nicht verfügbar. Versuch es noch einmal oder tippe.')),
      done: (wav) => {
        if (!wav) return end(() => h.onDone(null))
        h.onReading?.()
        h.transcribe!(wav).then(
          (text) => end(() => h.onDone(text || null)),
          (e: unknown) => end(() => h.onError(e instanceof Error ? e.message : String(e))),
        )
      },
    })
    stop = r.finish
    abort = r.cancel
  }

  const byRecognition = (Recogniser: new () => Recognition) => {
    const r = new Recogniser()
    r.lang = 'de-AT'
    r.interimResults = true
    r.continuous = false
    let live = false
    let said = ''
    let closed = false
    let failed: string | null = null
    let timer = 0
    const watch = (ms: number, then: () => void) => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => !closed && then(), ms)
    }
    const opened = () => {
      if (live || over) return
      live = true
      h.onLive()
      // Silence after the microphone opened: stop instead of waiting forever.
      watch(8000, () => giveUp())
    }
    const closing = () => {
      if (closed) return
      closed = true
      window.clearTimeout(timer)
      if (over) return
      if (said.trim()) return end(() => h.onDone(said.trim()))
      if (mayRecord) recordFromNowOn()
      // It never opened: record this very sentence instead.
      if (!live && mayRecord) return byRecording()
      if (failed) return end(() => h.onError(failed!))
      end(() => (live ? h.onDone(null) : h.onError('Das Mikrofon ist nicht angesprungen. Versuch es noch einmal.')))
    }
    // Some versions never report the end after a failure.
    const giveUp = () => {
      ;(live ? r.stop : (r.abort ?? r.stop)).call(r)
      window.setTimeout(closing, 1200)
    }
    // Without an audiostart event, the start event is the best sign there is.
    if ('onaudiostart' in r) r.onaudiostart = opened
    else r.onstart = opened
    r.onresult = (e) => {
      said = Array.from(e.results, (res) => res[0]?.transcript ?? '').join(' ')
      opened()
      if (!over) h.onText(said)
      watch(4000, giveUp)
    }
    r.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return
      failed = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? DENIED : 'Die Spracherkennung antwortet nicht. Versuch es noch einmal oder tippe.'
      if (!live) watch(300, closing)
    }
    r.onend = closing
    stop = giveUp
    abort = () => {
      closed = true
      window.clearTimeout(timer)
      ;(r.abort ?? r.stop).call(r)
    }
    try {
      r.start()
    } catch {
      closing()
      return
    }
    // No sound within three seconds: the microphone never really opened.
    watch(3000, giveUp)
  }

  if (Api && !(mayRecord && recordsHere())) byRecognition(Api)
  else if (mayRecord) byRecording()
  else end(() => h.onError('Hier kann die App nicht zuhören. Tippe stattdessen.'))

  return {
    finish: () => stop(),
    cancel: () => {
      over = true
      abort()
    },
  }
}

// ---- speaking -------------------------------------------------------------------------------

const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null)

export const canSpeak = () => synth() != null

let unlocked = false

/** iOS only lets a page speak once speaking started inside a tap: call this from one. */
export function unlockSpeech() {
  const s = synth()
  if (!s || unlocked) return
  unlocked = true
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
