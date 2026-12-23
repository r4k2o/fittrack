// A number wheel as in the iPhone's clock: scroll, and the value in the middle counts. No
// keyboard, and it starts on a sensible value.

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { cx } from './kit'

const ROW = 48
/** Rows above and below the middle. */
const AROUND = 2

export function Wheel({ values, value, onChange, label, format = String, className }: { values: readonly number[]; value: number; onChange: (n: number) => void; label: string; format?: (n: number) => string; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  // the value the wheel itself reported last: only changes from outside move the wheel
  const reported = useRef<number | null>(null)
  const index = Math.max(0, values.indexOf(value))
  const frame = useRef(0)

  useLayoutEffect(() => {
    if (box.current && reported.current !== value) box.current.scrollTop = index * ROW
    reported.current = value
  }, [index, value])
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const read = () => {
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      if (!box.current) return
      const v = values[Math.min(values.length - 1, Math.max(0, Math.round(box.current.scrollTop / ROW)))]
      if (v === reported.current) return
      reported.current = v
      onChange(v)
    })
  }
  const to = (i: number) => box.current?.scrollTo({ top: Math.min(values.length - 1, Math.max(0, i)) * ROW, behavior: 'smooth' })
  const STEPS: Record<string, number> = { ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 }

  return (
    <div
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemin={values[0]}
      aria-valuemax={values[values.length - 1]}
      aria-valuenow={value}
      aria-valuetext={format(value)}
      onScroll={read}
      onKeyDown={(e) => {
        const step = STEPS[e.key]
        if (!step) return
        e.preventDefault()
        to(index + step)
      }}
      className={cx('wheel snap-y snap-mandatory overflow-y-auto overscroll-contain outline-none', className)}
      style={{ height: ROW * (AROUND * 2 + 1), paddingBlock: ROW * AROUND }}
    >
      {values.map((v, i) => (
        <div key={v} aria-hidden onClick={() => to(i)} className={cx('flex cursor-pointer snap-center items-center justify-center tabular-nums transition-[font-size,color] duration-150', v === value ? 'text-title text-ink' : Math.abs(i - index) === 1 ? 'text-title2 text-ink-3' : 'text-title3 text-ink-3 opacity-60')} style={{ height: ROW }}>
          {format(v)}
        </div>
      ))}
    </div>
  )
}

/** One or more wheels side by side with the band that marks the chosen row, and a unit. */
export function WheelFrame({ unit, children }: { unit?: string; children: ReactNode }) {
  return (
    <div className="card relative flex items-center justify-center gap-1 px-6 py-3">
      <div aria-hidden className="absolute inset-x-4 top-1/2 h-12 -translate-y-1/2 rounded-2xl bg-fill" />
      <div className="relative flex items-center">{children}</div>
      {unit && <span className="relative text-title3 text-ink-2">{unit}</span>}
    </div>
  )
}
