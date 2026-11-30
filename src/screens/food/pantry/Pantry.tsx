// The pantry: what is at home. A receipt photo fills it, meals in the diary take from
// it, and whatever runs low is shown first and goes onto the shopping list.

import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Food } from '../../../db'
import { useActiveHousehold, useSetting } from '../../../hooks'
import type { PantryItem } from '../../../kitchen/db'
import { formatDayMonth } from '../../../lib/dates'
import { count } from '../../../lib/format'
import { fillOf, remainingText, stockStatus, type WarnMode } from '../../../lib/pantry'
import { pantryItems, shoppingList } from '../../../store/pantry'
import { openReceipts } from '../../../store/receipts'
import { setSetting } from '../../../store/settings'
import { IconAlert, IconBarcode, IconBox, IconCamera, IconCart, IconChevronRight, IconDots, IconHome, IconReceipt, IconSearch } from '../../../ui/icons'
import { cx, EmptyState, Field, Group, IconButton, ListRow, Screen, SectionTitle, Segmented, Sheet } from '../../../ui/kit'
import { haptic } from '../../../ui/motion'
import { FoodTabs } from '../FoodTabs'
import { HouseholdSheet } from './Households'
import { AddToPantrySheet, PantryItemSheet } from './PantrySheets'
import { ProductPickerSheet } from './ProductPickerSheet'

function Fill({ item }: { item: PantryItem }) {
  const f = fillOf(item)
  const s = stockStatus(item)
  if (f == null) return null
  return (
    <span aria-hidden className="block h-1.5 w-14 overflow-hidden rounded-full bg-fill-strong">
      <span className={cx('block h-full rounded-full', s === 'ok' ? 'bg-brand' : 'bg-warn')} style={{ width: `${Math.max(s === 'empty' ? 0 : 6, f * 100)}%` }} />
    </span>
  )
}

function ItemRow({ item, onClick }: { item: PantryItem; onClick: () => void }) {
  const s = stockStatus(item)
  return (
    <button type="button" onClick={onClick} className="press-row flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[17px]">{item.name}</span>
        <span className="flex items-center gap-1.5 truncate text-[15px] text-ink-2">
          {s !== 'ok' && <IconAlert size={15} className="shrink-0 text-warn" />}
          {[item.brand, remainingText(item)].filter(Boolean).join(' · ')}
          {s === 'low' && ' · fast leer'}
        </span>
      </span>
      <Fill item={item} />
    </button>
  )
}

const WARN_OPTIONS: { value: WarnMode; label: string }[] = [
  { value: 'low', label: 'Fast leer' },
  { value: 'empty', label: 'Leer' },
  { value: 'off', label: 'Nie' },
]

