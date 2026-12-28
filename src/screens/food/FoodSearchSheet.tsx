// Pick a food: the same search as when logging, recent foods when empty.

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import type { Food } from '../../db'
import { useToday } from '../../hooks'
import { fmtInt } from '../../lib/format'
import { brandLine } from '../../lib/products'
import { recentFoods } from '../../store/foods'
import { keepFood } from '../../store/products'
import { EmptyState, SearchField, Sheet, Spinner } from '../../ui/kit'
import { useFoodSearch } from './useFoodSearch'

export function FoodSearchSheet({ open, title, onPick, onClose }: { open: boolean; title: string; onPick: (f: Food) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const recent = useLiveQuery(() => (open ? recentFoods(20) : []), [open])
  const { results, loading } = useFoodSearch(q, { today: useToday(), active: open })
  const list = q.trim() ? (results?.length || !loading ? results : null) : (recent ?? null)

  return (
    <Sheet
      open={open}
      onClose={() => {
        setQ('')
        onClose()
      }}
      title={title}
    >
      <SearchField placeholder="Lebensmittel suchen" value={q} onChange={setQ} />
      {!q.trim() && <p className="mb-1 mt-4 px-1 text-subhead font-semibold text-ink-2">Zuletzt</p>}
      <div className="mt-2">
        {!list ? (
          <div className="flex justify-center py-8 text-ink-2">
            <Spinner />
          </div>
        ) : list.length ? (
          <div className="divide-y divide-line overflow-hidden rounded-2xl bg-fill">
            {list.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={async () => {
                  setQ('')
                  onPick(await keepFood(f))
                }}
                className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-fill-strong"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base">{f.name}</span>
                  {brandLine(f) && <span className="block truncate text-subhead text-ink-2">{brandLine(f)}</span>}
                </span>
                <span className="shrink-0 text-subhead tabular-nums text-ink-2">{fmtInt(f.per100.kcal)} kcal/100 g</span>
              </button>
            ))}
          </div>
        ) : (
          <EmptyState title={q.trim() ? `Nichts gefunden für „${q}“` : 'Noch keine Lebensmittel'}>Probiere ein anderes Wort, scanne die Packung oder trag es vom Etikett ein.</EmptyState>
        )}
      </div>
    </Sheet>
  )
}
