// Numbers in German style ("1.234", "72,5"), matching the interface language and the
// decimal keypad of a German iPhone. Input accepts a comma or a point.

const locale = 'de-DE'

const intFmt = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
const oneFmt = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
const twoFmt = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })

export const fmtInt = (n: number) => intFmt.format(Math.round(n))
export const fmt1 = (n: number) => oneFmt.format(n)
export const fmt2 = (n: number) => twoFmt.format(n)

/** A change with its sign: "+0,3 kg", "−0,5 kg", "±0 kg". */
const signed = (fmt: (n: number) => string, n: number, digits: number) => {
  const r = Math.round(Math.abs(n) * 10 ** digits) / 10 ** digits
  return `${r === 0 ? '±' : n > 0 ? '+' : '−'}${fmt(r)}`
}
export const signedKg = (n: number) => `${signed(fmt1, n, 1)} kg`
export const signedPct = (n: number) => `${signed(fmt2, n, 2)} %`

const euroFmt = new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR' })
/** "3,98 €" */
export const fmtEuro = (n: number) => euroFmt.format(n)

/** Accepts "72,5", "72.5", " 72 " and returns null for anything that is not a finite number. */
export function parseDecimal(input: string): number | null {
  const s = input.trim().replace(/\s/g, '').replace(',', '.')
  if (s === '' || s === '.' || s === '-') return null
  if (!/^-?\d*\.?\d*$/.test(s)) return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

export function fmtDuration(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  return `${m}:${String(sec).padStart(2, '0')}`
}

export function fmtWeight(kg: number): string {
  return `${fmt2(kg)} kg`
}

/** A workout's length in whole minutes: "55 Min", or "1 Std 05" from an hour on. */
export function fmtMinutes(totalSec: number): string {
  const m = Math.max(0, Math.round(totalSec / 60))
  return m < 60 ? `${m} Min` : `${Math.floor(m / 60)} Std ${String(m % 60).padStart(2, '0')}`
}

/** "1 Satz", "3 Sätze": German count with the right noun form. */
export function count(n: number, one: string, many: string): string {
  return `${fmtInt(n)} ${n === 1 ? one : many}`
}

export function pluralize(n: number, one: string, many = `${one}s`): string {
  return `${fmtInt(n)} ${n === 1 ? one : many}`
}
