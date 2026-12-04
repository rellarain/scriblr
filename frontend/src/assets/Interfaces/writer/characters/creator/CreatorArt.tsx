import { useMemo, type CSSProperties } from 'react'
import type { CharacterLibrary, CreatorLook } from '../../../../../api/types'
import { renderLook, type Box } from './render'

// A character as the creator draws it: the whole figure, or its portrait crop (the head and shoulders). Flat fills only; the colours are the character's own (the author's
// data), so the picture is the same in every theme. `label` names it for a screen reader (empty: it is beside its name, so it is hidden). `box` draws it in a box of the
// figure's units instead (figures side by side at one scale).
export function CreatorArt({ library, look, crop = 'figure', label, className, style, box: fixed }: { library: CharacterLibrary; look: CreatorLook; crop?: 'figure' | 'portrait'; label: string; className?: string; style?: CSSProperties; box?: Box }) {
  const drawing = useMemo(() => renderLook(library, look), [library, look])
  const box: Box = fixed ?? (crop === 'portrait' ? drawing.portrait : drawing.box)
  return (
    <svg
      className={className} style={style} viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} preserveAspectRatio="xMidYMid meet"
      role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true}
    >
      {drawing.shapes.map((s, i) => <path key={i} d={s.d} fill={s.fill} />)}
    </svg>
  )
}
