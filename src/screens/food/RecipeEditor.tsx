// Build a dish: a photo of it, ingredients by search or barcode with their grams, and the
// servings it makes. The values per serving follow every change.

import { useLiveQuery } from 'dexie-react-hooks'
import { lazy, Suspense, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { db, type Food } from '../../db'
import { fmt1, fmtInt } from '../../lib/format'
import { recipeTotals } from '../../lib/recipes'
import { deleteRecipe, restoreRecipe, saveRecipe, type RecipeDraft } from '../../store/recipes'
import { IconBarcode, IconFood, IconPlus, IconTrash } from '../../ui/icons'
import { Button, Card, CardTitle, EmptyState, Field, IconButton, Notice, NumberInput, Screen, Spinner, Stepper, StickyFooter, TextInput } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'
import FoodForm from './FoodForm'
import { FoodSearchSheet } from './FoodSearchSheet'
import { DishPhotoField } from './RecipePicture'
import type { FormStart } from './Scanner'

// the barcode decoder is only loaded once somebody scans
const ScanView = lazy(() => import('./Scanner').then((m) => ({ default: m.ScanView })))

export default function RecipeEditor() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const existing = useLiveQuery(async () => (id ? ((await db.recipes.get(id)) ?? null) : null), [id])
  const [draft, setDraft] = useState<RecipeDraft | null>(id ? null : { name: '', servings: 4, cookedWeightG: null, ingredients: [] })
  const [adding, setAdding] = useState(false)
  const [scanning, setScanning] = useState(false)
  /** An unknown product, typed in from its label on top of the recipe. */
  const [form, setForm] = useState<FormStart | null>(null)

  useEffect(() => {
    if (id && existing && !draft) setDraft({ id: existing.id, name: existing.name, servings: existing.servings, cookedWeightG: existing.cookedWeightG ?? null, ingredients: existing.ingredients, picture: existing.picture ?? null })
  }, [id, existing, draft])

  const ids = draft?.ingredients.map((i) => i.foodId).join('|') ?? ''
  const foods = useLiveQuery(async () => {
    const list = ids ? ids.split('|') : []
    const rows = await db.foods.bulkGet(list)
    return new Map(rows.filter((f): f is Food => !!f).map((f) => [f.id, f]))
  }, [ids])

  if (id && existing === null)
    return (
      <Screen back title="Rezept">
        <EmptyState title="Rezept nicht gefunden">Vielleicht wurde es gelöscht.</EmptyState>
      </Screen>
    )
  if (!draft || !foods)
    return (
      <Screen back title="Rezept">
        <div className="flex justify-center py-16 text-ink-2">
          <Spinner />
        </div>
      </Screen>
    )

  const t = recipeTotals(draft, foods)
  const set = (patch: Partial<RecipeDraft>) => setDraft({ ...draft, ...patch })
  // a weight taken after cooking belongs to the ingredients it was cooked with
  const setIngredients = (ingredients: RecipeDraft['ingredients']) => set({ ingredients, cookedWeightG: null })
  const add = (f: Food) => {
    haptic()
    setIngredients([...draft.ingredients, { foodId: f.id, grams: f.lastPortionG ?? f.servings[0]?.grams ?? 100 }])
    setAdding(false)
    setScanning(false)
    setForm(null)
  }
  const setGrams = (i: number, grams: number | null) => setIngredients(draft.ingredients.map((x, j) => (j === i ? { ...x, grams: grams ?? 0 } : x)))
  const valid = draft.name.trim().length > 0 && draft.ingredients.some((x) => x.grams > 0)

  const save = async () => {
    if (!valid) return
    await saveRecipe(draft)
    haptic('success')
    toast({ message: `${draft.name.trim()} gespeichert` })
    navigate(-1)
  }

  const remove = async () => {
    if (!id) return
    const row = await deleteRecipe(id)
    navigate(-1)
    if (row) toast({ message: `${row.name} gelöscht`, action: { label: 'Rückgängig', onClick: () => restoreRecipe(row) } })
  }

  return (
    <Screen
      back
      title={id ? 'Rezept bearbeiten' : 'Neues Rezept'}
      large={false}
      bottomPad={false}
      className="pb-[calc(env(safe-area-inset-bottom)+7rem)]"
      actions={
        id ? (
          <IconButton label="Rezept löschen" className="text-danger" onClick={() => void remove()}>
            <IconTrash size={20} />
          </IconButton>
        ) : undefined
      }
    >
      <div className="space-y-4">
        <DishPhotoField picture={draft.picture} name={draft.name} onChange={(picture) => setDraft((cur) => cur && { ...cur, picture })} />

        <Field label="Name">
          <TextInput value={draft.name} placeholder="z. B. Hähnchen-Curry" onChange={(e) => set({ name: e.target.value })} />
        </Field>

        <Card>
          <CardTitle icon={<IconFood size={18} />}>Pro Portion{t.servingG > 0 ? ` · ${fmtInt(t.servingG)} g` : ''}</CardTitle>
          <p className="mt-0.5 flex items-baseline gap-1.5">
            <span className="text-hero tabular-nums">{fmtInt(t.perServing.kcal)}</span>
            <span className="text-headline text-ink-2">kcal</span>
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-subhead">
            {[
              { label: 'Eiweiß', v: t.perServing.protein, c: 'var(--protein)' },
              { label: 'Kohlenh.', v: t.perServing.carbs, c: 'var(--carbs)' },
              { label: 'Fett', v: t.perServing.fat, c: 'var(--fat)' },
            ].map((x) => (
              <div key={x.label}>
                <p className="flex items-center gap-1 text-footnote font-semibold text-ink-2">
                  <span className="size-2 rounded-full" style={{ background: x.c }} />
                  {x.label}
                </p>
                <p className="font-semibold tabular-nums">{fmt1(x.v)} g</p>
              </div>
            ))}
          </div>
        </Card>

        <div className="flex items-center justify-between gap-3 px-1">
          <p className="text-headline">Portionen</p>
          <Stepper value={draft.servings} min={1} onChange={(n) => set({ servings: Math.max(1, Math.round(n)) })} />
        </div>

        <section>
          <h2 className="mb-2.5 px-1 text-title3">Zutaten</h2>
          {t.missing > 0 && (
            <Notice tone="warn" className="mb-2">
              {t.missing} {t.missing === 1 ? 'Zutat ist' : 'Zutaten sind'} nicht mehr in deinen Lebensmitteln und zählen nicht mit.
            </Notice>
          )}
          <div className="card divide-y divide-line overflow-hidden">
            {draft.ingredients.map((ing, i) => {
              const f = foods.get(ing.foodId)
              return (
                <div key={`${ing.foodId}-${i}`} className="flex items-center gap-2 py-2 pl-4 pr-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base">{f?.name ?? 'Fehlendes Lebensmittel'}</p>
                    <p className="text-subhead tabular-nums text-ink-2">{f ? `${fmtInt((f.per100.kcal * ing.grams) / 100)} kcal` : '—'}</p>
                  </div>
                  <NumberInput value={ing.grams || null} ariaLabel={`${f?.name ?? 'Zutat'}, Gramm`} onChange={(n) => setGrams(i, n)} className="w-24" inputClassName="text-right" />
                  <span className="text-subhead text-ink-2">g</span>
                  <IconButton label={`${f?.name ?? 'Zutat'} entfernen`} className="text-ink-2" onClick={() => setIngredients(draft.ingredients.filter((_, j) => j !== i))}>
                    <IconTrash size={18} />
                  </IconButton>
                </div>
              )
            })}
            <div className="flex divide-x divide-line">
              <button type="button" className="press-row flex min-h-13 flex-1 items-center justify-center gap-2 text-subhead font-semibold" onClick={() => setAdding(true)}>
                <IconPlus size={18} /> Zutat
              </button>
              <button type="button" className="press-row flex min-h-13 flex-1 items-center justify-center gap-2 text-subhead font-semibold" onClick={() => setScanning(true)}>
                <IconBarcode size={20} /> Scannen
              </button>
            </div>
          </div>
        </section>
      </div>

      <FoodSearchSheet
        open={adding}
        title="Zutat hinzufügen"
        onClose={() => setAdding(false)}
        onPick={add}
      />
      {scanning && (
        <Suspense fallback={<div className="fixed inset-0 z-40 bg-black" />}>
          <ScanView
            onFood={add}
            onForm={(start) => {
              setScanning(false)
              setForm(start)
            }}
            onClose={() => setScanning(false)}
          />
        </Suspense>
      )}
      {form && (
        <div className="fixed inset-0 z-40 overflow-y-auto overscroll-contain bg-page">
          <FoodForm overlay={{ start: form, onSaved: add, onBack: () => setForm(null) }} />
        </div>
      )}

      <StickyFooter>
        <Button block size="lg" disabled={!valid} onClick={() => void save()}>
          Rezept speichern
        </Button>
      </StickyFooter>
    </Screen>
  )
}
