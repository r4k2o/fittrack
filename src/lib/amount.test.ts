import { describe, expect, it } from 'vitest'
import { fmtAmount, parseQuantity } from './amount'

describe('package sizes', () => {
  it('reads sizes from label text', () => {
    expect(parseQuantity('500 g')).toEqual({ amount: 500, unit: 'g' })
    expect(parseQuantity('1,5L')).toEqual({ amount: 1500, unit: 'ml' })
    expect(parseQuantity('6 x 1,5 l')).toEqual({ amount: 9000, unit: 'ml' })
    expect(parseQuantity('4x125g')).toEqual({ amount: 500, unit: 'g' })
    expect(parseQuantity('0,5 kg')).toEqual({ amount: 500, unit: 'g' })
    expect(parseQuantity('25cl')).toEqual({ amount: 250, unit: 'ml' })
    expect(parseQuantity('Bananen')).toBeNull()
  })

  it('writes amounts in words', () => {
    expect(fmtAmount(1500, 'g')).toBe('1,5 kg')
    expect(fmtAmount(320, 'g')).toBe('320 g')
  })
})
