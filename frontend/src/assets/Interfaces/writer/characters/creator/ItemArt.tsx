import { useMemo, type CSSProperties } from 'react'
import type { CreatorItemPicture } from '../../../../../api/types'
import { ITEM_BOX, renderItem } from './renderItem'

// An item's picture, in its colour (the author's data, so the same in every zone). `label` names it for a screen reader (empty: it is beside its name, so it is hidden).
export function ItemArt({ picture, colour, label, size, className, style }: { picture: CreatorItemPicture; colour?: string | null; label: string; size?: number; className?: string; style?: CSSProperties }) {
  const drawing = useMemo(() => renderItem(picture, colour), [picture, colour])
  return (
    <svg
      className={className} style={style} width={size} height={size} viewBox={`0 0 ${ITEM_BOX} ${ITEM_BOX}`}
      role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true}
    >
      {drawing.shapes.map((s, i) => <path key={i} d={s.d} fill={s.fill} />)}
    </svg>
  )
}
