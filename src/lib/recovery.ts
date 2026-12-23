// What to do when a page fails. Two kinds of errors are gone after loading the app again:
// iOS cuts the connection to the database of an app it had put to sleep, and after an
// update an open app may ask for a file that no longer exists.

const PASSING = /indexed ?db|database|cursor|connection|transaction|module script|dynamically imported|preload/i
const PASSING_NAMES = new Set(['UnknownError', 'DatabaseClosedError', 'OpenFailedError', 'InvalidStateError', 'TransactionInactiveError', 'AbortError'])

/** One attempt by itself; if it fails again this soon, the user is told. */
const AGAIN_AFTER_MS = 60_000

/** Whether loading the app again is worth a try, `last` being the time of the previous one. */
export function shouldReload(error: unknown, last: number | null, now = Date.now()): boolean {
  if (last != null && now - last < AGAIN_AFTER_MS) return false
  const { name, message } = (error ?? {}) as { name?: string; message?: string }
  return PASSING_NAMES.has(name ?? '') || PASSING.test(message ?? '')
}

/** The error in one line, for a screenshot. */
export function errorLine(error: unknown): string {
  const { name, message, statusText } = (error ?? {}) as { name?: string; message?: string; statusText?: string }
  // Dexie repeats the browser's error behind its own message
  const text = (message ?? statusText ?? String(error)).replace(/\s+/g, ' ').trim().replace(/^(.+) \w+: \1$/, '$1')
  return (name && !text.startsWith(name) ? `${name}: ${text}` : text).slice(0, 220)
}
