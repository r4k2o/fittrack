// Says that a new version is loading and how far it is, because closing the app stops it.
// Same place as the toasts, which lie on top of it. Nothing below it is blocked.

import { useSyncExternalStore } from 'react'
import { currentUpdate, onUpdate } from '../store/update'

const RING = 2 * Math.PI * 8

export function UpdateNotice() {
  const update = useSyncExternalStore(onUpdate, currentUpdate)
  const share = update?.total ? update.done / update.total : 0
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.5rem)] z-[55] flex justify-center px-4">
      {update && (
        <div className="animate-drop flex w-max max-w-full items-center gap-3 rounded-2xl bg-ink py-2 pl-3 pr-4 text-page shadow-float">
          <svg aria-hidden viewBox="0 0 20 20" className="size-6 shrink-0 -rotate-90" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <circle cx="10" cy="10" r="8" opacity="0.25" />
            <circle cx="10" cy="10" r="8" strokeDasharray={RING} strokeDashoffset={RING * (1 - Math.max(0.04, share))} className="transition-[stroke-dashoffset] duration-300" />
          </svg>
          <span className="leading-snug">
            <span className="block text-subhead font-semibold">
              Update wird geladen
              <span aria-hidden className="tabular-nums"> · {Math.floor(share * 100)} %</span>
            </span>
            <span className="block text-footnote opacity-80">Lass die App kurz offen, sie startet dann neu.</span>
          </span>
        </div>
      )}
    </div>
  )
}
