import type { Table } from 'dexie'
import { db, SCHEMA_VERSION, STORE_NAMES, type Photo, type Picture, type Recipe, type StoreName } from '../db'
import { kitchen, KITCHEN_STORES, type KitchenStoreName } from '../kitchen/db'
import {
  backupFileName,
  decodeBackup,
  encodeBackup,
  keyOf,
  planRestore,
  rowsToMerge,
  type BackupContent,
  type BackupRow,
  type DecodeResult,
  type KitchenSnapshot,
  type RestoreMode,
  type Snapshot,
  type StorePlan,
} from '../lib/backup'
import { toCsv } from '../lib/csv'
import { localDay } from '../lib/dates'
import { LOCAL_ONLY_SETTINGS, setSetting } from './settings'

const table = (store: StoreName) => db.table(store) as Table<BackupRow, string>

/**
 * Rows a backup carries and a restore may touch: everything except the bundled
 * exercise library (the app loads it again) and per-device settings such as an API
 * key, so the file never holds a secret.
 */
async function backupRows(store: StoreName): Promise<BackupRow[]> {
  if (store === 'exercises') return (await db.exercises.where('custom').equals(1).toArray()) as unknown as BackupRow[]
  const rows = await table(store).toArray()
  if (store === 'settings') return rows.filter((r) => !LOCAL_ONLY_SETTINGS.has(String(r.key)))
  return rows
}

export async function collectSnapshot(includePhotos: boolean): Promise<{ data: Snapshot; files: Record<string, Uint8Array> }> {
  const data: Snapshot = {}
  const files: Record<string, Uint8Array> = {}
  await db.transaction('r', db.tables, async () => {
    for (const store of STORE_NAMES) {
      if (store === 'photos') continue
      data[store] = await backupRows(store)
    }
  })
  // photos of dishes are small and nothing private, so they always come along
  data.recipes = await Promise.all((data.recipes ?? []).map((r) => packPicture(r as unknown as Recipe, files)))
  data.photos = []
  if (includePhotos) {
    for (const p of await db.photos.toArray()) {
      const image = `photos/${p.id}.jpg`
      const thumb = `photos/${p.id}-thumb.jpg`
      files[image] = new Uint8Array(await p.image.arrayBuffer())
      files[thumb] = new Uint8Array(await p.thumbnail.arrayBuffer())
      data.photos.push({ ...p, image: { $file: image, type: p.image.type || 'image/jpeg' }, thumbnail: { $file: thumb, type: p.thumbnail.type || 'image/jpeg' } })
    }
  }
  return { data, files }
}

/** A recipe's photo goes into the zip as files of its own. */
async function packPicture(recipe: Recipe, files: Record<string, Uint8Array>): Promise<BackupRow> {
  const { picture, ...row } = recipe
  if (!picture) return row
  const refs: Record<string, FileRef> = {}
  for (const [field, name] of [['image', 'photo'], ['thumbnail', 'thumb']] as const) {
    const path = `recipes/${recipe.id}-${name}.jpg`
    files[path] = new Uint8Array(await picture[field].arrayBuffer())
    refs[field] = { $file: path, type: picture[field].type || 'image/jpeg' }
  }
  return { ...row, picture: refs }
}

export async function exportBackup(includePhotos: boolean): Promise<File> {
  const { data, files } = await collectSnapshot(includePhotos)
  const now = new Date()
  const bytes = encodeBackup(data, files, { exportedAt: now.toISOString(), schemaVersion: SCHEMA_VERSION, appVersion: __APP_VERSION__, kitchen: await collectKitchen() })
  return new File([bytes as BlobPart], backupFileName(localDay(now)), { type: 'application/zip' })
}

const KITCHEN_NAMES = Object.keys(KITCHEN_STORES) as KitchenStoreName[]
const kitchenTable = (store: KitchenStoreName) => kitchen.table(store) as Table<BackupRow, string>

async function collectKitchen(): Promise<KitchenSnapshot> {
  const out: KitchenSnapshot = {}
  await kitchen.transaction('r', kitchen.tables, async () => {
    for (const store of KITCHEN_NAMES) out[store] = await kitchenTable(store).toArray()
  })
  return out
}

/** Pantry data from a backup: Replace swaps it, Merge keeps the newer row. Older backups without it leave it alone. */
async function restoreKitchen(data: KitchenSnapshot | undefined, mode: RestoreMode): Promise<void> {
  if (!data) return
  await kitchen.transaction('rw', kitchen.tables, async () => {
    for (const store of KITCHEN_NAMES) {
      const rows = data[store] ?? []
      const t = kitchenTable(store)
      if (mode === 'replace') {
        await t.clear()
        await t.bulkPut(rows)
      } else {
        const existing = await t.bulkGet(rows.map((r) => String(r.id)))
        const map = new Map<string, BackupRow>()
        existing.forEach((r) => {
          if (r) map.set(String(r.id), r)
        })
        await t.bulkPut(rowsToMerge(rows, map, 'id'))
      }
    }
  })
}

export async function markBackedUp(): Promise<void> {
  await setSetting('lastBackupAt', new Date().toISOString())
}

export async function readBackup(file: Blob): Promise<DecodeResult> {
  return decodeBackup(new Uint8Array(await file.arrayBuffer()), SCHEMA_VERSION)
}

