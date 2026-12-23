import { describe, expect, it } from 'vitest'
import { ownDayNames, sessionKind } from './ownplan'

describe('names for days put together by hand', () => {
  it('says what a session is', () => {
    expect(sessionKind(['chest', 'chest', 'shoulders', 'triceps'])).toBe('Push')
    expect(sessionKind(['back', 'back', 'biceps'])).toBe('Pull')
    expect(sessionKind(['quads', 'hamstrings', 'calves'])).toBe('Beine')
    expect(sessionKind(['chest', 'back', 'biceps'])).toBe('Oberkörper')
    expect(sessionKind(['quads', 'chest', 'back'])).toBe('Ganzkörper')
    expect(sessionKind(['abs', 'abs'])).toBe('Bauch')
    expect(sessionKind([])).toBeNull()
  })

  it('lets one odd exercise in five pass, and never counts abs', () => {
    expect(sessionKind(['back', 'back', 'biceps', 'biceps', 'shoulders'])).toBe('Pull')
    expect(sessionKind(['quads', 'quads', 'hamstrings', 'abs', 'abs'])).toBe('Beine')
  })

  it('letters days of the same kind and keeps names typed in and empty days', () => {
    expect(
      ownDayNames([
        { name: 'Tag 1', groups: ['chest', 'back'] },
        { name: 'Tag 2', groups: ['quads'] },
        { name: 'Tag 3', groups: ['back', 'chest'] },
        { name: 'Arme', groups: ['biceps'] },
        { name: 'Tag 5', groups: [] },
      ]),
    ).toEqual(['Oberkörper A', 'Beine', 'Oberkörper B', 'Arme', 'Tag 5'])
  })
})
