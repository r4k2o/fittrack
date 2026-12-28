// UI building blocks. Tap targets are at least 44 points, number fields open the
// numeric keypad, motion respects "reduce motion", and only sheets cover the screen.
//
// The app looks like one app because every screen is put together from these parts:
// - Surfaces: white cards (Card, Group) and, for the one thing a page is about, a gradient
//   card in the colour of its topic: food coral, training violet, body blue, done green.
// - What you press is ink: filled for the main action, grey for the others, plain text for
//   side actions. Green only means "done" or "on target".
// - A choice: Segmented for a few options, Chip for a list; the chosen Chip is ink.
// - Icons are plain lines in one weight; IconTile puts one on a soft tint of its topic.
// - Text uses the type scale in index.css and nothing else.

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type InputHTMLAttributes,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { fmt2, fmtInt, parseDecimal } from '../lib/format'
import { IconAlert, IconCheck, IconCheckCircle, IconChevronLeft, IconChevronRight, IconInfo, IconMinus, IconPlus, IconReturn, IconSearch, IconX } from './icons'
import { haptic, useAnimatedNumber } from './motion'

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ')

// ---- buttons ----------------------------------------------------------------------

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'btn-primary disabled:opacity-40',
  secondary: 'bg-fill text-ink disabled:opacity-40',
  ghost: 'text-ink disabled:opacity-40',
  danger: 'bg-danger-soft text-danger disabled:opacity-40',
}

export function Button({
  variant = 'primary',
  size = 'md',
  block,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; block?: boolean }) {
  const sizes = { sm: 'min-h-9 px-4 text-subhead', md: 'min-h-11 px-5 text-base', lg: 'min-h-[52px] px-6 text-base' }
  return (
    <button
      type="button"
      className={cx('press inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold', sizes[size], VARIANTS[variant], block && 'w-full', className)}
      {...rest}
    >
      {children}
    </button>
  )
}

export function IconButton({
  label,
  className,
  children,
  variant = 'plain',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; variant?: 'plain' | 'fill' }) {
  const v = { plain: 'text-ink active:bg-fill', fill: 'bg-fill text-ink' }[variant]
  return (
    <button type="button" aria-label={label} title={label} className={cx('press inline-flex size-11 shrink-0 items-center justify-center rounded-full', v, className)} {...rest}>
      {children}
    </button>
  )
}

// ---- surfaces -----------------------------------------------------------------------

export function Card({
  className,
  children,
  onClick,
  style,
}: {
  className?: string
  children: ReactNode
  onClick?: () => void
  style?: CSSProperties
}) {
  const cls = cx('card relative overflow-hidden p-5', className)
  if (onClick)
    return (
      <button type="button" onClick={onClick} style={style} className={cx(cls, 'press block w-full text-left')}>
        {children}
      </button>
    )
  return (
    <div className={cls} style={style}>
      {children}
    </div>
  )
}

const TINT = {
  brand: ['var(--brand)', 'var(--brand-ink)'],
  food: ['var(--food)', 'var(--food-ink)'],
  train: ['var(--train)', 'var(--train-ink)'],
  body: ['var(--body)', 'var(--body-ink)'],
} as const

export type IconTone = keyof typeof TINT

