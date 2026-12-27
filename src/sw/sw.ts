// The service worker: keeps every file of the app on the phone, so it starts at once and
// works offline. A new version loads in the background and takes over when it is complete;
// the page then loads itself again (registerSW in main.tsx).

import { cacheNames, clientsClaim } from 'workbox-core'
import { addPlugins, cleanupOutdatedCaches, createHandlerBoundToURL, getCacheKeyForURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { fill } from './fill'

declare const self: ServiceWorkerGlobalScope

/** Every file of the app, filled in by the build (vite.config.ts). */
const files = self.__WB_MANIFEST as { url: string; revision: string | null }[]

/** Tells open pages how much of the new version is there; see src/store/update.ts. */
const tell = async (done: number, total: number) => {
  for (const page of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) page.postMessage({ type: 'update', done, total })
}

const load = async () => {
  const list = files.map(({ url, revision }) => ({ url, key: getCacheKeyForURL(url) as string, fresh: revision != null }))
  const get = (f: { url: string; fresh: boolean }) => fetch(f.url, { cache: f.fresh ? 'reload' : 'default', credentials: 'same-origin' })
  await fill(list, await caches.open(cacheNames.precache), get, (done, total) => void tell(done, total))
}
let loading: Promise<void> | undefined

void self.skipWaiting()
clientsClaim()
// Workbox goes through its list one by one; by then everything is in the cache already
addPlugins([{ handlerWillStart: async ({ event }) => void (event?.type === 'install' && (await (loading ??= load()))) }])
precacheAndRoute(files)
cleanupOutdatedCaches()
// the website is not part of the app
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html'), { denylist: [/\/start(\/|$)/] }))
