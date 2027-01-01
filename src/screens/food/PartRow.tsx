// One ingredient of a dish: its name, its energy and a gram stepper in one line. A tap on the
// name opens what else can be done with it: another food, or leaving it out. Ingredients that
// need a look say why and show these choices at once.

import { useState, type ReactNode } from 'react'
import { fmtInt } from '../../lib/format'
import { IconAlert, IconMinus, IconPlus } from '../../ui/icons'
import { cx, NumberInput } from '../../ui/kit'
import { haptic } from '../../ui/motion'

/** Grams per tap: a spoon of oil needs finer steps than rice. */
const step = (g: number) => (g > 30 ? 10 : g > 10 ? 5 : 1)

export function PartRow({
  name,
  note,
  doubt,
  grams,
  kcal,
  onGrams,
  children,
}: {
  name: string
  /** Said below once the choices are open. */
  note?: string
  /** Why this one needs a look, such as "vermutet". */
  doubt?: string
  grams: number
  /** null: no food yet, so no values. */
  kcal: number | null
  onGrams: (g: number) => void
  /** The chips below. */
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const shown = open || !!doubt
  const change = (to: number) => {
    haptic()
    onGrams(Math.max(1, to))
  }
  const button = 'press flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2 active:bg-fill-strong'
  return (
    <div className="px-4 py-2.5">
      <div className="flex items-center gap-3">
        <button type="button" aria-expanded={shown} disabled={!!doubt} onClick={() => setOpen(!open)} className="min-h-11 min-w-0 flex-1 text-left">
          <span className="line-clamp-2 text-base leading-snug">{name}</span>
          <span className="block truncate text-subhead tabular-nums text-ink-2">{kcal == null ? 'noch ohne Werte' : `${fmtInt(kcal)} kcal`}</span>
        </button>
        <div className="flex shrink-0 items-center rounded-full bg-fill">
          <button type="button" aria-label={`${name}: weniger`} className={button} onClick={() => change(grams - step(grams))}>
            <IconMinus size={16} />
          </button>
          <NumberInput value={grams} ariaLabel={`${name}, Gramm`} onChange={(n) => onGrams(n ?? 0)} className="w-11" inputClassName="!min-h-11 !rounded-none !border-0 !bg-transparent !px-0 text-center font-semibold" />
          <span aria-hidden className="text-subhead text-ink-2">
            g
          </span>
          <button type="button" aria-label={`${name}: mehr`} className={button} onClick={() => change(grams + step(grams + 1))}>
            <IconPlus size={16} />
          </button>
        </div>
      </div>
      {note && shown && <p className="mt-0.5 text-subhead text-ink-2">{note}</p>}
      {shown && (
        <div className={cx('mt-1.5 flex flex-wrap items-center gap-1.5', !doubt && 'animate-in')}>
          {doubt && (
            <span className="inline-flex min-h-9 items-center gap-1 rounded-full bg-warn-soft px-3 text-footnote font-semibold text-warn-ink">
              <IconAlert size={13} /> {doubt}
            </span>
          )}
          {children}
        </div>
      )}
    </div>
  )
}

/** A choice below an ingredient. An icon alone needs a `label`. */
export function PartChip({ onClick, label, children }: { onClick: () => void; label?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      className="press min-h-9 max-w-full truncate rounded-full bg-fill px-3.5 text-footnote font-semibold"
      onClick={() => {
        haptic()
        onClick()
      }}
    >
      {children}
    </button>
  )
}