/** An icon on a soft tint of its topic's colour, for the few places that lead somewhere big. */
export function IconTile({ tone, size = 44, children, className }: { tone: IconTone; size?: number; children: ReactNode; className?: string }) {
  const [tint, ink] = TINT[tone]
  return (
    <span
      className={cx('inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size, borderRadius: size * 0.32, color: ink, background: `color-mix(in srgb, ${tint} var(--tint), transparent)` }}
    >
      {children}
    </span>
  )
}

/** The heading of a card: small, with its icon. On a gradient card it turns white. */
export function CardTitle({ icon, children, aside, onColor, className }: { icon: ReactNode; children: ReactNode; aside?: ReactNode; onColor?: boolean; className?: string }) {
  return (
    <div className={cx('flex min-h-7 items-center justify-between gap-3 text-subhead font-semibold', onColor ? 'text-white/85' : 'text-ink-2', className)}>
      <h2 className="flex min-w-0 items-center gap-1.5">
        <span className="shrink-0">{icon}</span>
        <span className="truncate">{children}</span>
      </h2>
      {aside}
    </div>
  )
}

/**
 * A screen. Tab roots get a large title (the day goes below it, as `subtitle`) that hands
 * over to a compact glass bar on scroll; pushed screens (with `back`) get the bar at once.
 */
export function Screen({
  title,
  subtitle,
  back,
  actions,
  children,
  className,
  large,
  bottomPad = true,
}: {
  title?: ReactNode
  subtitle?: ReactNode
  /** true goes back in history, a path goes there, a function closes an overlay. */
  back?: boolean | string | (() => void)
  actions?: ReactNode
  children: ReactNode
  className?: string
  large?: boolean
  bottomPad?: boolean
}) {
  const navigate = useNavigate()
  const isLarge = large ?? !back
  const sentinel = useRef<HTMLDivElement>(null)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const el = sentinel.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setScrolled(!e.isIntersecting), { rootMargin: isLarge ? '-60px 0px 0px 0px' : '0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [isLarge])
  const showBar = !isLarge || scrolled
  return (
    <div className={cx('relative mx-auto min-h-dvh w-full max-w-xl', bottomPad && 'pb-[calc(env(safe-area-inset-bottom)+7.5rem)]')}>
      <header
        className={cx(
          'sticky top-0 z-20 px-2 pt-[env(safe-area-inset-top)] transition-[background-color,backdrop-filter] duration-300',
          scrolled && 'bg-page/75 backdrop-blur-xl backdrop-saturate-150',
        )}
      >
        <div className="flex min-h-13 items-center gap-1">
          {back ? (
            <IconButton label="Zurück" onClick={() => (typeof back === 'function' ? back() : typeof back === 'string' ? navigate(back) : navigate(-1))}>
              <IconChevronLeft />
            </IconButton>
          ) : (
            <span className="w-3" />
          )}
          <div className={cx('min-w-0 flex-1 transition-opacity duration-200', showBar ? 'opacity-100' : 'opacity-0')} aria-hidden={isLarge ? true : undefined}>
            {title && <p className="truncate text-headline">{title}</p>}
            {!isLarge && subtitle && <p className="truncate text-footnote text-ink-2">{subtitle}</p>}
          </div>
          {actions && <div className="flex items-center gap-1 pr-1">{actions}</div>}
        </div>
      </header>
      {isLarge && title && (
        <div className="px-5 pb-3">
          <h1 className="text-title">{title}</h1>
          {subtitle && <p className="text-subhead text-ink-2">{subtitle}</p>}
        </div>
      )}
      <div ref={sentinel} aria-hidden className={isLarge ? 'h-px' : 'absolute top-0 h-px'} />
      <main className={cx('px-4', !isLarge && 'pt-2', className)}>{children}</main>
    </div>
  )
}

/** A bottom bar for a flow's main buttons, fading the page out behind it. */
export function StickyFooter({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-10" style={{ background: 'linear-gradient(to top, var(--page) 58%, transparent)' }}>
      <div className="mx-auto flex max-w-xl gap-2">{children}</div>
    </div>
  )
}

export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('mb-2.5 mt-7 flex items-end justify-between gap-2 px-1', className)}>
      <h2 className="text-title3">{children}</h2>
      {action}
    </div>
  )
}

export function ListRow({
  title,
  subtitle,
  detail,
  icon,
  picture,
  onClick,
  chevron = !!onClick,
  className,
  destructive,
}: {
  title: ReactNode
  subtitle?: ReactNode
  detail?: ReactNode
  icon?: ReactNode
  /** Leading picture at its own size, in place of an icon. */
  picture?: ReactNode
  onClick?: () => void
  chevron?: boolean
  className?: string
  destructive?: boolean
}) {
  const inner = (
    <>
      {picture}
      {icon && <span className={cx('flex w-6 shrink-0 items-center justify-center', !destructive && 'text-ink-2', destructive && 'text-danger')}>{icon}</span>}
      <span className="min-w-0 flex-1 py-0.5">
        <span className={cx('text-base', picture ? 'line-clamp-2 leading-snug' : 'block truncate', destructive && 'text-danger')}>{title}</span>
        {subtitle && <span className="block truncate text-subhead text-ink-2">{subtitle}</span>}
      </span>
      {detail != null && <span className="shrink-0 text-right text-base text-ink-2">{detail}</span>}
      {chevron && <IconChevronRight size={18} className="shrink-0 text-ink-3" />}
    </>
  )
  const cls = cx('relative flex min-h-[52px] w-full items-center gap-3.5 px-4 py-2.5 text-left', className)
  return onClick ? (
    <button type="button" onClick={onClick} className={cx(cls, 'press-row')}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  )
}

