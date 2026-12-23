// Names for the days of a plan put together by hand: "Tag 1" becomes "Push", "Beine" or
// "Ganzkörper B" as soon as its exercises say what it is. A name typed in by hand stays.

import type { Group } from './volume'

const PART: Partial<Record<Group, 'push' | 'pull' | 'legs'>> = {
  chest: 'push',
  shoulders: 'push',
  triceps: 'push',
  back: 'pull',
  biceps: 'pull',
  quads: 'legs',
  hamstrings: 'legs',
  glutes: 'legs',
  calves: 'legs',
}

export const defaultDayName = (n: number): string => `Tag ${n}`
const isDefault = (name: string) => /^Tag \d+$/.test(name)

/** Up to a fifth of a session may be something else without changing what it is called. */
const FEW = 0.2

/** What a session is, from the first main muscle group of each exercise; null when it has none. */
export function sessionKind(groups: readonly (Group | undefined)[]): string | null {
  const n = { push: 0, pull: 0, legs: 0 }
  for (const g of groups) {
    const p = g && PART[g]
    if (p) n[p]++
  }
  const total = n.push + n.pull + n.legs
  if (!total) return groups.includes('abs') ? 'Bauch' : null
  const few = (x: number) => x / total <= FEW
  if (few(n.push + n.pull)) return 'Beine'
  if (!few(n.legs)) return 'Ganzkörper'
  if (few(n.pull)) return 'Push'
  if (few(n.push)) return 'Pull'
  return 'Oberkörper'
}

/** The name to show for each day; days of the same kind get A, B, C. */
export function ownDayNames(days: readonly { name: string; groups: readonly (Group | undefined)[] }[]): string[] {
  const kinds = days.map((d) => (isDefault(d.name) ? sessionKind(d.groups) : null))
  const seen = new Map<string, number>()
  return days.map((d, i) => {
    const kind = kinds[i]
    if (!kind) return d.name
    if (kinds.filter((k) => k === kind).length === 1) return kind
    const n = seen.get(kind) ?? 0
    seen.set(kind, n + 1)
    return `${kind} ${String.fromCharCode(65 + n)}`
  })
}
