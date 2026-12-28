// A dish in a list: its picture, its name and what one wants to know before choosing it.

import type { ReactNode } from 'react'
import type { Recipe } from '../../../db'
import { DishThumb } from '../RecipePicture'

export function DishRow({ recipe, label, children, onClick, aside }: { recipe: Recipe; label?: ReactNode; children: ReactNode; onClick?: () => void; aside?: ReactNode }) {
  const inner = (
    <>
      <DishThumb picture={recipe.picture} recipeId={recipe.id} />
      <span className="min-w-0 flex-1">
        {label && <span className="block truncate text-footnote font-semibold text-brand-ink">{label}</span>}
        <span className="line-clamp-2 text-base leading-snug">{recipe.name}</span>
        <span className="block truncate text-subhead text-ink-2">{children}</span>
      </span>
    </>
  )
  return (
    <div className="flex items-center">
      {onClick ? (
        <button type="button" onClick={onClick} className="press-row flex min-h-[68px] min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 pr-2 text-left">
          {inner}
        </button>
      ) : (
        <div className="flex min-h-[68px] min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 pr-2">{inner}</div>
      )}
      {aside && <div className="flex shrink-0 items-center pr-2">{aside}</div>}
    </div>
  )
}
