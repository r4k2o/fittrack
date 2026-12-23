// The exercise in motion: the 3D figure of its picture going through one clean repetition
// after the other, with three hints below. A finger turns the figure, a tap holds it.
// Drawing code and poses load when the first one opens.

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Exercise } from '../../db'
import { cuesFor } from '../../lib/cues'
import { MUSCLE_LABEL } from '../../lib/training'
import { IconPlay } from '../../ui/icons'
import { cx, Sheet } from '../../ui/kit'
import { haptic, prefersReducedMotion } from '../../ui/motion'
import { ExerciseIcon, exerciseIconName } from './ExerciseIcon'

/** One way, a short hold, back a little slower, a short hold: seconds. */
const THERE = 1.4
const HOLD = 0.3
const BACK = 1.8
const REP = THERE + HOLD + BACK + HOLD
const ease = (t: number) => 0.5 - Math.cos(Math.PI * Math.min(1, Math.max(0, t))) / 2
const phase = (s: number) => {
  const t = s % REP
  return t < THERE + HOLD ? ease(t / THERE) : 1 - ease((t - THERE - HOLD) / BACK)
}

/**
 * The moving figure on a violet surface. Turned with a finger and held with a tap, or with
 * `decorative` only to look at. It rests while it is out of sight or `paused`.
 */
export function Figure({ ex, className = 'h-72', decorative, paused }: { ex: Exercise; className?: string; decorative?: boolean; paused?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'live' | 'still'>('loading')
  const [playing, setPlaying] = useState(() => !prefersReducedMotion())
  const run = useRef(playing)
  const turned = useRef(0)
  const drag = useRef<{ x: number; from: number; moved: boolean } | null>(null)
  const id = exerciseIconName(ex)
  const muscles = ex.primary

  useEffect(() => {
    run.current = playing && !paused
  }, [playing, paused])

  useEffect(() => {
    let over = false
    let frame = 0
    let stop = () => undefined as void
    let seen = true
    const sight = new IntersectionObserver((e) => (seen = e[e.length - 1].isIntersecting))
    if (box.current) sight.observe(box.current)
    void (async () => {
      try {
        const [{ FigureView }, { pose }] = await Promise.all([import('../../figure/view'), import('../../figure/poses.js')])
        const picture = pose(id, muscles)
        if (over || !box.current || !picture) return
        const canvas = document.createElement('canvas')
        canvas.className = 'absolute inset-0 size-full'
        const view = new FigureView(canvas, (k) => pose(id, muscles, k)!)
        box.current.append(canvas)
        stop = () => {
          view.release()
          canvas.remove()
        }
        // iOS may take the graphics away from an app in the background: the picture stays
        canvas.addEventListener('webglcontextlost', () => {
          cancelAnimationFrame(frame)
          if (!over) setState('still')
        })
        let last = 0
        let time = 0
        let drawn = ''
        const draw = (now: number) => {
          frame = requestAnimationFrame(draw)
          if (run.current && seen && last) time += Math.min(0.1, (now - last) / 1000)
          last = now
          const k = phase(time)
          const what = [k, turned.current, canvas.clientWidth, canvas.clientHeight].join()
          if (!seen || what === drawn) return
          drawn = what
          view.draw(k, (picture.az ?? -50) + turned.current, picture.el ?? 14)
        }
        view.draw(0, picture.az ?? -50, picture.el ?? 14)
        setState('live')
        frame = requestAnimationFrame(draw)
      } catch {
        // no WebGL2: the picture has to do
        if (!over) setState('still')
      }
    })()
    return () => {
      over = true
      sight.disconnect()
      cancelAnimationFrame(frame)
      stop()
    }
  }, [id, muscles])

  const live = state === 'live'
  const picture = !live && <img src={`${import.meta.env.BASE_URL}exercises/${id}.webp`} alt="" draggable={false} className={cx('mx-auto h-full transition-opacity', state === 'loading' && 'opacity-60')} />
  if (decorative)
    return (
      <div ref={box} aria-hidden className={cx('pointer-events-none relative overflow-hidden', className)}>
        {picture}
      </div>
    )
  return (
    <div
      ref={box}
      role="button"
      tabIndex={0}
      aria-label={playing ? `${ex.name}: Bewegung anhalten` : `${ex.name}: Bewegung abspielen`}
      className={cx('relative cursor-grab touch-pan-y select-none overflow-hidden rounded-2xl outline-offset-2 active:cursor-grabbing', className)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          setPlaying(!playing)
        }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') turned.current += e.key === 'ArrowLeft' ? -15 : 15
      }}
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, from: turned.current, moved: false }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d) return
        const dx = e.clientX - d.x
        if (Math.abs(dx) > 6) d.moved = true
        if (d.moved) turned.current = d.from - dx * 0.6
      }}
      onPointerUp={() => {
        if (live && drag.current && !drag.current.moved) {
          haptic()
          setPlaying(!playing)
        }
        drag.current = null
      }}
      onPointerCancel={() => (drag.current = null)}
    >
      {picture}
      {/* only with "Reduce Motion", where it does not start by itself */}
      {live && !playing && prefersReducedMotion() && (
        <span className="glass-on-color animate-pop absolute inset-0 m-auto flex size-16 items-center justify-center rounded-full text-white">
          <IconPlay size={28} />
        </span>
      )}
    </div>
  )
}

/** On violet: the movement, the trained muscles and three hints. Own exercises have no figure of their own. */
export function ExerciseMotion({ ex }: { ex: Exercise }) {
  const names = (m: Exercise['primary']) => m.map((x) => MUSCLE_LABEL[x]).join(', ')
  return (
    <>
      <Figure ex={ex} />
      <p className="mt-3 text-subhead text-white/85">
        <span className="font-semibold text-white">{names(ex.primary)}</span>
        {ex.secondary.length > 0 && `, dazu ${names(ex.secondary)}`}
      </p>
      <ol className="mt-3 space-y-2.5">
        {cuesFor(ex.id).map((c, i) => (
          <li key={c} className="flex gap-3 text-base leading-snug">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white/20 text-footnote font-semibold">{i + 1}</span>
            <span className="min-w-0 pt-px">{c}</span>
          </li>
        ))}
      </ol>
    </>
  )
}

/** An exercise's picture; a tap shows how it is done. Own exercises only have the picture. */
export function MotionIcon({ ex, size, onColor }: { ex?: Exercise; size?: number; onColor?: boolean }) {
  const [open, setOpen] = useState(false)
  const icon = <ExerciseIcon ex={ex} size={size} onColor={onColor} />
  if (!ex || ex.custom) return icon
  return (
    <>
      <button
        type="button"
        aria-label={`${ex.name}: Ausführung ansehen`}
        onClick={(e) => {
          e.stopPropagation()
          haptic()
          setOpen(true)
        }}
        className="press shrink-0"
      >
        {icon}
      </button>
      {open &&
        createPortal(
          // events of a portal still travel to the row it was opened from
          <div onClick={(e) => e.stopPropagation()}>
            <Sheet open onClose={() => setOpen(false)} title={ex.name} tone="grad-violet">
              <ExerciseMotion ex={ex} />
            </Sheet>
          </div>,
          document.body,
        )}
    </>
  )
}
