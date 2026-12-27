// Whether a new version is loading, for the notice in src/ui/UpdateNotice.tsx.

/** Files loaded and files to load; null while there is nothing to say. */
export type Update = { done: number; total: number } | null

/** Most updates are through before anyone needs to know. */
const QUIET_MS = 1500

let state: Update = null
let loading: ServiceWorker | null = null
let count = { done: 0, total: 0 }
let shown = false
const listeners = new Set<() => void>()

const tell = () => {
  state = loading && shown ? count : null
  for (const l of listeners) l()
}

export const currentUpdate = () => state
export const onUpdate = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Follows the service worker's updates; the very first installation is none. */
export function watchUpdates(registration: ServiceWorkerRegistration, messages: Pick<ServiceWorkerContainer, 'addEventListener'> = navigator.serviceWorker) {
  const follow = () => {
    const worker = registration.installing
    if (!worker || !registration.active || worker === loading) return
    loading = worker
    count = { done: 0, total: 0 }
    shown = false
    setTimeout(() => {
      if (loading !== worker) return
      shown = true
      tell()
    }, QUIET_MS)
    worker.addEventListener('statechange', () => {
      // taken over, and the page loads again, or given up until the next start
      if (loading !== worker || (worker.state !== 'activated' && worker.state !== 'redundant')) return
      loading = null
      tell()
    })
  }
  messages.addEventListener('message', (e) => {
    const data = (e as MessageEvent).data as { type?: unknown; done?: unknown; total?: unknown } | null
    if (data?.type !== 'update' || typeof data.done !== 'number' || typeof data.total !== 'number') return
    count = { done: data.done, total: data.total }
    if (shown) tell()
  })
  registration.addEventListener('updatefound', follow)
  follow()
}
