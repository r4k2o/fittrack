// A list put in order by dragging: take a row, move it, let go. The others make room while
// it moves. The grip also works with the arrow keys.

import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { moved } from '../lib/order'
import { IconGrip } from './icons'
import { cx } from './kit'
import { haptic } from './motion'

const ROW = 68
/** Up to this many rows fit on a phone, so a row can be taken anywhere; longer lists scroll and are moved by the grip. */
const FITS = 7
const SETTLE_MS = 180

export interface ReorderItem {
  id: string
  name: string
  picture?: ReactNode
}

export function ReorderList({ items, onOrder }: { items: readonly ReorderItem[]; onOrder: (ids: string[]) => void }) {
  const [drag, setDrag] = useState<{ from: number; to: number; dy: number; settling: boolean } | null>(null)
  const start = useRef<{ index: number; y: number; id: number } | null>(null)
  const anywhere = items.length <= FITS

  const down = (index: number) => (e: ReactPointerEvent) => {
    if (drag || !e.isPrimary || e.button > 0) return
    start.current = { index, y: e.clientY, id: e.pointerId }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    haptic()
    setDrag({ from: index, to: index, dy: 0, settling: false })
  }
  const move = (e: ReactPointerEvent) => {
    const s = start.current
    if (!s || s.id !== e.pointerId) return
    const dy = Math.max(-s.index * ROW - 12, Math.min((items.length - 1 - s.index) * ROW + 12, e.clientY - s.y))
    const to = Math.max(0, Math.min(items.length - 1, s.index + Math.round(dy / ROW)))
    setDrag({ from: s.index, to, dy, settling: false })
  }
  const up = () => {
    if (!start.current || !drag) return
    start.current = null
    const { from, to } = drag
    // glide into the gap first, then the new order is the list
    setDrag({ from, to, dy: (to - from) * ROW, settling: true })
    window.setTimeout(() => {
      if (to !== from) onOrder(moved(items, from, to).map((x) => x.id))
      setDrag(null)
    }, SETTLE_MS)
  }

  const shift = (i: number) => {
    if (!drag) return 0
    if (i === drag.from) return drag.dy
    if (drag.from < i && i <= drag.to) return -ROW
    if (drag.to <= i && i < drag.from) return ROW
    return 0
  }

  return (
    <ul className="card relative select-none overflow-hidden">
      {items.map((x, i) => {
        const held = drag?.from === i
        const grab = { onPointerDown: down(i), onPointerMove: move, onPointerUp: up, onPointerCancel: up }
        return (
          <li
            key={x.id}
            {...(anywhere ? grab : {})}
            className={cx('relative flex items-center gap-3 pl-3 pr-1', anywhere && 'touch-none cursor-grab', held ? 'z-10 rounded-2xl bg-surface shadow-float' : i > 0 && 'border-t border-line')}
            style={{ height: ROW, transform: `translateY(${shift(i)}px)${held && !drag.settling ? ' scale(1.02)' : ''}`, transition: drag && (!held || drag.settling) ? `transform ${SETTLE_MS}ms var(--ease-out)` : 'none' }}
          >
            {x.picture}
            <span className="line-clamp-2 min-w-0 flex-1 text-base leading-snug">{x.name}</span>
            <button
              type="button"
              aria-label={`${x.name}, Platz ${i + 1} von ${items.length}: verschieben`}
              {...(anywhere ? {} : grab)}
              onKeyDown={(e) => {
                const to = i + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0)
                if (to === i || to < 0 || to >= items.length) return
                e.preventDefault()
                onOrder(moved(items, i, to).map((y) => y.id))
              }}
              className="flex h-full w-12 shrink-0 touch-none items-center justify-center text-ink-3"
            >
              <IconGrip size={22} />
            </button>
          </li>
        )
      })}
    </ul>
  )
}