/** An inset group of rows with hairlines between them. */
export function Group({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('card divide-y divide-line overflow-hidden !p-0', className)}>{children}</div>
}

/** Shown while a screen is on another day; one tap returns to today. */
export function TodayButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={() => {
        haptic()
        onClick()
      }}
      className={cx('press animate-pop-in inline-flex min-h-9 items-center gap-1.5 rounded-full bg-ink pl-3 pr-3.5 text-subhead font-semibold text-page shadow-float', className)}
    >
      <IconReturn size={16} />
      Heute
    </button>
  )
}

// ---- form controls ------------------------------------------------------------------

/**
 * A labelled field. With one input inside, a <label> ties the text to it. With a
 * group of buttons (`group`), a labelled role="group" is used instead, because a
 * <label> would hand its text to the first button as that button's name.
 */
export function Field({ label, hint, error, children, group }: { label: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode; group?: boolean }) {
  const id = useId()
  const foot = error ? <span className="mt-1.5 block px-1 text-subhead text-danger">{error}</span> : hint ? <span className="mt-1.5 block px-1 text-subhead text-ink-2">{hint}</span> : null
  const head = 'mb-1.5 block px-1 text-subhead font-semibold text-ink-2'
  if (group)
    return (
      <div role="group" aria-labelledby={id} className="block">
        <span id={id} className={head}>
          {label}
        </span>
        {children}
        {foot}
      </div>
    )
  return (
    <label className="block">
      <span className={head}>{label}</span>
      {children}
      {foot}
    </label>
  )
}

export const inputCls =
  'min-h-[52px] w-full rounded-2xl border-[1.5px] border-transparent bg-[var(--field)] px-4 text-ink outline-none transition-[border-color] placeholder:text-ink-3 focus:border-ink'

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx(inputCls, className)} {...rest} />
}

export function Select({ className, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cx(inputCls, className)} {...rest} />
}

/** The one search field: a pill with a clear button. */
export function SearchField({ value, onChange, className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & { value: string; onChange: (v: string) => void }) {
  return (
    <div className={cx('relative', className)}>
      <IconSearch size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-2" />
      <input
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cx(inputCls, '!rounded-full !pl-12 !pr-12')}
        {...rest}
      />
      {value && (
        <button type="button" aria-label="Suche leeren" className="absolute right-1 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-ink-2" onClick={() => onChange('')}>
          <IconX size={18} />
        </button>
      )}
    </div>
  )
}

/**
 * A number field that keeps what is typed (including a trailing comma) and reports a
 * parsed number, or null while empty or invalid. Opens the decimal keypad.
 */
