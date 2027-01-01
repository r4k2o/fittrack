// Calls to the user's own model provider, straight from the browser. Only what a
// feature needs is sent: a meal photo (about 1,024 px), a spoken sentence with the names
// of foods logged often, a recording where the phone cannot write down speech itself, the
// week's figures or the plan's JSON. Every call counts toward today's limit; when it is
// spent the feature steps aside for manual entry.

import { buildMistralTranscription, buildRequest, describeHttpError, parseMeal, photoPrompt, PROVIDERS, replyText, spokenText, TRANSCRIBE_PROMPT, type AiProvider, type AiRequest, type PhotoContext, type SeenMeal } from '../lib/ai'
import { localDay } from '../lib/dates'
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

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms))

/** One request, sent a second time when the provider is overloaded or the line drops. */
async function send(cfg: AiConfig, { url, init }: AiRequest, timeout: number): Promise<unknown> {
  if ((await usedToday()) >= cfg.limit) throw new AiError(`Die ${cfg.limit} Anfragen für heute sind verbraucht. Um Mitternacht geht es weiter.`)
  await countRequest()
  for (let attempt = 0; ; attempt++) {
    const ctrl = new AbortController()
    const timer = window.setTimeout(() => ctrl.abort(), timeout)
    try {
      const res = await fetch(url, { ...init, signal: ctrl.signal })
      if (res.ok) return await res.json()
      if (res.status < 500 || attempt) throw new AiError(describeHttpError(res.status, await res.text().catch(() => '')))
    } catch (e) {
      if (e instanceof AiError) throw e
      if (e instanceof SyntaxError) throw new AiError('Die Antwort war nicht lesbar.')
      if (ctrl.signal.aborted) throw new AiError('Der Anbieter hat zu lange gebraucht.')
      if (attempt) throw new AiError('Keine Verbindung zum Anbieter, oder er nimmt keine Aufrufe aus dem Browser an. Netz prüfen oder anderen Anbieter wählen.')
    } finally {
      window.clearTimeout(timer)
    }
    await wait(900)
  }
}

async function call(cfg: AiConfig, prompt: string, json: boolean, input: { image?: Img; audio?: string } = {}): Promise<string> {
  const body = await send(cfg, buildRequest({ provider: cfg.provider, model: cfg.model, key: cfg.key, prompt, json, ...input }), 45_000)
  try {
    return replyText(cfg.provider, body)
  } catch (e) {
    throw new AiError(e instanceof Error ? e.message : 'Die Antwort war nicht lesbar.')
  }
}

/** What was said in a recording, "" when nothing was. */
export async function transcribe(cfg: AiConfig, wav: Blob): Promise<string> {
  if (cfg.provider === 'mistral') return spokenText(String(((await send(cfg, buildMistralTranscription(cfg.key, wav), 45_000)) as { text?: string }).text ?? ''))
  return spokenText(await call(cfg, TRANSCRIBE_PROMPT, false, { audio: await blobToBase64(wav) }))
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]+,/, ''))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

/** The photo as it is sent: large enough to tell a dressing from a sauce, small enough for mobile data. */
export async function mealPicture(photo: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(photo)
  try {
    return await toJpeg(bmp, bmp.width, bmp.height, 1024, 0.8)
  } finally {
    bmp.close()
  }
}

/** Asks for the dish a photo shows, its ingredients and their grams, and validates the answer. */
export async function analyzeMealPhoto(cfg: AiConfig, picture: Blob, context: PhotoContext): Promise<SeenMeal> {
  const text = await call(cfg, photoPrompt(context), true, { image: { data: await blobToBase64(picture), mime: 'image/jpeg' } })
  try {
    return parseMeal(text)
  } catch {
    throw new AiError('Die Antwort hatte nicht die erwartete Form. Nochmal versuchen oder über die Suche eintragen.')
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
