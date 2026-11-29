import { describe, expect, it } from 'vitest'
import { fmtAmount, packagesText, parseQuantity, stockStatus } from './pantry'
import { classifyLine, matchScore, memoryKey, normalizeLine, parseReceipt } from './receipt'

describe('package sizes', () => {
  it('reads label and receipt text into grams or millilitres', () => {
    expect(parseQuantity('500 g')).toEqual({ amount: 500, unit: 'g' })
    expect(parseQuantity('1,5L')).toEqual({ amount: 1500, unit: 'ml' })
    expect(parseQuantity('6 x 1,5 l')).toEqual({ amount: 9000, unit: 'ml' })
    expect(parseQuantity('4x125g')).toEqual({ amount: 500, unit: 'g' })
    expect(parseQuantity('JA! TOASTBROT 500G')).toEqual({ amount: 500, unit: 'g' })
    expect(parseQuantity('0,5 kg')).toEqual({ amount: 500, unit: 'g' })
    expect(parseQuantity('25cl')).toEqual({ amount: 250, unit: 'ml' })
    expect(parseQuantity('Bananen')).toBeNull()
  })

  it('says when an item runs low or is empty', () => {
    expect(stockStatus({ remaining: 400, packageAmount: 500 })).toBe('ok')
    expect(stockStatus({ remaining: 90, packageAmount: 500 })).toBe('low')
    expect(stockStatus({ remaining: 0.2, packageAmount: 500 })).toBe('empty')
    expect(stockStatus({ remaining: 90, packageAmount: 500, lowAt: 50 })).toBe('ok')
    expect(fmtAmount(1500, 'g')).toBe('1,5 kg')
    expect(fmtAmount(320, 'g')).toBe('320 g')
    expect(packagesText({ remaining: 1000, packageAmount: 500, unit: 'g' })).toBe('2 × 500 g')
  })
})

describe('receipts', () => {
  it('reads the model answer, keeps the line order and sorts out deposit, discounts and non-food', () => {
    const r = parseReceipt(
      JSON.stringify({
        store: 'REWE',
        date: '2026-11-28',
        total: '7,43',
        items: [
          { raw: 'JA! TOASTBROT 500G', qty: 1, price: 0.99, kind: 'food', name: 'Buttertoast', brand: 'ja!', size: '500 g' },
          { raw: 'BANANEN', qty: 1, price: '1,64', weightKg: '1,1', kind: 'food', name: 'Bananen' },
          { raw: 'PFAND 0,25', price: 0.25, kind: 'food' },
          { raw: 'TRAGETASCHE', price: 0.2, kind: 'food' },
          { raw: 'RABATT 10%', price: -0.3, kind: 'food' },
          { raw: '2 X SKYR NATUR', qty: 2, price: 2.58, kind: 'food', name: 'Skyr natur', brand: null, size: null },
          { raw: '' },
        ],
      }),
    )
    expect(r.store).toBe('REWE')
    expect(r.total).toBeCloseTo(7.43)
    expect(r.lines.map((l) => l.kind)).toEqual(['food', 'food', 'deposit', 'nonfood', 'discount', 'food'])
    expect(r.lines.map((l) => l.include)).toEqual([true, true, false, false, false, true])
    expect(r.lines[0].packageAmount).toBe(500)
    expect(r.lines[1].weightKg).toBeCloseTo(1.1)
    expect(r.lines[5].qty).toBe(2)
  })

  it('keys learned lines by store and text, ignoring price and VAT letters', () => {
    expect(normalizeLine('JA! TOASTBROT 500G   0,99 A')).toBe('ja! toastbrot 500g')
    expect(memoryKey('REWE Markt', '2 X SKYR NATUR')).toBe(memoryKey('rewe markt', 'SKYR NATUR'))
    expect(memoryKey(null, 'MILCH')).toBe('laden|milch')
  })

  it('scores a product by name, brand and size', () => {
    const line = { name: 'Buttertoast', brand: 'ja!', size: '500 g' }
    expect(matchScore(line, { name: 'Buttertoast', brand: 'ja!', packageAmount: 500 })).toBe(1)
    expect(matchScore(line, { name: 'Buttertoast', brand: 'Golden Toast', packageAmount: 500 })).toBe(0.75)
    expect(matchScore(line, { name: 'Vollkorntoast', brand: 'ja!', packageAmount: 750 })).toBeLessThan(0.5)
    expect(classifyLine('LEERGUT', 'food', -0.75)).toBe('deposit')
    expect(classifyLine('AKTION MILCH 1L', 'food', 1.29)).toBe('food')
    expect(classifyLine('AKTIONSRABATT', 'food', -0.5)).toBe('discount')
    expect(classifyLine('SIE SPAREN', null, null)).toBe('discount')
  })
})
