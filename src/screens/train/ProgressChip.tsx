import type { NextTarget } from '../../lib/progression'
import { fmt2 } from '../../lib/format'
import { IconTrendDown, IconTrendUp } from '../../ui/icons'
import { cx } from '../../ui/kit'

/** What changes against last time, in as few words as possible; nothing when it stays the same. */
export function ProgressChip({ target, seconds, assisted, className }: { target: NextTarget; seconds?: boolean; assisted?: boolean; className?: string }) {
  if (target.step === 'hold') return null
  const lighter = target.step === 'lighter'
  const Icon = lighter ? IconTrendDown : IconTrendUp
  const kg = `${fmt2(Math.abs(target.deltaKg))} kg`
  const text = lighter ? `${kg} leichter` : target.step === 'reps' ? (seconds ? '+5 s' : '+1 Wdh.') : assisted ? `${kg} weniger Hilfe` : `+${kg}`
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-bold', lighter ? 'bg-fill text-ink-2' : 'bg-brand-soft text-brand-ink', className)}>
      <Icon size={13} strokeWidth={2.6} /> {text}
    </span>
  )
}
