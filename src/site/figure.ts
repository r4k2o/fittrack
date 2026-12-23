// The moving exercise in the training section: the app's own 3D figure. Its code loads when
// the section comes near, and it only draws while it is on screen.

import { phase } from '../figure/tempo'

/** The exercises to choose from, by picture name, with the muscles shown in red (as in exercises.json). */
export const MOVES: Record<string, string[]> = {
  'Barbell_Bench_Press_-_Medium_Grip': ['chest'],
  Barbell_Squat: ['quads'],
  Barbell_Deadlift: ['lowerBack'],
  'Chin-Up': ['lats'],
  Dumbbell_Shoulder_Press: ['shoulders'],
  Hammer_Curls: ['biceps'],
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
  let release = () => undefined as void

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

  const load = async () => {
    const wanted = id
    try {
      const [{ FigureView }, { pose }] = await Promise.all([import('../figure/view'), import('../figure/poses.js')])
      const first = pose(wanted, MOVES[wanted])
      if (wanted !== id || !first) return
      const canvas = document.createElement('canvas')
      const view = new FigureView(canvas, (k) => pose(wanted, MOVES[wanted], k) as typeof first)
      release()
      box.append(canvas)
      let gone = false
      release = () => {
        gone = true
        view.release()
        canvas.remove()
      }
      time = 0
      draw = () => view.draw(phase(time), (first.az ?? -50) + turned, first.el ?? 14)
      // Giving the memory back ends in this event too, a moment later, when the next figure is
      // already there. Only a loss we did not cause, as when iOS takes the graphics away from a
      // page in the background, brings the picture back, and then the figure once it is in view.
      canvas.addEventListener('webglcontextlost', () => {
        if (gone) return
        draw = null
        release()
        box.classList.remove('live')
        if (visible && !document.hidden) void load()
      })
      draw()
      box.classList.add('live')
      run()
    } catch {
      // no WebGL2: the picture stays
      draw = null
      release()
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
