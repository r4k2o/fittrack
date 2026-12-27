// Loads the files of a new version several at a time. Workbox alone takes one after the other,
// which kept an update of a few hundred small files from ever finishing on a phone that shows
// the app for a few seconds only.

export interface Entry {
  url: string
  /** Under which address the cache keeps it: with its revision, so a changed file has a new one. */
  key: string
  /** Changes without a new address, so the browser's own cache must not answer. */
  fresh: boolean
}

/** More at once would run into the browser's limits on weak phones. */
const LANES = 8

/**
 * Puts what `cache` lacks into it and reports how far it is. A file that does not load is left
 * out: Workbox tries it once more and gives the update up until the next start if it has to.
 */
export async function fill(files: readonly Entry[], cache: Pick<Cache, 'keys' | 'put'>, load: (f: Entry) => Promise<Response>, progress: (done: number, total: number) => void = () => undefined): Promise<void> {
  const there = new Set((await cache.keys()).map((r) => r.url))
  const wanted = new Map(files.map((f) => [f.key, f])) // the icons are listed twice
  const missing = [...wanted.values()].filter((f) => !there.has(f.key))
  if (!missing.length) return
  let next = 0
  let done = 0
  progress(0, missing.length)
  const lane = async () => {
    while (next < missing.length) {
      const f = missing[next++]
      try {
        const answer = await load(f)
        if (answer.ok && !answer.redirected) await cache.put(f.key, answer)
      } catch {
        // offline or no space left
      }
      progress(++done, missing.length)
    }
  }
  await Promise.all(Array.from({ length: LANES }, lane))
}
