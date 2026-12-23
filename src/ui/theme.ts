// Light, dark or whatever the iPhone is set to. The choice lives in localStorage rather
// than the database because index.html must read it before the first paint; the script
// there and `apply` below set the same attribute, which the colours in index.css hang on.

import { useSyncExternalStore } from 'react'

export type Theme = 'system' | 'light' | 'dark'
export type Scheme = 'light' | 'dark'

export const THEME_KEY = 'theme'
/** Behind the status bar: --page of each scheme. */
const PAGE: Record<Scheme, string> = { light: '#f2f2f6', dark: '#050506' }

export const resolveScheme = (theme: Theme, systemDark: boolean): Scheme => (theme === 'system' ? (systemDark ? 'dark' : 'light') : theme)

const system = typeof window === 'undefined' ? undefined : window.matchMedia?.('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

export function getTheme(): Theme {
  const t = localStorage.getItem(THEME_KEY)
  return t === 'light' || t === 'dark' ? t : 'system'
}

export const getScheme = (): Scheme => resolveScheme(getTheme(), !!system?.matches)

function apply() {
  const scheme = getScheme()
  document.documentElement.dataset.theme = scheme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAGE[scheme])
  for (const l of listeners) l()
}

system?.addEventListener('change', apply)

export function setTheme(theme: Theme) {
  if (theme === 'system') localStorage.removeItem(THEME_KEY)
  else localStorage.setItem(THEME_KEY, theme)
  apply()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export const useTheme = (): Theme => useSyncExternalStore(subscribe, getTheme)

/** The scheme on screen now, for charts, which read their colours from CSS. */
export const useColorScheme = (): Scheme => useSyncExternalStore(subscribe, getScheme)
