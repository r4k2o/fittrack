// Households: switch between pantries (own flat, family, …), add, rename and delete.

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useActiveHousehold } from '../../../hooks'
import { count } from '../../../lib/format'
import { contentOf, createHousehold, deleteHousehold, MAX_NAME, renameHousehold, switchHousehold } from '../../../store/households'
import { IconCheck, IconChevronDown, IconEdit, IconHome, IconPlus, IconTrash } from '../../../ui/icons'
import { Button, cx, IconButton, Notice, Sheet } from '../../../ui/kit'
import { haptic } from '../../../ui/motion'
import { useToast } from '../../../ui/toast'

export function HouseholdPill({ className }: { className?: string }) {
  const { current } = useActiveHousehold()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => {
          haptic()
          setOpen(true)
        }}
        aria-label={`Haushalt: ${current.name}. Wechseln oder verwalten`}
        className={cx('press inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full bg-fill pl-3 pr-2.5 text-[15px] font-semibold', className)}
      >
        <IconHome size={16} />
        <span className="truncate">{current.name}</span>
        <IconChevronDown size={15} className="shrink-0 text-ink-3" />
      </button>
      <HouseholdSheet open={open} onClose={() => setOpen(false)} />
    </>
  )
}

export function HouseholdSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast()
  const { households, current } = useActiveHousehold()
  const content = useLiveQuery(async () => Object.fromEntries(await Promise.all(households.map(async (h) => [h.id, await contentOf(h.id)] as const))), [households.map((h) => h.id).join()])
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const toRemove = households.find((h) => h.id === removing)

  const add = async () => {
    const h = await createHousehold(name)
    if (!h) return
    haptic('success')
    setName('')
    toast({ message: `${h.name} ist jetzt aktiv – der Vorrat dort ist getrennt` })
    onClose()
  }
  const pick = async (id: string, label: string) => {
    if (id !== current.id) {
      await switchHousehold(id)
      haptic('success')
      toast({ message: `Vorrat von ${label}` })
    }
    onClose()
  }
  const saveName = async () => {
    if (!editing) return
    if (await renameHousehold(editing.id, editing.name)) {
      setEditing(null)
      setError(null)
    } else setError('Der Name ist leer oder schon vergeben.')
  }

  return (
    <>
      <Sheet open={open} onClose={onClose} title="Haushalte">
        <div className="space-y-4 pb-1">
          <p className="-mt-1 text-[15px] text-ink-2">Jeder Haushalt hat seinen eigenen Vorrat, seine Einkaufsliste und seine Kassenbons. Was du isst, wird nur vom aktiven Haushalt abgezogen.</p>
          <div className="card divide-y divide-line overflow-hidden !p-0">
            {households.map((h) => {
              const c = content?.[h.id]
              const on = h.id === current.id
              return editing?.id === h.id ? (
                <div key={h.id} className="flex items-center gap-2 px-4 py-2">
                  <input
                    autoFocus
                    value={editing.name}
                    maxLength={MAX_NAME}
                    onChange={(e) => setEditing({ id: h.id, name: e.target.value })}
                    onKeyDown={(e) => e.key === 'Enter' && void saveName()}
                    aria-label="Name des Haushalts"
                    className="min-h-11 min-w-0 flex-1 rounded-xl bg-fill px-3 text-[17px] outline-none"
                  />
                  <Button size="sm" onClick={() => void saveName()}>
                    Sichern
                  </Button>
                </div>
              ) : (
                <div key={h.id} className="flex items-center">
                  <button type="button" onClick={() => void pick(h.id, h.name)} className="press-row flex min-h-[60px] min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left">
                    <span className={cx('flex size-7 shrink-0 items-center justify-center rounded-full border-2', on ? 'border-brand bg-brand text-page' : 'border-ink-3/50 text-transparent')}>
                      <IconCheck size={15} strokeWidth={3} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[17px]">{h.name}</span>
                      <span className="block truncate text-[15px] text-ink-2">
                        {c ? (c.items ? count(c.items, 'Produkt', 'Produkte') : 'Vorrat leer') : ' '}
                        {c && c.shopping > 0 ? ` · ${c.shopping} auf der Liste` : ''}
                      </span>
                    </span>
                  </button>
                  <IconButton label={`${h.name} umbenennen`} className="size-10 text-ink-3" onClick={() => setEditing({ id: h.id, name: h.name })}>
                    <IconEdit size={18} />
                  </IconButton>
                  {households.length > 1 && (
                    <IconButton label={`${h.name} löschen`} className="size-10 text-ink-3" onClick={() => setRemoving(h.id)}>
                      <IconTrash size={18} />
                    </IconButton>
                  )}
                </div>
              )
            })}
          </div>
          {error && <Notice tone="danger">{error}</Notice>}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              void add()
            }}
          >
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={MAX_NAME}
              placeholder="Neuer Haushalt, z. B. Bei Mama"
              aria-label="Neuer Haushalt"
              enterKeyHint="done"
              className="min-h-[52px] min-w-0 flex-1 rounded-2xl bg-fill px-4 text-ink outline-none placeholder:text-ink-3"
            />
            <IconButton label="Haushalt anlegen" variant="fill" className="size-[52px]" type="submit" disabled={!name.trim()}>
              <IconPlus size={22} strokeWidth={2.4} />
            </IconButton>
          </form>
        </div>
      </Sheet>

      <Sheet
        open={!!toRemove}
        onClose={() => setRemoving(null)}
        title={toRemove ? `${toRemove.name} löschen?` : ''}
        footer={
          <Button
            block
            variant="danger"
            onClick={async () => {
              if (removing && (await deleteHousehold(removing))) {
                haptic()
                toast({ message: 'Haushalt gelöscht' })
              }
              setRemoving(null)
            }}
          >
            Haushalt mit Vorrat löschen
          </Button>
        }
      >
        {toRemove && (
          <p className="pb-2 text-ink-2">
            Vorrat ({count(content?.[toRemove.id]?.items ?? 0, 'Produkt', 'Produkte')}), Einkaufsliste und offene Kassenbons dieses Haushalts werden gelöscht. Dein Tagebuch bleibt unverändert.
          </p>
        )}
      </Sheet>
    </>
  )
}
