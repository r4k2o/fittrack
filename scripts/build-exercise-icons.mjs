// Draws the 3D icon of every exercise in src/data/exercises.json into public/exercises/.
// Needs Playwright with Chromium for the WebP encoding: node scripts/build-exercise-icons.mjs
// Names as arguments draw only those (Barbell_Squat …); --sheet=file.png adds an overview.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { POSES } from './exercise-icons/poses.mjs'
import { render } from './exercise-icons/render.mjs'

const SIZE = 224
const OUT = new URL('../public/exercises/', import.meta.url)
const key = (id) => id.replace(/^\w+:/, '')
const { exercises } = JSON.parse(readFileSync(new URL('../src/data/exercises.json', import.meta.url), 'utf8'))

if (!isMainThread) {
  parentPort.on('message', (id) => {
    const e = exercises.find((x) => x.id === id)
    parentPort.postMessage({ id, pixels: render(POSES[key(id)](e.primary), workerData.size, workerData.ss) })
  })
} else {
  const args = process.argv.slice(2)
  const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1]
  const only = args.filter((a) => !a.startsWith('--'))
  const size = Number(option('size') ?? SIZE)
  const missing = exercises.filter((e) => !POSES[key(e.id)]).map((e) => e.id)
  if (missing.length) throw new Error(`No pose for ${missing.join(', ')}`)

  const todo = exercises.filter((e) => !only.length || only.includes(key(e.id)))
  const queue = todo.map((e) => e.id)
  const done = new Map()
  await Promise.all(
    Array.from({ length: Math.min(queue.length, Math.max(1, availableParallelism() - 1)) }, () => {
      const worker = new Worker(new URL(import.meta.url), { workerData: { size, ss: Number(option('ss') ?? 2) } })
      return new Promise((resolve, reject) => {
        const next = () => (queue.length ? worker.postMessage(queue.shift()) : void worker.terminate().then(resolve))
        worker.on('message', ({ id, pixels }) => {
          done.set(id, pixels)
          next()
        })
        worker.on('error', reject)
        next()
      })
    }),
  )

  const { chromium } = createRequire(import.meta.url)('playwright')
  const browser = await chromium.launch()
  const page = await browser.newPage()
  const files = []
  for (const e of todo) {
    const url = await page.evaluate(
      ([data, n]) => {
        const c = document.createElement('canvas')
        c.width = c.height = n
        const bytes = Uint8ClampedArray.from(atob(data), (ch) => ch.charCodeAt(0))
        c.getContext('2d').putImageData(new ImageData(bytes, n, n), 0, 0)
        return c.toDataURL('image/webp', 0.82)
      },
      [Buffer.from(done.get(e.id)).toString('base64'), size],
    )
    files.push({ name: `${key(e.id)}.webp`, title: e.name, url })
  }
  if (!args.includes('--dry')) {
    mkdirSync(OUT, { recursive: true })
    if (!only.length) for (const f of readdirSync(OUT)) rmSync(new URL(f, OUT))
    for (const f of files) writeFileSync(new URL(f.name, OUT), Buffer.from(f.url.split(',')[1], 'base64'))
  }
  if (option('sheet')) {
    const cols = Number(option('cols') ?? 10)
    await page.setViewportSize({ width: cols * 132 + 16, height: 400 })
    await page.setContent(
      `<body style="margin:8px;background:#fff;font:600 11px system-ui;display:grid;grid-template-columns:repeat(${cols},1fr);gap:8px">${files
        .map((f) => `<div><div style="height:120px;border-radius:26px;overflow:hidden;background:linear-gradient(145deg,#a78bfa,#6d3df0 55%,#4c1fc4)"><img src="${f.url}" style="width:120px;height:120px"></div><div style="height:28px;overflow:hidden">${f.title}</div></div>`)
        .join('')}</body>`,
    )
    await page.screenshot({ path: option('sheet'), fullPage: true })
  }
  await browser.close()
  const kb = files.reduce((n, f) => n + (f.url.length * 3) / 4, 0) / 1024
  console.log(`${files.length} icons, ${Math.round(kb)} kB`)
}