export async function previewRestore(content: BackupContent, mode: RestoreMode): Promise<StorePlan[]> {
  const existing: Snapshot = {}
  await db.transaction('r', db.tables, async () => {
    for (const store of STORE_NAMES) existing[store] = await backupRows(store)
  })
  // rows with photos hold Blobs on the phone and file references in the backup: compare the rest
  const bare = (rows: BackupRow[] | undefined) => rows?.map(({ picture: _, ...r }) => r)
  if (existing.recipes) existing.recipes = bare(existing.recipes)
  if (existing.photos) existing.photos = existing.photos.map((p) => ({ ...p, image: null, thumbnail: null }))
  const incoming: Snapshot = { ...content.data, ...(content.data.recipes ? { recipes: bare(content.data.recipes) } : {}), photos: (content.data.photos ?? []).map((p) => ({ ...p, image: null, thumbnail: null })) }
  return planRestore(incoming, existing, mode)
}

type FileRef = { $file: string; type: string }

/** The image and the thumbnail of a row, read back from their files. */
function hydrate(refs: { image?: unknown; thumbnail?: unknown }, files: Record<string, Uint8Array>): Picture {
  const blob = (ref: unknown) => new Blob([files[(ref as FileRef).$file] as BlobPart], { type: (ref as FileRef).type })
  return { image: blob(refs.image), thumbnail: blob(refs.thumbnail) }
}

const hydratePhoto = (row: BackupRow, files: Record<string, Uint8Array>): Photo => ({ ...(row as unknown as Photo), ...hydrate(row, files) })
const hydrateRecipe = (row: BackupRow, files: Record<string, Uint8Array>): BackupRow => (row.picture ? { ...row, picture: hydrate(row.picture as Record<string, FileRef>, files) } : row)

/** Writes a validated backup in one transaction, so a failed restore changes nothing. */
export async function applyRestore(content: BackupContent, mode: RestoreMode): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const store of STORE_NAMES) {
      const key = keyOf(store)
      let rows = content.data[store] ?? []
      if (store === 'photos') rows = rows.map((r) => hydratePhoto(r, content.files) as unknown as BackupRow)
      if (store === 'recipes') rows = rows.map((r) => hydrateRecipe(r, content.files))
      const t = table(store)
      if (mode === 'replace') {
        if (store === 'exercises') await db.exercises.where('custom').equals(1).delete()
        else if (store === 'settings') {
          const keys = (await t.toArray()).map((r) => String(r.key)).filter((k) => !LOCAL_ONLY_SETTINGS.has(k))
          await t.bulkDelete(keys)
        } else await t.clear()
        await t.bulkPut(rows)
      } else {
        const existing = await t.bulkGet(rows.map((r) => String(r[key])))
        const map = new Map<string, BackupRow>()
        existing.forEach((r) => {
          if (r) map.set(String(r[key]), r)
        })
        await t.bulkPut(rowsToMerge(rows, map, key))
      }
    }
  })
  await restoreKitchen(content.kitchen, mode)
}

/** Diary, sets, cardio and metrics as CSV files that open in Numbers or Excel. */
export async function exportCsv(): Promise<File[]> {
  const day = localDay()
  const [entries, sets, sessions, exercises, cardio, metrics] = await Promise.all([
    db.diaryEntries.orderBy('date').toArray(),
    db.setLogs.toArray(),
    db.sessions.toArray(),
    db.exercises.toArray(),
    db.cardioSessions.orderBy('date').toArray(),
    db.metrics.orderBy('[type+date]').toArray(),
  ])
  const sessionName = new Map(sessions.map((s) => [s.id, s.name]))
  const exerciseName = new Map(exercises.map((e) => [e.id, e.name]))
  sets.sort((a, b) => a.date.localeCompare(b.date) || a.sessionId.localeCompare(b.sessionId) || a.setIndex - b.setIndex)
  const file = (name: string, csv: string) => new File([csv], `balance-${name}-${day}.csv`, { type: 'text/csv' })
  return [
    file(
      'diary',
      toCsv(
        ['date', 'meal', 'food', 'brand', 'grams', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'fibre_g', 'sugar_g', 'sat_fat_g', 'salt_g', 'source', 'dish'],
        // a dish gives one line per ingredient, as much as was eaten of it
        entries.flatMap((e) =>
          (e.parts ?? [e]).map((x) => {
            const eaten = (v?: number | null) => (v == null || !e.parts ? v : Math.round(v * (e.share ?? 1) * 100) / 100)
            const m = x.macros
            return [e.date, e.meal, x.name, x.brand, eaten(x.grams), ...[m.kcal, m.protein, m.carbs, m.fat, m.fibre, m.sugar, m.satFat, m.salt].map(eaten), e.source, e.parts ? e.name : '']
          }),
        ),
      ),
    ),
    file(
      'sets',
      toCsv(
        ['date', 'workout', 'exercise', 'set', 'kind', 'weight_kg', 'reps', 'rir'],
        sets.map((s) => [s.date, sessionName.get(s.sessionId), exerciseName.get(s.exerciseId) ?? s.exerciseId, s.setIndex + 1, s.kind, s.weightKg, s.reps, s.rir]),
      ),
    ),
    file(
      'cardio',
      toCsv(
        ['date', 'type', 'duration_min', 'distance_km', 'rpe', 'avg_hr', 'kcal', 'source', 'notes'],
        cardio.map((c) => [c.date, c.type, c.durationMin, c.distanceKm, c.rpe, c.avgHr, c.kcal, c.source, c.notes]),
      ),
    ),
    file('metrics', toCsv(['date', 'type', 'value', 'source'], metrics.map((m) => [m.date, m.type, m.value, m.source]))),
  ]
}
