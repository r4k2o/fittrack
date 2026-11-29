// One recipe idea in full: what is at home and what is missing, steps, a personal
// cooking time, the portion's macros against what is left today, a protein hint, and
// the cook timer. "Gekocht" logs the portion and takes the ingredients from the pantry.

import { useState } from 'react'
import { usePantryProtein, useSetting, useTarget, useToday, type DayLeft } from '../../../hooks'
import { APPLIANCES, personalMinutes, proteinIdeas, type CheckedRecipe } from '../../../lib/kitchen'
import { count, fmt1, fmtInt } from '../../../lib/format'
import { fmtAmount } from '../../../lib/pantry'
import type { Meal } from '../../../db'
import { addNeedsToShopping, finishCooking, logCooked, startCooking } from '../../../store/cooking'
import { MEAL_LABEL } from '../../../store/diary'
import { addShopping } from '../../../store/pantry'
import { SETTING_DEFAULTS } from '../../../store/settings'
import { IconAlert, IconCart, IconCheck, IconTimer } from '../../../ui/icons'
import { Button, cx, Notice, Sheet } from '../../../ui/kit'
import { haptic } from '../../../ui/motion'
import { useToast } from '../../../ui/toast'

export function RecipeSheet({ recipe, meal, left, onClose, onCooked }: { recipe: CheckedRecipe | null; meal: Meal; left: DayLeft; onClose: () => void; onCooked?: () => void }) {
  const toast = useToast()
  const today = useToday()
  const ratios = useSetting('cookRatios') ?? []
  const cooking = useSetting('cooking')
  const profile = useSetting('kitchenProfile') ?? SETTING_DEFAULTS.kitchenProfile
  const [busy, setBusy] = useState(false)
  const target = useTarget(today)
  const pantryProtein = usePantryProtein()
  if (!recipe) return null
  const r = recipe.recipe
  const estimate = r.prepMinutes + r.cookMinutes
  const minutes = personalMinutes(r, ratios)
  const running = cooking?.name === r.name
  // the pantry should hold protein for at least two days of the target; a main meal should bring a fair share
  const proteinDays = target?.proteinG && pantryProtein != null ? pantryProtein / target.proteinG : null
  const shortOnProtein = proteinDays != null && proteinDays < 2
  const lightMeal = (meal === 'lunch' || meal === 'dinner') && !!target?.proteinG && recipe.macros.protein < target.proteinG * 0.2
  const ideas = proteinIdeas(profile)
  const appliances = r.appliances.map((a) => APPLIANCES.find((x) => x.value === a)?.label ?? a)

  const cooked = async () => {
    setBusy(true)
    try {
      const actual = running ? await finishCooking() : null
      const e = await logCooked(recipe, meal, today)
      haptic('success')
      toast({ message: e ? `${r.name} · ${fmtInt(e.macros.kcal)} kcal eingetragen${actual ? ` · gekocht in ${actual} min` : ''}` : 'Keine Zutat aus dem Vorrat – bitte selbst eintragen.' })
      onClose()
      onCooked?.()
    } finally {
      setBusy(false)
    }
  }

  const shopMissing = async () => {
    const n = await addNeedsToShopping([recipe])
    haptic()
    toast({ message: `${count(n, 'Eintrag', 'Einträge')} auf der Einkaufsliste` })
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={r.name}
      footer={
        <div className="flex gap-2">
          {!running && (
            <Button
              variant="secondary"
              size="lg"
              onClick={() => {
                void startCooking(r.name, estimate)
                haptic()
                toast({ message: `Timer läuft · etwa ${minutes} min` })
                onClose()
              }}
            >
              <IconTimer size={20} /> Starten
            </Button>
          )}
          <Button className="flex-1" size="lg" disabled={busy} onClick={() => void cooked()}>
            Gekocht · eintragen
          </Button>
        </div>
      }
    >
      <div className="space-y-5 pb-1">
        <p className="-mt-1 text-[15px] text-ink-2">
          {[MEAL_LABEL[meal], r.cuisine, `etwa ${minutes} min${ratios.length >= 2 && minutes !== estimate ? ` (Rezept: ${estimate})` : ''}`, appliances.join(', ')].filter(Boolean).join(' · ')}
        </p>
        {r.note && <p className="text-[17px]">{r.note}</p>}

        <div className="grid grid-cols-4 gap-2 rounded-2xl bg-fill p-3 text-center">
          {[
            ['kcal', fmtInt(recipe.macros.kcal)],
            ['Eiweiß', `${fmtInt(recipe.macros.protein)} g`],
            ['Kohlenh.', `${fmtInt(recipe.macros.carbs)} g`],
            ['Fett', `${fmtInt(recipe.macros.fat)} g`],
          ].map(([k, v]) => (
            <div key={k}>
              <p className="text-[17px] font-semibold tabular-nums">{v}</p>
              <p className="text-[13px] text-ink-2">{k}</p>
            </div>
          ))}
        </div>
        {left.kcal != null && (
          <p className="-mt-2 text-[15px] text-ink-2">
            Pro Portion, aus den Nährwerten deiner Produkte. Heute noch frei: {fmtInt(Math.max(0, left.kcal))} kcal, {fmtInt(Math.max(0, left.protein ?? 0))} g Eiweiß.
          </p>
        )}
        {(shortOnProtein || lightMeal) && (
          <Notice tone="warn">
            {lightMeal && `Mit ${fmtInt(recipe.macros.protein)} g Eiweiß eher wenig für eine Hauptmahlzeit. `}
            {shortOnProtein
              ? `Dein Vorrat hat Eiweiß für ${proteinDays! < 1 ? 'weniger als einen Tag' : `etwa ${fmt1(proteinDays!)} Tage`} deines Ziels – ${ideas.slice(0, 3).join(', ')} würden helfen.`
              : `Mehr Eiweiß bringen z. B. ${ideas.slice(0, 3).join(', ')}.`}{' '}
            <button
              type="button"
              className="font-semibold underline"
              onClick={() => {
                for (const i of ideas.slice(0, 3)) void addShopping(i, null, 'plan')
                haptic()
                toast({ message: 'Auf der Einkaufsliste' })
              }}
            >
              Auf die Liste
            </button>
          </Notice>
        )}

        <div>
          <p className="mb-1.5 px-1 text-[15px] font-semibold text-ink-2">Zutaten für 1 Portion</p>
          <div className="card divide-y divide-line overflow-hidden !p-0">
            {recipe.ingredients.map((i, n) => (
              <div key={n} className="flex min-h-[52px] items-center gap-3 px-4 py-2">
                <span className={cx('flex size-6 shrink-0 items-center justify-center rounded-full', i.missing ? 'bg-warn-soft text-warn-ink' : 'bg-brand-soft text-brand-ink')}>
                  {i.missing ? <IconAlert size={14} /> : <IconCheck size={14} strokeWidth={3} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px]">{i.item?.name ?? i.name}</span>
                  <span className="block truncate text-[15px] text-ink-2">
                    {i.missing ? (i.item ? `nur ${fmtAmount(i.have, i.item.unit)} da` : 'nicht im Vorrat') : `da: ${fmtAmount(i.have, i.item?.unit ?? 'g')}`}
                  </span>
                </span>
                <span className="shrink-0 text-[17px] tabular-nums text-ink-2">{fmtInt(i.grams)} g</span>
              </div>
            ))}
          </div>
          {recipe.missing.length > 0 && (
            <Button block variant="secondary" className="mt-2" onClick={() => void shopMissing()}>
              <IconCart size={18} /> Fehlendes auf die Einkaufsliste
            </Button>
          )}
        </div>

        <div>
          <p className="mb-1.5 px-1 text-[15px] font-semibold text-ink-2">Zubereitung</p>
          <ol className="space-y-3">
            {r.steps.map((s, n) => (
              <li key={n} className="flex gap-3 text-[17px] leading-snug">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-fill text-[15px] font-semibold">{n + 1}</span>
                <span className="pt-0.5">{s}</span>
              </li>
            ))}
          </ol>
        </div>
        <p className="text-[13px] text-ink-3">Vorschlag eines KI-Modells. Bei Allergien Zutaten und Etiketten selbst prüfen.</p>
      </div>
    </Sheet>
  )
}