export default function Pantry() {
  const navigate = useNavigate()
  const items = useLiveQuery(() => pantryItems(), [])
  const receipts = useLiveQuery(() => openReceipts(), [])
  const shopping = useLiveQuery(async () => (await shoppingList()).filter((s) => !s.checked).length, [])
  const warn = useSetting('pantryWarn')
  const [editing, setEditing] = useState<PantryItem | null>(null)
  const [picking, setPicking] = useState(false)
  const [adding, setAdding] = useState<Food | null>(null)
  const [menu, setMenu] = useState(false)
  const [households, setHouseholds] = useState(false)
  const { current } = useActiveHousehold()

  const low = (items ?? []).filter((i) => stockStatus(i) !== 'ok')
  const rest = (items ?? []).filter((i) => stockStatus(i) === 'ok')
  const loaded = items !== undefined

  const actions = [
    { label: 'Barcode', icon: <IconBarcode size={22} />, onClick: () => navigate('/food/scan?to=pantry') },
    { label: 'Suchen', icon: <IconSearch size={22} />, onClick: () => setPicking(true) },
    { label: 'Einkauf', icon: <IconCart size={22} />, onClick: () => navigate('/food/shopping'), badge: shopping || 0 },
  ]

  return (
    <Screen
      title="Essen"
      eyebrow={items?.length ? `${count(items.length, 'Produkt', 'Produkte')} zu Hause` : 'Vorrat'}
      actions={
        <IconButton label="Vorrat: Einstellungen" variant="glass" onClick={() => setMenu(true)}>
          <IconDots size={20} />
        </IconButton>
      }
    >
      <FoodTabs current="pantry" />

      {(receipts ?? []).map((r) => (
        <button
          key={r.id}
          type="button"
          onClick={() => navigate(`/food/receipt/${r.id}`)}
          className="press card animate-rise mt-4 flex w-full items-center gap-3 p-4 text-left"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-warn-soft text-warn-ink">
            <IconReceipt size={22} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[17px] font-semibold">
              {r.kind === 'shelf' ? 'Foto vom Vorrat prüfen' : `Kassenbon${r.store ? ` ${r.store}` : ''} prüfen`}
            </span>
            <span className="block truncate text-[15px] text-ink-2">
              {count(r.lines.filter((l) => l.kind === 'food').length, 'Produkt', 'Produkte')} · {formatDayMonth(r.date ?? r.takenAt.slice(0, 10))}
            </span>
          </span>
          <IconChevronRight size={18} className="text-ink-3" />
        </button>
      ))}

      <button
        type="button"
        onClick={() => {
          haptic()
          navigate('/food/receipt')
        }}
        className="grad-card grad-green press animate-rise mt-4 block w-full p-5 text-left"
        style={{ '--i': 1 } as CSSProperties}
      >
        <span className="flex items-center gap-1.5 text-[15px] font-semibold text-white/85">
          <IconReceipt size={18} /> Kassenbon
        </span>
        <span className="mt-2 block text-[26px] font-bold leading-tight tracking-[-0.02em]">Einkauf fotografieren</span>
        <span className="mt-1 block text-[17px] text-white/85">Marke, Packungsgröße und Nährwerte landen im Vorrat.</span>
        <span className="btn-on-color mt-4 inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-[17px] font-semibold">
          <IconCamera size={20} /> Foto aufnehmen
        </span>
      </button>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {actions.map((a) => (
          <button key={a.label} type="button" onClick={a.onClick} className="press card relative flex min-h-[76px] flex-col items-center justify-center gap-1.5 !rounded-[22px] p-2 text-[15px] font-semibold">
            {a.icon}
            {a.label}
            {!!a.badge && (
              <span className="absolute right-2.5 top-2.5 min-w-5 rounded-full bg-warn px-1.5 text-[12px] font-bold leading-5 text-black/80 tabular-nums">{a.badge}</span>
            )}
          </button>
        ))}
      </div>

      {loaded && !items.length && (
        <EmptyState icon={<IconBox size={30} />} title="Noch nichts im Vorrat">
          Fotografiere deinen nächsten Kassenbon. Für den Anfang kannst du auch Produkte zu Hause per Barcode scannen – einmal durch Kühlschrank und Regal, dann weiß die App, was da ist.
        </EmptyState>
      )}

      {low.length > 0 && (
        <>
          <SectionTitle>Bald leer</SectionTitle>
          <div className="card divide-y divide-line overflow-hidden !p-0">
            {low.map((i) => (
              <ItemRow key={i.id} item={i} onClick={() => setEditing(i)} />
            ))}
          </div>
        </>
      )}

      {rest.length > 0 && (
        <>
          <SectionTitle>{low.length ? 'Genug da' : 'Im Vorrat'}</SectionTitle>
          <div className="card divide-y divide-line overflow-hidden !p-0">
            {rest.map((i) => (
              <ItemRow key={i.id} item={i} onClick={() => setEditing(i)} />
            ))}
          </div>
          <p className="mt-3 px-1 text-[15px] text-ink-2">Was du im Tagebuch einträgst, wird hier automatisch abgezogen. Tippe auf ein Produkt, um die Menge zu korrigieren.</p>
        </>
      )}

      <PantryItemSheet item={editing} onClose={() => setEditing(null)} />
      <ProductPickerSheet
        open={picking}
        title="Zum Vorrat hinzufügen"
        onClose={() => setPicking(false)}
        onPickFood={(f) => {
          setPicking(false)
          setAdding(f)
        }}
      />
      <AddToPantrySheet food={adding} onClose={() => setAdding(null)} />

      <HouseholdSheet open={households} onClose={() => setHouseholds(false)} />

      <Sheet open={menu} onClose={() => setMenu(false)} title="Vorrat">
        <div className="space-y-4 pb-1">
          <Group className="!shadow-none">
            <ListRow
              icon={<IconHome size={18} />}
              iconTone="brand"
              title="Haushalte"
              subtitle="Getrennter Vorrat, z. B. bei der Familie"
              detail={current.name}
              onClick={() => {
                setMenu(false)
                setHouseholds(true)
              }}
            />
          </Group>
          <Field label="Auf die Einkaufsliste, wenn etwas …" hint="Bei „Fast leer“ ab einem Fünftel der Packung; pro Produkt änderbar." group>
            <Segmented value={warn ?? 'low'} onChange={(v) => void setSetting('pantryWarn', v)} options={WARN_OPTIONS} />
          </Field>
        </div>
      </Sheet>
    </Screen>
  )
}