export function NumberInput({
  value,
  onChange,
  unit,
  integer,
  placeholder,
  className,
  inputClassName,
  autoFocus,
  ariaLabel,
  onEnter,
  selectOnFocus = true,
}: {
  value: number | null | undefined
  onChange: (n: number | null) => void
  unit?: string
  integer?: boolean
  placeholder?: string
  className?: string
  inputClassName?: string
  autoFocus?: boolean
  ariaLabel?: string
  onEnter?: () => void
  selectOnFocus?: boolean
}) {
  const [text, setText] = useState(value == null ? '' : fmt2(value))
  const last = useRef(value)
  useEffect(() => {
    // follow outside changes, but not the echo of our own typing
    if (value !== last.current) {
      last.current = value
      const parsed = parseDecimal(text)
      if (parsed !== value) setText(value == null ? '' : fmt2(value))
    }
  }, [value, text])
  return (
    <div className={cx('relative', className)}>
      <input
        type="text"
        inputMode={integer ? 'numeric' : 'decimal'}
        pattern={integer ? '[0-9]*' : undefined}
        autoComplete="off"
        aria-label={ariaLabel}
        placeholder={placeholder}
        autoFocus={autoFocus}
        value={text}
        onFocus={(e) => selectOnFocus && e.currentTarget.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && onEnter) {
            e.preventDefault()
            onEnter()
          }
        }}
        onChange={(e) => {
          const t = e.target.value
          if (!/^[\d.,\s-]*$/.test(t)) return
          setText(t)
          const n = parseDecimal(t)
          const out = n == null ? null : integer ? Math.round(n) : n
          last.current = out
          onChange(out)
        }}
        className={cx(inputCls, 'tabular-nums', unit && 'pr-14', inputClassName)}
      />
      {unit && <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-subhead text-ink-2">{unit}</span>}
    </div>
  )
}

/**
 * A segmented control whose thumb slides to the chosen option. "glass" sits on a
 * gradient card.
 */
export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  className,
  size = 'md',
  tone = 'default',
}: {
  value: T
  options: readonly { value: T; label: ReactNode }[]
  onChange: (v: T) => void
  className?: string
  size?: 'xs' | 'sm' | 'md'
  tone?: 'default' | 'glass'
}) {
  const index = options.findIndex((o) => o.value === value)
  const n = options.length
  // four or more long labels do not fit at 15 pt on a phone
  const tight = n >= 4 && options.some((o) => typeof o.label === 'string' && o.label.length > 9)
  const track = { default: 'bg-fill', glass: 'glass-on-color' }[tone]
  const thumb = {
    default: 'bg-surface shadow-[0_2px_8px_-2px_rgba(0,0,0,0.18)] dark:bg-white/18',
    glass: 'bg-white shadow-[0_4px_14px_-6px_rgba(0,0,0,0.3)]',
  }[tone]
  const on = { default: 'text-ink', glass: 'text-[var(--g-ink)]' }[tone]
  const off = { default: 'text-ink-2', glass: 'text-white/85' }[tone]
  return (
    <div role="radiogroup" className={cx('relative flex rounded-full p-1', track, className)}>
      {index >= 0 && (
        <span
          aria-hidden
          className={cx('absolute bottom-1 top-1 rounded-full transition-transform duration-300 ease-[var(--ease-spring)]', thumb)}
          style={{ left: 4, width: `calc((100% - 8px) / ${n})`, transform: `translateX(${index * 100}%)` }}
        />
      )}
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            'relative z-10 flex min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold transition-colors duration-200',
            // the small one keeps a 44 pt tap area through an invisible margin
            { xs: "min-h-7 before:absolute before:-inset-y-2.5 before:inset-x-0 before:content-['']", sm: 'min-h-9', md: 'min-h-11' }[size],
            tight ? 'text-footnote tracking-tight' : size === 'xs' ? 'px-2 text-footnote' : 'px-2 text-subhead',
            o.value === value ? on : off,
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode; disabled?: boolean }) {
  const id = useId()
  return (
    <div className={cx('flex min-h-[58px] items-center gap-3 px-4 py-2', disabled && 'opacity-50')}>
      <label htmlFor={id} className="min-w-0 flex-1">
        <span className="block text-base">{label}</span>
        {hint && <span className="block text-subhead text-ink-2">{hint}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx('relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200', checked ? 'bg-brand' : 'bg-fill-strong')}
      >
        <span className={cx('absolute top-[2px] size-[27px] rounded-full bg-white shadow-[0_3px_8px_rgba(0,0,0,0.15)] transition-all duration-300 ease-[var(--ease-spring)]', checked ? 'left-[22px]' : 'left-[2px]')} />
      </button>
    </div>
  )
}

export function Chip({ active, onClick, children, className }: { active?: boolean; onClick?: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        'press inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-subhead font-semibold',
        active ? 'bg-ink text-page' : 'bg-fill text-ink',
        className,
      )}
    >
      {children}
    </button>
  )
}

