// Draws the 3D icon of every exercise in src/data/exercises.json into public/exercises/, with
// the same athlete, equipment and renderer that move in the app (src/figure/).
// Needs Playwright with Chromium: node scripts/build-exercise-icons.mjs
// Names as arguments draw only those (Barbell_Squat …); --sheet=file.png adds an overview,
// --dry writes no icons.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { POSES } from '../src/figure/poses.js'

const SIZE = 224
const OUT = new URL('../public/exercises/', import.meta.url)
const key = (id) => id.replace(/^\w+:/, '')
const { exercises } = JSON.parse(readFileSync(new URL('../src/data/exercises.json', import.meta.url), 'utf8'))

const args = process.argv.slice(2)
const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1]
const only = args.filter((a) => !a.startsWith('--'))
const size = Number(option('size') ?? SIZE)
const missing = exercises.filter((e) => !POSES[key(e.id)]).map((e) => e.id)
if (missing.length) throw new Error(`No pose for ${missing.join(', ')}`)
const unknown = only.filter((n) => !POSES[n])
if (unknown.length) throw new Error(`No exercise called ${unknown.join(', ')}`)

const server = await createServer({
  configFile: false,
  root: fileURLToPath(new URL('..', import.meta.url)),
  logLevel: 'error',
  server: { port: 0, hmr: false, watch: null },
  optimizeDeps: { include: ['fflate'], noDiscovery: true },
})
await server.listen()
const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ deviceScaleFactor: 2 }) // drawn twice as large, for smooth edges
  await page.goto(`http://localhost:${server.httpServer.address().port}/scripts/exercise-icons/page.html`)
  await page.waitForFunction('window.ready')
  const files = []
  for (const e of exercises) {
    if (only.length && !only.includes(key(e.id))) continue
    const url = await page.evaluate((o) => window.icon(o), { id: key(e.id), main: e.primary, helping: e.secondary, size })
    files.push({ name: `${key(e.id)}.webp`, title: e.name, url })
  }

  if (!args.includes('--dry')) {
    mkdirSync(OUT, { recursive: true })
    if (!only.length) for (const f of readdirSync(OUT)) rmSync(new URL(f, OUT))
    for (const f of files) writeFileSync(new URL(f.name, OUT), Buffer.from(f.url.split(',')[1], 'base64'))
  }
  if (option('sheet')) {
    const cols = Number(option('cols') ?? 10)
    const sheet = await browser.newPage({ viewport: { width: cols * 132 + 16, height: 400 } })
    await sheet.setContent(
      `<body style="margin:8px;background:#fff;font:600 11px system-ui;display:grid;grid-template-columns:repeat(${cols},1fr);gap:8px">${files
        .map((f) => `<div><div style="height:120px;border-radius:26px;overflow:hidden;background:linear-gradient(145deg,#a78bfa,#6d3df0 55%,#4c1fc4)"><img src="${f.url}" style="width:120px;height:120px"></div><div style="height:28px;overflow:hidden">${f.title}</div></div>`)
        .join('')}</body>`,
    )
    await sheet.screenshot({ path: option('sheet'), fullPage: true })
  }
  const kb = files.reduce((n, f) => n + (f.url.length * 3) / 4, 0) / 1024
  console.log(`${files.length} icons, ${Math.round(kb)} kB`)
} finally {
  await browser.close()
  await server.close()
}
