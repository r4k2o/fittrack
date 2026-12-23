// One progress photo in a grid, or the button that takes it.

import { useNavigate } from 'react-router-dom'
import type { Photo } from '../../../db'
import { useObjectUrl } from '../../../hooks'
import { formatDayShort, localDay } from '../../../lib/dates'
import { POSE_LABEL, type Pose } from '../../../store/photos'
import { IconPlus, IconStar } from '../../../ui/icons'

const at = (path: string, params: Record<string, string>) => {
  const q = new URLSearchParams(params).toString()
  return q ? `${path}?${q}` : path
}

/** `back` is where the camera and the photo's page return to; without it the photo page. */
export function PhotoCell({ photo, pose, back }: { photo?: Photo; pose: Pose; back?: string }) {
  const navigate = useNavigate()
  const url = useObjectUrl(photo?.thumbnail)
  const to = back ? { back } : ({} as Record<string, string>)
  if (!photo)
    return (
      <button
        type="button"
        aria-label={`Foto ${POSE_LABEL[pose]} machen`}
        onClick={() => navigate(at('/progress/photos/new', { pose, ...to }))}
        className="press flex aspect-[3/4] w-full items-center justify-center rounded-2xl border-2 border-dashed border-line text-ink-3"
      >
        <IconPlus size={22} />
      </button>
    )
  return (
    <button
      type="button"
      onClick={() => navigate(at(`/progress/photos/${photo.id}`, to))}
      className="press relative block aspect-[3/4] w-full overflow-hidden rounded-2xl bg-fill"
      aria-label={`${POSE_LABEL[pose]}, ${formatDayShort(localDay(new Date(photo.takenAt)))}`}
    >
      {url && <img src={url} alt="" className="size-full object-cover" />}
      {photo.starred && (
        <span className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-black/45 text-amber-300">
          <IconStar size={14} fill="currentColor" />
        </span>
      )}
    </button>
  )
}

/** The photo a week shows for a pose: the starred one, else the newest. */
export const photoOf = (photos: readonly Photo[], week: string, pose: Pose): Photo | undefined =>
  photos.filter((p) => p.isoWeek === week && p.pose === pose).sort((a, b) => Number(b.starred) - Number(a.starred) || b.takenAt.localeCompare(a.takenAt))[0]