/** The round mark of a chosen option in a list of choices. */
export function CheckMark({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={cx('flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors', on ? 'border-transparent bg-ink text-page' : 'border-fill-strong')}>
      {on && <IconCheck size={14} />}
    </span>
  )
}

export function Notice({ tone = 'info', children, className }: { tone?: 'info' | 'warn' | 'danger' | 'ok'; children: ReactNode; className?: string }) {
  const tones = {
    info: 'bg-fill text-ink',
    warn: 'bg-warn-soft text-warn-ink',
    danger: 'bg-danger-soft text-danger',
    ok: 'bg-brand-soft text-brand-ink',
  }
  const Icon = tone === 'ok' ? IconCheckCircle : tone === 'info' ? IconInfo : IconAlert
  return (
    <div className={cx('flex gap-3 rounded-2xl px-4 py-3 text-subhead leading-snug', tones[tone], className)}>
      <Icon size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      {icon && <div className="mb-4 flex size-16 items-center justify-center rounded-2xl bg-fill text-ink-2">{icon}</div>}
      <p className="text-title3">{title}</p>
      {children && <div className="mt-1.5 max-w-xs text-base text-ink-2">{children}</div>}
    </div>
  )
}

/**
 * The part of the screen the iOS keyboard leaves free, while it is open. Safari and
 * Home Screen apps lay the keyboard over the page, so anything fixed to the bottom
 * would sit behind it; null without a keyboard.
 */
export function useVisibleArea(active: boolean): { top: number; height: number } | null {
  const [area, setArea] = useState<{ top: number; height: number } | null>(null)
  useEffect(() => {
    const vv = window.visualViewport
    if (!active || !vv) return
    const update = () => {
      const covered = document.documentElement.clientHeight - vv.height
      // a pinch zoom shrinks the visual viewport too; only a keyboard keeps the scale at 1
      setArea(covered > 120 && vv.scale < 1.05 ? { top: vv.offsetTop, height: vv.height } : null)
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
      setArea(null)
    }
  }, [active])
  return area
}

/** Open sheets, the top one last: Escape closes only that one, and the page scrolls again after the last. */
const openSheets: object[] = []

/** A panel from the bottom, closed by the backdrop, the button, Escape or a drag down. `tone` gives it the gradient of the card it belongs to. */
export function Sheet({ open, onClose, title, children, footer, tone }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; footer?: ReactNode; tone?: 'grad-violet' }) {
  const [drag, setDrag] = useState(0)
  const start = useRef<{ y: number; t: number } | null>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  }, [onClose])
  useEffect(() => {
    if (!open) return
    setDrag(0)
    const me = {}
    openSheets.push(me)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && openSheets.at(-1) === me && close.current()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      openSheets.splice(openSheets.indexOf(me), 1)
      if (!openSheets.length) document.body.style.overflow = ''
    }
  }, [open])
  const area = useVisibleArea(open)
  if (!open) return null
  const down = (e: ReactPointerEvent) => {
    start.current = { y: e.clientY, t: performance.now() }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const move = (e: ReactPointerEvent) => {
    if (start.current) setDrag(Math.max(0, e.clientY - start.current.y))
  }
  const up = (e: ReactPointerEvent) => {
    if (!start.current) return
    const dy = e.clientY - start.current.y
    const v = dy / Math.max(1, performance.now() - start.current.t)
    start.current = null
    if (dy > 110 || v > 0.6) onClose()
    else setDrag(0)
  }
  return (
    <div className="fixed inset-x-0 top-0 z-50 flex h-dvh items-end justify-center" style={area ? { top: area.top, height: area.height } : undefined} role="dialog" aria-modal="true">
      <button type="button" aria-label="Schließen" className="animate-fade fixed inset-0 bg-black/45 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={cx('animate-sheet relative flex w-full max-w-xl flex-col', tone ? `grad-card !rounded-b-none !rounded-t-card ${tone}` : 'rounded-t-card bg-surface text-ink shadow-float', area ? 'max-h-[96%]' : 'max-h-[92%] pb-[env(safe-area-inset-bottom)]')}
        style={{ transform: drag ? `translateY(${drag}px)` : undefined, transition: drag ? 'none' : 'transform 260ms var(--ease-spring)' }}
      >
        <div className="touch-none cursor-grab select-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <div className={cx('mx-auto mt-2 h-1.5 w-10 rounded-full', tone ? 'bg-white/45' : 'bg-fill-strong')} />
          <div className="flex items-center gap-2 px-5 pb-1 pt-2">
            <div className="min-w-0 flex-1 text-title3">{title}</div>
            <IconButton label="Schließen" variant={tone ? 'plain' : 'fill'} className={cx('-mr-1 size-9', tone && 'glass-on-color !text-white')} onClick={onClose} onPointerDown={(e) => e.stopPropagation()}>
              <IconX size={18} />
            </IconButton>
          </div>
        </div>
        <div className="in-sheet overflow-y-auto overscroll-contain px-5 pb-5 pt-1">{children}</div>
        {footer && <div className={cx('border-t px-5 pb-3 pt-3', tone ? 'border-white/20' : 'border-line')}>{footer}</div>}
      </div>
    </div>
  )
}

