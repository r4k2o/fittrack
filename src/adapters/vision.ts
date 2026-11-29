// Calls to the user's own model provider, straight from the browser. Only what a
// feature needs is sent: a meal photo (about 1,024 px), a receipt photo (about 2,000 px),
// the plan's JSON, or the pantry list for recipes. Every call counts
// toward today's limit; when it is spent the feature steps aside for manual entry.

import { buildRequest, describeHttpError, PHOTO_PROMPT, PROVIDERS, parseItems, replyText, type AiProvider, type SeenItem } from '../lib/ai'
import { localDay } from '../lib/dates'
import { parseReceipt, RECEIPT_PROMPT, type ReadReceipt } from '../lib/receipt'
import { getSetting, setSetting } from '../store/settings'
import { toJpeg } from './camera'

export interface AiConfig {
  provider: AiProvider
  model: string
  key: string
  limit: number
}

export async function aiConfig(): Promise<AiConfig | null> {
  const key = await getSetting('aiApiKey')
  if (!key) return null
  const provider = await getSetting('aiProvider')
  return { provider, key, model: (await getSetting('aiModel')) || PROVIDERS[provider].model, limit: (await getSetting('aiDailyLimit')) ?? PROVIDERS[provider].limit }
}

export async function usedToday(): Promise<number> {
  const u = await getSetting('aiUsage')
  return u && u.date === localDay() ? u.count : 0
}

async function countRequest(): Promise<void> {
  const today = localDay()
  const u = await getSetting('aiUsage')
  await setSetting('aiUsage', { date: today, count: u && u.date === today ? u.count + 1 : 1 })
}

export class AiError extends Error {}

type Img = { data: string; mime: string }

async function call(cfg: AiConfig, prompt: string, json: boolean, image?: Img | Img[]): Promise<string> {
  if ((await usedToday()) >= cfg.limit) throw new AiError(`Die ${cfg.limit} Anfragen für heute sind verbraucht. Trag über die Suche ein; um Mitternacht geht es weiter.`)
  const { url, init } = buildRequest({ provider: cfg.provider, model: cfg.model, key: cfg.key, prompt, json, ...(Array.isArray(image) ? { images: image } : { image }) })
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), Array.isArray(image) ? 90_000 : 45_000)
  let res: Response
  try {
    await countRequest()
    res = await fetch(url, { ...init, signal: ctrl.signal })
  } catch (e) {
    throw new AiError(
      e instanceof DOMException && e.name === 'AbortError'
        ? 'Der Anbieter hat zu lange gebraucht.'
        : 'Keine Verbindung zum Anbieter, oder er nimmt keine Aufrufe aus dem Browser an. Netz prüfen oder anderen Anbieter wählen.',
    )
  } finally {
    window.clearTimeout(timer)
  }
  if (!res.ok) throw new AiError(describeHttpError(res.status, await res.text().catch(() => '')))
  try {
    return replyText(cfg.provider, await res.json())
  } catch (e) {
    throw new AiError(e instanceof Error ? e.message : 'Die Antwort war nicht lesbar.')
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]+,/, ''))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

/** Downscales the photo, asks for the foods and grams it shows, and validates the answer. */
export async function analyzeMealPhoto(cfg: AiConfig, photo: Blob): Promise<{ items: SeenItem[]; preview: Blob }> {
  const bmp = await createImageBitmap(photo)
  const preview = await toJpeg(bmp, bmp.width, bmp.height, 1024, 0.8)
  bmp.close()
  const text = await call(cfg, PHOTO_PROMPT, true, { data: await blobToBase64(preview), mime: 'image/jpeg' })
  try {
    return { items: parseItems(text), preview }
  } catch {
    throw new AiError('Die Antwort hatte nicht die erwartete Form. Nochmal versuchen oder über die Suche eintragen.')
  }
}

/**
 * Reads one receipt from one or more photos (top to bottom). The photos are kept larger
 * than meal photos, since receipt print is small.
 */
export async function readReceiptPhotos(cfg: AiConfig, photos: Blob[]): Promise<ReadReceipt> {
  const images: Img[] = []
  for (const p of photos) {
    const bmp = await createImageBitmap(p)
    const jpeg = await toJpeg(bmp, bmp.width, bmp.height, 2000, 0.85)
    bmp.close()
    images.push({ data: await blobToBase64(jpeg), mime: 'image/jpeg' })
  }
  const text = await call(cfg, RECEIPT_PROMPT, true, images)
  try {
    return parseReceipt(text)
  } catch {
    throw new AiError('Die Antwort hatte nicht die erwartete Form. Bitte nochmal versuchen, am besten mit geradem, hellem Foto.')
  }
}

/** A short text call that shows whether the key, the model and browser access work. */
export async function testConnection(cfg: AiConfig): Promise<string> {
  const text = await call(cfg, 'Reply with the JSON {"ok":true} and nothing else.', true)
  return /ok/i.test(text) ? 'Verbunden: Der Anbieter antwortet aus diesem Browser.' : `Der Anbieter antwortet: ${text.slice(0, 80)}`
}

export async function askText(cfg: AiConfig, prompt: string, json = false): Promise<string> {
  return call(cfg, prompt, json)
}
