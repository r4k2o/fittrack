// Progress photos: a grid with weeks as rows and poses as columns, filed automatically by
// ISO week, pose and that day's weight, with a few short tips below it.

import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { useToday } from '../../../hooks'
import { isoWeek } from '../../../lib/dates'
import { fmt1 } from '../../../lib/format'
import { listPhotos, POSE_LABEL, POSES, type Pose } from '../../../store/photos'
import { IconCamera, IconLock } from '../../../ui/icons'
import { Button } from '../../../ui/kit'
import { PhotoCell, photoOf } from './PhotoCell'

const TIPS = ['Morgens vor dem Frühstück', 'Gleicher Ort, gleiches Licht', 'iPhone auf Brusthöhe, 2,5 m entfernt', 'Locker stehen, gleiche Kleidung']

export default function PhotosTab() {
  const navigate = useNavigate()
  const today = useToday()
  const photos = useLiveQuery(() => listPhotos(), [])
  const thisWeek = isoWeek(today)
  const weeks = [...new Set([thisWeek, ...(photos ?? []).map((p) => p.isoWeek)])].sort().reverse()
  const cell = (week: string, pose: Pose) => photoOf(photos ?? [], week, pose)

  return (
    <>
      <div className="flex gap-2">
        <Button size="lg" className="flex-1" onClick={() => navigate('/progress/photos/new?pose=front')}>
          <IconCamera size={20} /> Fotos machen
        </Button>
        <Button size="lg" variant="secondary" disabled={(photos?.length ?? 0) < 2} onClick={() => navigate('/progress/photos/compare')}>
          Vergleichen
        </Button>
      </div>

      <div className="card mt-3 p-3">
        <div className="grid grid-cols-[4.5rem_1fr_1fr_1fr] gap-2 px-1 pb-2 text-center text-footnote font-semibold text-ink-2">
          <span className="text-left">Woche</span>
          {POSES.map((p) => (
            <span key={p}>{POSE_LABEL[p]}</span>
          ))}
        </div>
        <div className="space-y-2">
          {weeks.map((w) => {
            const any = POSES.map((p) => cell(w, p)).find(Boolean)
            return (
              <div key={w} className="grid grid-cols-[4.5rem_1fr_1fr_1fr] items-center gap-2">
                <div className="text-footnote leading-tight">
                  <p className="font-semibold">{w === thisWeek ? 'Diese Woche' : w.replace(/^\d{4}-W/, 'KW ')}</p>
                  {any?.weightKg != null && <p className="tabular-nums text-ink-2">{fmt1(any.weightKg)} kg</p>}
                </div>
                {POSES.map((p) => {
                  const ph = cell(w, p)
                  return ph || w === thisWeek ? (
                    <PhotoCell key={p} photo={ph} pose={p} />
                  ) : (
                    <span key={p} className="aspect-[3/4] rounded-2xl bg-fill" />
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
      <div className="mt-4 px-1 text-subhead text-ink-2">
        <p className="font-semibold text-ink">Tipps</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 marker:text-ink-3">
          {TIPS.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>

      <p className="mt-6 flex items-start gap-1.5 px-1 text-footnote leading-snug text-ink-2">
        <IconLock size={13} className="mt-0.5 shrink-0" />
        Fotos bleiben auf diesem iPhone. Ins Backup kommen sie nur mit „Fotos einschließen“.
      </p>
    </>
  )
}
