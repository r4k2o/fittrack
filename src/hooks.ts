import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { db } from './db'
import { HOME_ID } from './store/households'
import { pantryItems } from './store/pantry'
import { sumNutrients } from './lib/macros'
import { needsRestock } from './lib/pantry'
import { localDay } from './lib/dates'
import { SETTING_DEFAULTS, type SettingsMap } from './store/settings'
import { targetFor } from './store/profile'

/** A setting, live. Undefined only while the first read is in flight. */
export function useSetting<K extends keyof SettingsMap>(key: K): SettingsMap[K] | undefined {
  return useLiveQuery(async () => {
    const row = await db.settings.get(key)
    return (row ? row.value : SETTING_DEFAULTS[key]) as SettingsMap[K]
  }, [key])
}

/** Today's local day; rolls over at midnight and when the app comes back to the front. */
export function useToday(): string {
  const [day, setDay] = useState(localDay())
  useEffect(() => {
    const check = () => setDay(localDay())
    const t = window.setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  return day
}

/** The current time, re-rendering every `ms` while mounted. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms)
    return () => window.clearInterval(t)
  }, [ms])
  return now
}

/**
 * Days since the last backup (or since first use, without one) once that reaches a
 * week; null before that. Drives the badge on More and the reminder row there.
 */
export function useBackupDue(): { days: number; never: boolean } | null {
  const lastBackupAt = useSetting('lastBackupAt')
  const firstRunAt = useSetting('firstRunAt')
  const today = useToday()
  if (lastBackupAt === undefined || firstRunAt === undefined) return null
  const since = lastBackupAt ?? firstRunAt
  if (!since) return null
  const days = Math.round((new Date(`${today}T12:00:00`).getTime() - new Date(`${localDay(new Date(since))}T12:00:00`).getTime()) / 86_400_000)
  return days >= 7 ? { days, never: !lastBackupAt } : null
}

/** The target in force on a day; days before the first target show the first one. */
export function useTarget(date: string) {
  return useLiveQuery(async () => (await targetFor(date)) ?? (await db.nutritionTargets.orderBy('effectiveFrom').first()), [date])
}

/**
 * Keeps the screen awake while `active` (iOS 18.4+ in an installed web app). The
 * lock is released by the system when the app goes to the background, so it is
 * requested again when the app returns.
 */
export function useWakeLock(active: boolean): boolean {
  const [held, setHeld] = useState(false)
  const sentinel = useRef<WakeLockSentinel | null>(null)
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let cancelled = false
    const acquire = async () => {
      if (document.visibilityState !== 'visible' || sentinel.current) return
      try {
        const s = await navigator.wakeLock.request('screen')
        if (cancelled) {
          await s.release()
          return
        }
        sentinel.current = s
        setHeld(true)
        s.addEventListener('release', () => {
          sentinel.current = null
          setHeld(false)
        })
      } catch {
        setHeld(false)
      }
    }
    void acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', acquire)
      void sentinel.current?.release()
      sentinel.current = null
    }
  }, [active])
  return held
}

export function isStandalone(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

export function isIos(): boolean {
  const ua = navigator.userAgent
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
}

/** 'light' or 'dark', following the system setting live (charts read colours from CSS). */
export function useColorScheme(): 'light' | 'dark' {
  const query = '(prefers-color-scheme: dark)'
  const [scheme, setScheme] = useState<'light' | 'dark'>(() => (window.matchMedia?.(query).matches ? 'dark' : 'light'))
  useEffect(() => {
    const mq = window.matchMedia?.(query)
    if (!mq) return
    const on = () => setScheme(mq.matches ? 'dark' : 'light')
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return scheme
}

/** An object URL for a Blob, revoked when the Blob changes or the component goes away. */
export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!blob) {
      setUrl(null)
      return
    }
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}

/**
 * Pantry items that need buying, per the warning setting (0 when warnings are off).
 * Drives the dot on the Food tab and, where the phone allows, the app icon badge.
 */
export function useRestockCount(): number {
  const mode = useSetting('pantryWarn')
  const n = useLiveQuery(async () => {
    if (!mode || mode === 'off') return 0
    const items = await pantryItems()
    return items.filter((i) => needsRestock(i, mode)).length
  }, [mode])
  useEffect(() => {
    if (n == null) return
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
    void (n > 0 ? nav.setAppBadge?.(n) : nav.clearAppBadge?.())?.catch(() => undefined)
  }, [n])
  return n ?? 0
}

export interface DayLeft {
  kcal: number | null
  protein: number | null
}

/** What is left of a day's calories and protein, live. */
export function useDayLeft(date: string): DayLeft {
  const target = useTarget(date)
  const eaten = useLiveQuery(async () => sumNutrients((await db.diaryEntries.where('date').equals(date).toArray()).map((e) => e.macros)), [date])
  if (!target || !eaten) return { kcal: null, protein: null }
  return { kcal: target.kcal - eaten.kcal, protein: target.proteinG - eaten.protein }
}

/** Grams of protein in everything at home, from each food's own nutrition values. */
export function usePantryProtein(): number | undefined {
  return useLiveQuery(async () => {
    const items = await pantryItems()
    const foods = await db.foods.bulkGet(items.map((i) => i.foodId))
    return items.reduce((n, item, i) => n + ((foods[i]?.per100.protein ?? 0) * Math.max(0, item.remaining)) / 100, 0)
  }, [])
}

/** The active household, resolved the same way the stores do. */
export function useActiveHousehold() {
  const list = useSetting('households')
  const active = useSetting('activeHousehold')
  const households = list?.length ? list : [{ id: HOME_ID, name: 'Zuhause' }]
  const current = households.find((h) => h.id === active) ?? households[0]
  return { households, current }
}
