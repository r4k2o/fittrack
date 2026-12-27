// The moving exercise in the training section: the app's own athlete in his gym. His code
// loads when the section comes near, and he only moves while he is on screen.

import type { FigureView } from '../figure/view'
import { phase } from '../figure/tempo'

/** The exercises to choose from, by picture name, with the muscles that glow (as in exercises.json). */
export const MOVES: Record<string, { main: string[]; helping: string[] }> = {
  'Barbell_Bench_Press_-_Medium_Grip': { main: ['chest'], helping: ['shoulders', 'triceps'] },
  Barbell_Squat: { main: ['quads'], helping: ['calves', 'glutes', 'hamstrings', 'lowerBack'] },
  Barbell_Deadlift: { main: ['lowerBack'], helping: ['calves', 'forearms', 'glutes', 'hamstrings', 'lats', 'midBack', 'quads', 'traps'] },
  'Chin-Up': { main: ['lats'], helping: ['biceps', 'forearms', 'midBack'] },
  Dumbbell_Shoulder_Press: { main: ['shoulders'], helping: ['triceps'] },
  Hammer_Curls: { main: ['biceps'], helping: [] },
}

export function setUpFigure(box: HTMLElement, buttons: readonly HTMLButtonElement[]) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const picture = box.querySelector('img') as HTMLImageElement
  let id = buttons.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.move ?? Object.keys(MOVES)[0]
  let playing = !still
  let visible = false
  let turned = 0
  let time = 0
  let last = 0
  let frame = 0
  let draw: (() => void) | null = null
  let gym: Promise<FigureView> | null = null

  const tick = (now: number) => {
    if (playing && last) time += Math.min(0.1, (now - last) / 1000)
    last = now
    draw?.()
    frame = requestAnimationFrame(tick)
  }
  const run = () => {
    cancelAnimationFrame(frame)
    last = 0
    if (visible && draw) frame = requestAnimationFrame(tick)
  }

  /** Builds the gym once; every exercise is then shown in it. */
  const open = async () => {
    const { FigureView } = await import('../figure/view')
    const canvas = document.createElement('canvas')
    const view = await FigureView.open(canvas, { room: true })
    box.append(canvas)
    // iOS may take the graphics away from a page in the background: that brings the picture
    // back, and then the figure once it is in view.
    canvas.addEventListener('webglcontextlost', () => {
      draw = null
      gym = null
      canvas.remove()
      box.classList.remove('live')
      if (visible && !document.hidden) void load()
    })
    return view
  }

  const load = async () => {
    const wanted = id
    try {
      const [view, { pose }] = await Promise.all([(gym ??= open()), import('../figure/poses.js')])
      const first = pose(wanted)
      if (wanted !== id || !first) return
      view.show((k) => pose(wanted, k) as typeof first, MOVES[wanted])
      time = 0
      draw = () => view.draw(phase(time), (first.az ?? -50) + turned, first.el ?? 14)
      draw()
      box.classList.add('live')
      run()
    } catch {
      // no WebGL2: the picture stays
      draw = null
      box.classList.remove('live')
    }
  }
  /** Fetches the figure the first time it comes near, and again when it was lost meanwhile. */
  const wake = () => {
    if (visible && !draw) void load()
    else run()
  }

  new IntersectionObserver(
    (entries) => {
      visible = entries[entries.length - 1].isIntersecting
      wake()
    },
    { rootMargin: '200px' },
  ).observe(box)
  document.addEventListener('visibilitychange', () => !document.hidden && wake())

  for (const b of buttons)
    b.addEventListener('click', () => {
      id = b.dataset.move as string
      for (const x of buttons) x.setAttribute('aria-pressed', String(x === b))
      turned = 0
      playing = !still
      picture.src = (b.querySelector('img') as HTMLImageElement).src
      void load()
    })

  // A finger or the arrow keys turn the figure, a tap holds it.
  let drag: { x: number; from: number; moved: boolean } | null = null
  box.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, from: turned, moved: false }
    box.setPointerCapture(e.pointerId)
  })
  box.addEventListener('pointermove', (e) => {
    if (!drag) return
    const dx = e.clientX - drag.x
    if (Math.abs(dx) > 6) drag.moved = true
    if (drag.moved) turned = drag.from - dx * 0.6
  })
  box.addEventListener('pointerup', () => {
    if (drag && !drag.moved) playing = !playing
    drag = null
  })
  box.addEventListener('pointercancel', () => (drag = null))
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      playing = !playing
    }
    if (e.key === 'ArrowLeft') turned -= 15
    if (e.key === 'ArrowRight') turned += 15
  })
}
