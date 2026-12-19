import { useState, type ReactNode } from 'react'
import { fmtInt } from '../../lib/format'
import { calculateTargets, type TargetInputs, type TargetResult } from '../../lib/nutrition'
import { IconEdit } from '../../ui/icons'
import { AnimatedNumber, Button, Notice, NumberInput } from '../../ui/kit'

function SetByYou({ onReset }: { onReset: () => void }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[13px] font-bold text-brand-ink">von dir gesetzt</span>
      <button type="button" onClick={onReset} className="text-[13px] font-semibold text-ink-2 underline">
        zurücksetzen
      </button>
    </span>
  )
}

type MacroPart = { label: string; g: number; kcal: number; color: string; track: string }

/**
 * The calorie split as a ring: one arc per macro, sized by its share of the
 * calories, with small gaps between them. The middle holds the calorie target.
 */
function MacroRing({ parts, children }: { parts: MacroPart[]; children: ReactNode }) {
  const total = Math.max(1, parts.reduce((s, p) => s + p.kcal, 0))
  const r = 84
  const c = 2 * Math.PI * r
  const gap = parts.filter((p) => p.kcal > 0).length > 1 ? 10 : 0
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((s, p) => s + (p.kcal / total) * c, 0))
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[232px]">
      <svg viewBox="0 0 200 200" className="size-full -rotate-90" role="img" aria-label={parts.map((p) => `${p.label} ${Math.round((p.kcal / total) * 100)} %`).join(', ')}>
        <circle cx="100" cy="100" r={r} fill="none" stroke="var(--fill)" strokeWidth="16" />
        {parts.map((p, i) => {
          const dash = Math.max(0, (p.kcal / total) * c - gap)
          return (
            <circle
              key={p.label}
              cx="100"
              cy="100"
              r={r}
              fill="none"
              stroke={p.color}
              strokeWidth="16"
              strokeLinecap="round"
              strokeDasharray={`${dash} ${c - dash}`}
              strokeDashoffset={-(starts[i] + gap / 2)}
              style={{ transition: 'stroke-dasharray 500ms ease, stroke-dashoffset 500ms ease' }}
            />
          )
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  )
}

/** Large calorie figure in a ring of the macro split, and warnings. */
export function TargetsEditor({ inputs, onChange }: { inputs: TargetInputs; onChange: (i: TargetInputs) => void }) {
  const r: TargetResult = calculateTargets(inputs)
  const [editKcal, setEditKcal] = useState(false)
  const set = (patch: Partial<TargetInputs>) => onChange({ ...inputs, ...patch })
  const parts: MacroPart[] = [
    { label: 'Eiweiß', g: r.proteinG, kcal: r.proteinG * 4, color: 'var(--protein)', track: 'var(--protein-track)' },
    { label: 'Kohlenh.', g: r.carbsG, kcal: r.carbsG * 4, color: 'var(--carbs)', track: 'var(--carbs-track)' },
    { label: 'Fett', g: r.fatG, kcal: r.fatG * 9, color: 'var(--fat)', track: 'var(--fat-track)' },
  ]
  const kcalTotal = Math.max(1, parts.reduce((s, p) => s + p.kcal, 0))

  return (
    <div className="space-y-3">
      <div className="card p-5 text-center">
        <p className="text-[15px] font-semibold text-ink-2">Tagesziel</p>
        <div className="mt-4">
          <MacroRing parts={parts}>
            <button type="button" onClick={() => setEditKcal(true)} className="press flex flex-col items-center" aria-label="Kalorienziel selbst festlegen">
              <AnimatedNumber value={r.kcal} className="text-[48px] font-bold leading-none tracking-[-0.045em]" />
              <span className="mt-1 text-[15px] font-semibold text-ink-2">Kalorien / Tag</span>
            </button>
          </MacroRing>
        </div>
        {editKcal && (
          <div className="mx-auto mt-4 flex max-w-64 items-center gap-2">
            <NumberInput value={r.kcal} integer unit="kcal" autoFocus ariaLabel="Kalorienziel" onChange={(n) => n != null && n >= 800 && n <= 6000 && set({ kcalOverride: n })} />
            <Button size="md" variant="secondary" onClick={() => setEditKcal(false)}>
              Fertig
            </Button>
          </div>
        )}
        <div className="mt-3 flex justify-center">
          {r.setByYou.kcal ? (
            <SetByYou onReset={() => set({ kcalOverride: undefined })} />
          ) : (
            !editKcal && (
              <button type="button" onClick={() => setEditKcal(true)} className="inline-flex items-center gap-1 text-[13px] font-semibold text-ink-3">
                <IconEdit size={13} /> Zahl antippen, um sie selbst festzulegen
              </button>
            )
          )}
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2">
          {parts.map((m) => (
            <div key={m.label} className="rounded-[18px] px-2 py-3" style={{ background: m.track }}>
              <div className="flex items-center justify-center gap-1.5 text-[13px] font-semibold text-ink-2">
                <span className="size-2 rounded-full" style={{ background: m.color }} />
                {m.label}
              </div>
              <div className="mt-1 text-[24px] font-bold tracking-tight">
                {fmtInt(m.g)}
                <span className="text-[15px] font-semibold text-ink-2"> g</span>
              </div>
              <div className="text-[13px] font-semibold" style={{ color: m.color }}>
                {Math.round((m.kcal / kcalTotal) * 100)} %
              </div>
            </div>
          ))}
        </div>
      </div>

      {r.warnings.filter((w) => w.code !== 'lowCarbs').map((w) => (
        <Notice key={w.code} tone="warn">
          {w.message}
        </Notice>
      ))}
    </div>
  )
}
