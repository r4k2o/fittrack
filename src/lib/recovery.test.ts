import { describe, expect, it } from 'vitest'
import { errorLine, shouldReload } from './recovery'

const named = (name: string, message: string) => Object.assign(new Error(message), { name })

describe('recovering from an error', () => {
  it('tries once by itself where loading again helps', () => {
    const cursor = named('UnknownError', 'Unable to open cursor')
    expect(shouldReload(cursor, null, 1_000_000)).toBe(true)
    expect(shouldReload(cursor, 990_000, 1_000_000)).toBe(false)
    expect(shouldReload(cursor, 900_000, 1_000_000)).toBe(true)
    expect(shouldReload(new Error('Connection to Indexed Database server lost. Refresh the page to try again'), null)).toBe(true)
    expect(shouldReload(new TypeError('Importing a module script failed.'), null)).toBe(true)
  })

  it('shows a mistake in the app right away', () => {
    expect(shouldReload(new TypeError("undefined is not an object (evaluating 'a.b')"), null)).toBe(false)
    expect(shouldReload(undefined, null)).toBe(false)
  })

  it('puts the error into one line', () => {
    expect(errorLine(named('UnknownError', 'Unable to\n open cursor'))).toBe('UnknownError: Unable to open cursor')
    expect(errorLine(named('UnknownError', 'Unable to open cursor\n UnknownError: Unable to open cursor'))).toBe('UnknownError: Unable to open cursor')
    expect(errorLine('kaputt')).toBe('kaputt')
  })
})
