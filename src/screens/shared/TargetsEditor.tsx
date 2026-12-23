// Calories and macros on the same coral gradient as the nutrition card. Every value can be
// stepped or typed; the others follow so that the grams keep adding up to the calories.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { fmtInt } from '../../lib/format'
import { adjustTargets, calculateTargets, type TargetField, type TargetInputs } from '../../lib/nutrition'
import { IconFood, IconMinus, IconPlus } from '../../ui/icons'
import { AnimatedNumber, cx, Notice } from '../../ui/kit'
import { haptic } from '../../ui/motion'

/** A round glass button; held down it keeps going. */
function StepButton({ label, onStep, children, large }: { label: string; onStep: () => void; children: ReactNode; large?: boolean }) {
  const step = useRef(onStep)
  const timer = useRef(0)
  const held = useRef(false)
  useEffect(() => {
    step.current = onStep
  })
  const stop = () => window.clearTimeout(timer.current)
  useEffect(() => stop, [])
  const repeat = (ms: number) => {
    timer.current = window.setTimeout(() => {
      held.current = true
      step.current()
      repeat(90)
    }, ms)
  }
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => {
        // the click that ends a long press is not another step
        if (held.current) return
        haptic()
        step.current()
      }}
      onPointerDown={() => {
        held.current = false
        repeat(450)
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      className={cx('press glass-on-color flex shrink-0 touch-manipulation items-center justify-center rounded-full', large ? 'size-13 max-[359px]:size-11' : 'size-11')}
    >
      {children}
    </button>
  )
}

/** A number that turns into a field when tapped. */
function EditableNumber({ value, label, onChange, className }: { value: number; label: string; onChange: (n: number) => void; className?: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  const field = useRef<HTMLInputElement>(null)
  const commit = () => {
    const n = Number(draft)
    if (draft && Number.isFinite(n) && n !== value) onChange(n)
    setDraft(null)
  }
  if (draft != null)
    return (
      <input
        ref={field}
        inputMode="numeric"
        aria-label={label}
        value={draft}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, '').slice(0, 4))}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && field.current?.blur()}
        className={cx('w-full min-w-0 rounded-xl bg-white/20 text-center', className)}
        // inline, because the field rules in index.css are outside Tailwind's layers
        style={{ fontSize: 'inherit', outline: 'none' }}
      />
    )
  return (
    <button
      type="button"
      aria-label={`${label} eingeben, jetzt ${fmtInt(value)}`}
      onClick={() => {
        // focus inside the tap: iOS opens the keyboard only then
        flushSync(() => setDraft(String(value)))
        field.current?.focus()
        field.current?.select()
      }}
      className={cx('press w-full', className)}
    >
      <AnimatedNumber value={value} />
    </button>
  )
}

/** The next multiple of the step above or below. */
const next = (value: number, step: number, dir: 1 | -1) => (dir > 0 ? Math.floor(value / step) + 1 : Math.ceil(value / step) - 1) * step

export function TargetsEditor({ inputs, onChange }: { inputs: TargetInputs; onChange: (i: TargetInputs) => void }) {
  const r = calculateTargets(inputs)
  const set = (field: TargetField, value: number) => onChange(adjustTargets(inputs, field, value))
  const byHand = r.setByYou.kcal || r.setByYou.proteinPerKg || r.setByYou.fatPerKg
  const macros = [
    { field: 'protein' as const, label: 'Eiweiß', g: r.proteinG, kcal: r.proteinG * 4, shade: 'bg-white' },
    { field: 'carbs' as const, label: 'Kohlenh.', g: r.carbsG, kcal: r.carbsG * 4, shade: 'bg-white/60' },
    { field: 'fat' as const, label: 'Fett', g: r.fatG, kcal: r.fatG * 9, shade: 'bg-white/30' },
  ]
  const total = Math.max(1, macros.reduce((s, m) => s + m.kcal, 0))

  return (
    <div className="space-y-3">
      <section className="grad-card grad-coral animate-rise p-5">
        <div className="flex min-h-9 items-center justify-between gap-2 text-[15px] font-semibold text-white/85">
          <span className="flex items-center gap-1.5">
            <IconFood size={18} /> Tagesziel
          </span>
          {byHand && (
            <button
              type="button"
              onClick={() => onChange({ ...inputs, kcalOverride: undefined, proteinPerKg: undefined, fatPerKg: undefined })}
              className="press glass-on-color animate-pop-in min-h-9 rounded-full px-3.5 text-white"
            >
              Zurücksetzen
            </button>
          )}
        </div>

        <div className="mt-4 flex items-center gap-2">
          <StepButton large label="Weniger Kalorien" onStep={() => set('kcal', next(r.kcal, 50, -1))}>
            <IconMinus size={24} strokeWidth={2.4} />
          </StepButton>
          <div className="min-w-0 flex-1 text-center">
            <div className="text-[clamp(40px,13vw,52px)] font-bold leading-[1.1] tracking-[-0.035em]">
              <EditableNumber value={r.kcal} label="Kalorien" onChange={(n) => set('kcal', n)} />
            </div>
            <p className="text-[17px] font-semibold text-white/85">kcal am Tag</p>
          </div>
          <StepButton large label="Mehr Kalorien" onStep={() => set('kcal', next(r.kcal, 50, 1))}>
            <IconPlus size={24} strokeWidth={2.4} />
          </StepButton>
        </div>

        <div className="mt-6 flex h-2.5 gap-1" role="img" aria-label={macros.map((m) => `${m.label} ${Math.round((m.kcal / total) * 100)} %`).join(', ')}>
          {macros.map((m) => (
            <span key={m.field} className={cx('rounded-full transition-[flex-grow] duration-500 ease-[var(--ease-out)]', m.shade)} style={{ flex: `${Math.max(m.kcal / total, 0.01)} 1 0` }} />
          ))}
        </div>

        <div className="mt-3 divide-y divide-white/20">
          {macros.map((m) => (
            <div key={m.field} className="flex items-center gap-1.5 py-3 last:pb-0">
              <span aria-hidden className={cx('mr-1.5 size-2.5 shrink-0 rounded-full max-[359px]:hidden', m.shade)} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[17px] font-semibold">{m.label}</p>
                <p className="text-[15px] tabular-nums text-white/80">{Math.round((m.kcal / total) * 100)} %</p>
              </div>
              <StepButton label={`Weniger ${m.label}`} onStep={() => set(m.field, next(m.g, 5, -1))}>
                <IconMinus size={20} strokeWidth={2.4} />
              </StepButton>
              <div className="flex w-19 shrink-0 max-[359px]:w-15 items-baseline justify-center gap-0.5 text-[22px] font-bold tabular-nums tracking-tight">
                <EditableNumber value={m.g} label={`${m.label} in Gramm`} onChange={(n) => set(m.field, n)} className="!w-auto max-w-14" />
                <span className="text-[15px] font-semibold text-white/80">g</span>
              </div>
              <StepButton label={`Mehr ${m.label}`} onStep={() => set(m.field, next(m.g, 5, 1))}>
                <IconPlus size={20} strokeWidth={2.4} />
              </StepButton>
            </div>
          ))}
        </div>
      </section>
      <p className="px-2 text-center text-[15px] text-ink-2">Die anderen Werte passen sich an.</p>

      {r.warnings.filter((w) => w.code !== 'lowCarbs').map((w) => (
        <Notice key={w.code} tone="warn">
          {w.message}
        </Notice>
      ))}
    </div>
  )
}
