import { describe, expect, it } from 'vitest'
import { resolveScheme } from './theme'

describe('colour scheme', () => {
  it('follows the iPhone only when set to system', () => {
    expect(resolveScheme('system', true)).toBe('dark')
    expect(resolveScheme('system', false)).toBe('light')
    expect(resolveScheme('light', true)).toBe('light')
    expect(resolveScheme('dark', false)).toBe('dark')
  })
})
