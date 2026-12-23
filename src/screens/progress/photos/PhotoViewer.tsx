import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { db } from '../../../db'
import { useObjectUrl } from '../../../hooks'
import { formatDayLong, localDay } from '../../../lib/dates'
import { fmt1 } from '../../../lib/format'
import { deletePhoto, POSE_LABEL, restorePhotos, setStarred } from '../../../store/photos'
import { IconStar, IconTrash } from '../../../ui/icons'
import { Button, EmptyState, IconButton, Screen } from '../../../ui/kit'
import { useToast } from '../../../ui/toast'

export default function PhotoViewer() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const back = useSearchParams()[0].get('back') ?? '/progress/photos'
  const toast = useToast()
  const photo = useLiveQuery(async () => (await db.photos.get(id)) ?? null, [id])
  const url = useObjectUrl(photo?.image)
  if (photo === undefined) return null
  if (photo === null)
    return (
      <Screen back={back} title="Foto">
        <EmptyState title="Foto nicht gefunden">Vielleicht wurde es gelöscht oder durch ein neues ersetzt.</EmptyState>
      </Screen>
    )
  const day = localDay(new Date(photo.takenAt))
  const remove = async () => {
    const row = await deletePhoto(photo.id)
    navigate(back, { replace: true })
    if (row) toast({ message: 'Foto gelöscht', action: { label: 'Rückgängig', onClick: () => restorePhotos([row]) } })
  }
  return (
    <Screen
      back={back}
      title={`${POSE_LABEL[photo.pose]} · ${formatDayLong(day)}`}
      actions={
        <>
          <IconButton label={photo.starred ? 'Markierung entfernen' : 'Markieren: beim neuen Foto dieser Woche behalten'} className={photo.starred ? 'text-amber-500' : 'text-ink-2'} onClick={() => void setStarred(photo.id, !photo.starred)}>
            <IconStar size={20} fill={photo.starred ? 'currentColor' : 'none'} />
          </IconButton>
          <IconButton label="Foto löschen" className="text-danger" onClick={() => void remove()}>
            <IconTrash size={20} />
          </IconButton>
        </>
      }
    >
      <div className="overflow-hidden rounded-2xl bg-fill">{url && <img src={url} alt={`Foto ${POSE_LABEL[photo.pose]} vom ${formatDayLong(day)}`} className="w-full" />}</div>
      <p className="mt-3 px-1 text-subhead text-ink-2">
        {photo.isoWeek.replace(/^(\d+)-W(\d+)$/, 'KW $2, $1')}
        {photo.weightKg != null ? ` · ${fmt1(photo.weightKg)} kg an dem Tag` : ''}
        {photo.starred ? ' · markiert, bleibt beim neuen Foto dieser Woche' : ''}
      </p>
      <Button block size="lg" variant="secondary" className="mt-4" onClick={() => navigate(`/progress/photos/compare?pose=${photo.pose}&b=${photo.id}`)}>
        Mit anderer Woche vergleichen
      </Button>
    </Screen>
  )
}