/** A small menu right at the button it was opened with: tap an entry, or anywhere else to close. */
export function PopMenu({ at, label, onClose, children }: { at: DOMRect; label: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number; up: boolean } | null>(null)
  useLayoutEffect(() => {
    const el = panel.current
    if (!el) return
    const up = at.bottom + 8 + el.offsetHeight > window.innerHeight - 24
    setPos({ up, top: up ? at.top - 8 - el.offsetHeight : at.bottom + 8, left: Math.max(12, Math.min(at.left, window.innerWidth - el.offsetWidth - 12)) })
    el.querySelector('button')?.focus({ preventScroll: true })
  }, [at])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // only the menu closes, not the sheet it may lie on
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])
  // cards move in, and something fixed inside a thing that moves would not cover the screen
  return createPortal(
    <div className="fixed inset-0 z-[55]">
      <button type="button" aria-label="Schließen" tabIndex={-1} className="absolute inset-0 touch-none" onClick={onClose} />
      <div
        ref={panel}
        role="menu"
        aria-label={label}
        className={cx('absolute overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-float', pos ? 'animate-pop-in' : 'invisible')}
        style={pos ? { left: pos.left, top: pos.top, transformOrigin: pos.up ? '20px bottom' : '20px top' } : undefined}
      >
        {children}
      </div>
    </div>,
    document.body,
  )
}

// ---- figures ----------------------------------------------------------------------

/**
 * A meter: the fill shows progress toward a target; the unfilled track is a lighter
 * step of the same colour. Over target, the fill switches to the warning colour and
 * an "over" label appears, so the state never rests on colour alone.
 */
export function MacroBar({ label, value, target, color, track, unit = 'g', compact }: { label: string; value: number; target: number; color: string; track?: string; unit?: string; compact?: boolean }) {
  const pct = target > 0 ? Math.min(1, value / target) : 0
  const over = target > 0 && value > target * 1.05
  const bar = (
    <div className={cx('overflow-hidden rounded-full', compact ? 'h-1.5' : 'h-2')} style={{ background: over ? 'var(--warn-soft)' : (track ?? 'var(--fill)') }}>
      <div className="h-full rounded-full transition-[width] duration-700 ease-[var(--ease-out)]" style={{ width: `${pct * 100}%`, background: over ? 'var(--warn)' : color }} />
    </div>
  )
  const overTag = over && <span className="ml-1 rounded-full bg-warn-soft px-1.5 py-px text-caption font-semibold text-warn-ink">drüber</span>
  if (compact)
    // stacked for narrow columns: name, then amount, then the meter
    return (
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-footnote font-semibold">
          <span className="size-2 shrink-0 rounded-full" style={{ background: color }} />
          <span className="truncate">{label}</span>
        </div>
        <div className="mb-1.5 mt-0.5 truncate text-footnote text-ink-2">
          <span className="text-subhead font-semibold text-ink">{fmtInt(value)}</span> / {fmtInt(target)} {unit}
          {overTag}
        </div>
        {bar}
      </div>
    )
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-subhead">
        <span className="flex items-center gap-1.5 font-semibold">
          <span className="size-2 rounded-full" style={{ background: color }} />
          {label}
        </span>
        <span className="text-ink-2">
          <span className="font-semibold text-ink">{fmtInt(value)}</span> / {fmtInt(target)} {unit}
          {overTag}
        </span>
      </div>
      {bar}
    </div>
  )
}

