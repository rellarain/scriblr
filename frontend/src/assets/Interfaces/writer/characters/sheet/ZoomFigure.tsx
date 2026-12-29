import { useMemo } from 'react'
import type { CharacterLibrary, CreatorLook } from '../../../../../api/types'
import { renderLook, type Drawing } from '../creator/render'
import { viewOf, zoomBoxes, type AreaBox } from './zoomBoxes'

// The zoomed figure (R3; the board's section 2): the form drawn large, with subtle labelled boxes behind it that are pressed to open an area. With no general area
// chosen the boxes are the general areas; with one chosen, the specific areas inside it (and the figure shows the head for the face and the hair). Each box is a
// button (its label says the area); its outline is drawn again, thin, over the figure, since a box that lies wholly on the figure would not show behind it.

const GUTTER = 108

export function ZoomFigure({ library, look, name, set, area, onSet, onArea, height = 640, maxWidth, drawing: given }: {
  library: CharacterLibrary; look: CreatorLook; name: string
  // The general area chosen (none: the general areas are shown) and the specific one in it.
  set: string | null; area: string | null
  onSet: (set: string) => void; onArea: (area: string) => void
  // How tall it is drawn, and the most room it has across (it is drawn smaller to fit that, so the labels at both sides are in view).
  height?: number; maxWidth?: number
  // The look as it is drawn, when the caller has drawn it already.
  drawing?: Drawing
}) {
  const drawing = useMemo(() => given ?? renderLook(library, look), [given, library, look])
  const all = useMemo(() => zoomBoxes(library, drawing), [library, drawing])
  const inside = set ? all.specific[set] ?? [] : []
  const boxes: AreaBox[] = set && inside.length > 0 ? inside : all.general
  const specific = !!set && inside.length > 0
  // (The hair is shown on the whole head: a cropped cut alone would be a picture of a forehead.)
  const head = all.specific.face?.find(b => b.id === 'face-shape')
  const view = viewOf(drawing, specific ? set : null, specific && set === 'hair' && head ? [...boxes, head] : boxes)
  const u = Math.min(height / view.h, maxWidth && maxWidth > 2 * GUTTER + 80 ? (maxWidth - 2 * GUTTER) / view.w : Infinity), m = GUTTER / u, x0 = view.x - m, W = view.w + 2 * m
  const on = (b: AreaBox) => (specific ? area === b.id : set === b.id)
  const press = (b: AreaBox) => (specific ? onArea(b.id) : onSet(b.id))
  const r = (n: number) => Math.round(n * 100) / 100
  return (
    <svg className="shZoom" viewBox={`${r(x0)} ${r(view.y)} ${r(W)} ${r(view.h)}`} style={{ height: view.h * u, width: W * u }} role="group" aria-label={`${name}: the areas on the figure`}>
      {boxes.map(b => <rect key={b.id} x={r(b.box.x)} y={r(b.box.y)} width={r(b.box.w)} height={r(b.box.h)} rx={3 / u} className={on(b) ? 'shBox shBox--on' : 'shBox'} strokeWidth={(on(b) ? 1.6 : 1) / u} strokeDasharray={on(b) ? undefined : `${3 / u} ${3 / u}`} />)}
      <g aria-hidden="true">{drawing.shapes.map((s, i) => <path key={i} d={s.d} fill={s.fill} />)}</g>
      {boxes.map(b => <rect key={b.id} x={r(b.box.x)} y={r(b.box.y)} width={r(b.box.w)} height={r(b.box.h)} rx={3 / u} className={on(b) ? 'shBoxOver shBoxOver--on' : 'shBoxOver'} strokeWidth={(on(b) ? 1.4 : 0.8) / u} strokeDasharray={on(b) ? undefined : `${3 / u} ${3 / u}`} />)}
      {boxes.map(b => {
        const y = b.box.y + b.at * b.box.h, edge = b.side === 'L' ? b.box.x : b.box.x + b.box.w
        const tw = (b.name.length * 6.6 + 14) / u, th = 20 / u, tx = b.side === 'L' ? x0 + 4 / u : x0 + W - 4 / u - tw
        return (
          <g
            key={b.id} role="button" tabIndex={0} aria-pressed={on(b)} aria-label={`${b.name}, on the figure`} className={on(b) ? 'shTag shTag--on' : 'shTag'}
            onClick={() => press(b)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(b) } }}
          >
            <rect x={r(b.box.x)} y={r(b.box.y)} width={r(b.box.w)} height={r(b.box.h)} className="shHit" />
            <path d={`M${r(b.side === 'L' ? tx + tw : tx)} ${r(y)}L${r(edge)} ${r(y)}`} className="shLead" strokeWidth={0.9 / u} />
            <rect x={r(tx)} y={r(y - th / 2)} width={r(tw)} height={r(th)} rx={3 / u} className="shTagBox" strokeWidth={0.8 / u} />
            <text x={r(tx + tw / 2)} y={r(y + 4 / u)} fontSize={12 / u} textAnchor="middle" className="shTagText">{b.name}</text>
          </g>
        )
      })}
    </svg>
  )
}
