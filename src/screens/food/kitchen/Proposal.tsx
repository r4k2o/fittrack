// A few dishes for the coming days, put together by the app: swap what does not appeal,
// take the rest. It says what will be there, never what is eaten when. Used in the kitchen
// and as a step of the Weekly Summary.

import { useEffect, useState, type ReactNode } from 'react'
import { useToday } from '../../../hooks'
import { count as counted } from '../../../lib/format'
import { isMain, isPrep } from '../../../lib/dishes'
import { portionsText, proposeMenu, usualPortions, type Dish } from '../../../lib/menu'
import { choose, dishes, eatenLately, menuNow } from '../../../store/menu'
import { IconRepeat, IconX } from '../../../ui/icons'
import { Button, Group, IconButton, Segmented, Spinner } from '../../../ui/kit'
import { haptic } from '../../../ui/motion'
import { useToast } from '../../../ui/toast'
import { DishRow } from './DishRow'
import { dishLine } from './words'

const COUNTS = [2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))

interface Basis {
  all: Map<string, Dish>
  eaten: Map<string, number>
  /** Chosen or cooked already. */
  have: Set<string>
}

export function Proposal({ footer, onDone }: { footer: (buttons: ReactNode) => ReactNode; onDone: (chosen: number) => void }) {
  const today = useToday()
  const toast = useToast()
  const [basis, setBasis] = useState<Basis | null>(null)
  const [n, setN] = useState(3)
  const [ids, setIds] = useState<string[]>([])
  const [turnedDown, setTurnedDown] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let gone = false
    void Promise.all([dishes(), eatenLately(today), menuNow(today)]).then(([all, eaten, now]) => {
      if (gone) return
      const have = new Set([...now.picks, ...now.batches].map((x) => x.recipeId))
      setBasis({ all, eaten, have })
      setIds(proposeMenu({ dishes: all, count: 3, breakfast: true, eaten, skip: have }))
    })
    return () => {
      gone = true
    }
  }, [today])

  if (!basis)
    return (
      <div className="flex justify-center py-10 text-ink-2">
        <Spinner />
      </div>
    )
  const rows = ids.flatMap((id) => basis.all.get(id) ?? [])
  const breakfastIn = rows.some((d) => !isMain(d.recipe))
  const skip = (more: Iterable<string> = []) => new Set([...basis.have, ...turnedDown, ...more])

  const resize = (to: number) => {
    haptic()
    setN(to)
    const mains = ids.filter((id) => isMain(basis.all.get(id)!.recipe))
    const others = ids.filter((id) => !mains.includes(id))
    const next = proposeMenu({ dishes: basis.all, count: to, eaten: basis.eaten, skip: skip(), keep: mains.slice(0, to) })
    setIds([...next, ...others])
  }
  const swap = (id: string) => {
    haptic()
    const main = isMain(basis.all.get(id)!.recipe)
    const keep = ids.filter((x) => x !== id)
    const mains = keep.filter((x) => isMain(basis.all.get(x)!.recipe)).length
    const find = (off: Set<string>) => proposeMenu({ dishes: basis.all, count: mains + (main ? 1 : 0), breakfast: !main, eaten: basis.eaten, skip: off, keep }).find((x) => !keep.includes(x))
    // once everything was turned down, it starts over
    const next = find(skip([id])) ?? find(new Set([...basis.have, id]))
    setTurnedDown(new Set([...turnedDown, id]))
    if (next) setIds(ids.map((x) => (x === id ? next : x)))
  }
  const take = async () => {
    setBusy(true)
    try {
      await choose(rows.map((d) => d.recipe))
      haptic('success')
      toast({ message: `${counted(rows.length, 'Gericht', 'Gerichte')} ausgesucht, die Einkaufsliste ist fertig` })
      onDone(rows.length)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-3 px-1">
        <p className="text-subhead text-ink-2">Hauptgerichte</p>
        <Segmented size="sm" className="w-48" value={n} options={COUNTS} onChange={resize} />
      </div>
      <Group>
        {rows.map((d) => (
          <DishRow
            key={d.recipe.id}
            recipe={d.recipe}
            label={isMain(d.recipe) ? (isPrep(d.recipe) ? 'Zum Vorkochen' : undefined) : 'Frühstück'}
            aside={
              <>
                <IconButton label={`${d.recipe.name} tauschen`} className="text-ink-2" onClick={() => swap(d.recipe.id)}>
                  <IconRepeat size={20} />
                </IconButton>
                <IconButton label={`${d.recipe.name} weglassen`} className="-ml-1.5 text-ink-2" onClick={() => setIds(ids.filter((x) => x !== d.recipe.id))}>
                  <IconX size={20} />
                </IconButton>
              </>
            }
          >
            {dishLine(d.recipe, portionsText(usualPortions(d.recipe)))}
          </DishRow>
        ))}
        {!rows.length && <p className="px-4 py-6 text-center text-base text-ink-2">Nichts ausgesucht. Das ist auch in Ordnung.</p>}
      </Group>
      <p className="mt-3 px-1 text-subhead text-ink-2">
        Feste Tage gibt es nicht: Du isst davon, worauf du gerade Lust hast.
        {breakfastIn ? ' Das Frühstück ist für ein paar Tage gedacht.' : ''}
      </p>
      {footer(
        <Button className="flex-1" size="lg" disabled={!rows.length || busy} onClick={() => void take()}>
          {busy ? <Spinner className="size-5" /> : 'Aussuchen'}
        </Button>,
      )}
    </>
  )
}
