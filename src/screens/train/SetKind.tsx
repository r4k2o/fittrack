// The number in front of a set says what it is: W for a warm-up set, else the count of hard
// sets. A tap opens the choice between the two.

import { createPortal } from 'react-dom'
import type { SetKind } from '../../db'
import { IconChevronDown, IconTrash } from '../../ui/icons'
import { CheckMark, cx, Group, ListRow, Sheet } from '../../ui/kit'
import { haptic } from '../../ui/motion'

/** "Aufwärmsatz 1", "Satz 2" */
export const setName = (kind: SetKind, index: number) => `${kind === 'warmup' ? 'Aufwärmsatz' : 'Satz'} ${index + 1}`

export function SetKindButton({ kind, index, done, onClick }: { kind: SetKind; index: number; done?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={`${setName(kind, index)}: Art ändern`}
      onClick={onClick}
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

const KINDS: { kind: SetKind; title: string; detail: string }[] = [
  { kind: 'work', title: 'Normaler Satz', detail: 'Zählt für Steigerung und Rekorde' },
  { kind: 'warmup', title: 'Aufwärmsatz', detail: 'Leichter, zählt nirgends mit' },
]

export function SetKindSheet({
  open,
  hint,
  onClose,
  onPick,
  onRemove,
}: {
  /** The set the choice is for; null keeps the sheet closed. */
  open: { kind: SetKind; index: number } | null
  hint?: string
  onClose: () => void
  onPick: (kind: SetKind) => void
  onRemove?: () => void
}) {
  // the cards move in, and a sheet inside something that moves would not cover the screen
  return createPortal(
    <Sheet open={!!open} onClose={onClose} title={open && setName(open.kind, open.index)}>
      {open && (
        <>
          <Group>
            {KINDS.map((k) => (
              <button
                key={k.kind}
                type="button"
                aria-pressed={open.kind === k.kind}
                onClick={() => {
                  haptic()
                  if (open.kind !== k.kind) onPick(k.kind)
                  onClose()
                }}
                className="press-row flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-base">{k.title}</span>
                  <span className="block text-subhead text-ink-2">{k.detail}</span>
                </span>
                <CheckMark on={open.kind === k.kind} />
              </button>
            ))}
          </Group>
          {onRemove && (
            <Group className="mt-3">
              <ListRow
                icon={<IconTrash size={20} />}
                title="Satz entfernen"
                destructive
                chevron={false}
                onClick={() => {
                  onRemove()
                  onClose()
                }}
              />
            </Group>
          )}
          {hint && <p className="mt-3 px-1 text-subhead text-ink-2">{hint}</p>}
        </>
      )}
    </Sheet>,
    document.body,
  )
}
