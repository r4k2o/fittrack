// Takes the website's pictures from the app itself, filled with the sample data of the
// preview build (src/demo): public/site/*.webp in light and dark, and og.png, the picture
// messengers show next to a shared link. Run it again when the app's look has changed.
// Needs Playwright with Chromium: node scripts/build-site-images.mjs
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const PORT = 4187
const BASE = `http://localhost:${PORT}/fittrack/`
const OUT = new URL('../public/site/', import.meta.url)
// A Monday with a workout planned; any other day gives other cards.
const NOW = new Date('2026-12-21T13:20:00+01:00')
const SHOTS = [
  ['heute', 'today'],
  ['essen', 'food'],
  ['fortschritt', 'progress'],
  ['plan', 'train/plan'],
]

process.env.VITE_DEMO = '1'
const { build, preview } = await import('vite')
const { chromium } = createRequire(import.meta.url)('playwright')
const dir = mkdtempSync(join(tmpdir(), 'balance-site-'))
await build({ logLevel: 'warn', build: { outDir: dir, emptyOutDir: true } })
const server = await preview({ logLevel: 'warn', build: { outDir: dir }, preview: { port: PORT, strictPort: true } })
const browser = await chromium.launch()
mkdirSync(OUT, { recursive: true })

/** Chromium writes WebP only through a canvas. */
const encoder = await browser.newPage()
const webp = async (png) => {
  const url = await encoder.evaluate(async (src) => {
    const img = new Image()
    img.src = src
    await img.decode()
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height })
    c.getContext('2d').drawImage(img, 0, 0)
    return c.toDataURL('image/webp', 0.86)
  }, `data:image/png;base64,${png.toString('base64')}`)
  return Buffer.from(url.split(',')[1], 'base64')
}

const shoot = async (scheme) => {
  const context = await browser.newContext({ viewport: { width: 393, height: 800 }, deviceScaleFactor: 2, colorScheme: scheme, locale: 'de-AT', timezoneId: 'Europe/Vienna', isMobile: true, hasTouch: true, serviceWorkers: 'block' })
  const page = await context.newPage()
  await page.clock.install({ time: NOW })
  const settle = async () => {
    await page.waitForTimeout(500)
    await page.clock.runFor(2500)
    await page.waitForTimeout(250)
  }
  await page.goto(`${BASE}#/today`)
  await page.getByText('Ernährung').first().waitFor({ timeout: 30_000 })
  // No product brands on the website, and no reminder about a missing backup.
  await page.evaluate(
    (now) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('fittrack')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction(['foods', 'diaryEntries', 'settings'], 'readwrite')
          for (const name of ['foods', 'diaryEntries'])
            tx.objectStore(name).openCursor().onsuccess = (e) => {
              const cursor = e.target.result
              if (!cursor) return
              if (cursor.value.brand) {
                const { brand: _, ...rest } = cursor.value
                cursor.update(rest)
              }
              cursor.continue()
            }
          tx.objectStore('settings').put({ key: 'lastBackupAt', value: now, updatedAt: now })
          tx.oncomplete = () => resolve(open.result.close())
          tx.onerror = () => reject(tx.error)
        }
      }),
    NOW.toISOString(),
  )
  const files = {}
  for (const [name, route] of SHOTS) {
    await page.goto('about:blank')
    await page.goto(`${BASE}#/${route}`)
    await settle()
    const png = await page.screenshot()
    files[name] = png
    writeFileSync(new URL(`${name}-${scheme}.webp`, OUT), await webp(png))
  }
  await context.close()
  return files
}

const [light] = await Promise.all([shoot('light'), shoot('dark')])

const data = (buf, type) => `data:${type};base64,${buf.toString('base64')}`
const font = readFileSync(new URL('../node_modules/@fontsource/unbounded/files/unbounded-latin-600-normal.woff2', import.meta.url))
const icon = readFileSync(new URL('../public/pwa-512.png', import.meta.url))
const card = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await card.setContent(`<style>
  @font-face { font-family: Unbounded; font-weight: 600; src: url(${data(font, 'font/woff2')}) }
  body { margin: 0; width: 1200px; height: 630px; overflow: hidden; position: relative; background: #f2f2f6; color: #0b0b0f; font: 30px/1.35 -apple-system, system-ui, 'Segoe UI', Roboto, sans-serif }
  h1 { font: 600 56px/1.12 Unbounded; margin: 36px 0 24px; letter-spacing: -0.02em; text-wrap: balance }
  .text { position: absolute; left: 72px; top: 84px; width: 590px }
  .icon { width: 96px; border-radius: 22px }
  p { margin: 0; color: #5f5f68 }
  .phone { position: absolute; width: 300px; border: 9px solid #0b0b0f; border-radius: 50px; box-shadow: 0 30px 60px -20px rgb(16 16 24 / .45) }
</style><body><div class="text"><img class="icon" src="${data(icon, 'image/png')}"><h1>Dein System für Essen und Training</h1><p>Kostenlos, ohne Konto, ohne Werbung.</p></div>
<img class="phone" style="right:-60px;top:150px" src="${data(light.fortschritt, 'image/png')}"><img class="phone" style="right:190px;top:70px" src="${data(light.heute, 'image/png')}"></body>`)
await card.evaluate(() => document.fonts.ready)
writeFileSync(new URL('og.png', OUT), await card.screenshot())

await browser.close()
await server.close()
rmSync(dir, { recursive: true, force: true })