/** The calories ring: a gradient arc over a tinted track. */
export function Ring({
  fraction,
  size = 176,
  stroke = 16,
  children,
  over,
  from = 'var(--brand)',
  to = 'var(--brand)',
  track = 'var(--brand-track)',
}: {
  fraction: number
  size?: number
  stroke?: number
  children?: ReactNode
  over?: boolean
  from?: string
  to?: string
  track?: string
}) {
  const id = useId().replace(/:/g, '')
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const f = Math.max(0, Math.min(1, fraction))
  const [drawn, setDrawn] = useState(0)
  useLayoutEffect(() => {
    const t = requestAnimationFrame(() => setDrawn(f))
    return () => cancelAnimationFrame(t)
  }, [f])
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <defs>
          <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={over ? 'var(--warn)' : from} />
            <stop offset="100%" stopColor={over ? 'var(--warn)' : to} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={over ? 'var(--warn-soft)' : track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#g${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - drawn)}
          style={{ transition: 'stroke-dashoffset 900ms var(--ease-out)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}

/** A number that counts toward its value. Proportional figures, as hero numbers should be. */
export function AnimatedNumber({ value, format = fmtInt, className }: { value: number; format?: (n: number) => string; className?: string }) {
  const v = useAnimatedNumber(value)
  return <span className={className}>{format(v)}</span>
}

/** A tiny trend line: 2 px stroke, an end dot with a surface ring, no axes. */
export function Sparkline({ values, color = 'var(--body)', width = 120, height = 36, className }: { values: number[]; color?: string; width?: number; height?: number; className?: string }) {
  if (values.length < 2) return null
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const pad = 5
  const pts = values.map((v, i) => [pad + (i / (values.length - 1)) * (width - 2 * pad), pad + (1 - (v - min) / span) * (height - 2 * pad)] as const)
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const [ex, ey] = pts[pts.length - 1]
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className} aria-hidden>
      <path d={`${d} L${ex} ${height} L${pts[0][0]} ${height} Z`} fill={color} opacity={0.1} />
      <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={ex} cy={ey} r={4} fill={color} stroke="var(--surface)" strokeWidth={2} />
    </svg>
  )
}

export function Stepper({ value, onChange, step = 1, min = 0, format = (n: number) => String(n) }: { value: number; onChange: (n: number) => void; step?: number; min?: number; format?: (n: number) => string }) {
  return (
    <div className="flex items-center gap-1 rounded-full bg-fill p-1">
      <button type="button" aria-label="Weniger" className="press flex size-10 items-center justify-center rounded-full active:bg-surface" onClick={() => onChange(Math.max(min, Math.round((value - step) * 100) / 100))}>
        <IconMinus size={18} />
      </button>
      <span className="min-w-12 text-center font-semibold tabular-nums">{format(value)}</span>
      <button type="button" aria-label="Mehr" className="press flex size-10 items-center justify-center rounded-full active:bg-surface" onClick={() => onChange(Math.round((value + step) * 100) / 100)}>
        <IconPlus size={18} />
      </button>
    </div>
  )
}

export function Dots({ count, active }: { count: number; active: number }) {
  return (
    <div className="flex justify-center gap-1.5" aria-label={`Schritt ${active + 1} von ${count}`}>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={cx('h-1.5 rounded-full transition-all duration-300', i === active ? 'w-7 bg-ink' : i < active ? 'w-1.5 bg-ink/50' : 'w-1.5 bg-fill-strong')} />
      ))}
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <span className={cx('inline-block size-5 animate-spin rounded-full border-2 border-current border-r-transparent', className)} aria-label="Lädt" />
}

// ---- swipe actions ------------------------------------------------------------------

