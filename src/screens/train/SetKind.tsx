// The number in front of a set says what it is: W for a warm-up set, else the count of hard
// sets. A tap opens the choice between the two, right at the number.

import type { SetKind } from '../../db'
import { IconCheck, IconChevronDown } from '../../ui/icons'
import { cx, PopMenu } from '../../ui/kit'
import { haptic } from '../../ui/motion'

/** "Aufwärmsatz 1", "Satz 2" */
export const setName = (kind: SetKind, index: number) => `${kind === 'warmup' ? 'Aufwärmsatz' : 'Satz'} ${index + 1}`

/** The set the choice is open for, and where its number is on the screen. */
export interface KindChoice {
  kind: SetKind
  index: number
  at: DOMRect
}

export function SetKindButton({ kind, index, done, onChoose }: { kind: SetKind; index: number; done?: boolean; onChoose: (at: DOMRect) => void }) {
  return (
    <button
      type="button"
      aria-label={`${setName(kind, index)}: Art ändern`}
      aria-haspopup="menu"
      onClick={(e) => onChoose(e.currentTarget.getBoundingClientRect())}
      className={cx(
        "press relative flex h-9 w-11 items-center justify-center gap-0.5 rounded-xl text-subhead font-semibold before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-['']",
        done ? 'text-brand-ink' : 'bg-fill text-ink-2',
      )}
    >
      {kind === 'warmup' ? 'W' : index + 1}
      <IconChevronDown size={12} className="opacity-60" />
    </button>
  )
}

const KINDS: { kind: SetKind; title: string }[] = [
  { kind: 'warmup', title: 'Aufwärmsatz' },
  { kind: 'work', title: 'Normaler Satz' },
]

export function SetKindMenu({ choice, onClose, onPick }: { choice: KindChoice | null; onClose: () => void; onPick: (kind: SetKind) => void }) {
  if (!choice) return null
  return (
    <PopMenu at={choice.at} label={`Art von ${setName(choice.kind, choice.index)}`} onClose={onClose}>
      <div className="divide-y divide-line">
        {KINDS.map((k) => {
          const on = k.kind === choice.kind
          return (
            <button
              key={k.kind}
              type="button"
              role="menuitemradio"
              aria-checked={on}
              onClick={() => {
                haptic()
                if (!on) onPick(k.kind)
                onClose()
              }}
              className="press-row flex min-h-12 w-52 items-center gap-3 px-4 text-left text-base outline-none"
            >
              <span className="flex-1">{k.title}</span>
              {on && <IconCheck size={18} className="shrink-0 text-ink" />}
            </button>
          )
        })}
      </div>
    </PopMenu>
  )
}
