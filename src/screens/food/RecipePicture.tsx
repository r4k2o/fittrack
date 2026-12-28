// The photo of a dish: picked or taken in the recipe editor, shown in lists and above the portion.

import { useRef, useState } from 'react'
import type { Picture } from '../../db'
import { dishPicture } from '../../adapters/camera'
import { useObjectUrl } from '../../hooks'
import { IconCamera, IconPot, IconTrash } from '../../ui/icons'
import { cx, IconTile, Spinner } from '../../ui/kit'
import { picOf } from '../../lib/dishes'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'

/** The dish across the full width. */
export function DishPhoto({ picture, name, className }: { picture: Picture; name: string; className?: string }) {
  const url = useObjectUrl(picture.image)
  return <div className={cx('overflow-hidden rounded-card bg-fill', className)}>{url && <img src={url} alt={name} className="animate-fade size-full object-cover" />}</div>
}

/** The dish in a list; without a photo its little picture or a pot, so the names stay in line. */
export function DishThumb({ picture, recipeId }: { picture?: Picture | null; recipeId?: string | null }) {
  const url = useObjectUrl(picture?.thumbnail)
  const pic = recipeId ? picOf(recipeId) : null
  if (!picture)
    return (
      <IconTile tone="food" size={48}>
        {pic ? <span aria-hidden className="text-[26px] leading-none">{pic}</span> : <IconPot size={24} />}
      </IconTile>
    )
  return <span className="block size-12 shrink-0 overflow-hidden rounded-[15px] bg-fill">{url && <img src={url} alt="" className="size-full object-cover" />}</span>
}

/** `pic` stands in while there is no photo, with a small button to take one. */
export function DishPhotoField({ picture, name, pic, onChange }: { picture: Picture | null | undefined; name: string; pic?: string | null; onChange: (p: Picture | null) => void }) {
  const toast = useToast()
  const file = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const pick = async (f: File | undefined) => {
    if (!f) return
    setBusy(true)
    try {
      onChange(await dishPicture(f))
      haptic()
    } catch {
      toast({ message: 'Das Bild ließ sich nicht öffnen. Probier ein anderes.' })
    } finally {
      setBusy(false)
    }
  }
  const round = 'press flex h-11 items-center justify-center gap-2 rounded-full bg-black/50 text-subhead font-semibold text-white backdrop-blur-xl'
  return (
    <div className="relative">
      {picture ? (
        <>
          <DishPhoto picture={picture} name={name || 'Foto vom Gericht'} className="aspect-[16/10]" />
          <div className="absolute bottom-3 right-3 flex gap-2">
            <button type="button" className={cx(round, 'px-4')} onClick={() => file.current?.click()}>
              {busy ? <Spinner className="size-4" /> : <IconCamera size={18} />} Ändern
            </button>
            <button type="button" aria-label="Foto entfernen" className={cx(round, 'w-11')} onClick={() => onChange(null)}>
              <IconTrash size={18} />
            </button>
          </div>
        </>
      ) : pic ? (
        <div className="flex h-36 items-center justify-center rounded-card" style={{ background: 'color-mix(in srgb, var(--food) var(--tint), transparent)' }}>
          <span aria-hidden className="text-[72px] leading-none">{pic}</span>
          <button type="button" aria-label="Foto vom Essen hinzufügen" disabled={busy} className={cx(round, 'absolute bottom-3 right-3 w-11')} onClick={() => file.current?.click()}>
            {busy ? <Spinner className="size-4" /> : <IconCamera size={18} />}
          </button>
        </div>
      ) : (
        <button type="button" disabled={busy} onClick={() => file.current?.click()} className="press flex h-28 w-full flex-col items-center justify-center gap-1.5 rounded-card bg-fill text-subhead font-semibold text-ink-2">
          {busy ? <Spinner /> : <IconCamera size={26} />}
          Foto vom Essen hinzufügen
        </button>
      )}
      {/* no `capture`: the phone then offers the camera and the library */}
      <input
        ref={file}
        type="file"
        accept="image/*"
        aria-label="Foto vom Essen"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          void pick(f)
        }}
      />
    </div>
  )
}
