// Runs in the browser: draws exercises with the app's own renderer, for build-exercise-icons.mjs.

import { pose } from '../../src/figure/poses.js'
import { FigureView } from '../../src/figure/view.ts'

const views = new Map()

async function view(width, height, room) {
  const key = `${width}x${height} ${room}`
  if (!views.has(key)) {
    const canvas = document.createElement('canvas')
    canvas.style.cssText = `width:${width}px;height:${height}px`
    document.body.append(canvas)
    views.set(key, { canvas, figure: await FigureView.open(canvas, { room }) })
  }
  return views.get(key)
}

/** One exercise as a data URL; `k` counts from 0 to 1 through its movement, null is the picture. */
window.draw = async ({ id, main, helping, width, height = width, room = false, k = null, az, el, type = 'image/webp', quality = 0.86 }) => {
  const { canvas, figure } = await view(width, height, room)
  const scene = pose(id, k)
  figure.show(k == null ? () => scene : (t) => pose(id, t), { main, helping })
  figure.draw(k, az ?? scene.az ?? -50, el ?? scene.el ?? 14, { crop: room ? null : scene.crop })
  return canvas.toDataURL(type, quality)
}

/** The picture of an exercise as a small WebP with nothing behind it. */
window.icon = async ({ id, main, helping, size }) => {
  const large = new Image()
  large.src = await window.draw({ id, main, helping, width: size, type: 'image/png' })
  await large.decode()
  const small = document.createElement('canvas')
  small.width = small.height = size
  const g = small.getContext('2d')
  g.imageSmoothingQuality = 'high'
  g.drawImage(large, 0, 0, size, size)
  return small.toDataURL('image/webp', 0.86)
}
window.ready = true
