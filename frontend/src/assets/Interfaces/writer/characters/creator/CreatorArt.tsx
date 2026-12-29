import { memo, useId, useMemo, type CSSProperties } from 'react'
import type { CharacterLibrary, CreatorLook } from '../../../../../api/types'
import { cropOf, renderLook, standingBox, type Box, type CreatorCrop } from './render'

// A character as the creator draws it: the whole figure, its portrait crop (the head and shoulders) or a closer crop (the head, a feature, a part of the body). Flat
// fills only; the colours are the character's own (the author's data), so the picture is the same in every theme. `label` names it for a screen reader (empty: it is
// beside its name, so it is hidden). `box` draws it in a box of the figure's units instead (figures side by side at one scale). `tile` puts a ground behind it (the
// card's tile; rounded for the portrait), and the picture is clipped to it. `stand` draws the whole figure standing on the floor of a picture that many centimetres
// tall (the bodies of a row at their true heights, the tallest filling its picture).
// `one` (R3): every shape in that one colour (a silhouette; `currentColor` takes the text's).
export const CreatorArt = memo(function CreatorArt({ library, look, crop = 'figure', label, className, style, box: fixed, tile, stand, one }: {
  library: CharacterLibrary; look: CreatorLook; crop?: CreatorCrop; label: string; className?: string; style?: CSSProperties; box?: Box; tile?: string; stand?: number; one?: string
}) {
  const uid = `c${useId().replace(/[^A-Za-z0-9]/g, '')}`
  const drawing = useMemo(() => renderLook(library, look), [library, look])
  const box: Box = fixed ?? (stand ? standingBox(drawing, stand) : cropOf(drawing, crop))
  const r = (n: number) => Math.round(n * 100) / 100
  const rx = tile && crop === 'portrait' ? box.w * 0.08 : 0
  return (
    <svg
      className={className} style={style} viewBox={`${r(box.x)} ${r(box.y)} ${r(box.w)} ${r(box.h)}`} preserveAspectRatio={stand && !fixed ? 'xMidYMax meet' : 'xMidYMid meet'}
      role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true}
    >
      {tile ? (
        <>
          <clipPath id={`${uid}clip`}><rect x={r(box.x)} y={r(box.y)} width={r(box.w)} height={r(box.h)} rx={r(rx)} /></clipPath>
          <g clipPath={`url(#${uid}clip)`}>
            <rect x={r(box.x)} y={r(box.y)} width={r(box.w)} height={r(box.h)} fill={tile} />
            {drawing.shapes.map((s, i) => <path key={i} d={s.d} fill={s.fill} />)}
          </g>
        </>
      ) : drawing.shapes.map((s, i) => <path key={i} d={s.d} fill={one ?? s.fill} />)}
    </svg>
  )
})
