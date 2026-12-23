// A food the barcode search does not know: a name and the values per 100 g from the
// label, plus an optional serving. It is saved with its barcode, so the next scan finds
// it. Also edits a saved food. Values that fail the 4P + 4C + 9F check are flagged.

import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { db, type Food, type Meal, type Nutrients } from '../../db'
import { useToday } from '../../hooks'
import { normalizeBarcode } from '../../lib/barcode'
import { fmtInt } from '../../lib/format'
import { checkEnergy } from '../../lib/macros'
import { deleteFood, saveFood, updateFood, type NewFood } from '../../store/foods'
import { IconChevronDown } from '../../ui/icons'
import { Button, cx, Field, Notice, NumberInput, Screen, TextInput } from '../../ui/kit'
import { useToast } from '../../ui/toast'
import { PortionSheet } from './PortionSheet'
import type { FormStart } from './Scanner'

type Values = Record<keyof Nutrients, number | null>

const EMPTY: Values = { kcal: null, protein: null, carbs: null, fat: null, fibre: null, sugar: null, satFat: null, salt: null }

/** As a page it takes its start values from the address; a recipe opens it on top with `overlay`. */
export default function FoodForm({ overlay }: { overlay?: { start: FormStart; onSaved: (food: Food) => void; onBack: () => void } }) {
  const navigate = useNavigate()
  const toast = useToast()
  const today = useToday()
  const { foodId } = useParams()
  const [params] = useSearchParams()
  const location = useLocation()
  const draft = overlay ? overlay.start.draft : (location.state as { draft?: NewFood } | null)?.draft
  const meal = overlay ? null : (params.get('meal') as Meal | null)
  const date = params.get('d') ?? today

  const [existing, setExisting] = useState<Food | null>(null)
  const [name, setName] = useState(draft?.name ?? overlay?.start.name ?? params.get('name') ?? '')
  const [brand, setBrand] = useState(draft?.brand ?? overlay?.start.brand ?? params.get('brand') ?? '')
  const [barcode, setBarcode] = useState(draft?.barcode ?? overlay?.start.barcode ?? params.get('barcode') ?? '')
  const [v, setV] = useState<Values>(draft ? { ...EMPTY, ...draft.per100 } : EMPTY)
  const [servingName, setServingName] = useState(draft?.servings?.[0]?.name ?? '')
  const [servingG, setServingG] = useState<number | null>(draft?.servings?.[0]?.grams ?? null)
  const [more, setMore] = useState(false)
  const [saved, setSaved] = useState<Food | null>(null)

  useEffect(() => {
    if (!foodId) return
    void db.foods.get(foodId).then((f) => {
      if (!f) return
      setExisting(f)
      setName(f.name)
      setBrand(f.brand ?? '')
      setBarcode(f.barcode ?? '')
      setV({ ...EMPTY, ...f.per100 })
      setServingName(f.servings[0]?.name ?? '')
      setServingG(f.servings[0]?.grams ?? null)
      setMore([f.per100.fibre, f.per100.sugar, f.per100.satFat, f.per100.salt].some((x) => x != null))
    })
  }, [foodId])

  const per100: Nutrients | null =
    v.kcal != null && v.protein != null && v.carbs != null && v.fat != null
      ? {
          kcal: v.kcal,
          protein: v.protein,
          carbs: v.carbs,
          fat: v.fat,
          ...(v.fibre != null ? { fibre: v.fibre } : {}),
          ...(v.sugar != null ? { sugar: v.sugar } : {}),
          ...(v.satFat != null ? { satFat: v.satFat } : {}),
          ...(v.salt != null ? { salt: v.salt } : {}),
        }
      : null
  const energy = per100 ? checkEnergy(per100) : null
  const code = barcode.trim() ? normalizeBarcode(barcode.trim()) : null
  const barcodeError = barcode.trim() && !code ? 'Kein gültiger EAN- oder UPC-Code.' : undefined
  const macroError = per100 && per100.protein + per100.carbs + per100.fat > 100 ? 'Eiweiß, Kohlenhydrate und Fett ergeben zusammen mehr als 100 g.' : undefined
  const valid = !!name.trim() && !!per100 && per100.kcal >= 0 && per100.kcal <= 900 && !barcodeError && !macroError
  const servings = servingG && servingG > 0 ? [{ name: servingName.trim() || '1 Portion', grams: servingG }] : []

  const set = (k: keyof Nutrients) => (n: number | null) => setV((cur) => ({ ...cur, [k]: n }))

  const save = async () => {
    if (!valid || !per100) return
    if (existing) {
      await updateFood({ ...existing, name: name.trim(), brand: brand.trim() || undefined, barcode: code ?? undefined, per100, servings })
      toast({ message: 'Lebensmittel gespeichert' })
      navigate(-1)
      return
    }
    const food = await saveFood({
      name: name.trim(),
      ...(brand.trim() ? { brand: brand.trim() } : {}),
      ...(code ? { barcode: code } : {}),
      source: draft?.source ?? 'custom',
      per100,
      servings,
    })
    if (overlay) overlay.onSaved(food)
    else if (meal) setSaved(food)
    else {
      toast({ message: `${food.name} gespeichert` })
      navigate(-1)
    }
  }

  const remove = async () => {
    if (!existing) return
    await deleteFood(existing.id)
    toast({ message: `${existing.name} gelöscht`, action: { label: 'Rückgängig', onClick: () => void db.foods.put(existing) } })
    navigate(-1)
  }

  return (
    <Screen back={overlay?.onBack ?? true} title={existing ? 'Lebensmittel bearbeiten' : 'Neues Lebensmittel'} subtitle={existing ? undefined : 'Werte pro 100 g vom Etikett'}>
      <div className="space-y-4">
        <Field label="Name">
          <TextInput value={name} autoFocus={!foodId && !name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Skyr natur" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Marke (optional)">
            <TextInput value={brand} onChange={(e) => setBrand(e.target.value)} />
          </Field>
          <Field label="Barcode (optional)" error={barcodeError}>
            <TextInput value={barcode} inputMode="numeric" onChange={(e) => setBarcode(e.target.value.replace(/\D/g, ''))} />
          </Field>
        </div>

        <div className="card p-5">
          <p className="mb-3 text-headline">Pro 100 g</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Energie">
              <NumberInput value={v.kcal} unit="kcal" ariaLabel="Energie pro 100 g" onChange={set('kcal')} />
            </Field>
            <Field label="Eiweiß">
              <NumberInput value={v.protein} unit="g" ariaLabel="Eiweiß pro 100 g" onChange={set('protein')} />
            </Field>
            <Field label="Kohlenhydrate">
              <NumberInput value={v.carbs} unit="g" ariaLabel="Kohlenhydrate pro 100 g" onChange={set('carbs')} />
            </Field>
            <Field label="Fett">
              <NumberInput value={v.fat} unit="g" ariaLabel="Fett pro 100 g" onChange={set('fat')} />
            </Field>
          </div>
          <button type="button" className="mt-3 flex items-center gap-1 text-subhead font-semibold text-ink" onClick={() => setMore(!more)} aria-expanded={more}>
            Ballaststoffe, Zucker, gesättigte Fette, Salz
            <IconChevronDown size={16} className={cx('transition-transform', more && 'rotate-180')} />
          </button>
          {more && (
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Field label="Ballaststoffe">
                <NumberInput value={v.fibre} unit="g" ariaLabel="Ballaststoffe pro 100 g" onChange={set('fibre')} />
              </Field>
              <Field label="Zucker">
                <NumberInput value={v.sugar} unit="g" ariaLabel="Zucker pro 100 g" onChange={set('sugar')} />
              </Field>
              <Field label="Gesättigte Fette">
                <NumberInput value={v.satFat} unit="g" ariaLabel="Gesättigte Fette pro 100 g" onChange={set('satFat')} />
              </Field>
              <Field label="Salz">
                <NumberInput value={v.salt} unit="g" ariaLabel="Salz pro 100 g" onChange={set('salt')} />
              </Field>
            </div>
          )}
        </div>

        {energy && !energy.ok && (
          <Notice tone="warn">
              {fmtInt(per100?.kcal ?? 0)} kcal passen nicht zu den Makros, die {fmtInt(energy.computedKcal)} kcal ergeben. Steht kJ im kcal-Feld oder ist es ein Tippfehler? Speichern geht trotzdem.
            </Notice>
        )}
        {macroError && <p className="text-subhead text-danger">{macroError}</p>}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Portion (optional)">
            <TextInput value={servingName} placeholder="z. B. 1 Becher" onChange={(e) => setServingName(e.target.value)} />
          </Field>
          <Field label="Portionsgewicht">
            <NumberInput value={servingG} unit="g" ariaLabel="Portionsgewicht" onChange={setServingG} />
          </Field>
        </div>

        <div className="flex gap-2 pt-2">
          {existing && (
            <Button variant="danger" onClick={remove}>
              Löschen
            </Button>
          )}
          <Button className="flex-1" size="lg" disabled={!valid} onClick={save}>
            {meal && !existing ? 'Speichern und eintragen' : 'Speichern'}
          </Button>
        </div>
      </div>

      {meal && (
        <PortionSheet
          open={!!saved}
          food={saved}
          date={date}
          meal={meal}
          source={barcode ? 'barcode' : 'search'}
          onClose={() => navigate(`/food${date !== today ? `?d=${date}` : ''}`)}
          onDone={() => navigate(`/food${date !== today ? `?d=${date}` : ''}`)}
        />
      )}
    </Screen>
  )
}