export interface SwipeAction {
  label: string
  /** What a screen reader says, when the label alone does not say what it acts on. */
  name?: string
  icon: ReactNode
  tone: 'danger' | 'neutral'
  onClick: () => void | Promise<void>
}

/**
 * A row that slides left to reveal actions. Vertical scrolling stays native; a tap
 * (no slide) runs `onTap`. With `full`, a slide across most of the row runs the last
 * action right away, and the actions can also be reached with the keyboard or a screen
 * reader, because nothing else on the row offers them.
 */
export function SwipeRow({ children, actions, onTap, full, className }: { children: ReactNode; actions: SwipeAction[]; onTap?: () => void; full?: boolean; className?: string }) {
  const width = actions.length * 76
  const [x, setX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const row = useRef<HTMLDivElement>(null)
  const st = useRef<{ x0: number; y0: number; base: number; mode: 'idle' | 'h' | 'v' } | null>(null)
  const moved = useRef(false)
  const rowWidth = () => row.current?.offsetWidth ?? 320
  /** How far a slide has to go to run the action by itself. */
  const farEnough = () => Math.max(width + 40, rowWidth() * 0.55)
  const down = (e: ReactPointerEvent) => {
    st.current = { x0: e.clientX, y0: e.clientY, base: x, mode: 'idle' }
    moved.current = false
  }
  const move = (e: ReactPointerEvent) => {
    const s = st.current
    if (!s) return
    const dx = e.clientX - s.x0
    const dy = e.clientY - s.y0
    if (s.mode === 'idle') {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        s.mode = 'h'
        setDragging(true)
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      } else if (Math.abs(dy) > 8) s.mode = 'v'
    }
    if (s.mode === 'h') {
      moved.current = true
      setX(Math.min(0, Math.max(full ? -rowWidth() : -width - 24, s.base + dx)))
    }
  }
  const up = (e: ReactPointerEvent) => {
    const s = st.current
    st.current = null
    if (!s || s.mode !== 'h') return
    setDragging(false)
    if (full && e.type === 'pointerup' && x < -farEnough()) void slideOut(actions[actions.length - 1])
    else setX(x < -width / 2 ? -width : 0)
  }
  /** The row leaves to the left, then the action runs and what follows takes its place. */
  const slideOut = async (a: SwipeAction) => {
    haptic()
    setX(-rowWidth())
    await new Promise((r) => setTimeout(r, 180))
    await a.onClick()
    setDragging(true)
    setX(0)
    requestAnimationFrame(() => setDragging(false))
  }
  return (
    <div ref={row} className={cx('relative overflow-hidden', className)}>
      {/* hidden once the row is closed: on a rounded row its colour would shine through at the corners */}
      <div className="absolute inset-y-0 right-0 flex" style={{ width: Math.max(width, -x), opacity: x === 0 ? 0 : 1, transition: x === 0 ? 'opacity 0s 280ms' : 'none' }} aria-hidden={!full && x === 0}>
        {actions.map((a) => (
          <button
            key={a.label}
            type="button"
            aria-label={a.name}
            tabIndex={!full && x === 0 ? -1 : 0}
            onFocus={() => full && x === 0 && !st.current && setX(-width)}
            onBlur={() => full && setX((cur) => (cur === -width ? 0 : cur))}
            onClick={() => {
              setX(0)
              void a.onClick()
            }}
            className={cx(
              'flex flex-1 flex-col items-center justify-center gap-1 text-footnote font-semibold text-white',
              a.tone === 'danger' ? 'bg-[var(--danger)]' : 'bg-[var(--slate)]',
            )}
          >
            {a.icon}
            {a.label}
          </button>
        ))}
      </div>
      <div
        className="relative bg-surface"
        style={{ transform: `translateX(${x}px)`, transition: dragging ? 'none' : 'transform 280ms var(--ease-spring)', touchAction: 'pan-y' }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClick={() => {
          // the click that ends a slide changes nothing; a tap on an open row closes it
          if (moved.current) {
            moved.current = false
            return
          }
          if (x !== 0) {
            setX(0)
            return
          }
          onTap?.()
        }}
      >
        {children}
      </div>
    </div>
  )
}
