// Diet, allergies, dislikes and kitchen appliances: tap to choose, saved as you go.
// Used in More and as the 30-second setup before the first recipe ideas.

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSetting } from '../../../hooks'
import { ALLERGENS, APPLIANCES, DIETS, type KitchenProfile } from '../../../lib/kitchen'
import { SETTING_DEFAULTS, setSetting } from '../../../store/settings'
import { IconX } from '../../../ui/icons'
import { Chip, Field, Screen } from '../../../ui/kit'
import { haptic } from '../../../ui/motion'

const toggle = (list: readonly string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

export function KitchenProfileForm({ value, onChange }: { value: KitchenProfile; onChange: (p: KitchenProfile) => void }) {
  const [dislike, setDislike] = useState('')
  const set = (p: Partial<KitchenProfile>) => {
    haptic()
    onChange({ ...value, ...p })
  }
  const addDislike = () => {
    const words = dislike
      .split(/[,;]/)
      .map((w) => w.trim())
      .filter(Boolean)
    if (!words.length) return
    set({ dislikes: [...new Set([...value.dislikes, ...words])] })
    setDislike('')
  }
  return (
    <div className="space-y-7">
      <Field label="Ernährung" group>
        <div className="flex flex-wrap gap-2">
          {DIETS.map((d) => (
            <Chip key={d.value} active={value.diet === d.value} onClick={() => set({ diet: d.value })}>
              {d.label}
            </Chip>
          ))}
        </div>
      </Field>
      <Field label="Allergien und Unverträglichkeiten" hint="Rezeptideen lassen diese Zutaten weg. Prüfe Etiketten trotzdem selbst." group>
        <div className="flex flex-wrap gap-2">
          {ALLERGENS.map((a) => (
            <Chip key={a.value} active={value.allergies.includes(a.value)} onClick={() => set({ allergies: toggle(value.allergies, a.value) })}>
              {a.label}
            </Chip>
          ))}
        </div>
      </Field>
      <Field label="Mag ich nicht" group>
        {value.dislikes.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {value.dislikes.map((d) => (
              <Chip key={d} active onClick={() => set({ dislikes: value.dislikes.filter((x) => x !== d) })}>
                {d} <IconX size={14} />
              </Chip>
            ))}
          </div>
        )}
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            addDislike()
          }}
        >
          <input
            value={dislike}
            onChange={(e) => setDislike(e.target.value)}
            onBlur={addDislike}
            placeholder="z. B. Pilze, Koriander"
            aria-label="Neue Abneigung"
            enterKeyHint="done"
            className="min-h-[52px] min-w-0 flex-1 rounded-2xl bg-fill px-4 text-ink outline-none placeholder:text-ink-3"
          />
        </form>
      </Field>
      <Field label="Küchengeräte" hint="Nur damit wird gekocht." group>
        <div className="flex flex-wrap gap-2">
          {APPLIANCES.map((a) => (
            <Chip key={a.value} active={value.appliances.includes(a.value)} onClick={() => set({ appliances: toggle(value.appliances, a.value) })}>
              {a.label}
            </Chip>
          ))}
        </div>
      </Field>
    </div>
  )
}

/** More → Küche und Ernährung. */
export default function KitchenSettings() {
  const navigate = useNavigate()
  const saved = useSetting('kitchenProfile')
  // taps build on the latest choice, not on the saved value that is still being written
  const [draft, setDraft] = useState<KitchenProfile | null>(null)
  const value = draft ?? saved ?? SETTING_DEFAULTS.kitchenProfile
  return (
    <Screen back="/more" title="Küche und Ernährung">
      <p className="mb-6 mt-1 px-1 text-[17px] text-ink-2">Für Rezeptideen und den Wochenplan aus deinem Vorrat.</p>
      <KitchenProfileForm
        value={value}
        onChange={(p) => {
          setDraft(p)
          void setSetting('kitchenProfile', { ...p, set: true })
        }}
      />
      <button type="button" className="mt-8 px-1 text-[17px] font-semibold text-brand-ink" onClick={() => navigate('/food/cook')}>
        Zu den Rezeptideen
      </button>
    </Screen>
  )
}
