// The kitchen: what is cooked and chosen for the coming days, the catalogue to choose from,
// and the shopping list that follows from it.

import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useSetting, useToday } from '../../../hooks'
import { DISH_FILTERS, isPrep, type DishFilter } from '../../../lib/dishes'
import { matchesName } from '../../../lib/foodSearch'
import { fmtInt } from '../../../lib/format'
import { isGood, portionsText, type Dish } from '../../../lib/menu'
import { choose, dishes, menuNow, removeBatch, restoreMenu, setFrozen, unchoose, type MenuNow } from '../../../store/menu'
import { getSetting, setSetting } from '../../../store/settings'
import { IconCheck, IconPlus, IconPot, IconSearch, IconSparkle, IconTrash, IconSnow } from '../../../ui/icons'
import { Button, Chip, cx, EmptyState, Group, IconButton, Screen, SearchField, SectionTitle, Segmented, Sheet, Spinner, SwipeRow } from '../../../ui/kit'
import { haptic } from '../../../ui/motion'
import { useToast } from '../../../ui/toast'
import { DishRow } from './DishRow'
import { Proposal } from './Proposal'
import { RecipeWish } from './RecipeWish'
import { ShoppingList } from './ShoppingList'
import { dishLine, goodUntil } from './words'

type Tab = 'menu' | 'catalogue' | 'shop'
const TABS: { value: Tab; label: string }[] = [
  { value: 'menu', label: 'Auswahl' },
  { value: 'catalogue', label: 'Katalog' },
  { value: 'shop', label: 'Einkaufen' },
]

export default function Kitchen() {
  const [params, setParams] = useSearchParams()
  const at = params.get('tab')
  const tab: Tab = at === 'catalogue' || at === 'shop' ? at : 'menu'
  const today = useToday()
  const now = useLiveQuery(() => menuNow(today), [today])
  const setTab = (t: Tab) => {
    haptic()
    setParams(t === 'menu' ? {} : { tab: t }, { replace: true })
    window.scrollTo({ top: 0 })
  }
  return (
    <Screen back="/food" title="Küche">
      <Segmented value={tab} options={TABS} onChange={setTab} />
      <div className="mt-5">
        {!now ? (
          <div className="flex justify-center py-10 text-ink-2">
            <Spinner />
          </div>
        ) : tab === 'menu' ? (
          <Chosen now={now} today={today} onCatalogue={() => setTab('catalogue')} />
        ) : tab === 'catalogue' ? (
          <Catalogue now={now} />
        ) : (
          <ShoppingList today={today} onChoose={() => setTab('menu')} />
        )}
      </div>
    </Screen>
  )
}

function Chosen({ now, today, onCatalogue }: { now: MenuNow; today: string; onCatalogue: () => void }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [proposing, setProposing] = useState(false)
  const close = useCallback(() => setProposing(false), [])
  const open = (id: string) => navigate(`/food/dish/${id}`)

  const undoable = async (message: string, change: () => Promise<void>) => {
    const before = await getSetting('menu')
    await change()
    haptic()
    toast({ message, action: { label: 'Rückgängig', onClick: () => void restoreMenu(before) } })
  }
  const empty = !now.picks.length && !now.batches.length

  return (
    <>
      {empty && (
        <EmptyState icon={<IconPot size={28} />} title="Worauf hast du Lust?">
          Such dir ein paar Gerichte für die nächsten Tage aus. Wann du was isst, entscheidest du spontan.
        </EmptyState>
      )}
      {now.batches.length > 0 && (
        <section className="animate-rise mb-7">
          <h2 className="mb-2.5 px-1 text-title3">Vorgekocht</h2>
          <Group>
            {now.batches.map((b) => (
              <SwipeRow
                key={b.id}
                actions={[
                  { label: b.frozen ? 'Auftauen' : 'Einfrieren', icon: <IconSnow size={18} />, tone: 'neutral', onClick: () => void setFrozen(b.id, !b.frozen, today) },
                  { label: 'Weg', name: `${b.recipe.name} entfernen`, icon: <IconTrash size={18} />, tone: 'danger', onClick: () => undoable(`${b.recipe.name} entfernt`, () => removeBatch(b.id)) },
                ]}
              >
                <DishRow recipe={b.recipe} onClick={() => open(b.recipeId)}>
                  <span className={cx(!isGood(b, today) && 'text-warn-ink')}>
                    noch {portionsText(b.left)}
                    {b.frozen ? ' · eingefroren' : b.until ? ` · ${goodUntil(b.until, today)}` : ''}
                  </span>
                </DishRow>
              </SwipeRow>
            ))}
          </Group>
        </section>
      )}
      {now.picks.length > 0 && (
        <section className="animate-rise">
          <h2 className="mb-2.5 px-1 text-title3">Ausgesucht</h2>
          <Group>
            {now.picks.map((p) => (
              <SwipeRow
                key={p.id}
                full
                actions={[{ label: 'Entfernen', name: `${p.recipe.name} aus der Auswahl nehmen`, icon: <IconTrash size={18} />, tone: 'danger', onClick: () => undoable(`${p.recipe.name} entfernt`, () => unchoose([p.id])) }]}
              >
                <DishRow recipe={p.recipe} onClick={() => open(p.recipeId)}>
                  {dishLine(p.recipe, portionsText(p.left))}
                </DishRow>
              </SwipeRow>
            ))}
          </Group>
        </section>
      )}
      <div className="mt-5 grid gap-2">
        <Button block size="lg" variant={empty ? 'primary' : 'secondary'} onClick={() => setProposing(true)}>
          <IconSparkle size={20} /> Vorschläge ansehen
        </Button>
        <Button block size="lg" variant="secondary" onClick={onCatalogue}>
          <IconPlus size={20} /> Selbst aussuchen
        </Button>
      </div>
      <ProposalSheet open={proposing} onClose={close} />
    </>
  )
}

function ProposalSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Für die nächsten Tage">
      {open && <Proposal onDone={onClose} footer={(b) => <div className="mt-5 flex">{b}</div>} />}
    </Sheet>
  )
}

/** Favourites first, then what makes a meal, then breakfast and snacks. */
const rank = ({ recipe: r }: Dish): number => (r.favorite ? 0 : r.meals?.[0] === 'breakfast' ? 2 : r.meals?.[0] === 'snacks' ? 3 : 1)

function Catalogue({ now }: { now: MenuNow }) {
  const navigate = useNavigate()
  const toast = useToast()
  const all = useLiveQuery(() => dishes(), [])
  const hidden = useSetting('hiddenDishes')
  const [params, setParams] = useSearchParams()
  // kept in the address, so it is still there after a look at a dish
  const query = params.get('q') ?? ''
  const on = useMemo(() => (params.get('f') ?? '').split(',').filter(Boolean) as DishFilter[], [params])
  const put = (q: string, f: DishFilter[]) => setParams({ tab: 'catalogue', ...(q ? { q } : {}), ...(f.length ? { f: f.join(',') } : {}) }, { replace: true })
  const [wishing, setWishing] = useState(false)
  const closeWish = useCallback(() => setWishing(false), [])
  const chosen = new Map(now.picks.map((p) => [p.recipeId, p.id]))

  const list = useMemo(() => {
    const tests = DISH_FILTERS.filter((f) => on.includes(f.value)).map((f) => f.test)
    return [...(all?.values() ?? [])]
      .filter((d) => tests.every((t) => t(d.recipe)) && (!query.trim() || matchesName([d.recipe.name, ...(d.recipe.kind ? [d.recipe.kind] : [])].join(' '), query)))
      .sort((a, b) => rank(a) - rank(b))
  }, [all, on, query])

  const toggle = async (d: Dish) => {
    const id = chosen.get(d.recipe.id)
    haptic()
    if (id) return unchoose([id])
    const ids = await choose([d.recipe])
    toast({ message: `${d.recipe.name} ausgesucht`, action: { label: 'Rückgängig', onClick: () => void unchoose(ids) } })
  }

  if (!all)
    return (
      <div className="flex justify-center py-10 text-ink-2">
        <Spinner />
      </div>
    )
  return (
    <>
      <SearchField placeholder="Gericht suchen" value={query} onChange={(q) => put(q, on)} />
      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {DISH_FILTERS.map((f) => (
          <Chip
            key={f.value}
            active={on.includes(f.value)}
            onClick={() => {
              haptic()
              put(query, on.includes(f.value) ? on.filter((x) => x !== f.value) : [...on, f.value])
            }}
          >
            {f.label}
          </Chip>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => navigate('/food/recipe/new')}>
          <IconPlus size={18} /> Eigenes
        </Button>
        <Button variant="secondary" onClick={() => setWishing(true)}>
          <IconSparkle size={18} /> KI-Idee
        </Button>
      </div>
      <div className="mt-4">
        {list.length ? (
          <Group>
            {list.map((d) => (
              <DishRow
                key={d.recipe.id}
                recipe={d.recipe}
                label={isPrep(d.recipe) ? 'Meal-Prep' : undefined}
                onClick={() => navigate(`/food/dish/${d.recipe.id}`)}
                aside={
                  <IconButton
                    label={chosen.has(d.recipe.id) ? `${d.recipe.name} aus der Auswahl nehmen` : `${d.recipe.name} aussuchen`}
                    variant={chosen.has(d.recipe.id) ? 'plain' : 'fill'}
                    className={cx(chosen.has(d.recipe.id) && 'bg-ink !text-page')}
                    onClick={() => void toggle(d)}
                  >
                    {chosen.has(d.recipe.id) ? <IconCheck size={20} /> : <IconPlus size={20} />}
                  </IconButton>
                }
              >
                {dishLine(d.recipe, `${fmtInt(d.per.kcal)} kcal`, `${fmtInt(d.per.protein)} g Eiweiß`)}
              </DishRow>
            ))}
          </Group>
        ) : (
          <EmptyState icon={<IconSearch size={28} />} title="Nichts dabei">
            Nimm einen Filter weg, leg ein eigenes Rezept an oder lass dir eines vorschlagen.
          </EmptyState>
        )}
        {!!hidden?.length && (
          <>
            <SectionTitle>Ausgeblendet</SectionTitle>
            <Button block variant="secondary" onClick={() => void setSetting('hiddenDishes', [])}>
              {hidden.length === 1 ? '1 Gericht' : `${hidden.length} Gerichte`} wieder zeigen
            </Button>
          </>
        )}
      </div>
      <RecipeWish open={wishing} onClose={closeWish} />
    </>
  )
}
