import { memo, useMemo } from 'react'
import type { CharacterLibrary, CreatorLook, CreatorPart } from '../../../../api/types'
import { outline, type Pt } from '../../writer/characters/creator/geometry'
import { cropOf, layoutOf, renderLook, type Box } from '../../writer/characters/creator/render'
import { tileCropOf } from '../../writer/characters/creator/tiles'
import { baseIds } from './editorModel'

// The Designer's stage: the base body in grey (the admin's, not a character), the part being drawn in its colours on it, and over them what the sliders and the
// poses move: the widths (dashed, named down the torso) and the joints (rings). The part's points are handles: filled where a point is pinned elsewhere; a paired
// part's other side mirrors it, dimmed. With the other parts shown, the starter character wears the part, faded around it. Close up shows where the part is.

const LIMBS = ['upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot'] as const
// The widths named down the torso (the others, close to these, are drawn without a name).
const STATION_NAMES: Record<string, string> = { shoulders: 'Shoulders', bust: 'Chest', waist: 'Waist', hips: 'Hips', crotch: 'Crotch' }

export interface StageView { widths: boolean; joints: boolean; others: boolean; closeUp: boolean }

export const EditorStage = memo(function EditorStage({ library, look, part, view, selectedShape, onSelectShape }: {
  library: CharacterLibrary
  look: CreatorLook
  part: CreatorPart | null
  view: StageView
  selectedShape: number | null
  onSelectShape: (index: number | null) => void
}) {
  const drawing = useMemo(() => renderLook(library, look), [library, look])
  const layout = useMemo(() => layoutOf(library, look), [library, look])
  const grey = useMemo(() => (view.others ? new Set<string>() : baseIds(library, look, part)), [library, look, part, view.others])
  const F = drawing.figure, sk = drawing.skeleton

  // The whole figure, with room on the left for the widths' names; or, close up, the part's own square.
  const box: Box = useMemo(() => {
    if (view.closeUp && part) {
      const b = cropOf(drawing, tileCropOf(part))
      return { x: b.x - b.w * 0.15, y: b.y - b.h * 0.15, w: b.w * 1.3, h: b.h * 1.3 }
    }
    const b = drawing.box
    const left = view.widths ? 40 : 6
    return { x: b.x - left, y: b.y - 6, w: b.w + left + 6, h: b.h + 12 }
  }, [drawing, part, view.closeUp, view.widths])
  const unit = box.h / 600

  // The points of the part, on each side it is drawn on.
  const points = useMemo(() => {
    if (!part) return []
    const out: Array<{ at: Pt; pinned: boolean; mirror: boolean; shape: number }> = []
    part.shapes.forEach((shape, si) => {
      for (const k of (part.paired ? [1, -1] : [1]) as Array<1 | -1>) {
        if (shape.side && shape.side !== (k === 1 ? 'R' : 'L')) continue
        shape.points.forEach((p, i) => {
          const pin = shape.pins?.[String(i)]
          out.push({ at: layout.place(p, pin, shape.area ?? part.area, k), pinned: !!pin, mirror: k === -1, shape: si })
        })
      }
    })
    return out
  }, [layout, part])

  const selected = useMemo(() => {
    const shape = part && selectedShape !== null ? part.shapes[selectedShape] : undefined
    if (!part || !shape || shape.points.length < 3) return []
    return ((part.paired ? [1, -1] : [1]) as Array<1 | -1>)
      .filter(k => !shape.side || shape.side === (k === 1 ? 'R' : 'L'))
      .map(k => outline(shape.points.map((p, i) => { const at = layout.place(p, shape.pins?.[String(i)], shape.area ?? part.area, k); return p[2] ? [at[0], at[1], 1] as [number, number, 1] : at })))
  }, [layout, part, selectedShape])

  // The names stand left of the figure, arms and all.
  const namesAt = drawing.box.x - 2
  return (
    <svg
      className="crEdStageSvg" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} preserveAspectRatio="xMidYMid meet"
      role="img" aria-label={part ? `${part.name} on the base body` : 'The base body'}
      onClick={() => onSelectShape(null)}
    >
      {drawing.shapes.map((s, i) => {
        const base = grey.has(s.part)
        const faded = view.others && part !== null && s.part !== part.id
        return (
          <path
            key={i} d={s.d}
            className={base ? (s.tone === 'shadow' ? 'crEdBodyShadow' : 'crEdBody') : undefined}
            fill={base ? undefined : s.fill} opacity={faded ? 0.35 : undefined}
          />
        )
      })}
      {view.widths && !view.closeUp && (
        <g className="crEdWidths" aria-hidden="true">
          <line x1={100 - F.neck.half - 5} y1={F.neck.base - 4} x2={100 + F.neck.half + 5} y2={F.neck.base - 4} strokeWidth={unit * 1.4} />
          {F.torso.map(t => (
            <g key={t.id}>
              <line x1={100 - t.half - 7} y1={t.y} x2={100 + t.half + 7} y2={t.y} strokeWidth={unit * 1.4} />
              {STATION_NAMES[t.id] && <text x={namesAt} y={t.y + unit * 4} fontSize={unit * 12} textAnchor="end">{STATION_NAMES[t.id]}</text>}
            </g>
          ))}
          {([1, -1] as const).flatMap(k => LIMBS.flatMap(limb => F.limbs[limb].widths.map((w, i) => {
            const fr = layout.frame(limb, k)
            const a = fr(-1.25, w.v), b = fr(1.25, w.v)
            return <line key={`${k}${limb}${i}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} strokeWidth={unit * 1.2} />
          })))}
        </g>
      )}
      {view.joints && (
        <g className="crEdJoints" aria-hidden="true">
          {(['R', 'L'] as const).flatMap(side => (['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'] as const).map(j => (
            <circle key={side + j} cx={sk[side][j][0]} cy={sk[side][j][1]} r={unit * 5} strokeWidth={unit * 1.8} />
          )))}
        </g>
      )}
      {selected.map((d, i) => <path key={i} d={d} className="crEdPicked" strokeWidth={unit * 2.4} />)}
      {part && part.shapes.map((shape, si) => (
        // A shape of the part can be picked on the stage (its shadow chips and its points act on it).
        <path
          key={si} className="crEdHit" d={shapePath(layout, part, si)}
          onClick={e => { e.stopPropagation(); onSelectShape(si) }}
        >
          <title>{shape.name ?? (shape.tone === 'shadow' ? 'Shadow' : 'Shape')}</title>
        </path>
      ))}
      <g className="crEdPoints" aria-hidden="true">
        {points.map((p, i) => (
          <circle
            key={i} cx={p.at[0]} cy={p.at[1]} r={unit * (p.mirror ? 2.6 : 3.2)} strokeWidth={unit * 1.2}
            className={`${p.pinned ? 'crEdPoint crEdPoint--pinned' : 'crEdPoint'}${p.mirror ? ' crEdPoint--mirror' : ''}${p.shape === selectedShape ? ' crEdPoint--picked' : ''}`}
          />
        ))}
      </g>
    </svg>
  )
})

// A shape's outline on the right side (where it is picked).
function shapePath(layout: ReturnType<typeof layoutOf>, part: CreatorPart, index: number): string {
  const shape = part.shapes[index]
  if (!shape || shape.points.length < 3) return ''
  const k = shape.side === 'L' ? -1 : 1
  return outline(shape.points.map((p, i) => { const at = layout.place(p, shape.pins?.[String(i)], shape.area ?? part.area, k); return p[2] ? [at[0], at[1], 1] as [number, number, 1] : at }))
}
