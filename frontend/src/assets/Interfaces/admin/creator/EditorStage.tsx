import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { CharacterLibrary, CreatorArea, CreatorLook, CreatorPart } from '../../../../api/types'
import { outline, type OutlinePoint, type Pt } from '../../writer/characters/creator/geometry'
import { cropOf, layoutOf, renderLook, type Box, type Layout } from '../../writer/characters/creator/render'
import { tileCropOf } from '../../writer/characters/creator/tiles'
import { addShape, areaOf, insertPoint, movePoint, moveWhole, removePoint, removeShape, shapeFrom, sideOf, toggleCorner } from './drawModel'
import { baseIds } from './editorModel'

// The Designer's stage: the base body in grey (the admin's, not a character), the part being drawn in its colours on it, and over them what the sliders and the
// poses move: the widths (dashed, named down the torso) and the joints (rings). The points of the shape picked are handles (FG5: of that shape only, so a
// garment of many shapes is not a cloud of points): filled where a point is pinned elsewhere; a paired part's other side mirrors it, dimmed. With the other parts shown, the starter character wears the part, faded around it. Close up shows where the part is.
//
// The tools (C4b): Select picks a shape and drags it whole; Draw and Shadow put down the points of a new shape (Shift for a corner) and close it on its first point,
// with Enter or a double-click (Escape lets it go, Backspace takes the last point back); Points drags the points of the shape picked (a double-click makes a
// corner or a smooth point, + between two puts one in, Delete takes the point picked out). A drag shows as it goes and is one step of undo when it ends.
// Pin (C4c) chooses points of the shape picked, a click each (the panel pins them to another area or a face landmark).

const LIMBS = ['upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot'] as const
// The widths named down the torso (the others, close to these, are drawn without a name).
const STATION_NAMES: Record<string, string> = { shoulders: 'Shoulders', bust: 'Chest', waist: 'Waist', hips: 'Hips', crotch: 'Crotch' }

export interface StageView { widths: boolean; joints: boolean; others: boolean; closeUp: boolean }
export type StageTool = 'select' | 'draw' | 'points' | 'pin' | 'shadow'

// A drag of a whole shape or of one of its points (the shape kept by its index, so a drag that picks it goes on before the stage draws it picked).
type Drag = { kind: 'shape'; shape: number; from: Pt; moved: boolean } | { kind: 'point'; shape: number; index: number; moved: boolean }

export const EditorStage = memo(function EditorStage({ library, look, part, view, tool = 'select', drawOn, drawHug = false, selectedShape, onSelectShape, selectedPoint = null, onSelectPoint, chosen = [], onChoose, onChange }: {
  library: CharacterLibrary
  look: CreatorLook
  part: CreatorPart | null
  view: StageView
  tool?: StageTool
  // The area a new shape is drawn in (the part's own when none), and whether it runs along the body between its points (cloth).
  drawOn?: CreatorArea
  drawHug?: boolean
  selectedShape: number | null
  onSelectShape: (index: number | null) => void
  selectedPoint?: number | null
  onSelectPoint?: (index: number | null) => void
  // The points of the shape picked that the Pin tool has chosen.
  chosen?: number[]
  onChoose?: (indices: number[]) => void
  // A change to the part made on the stage (one step of undo).
  onChange?: (part: CreatorPart) => void
}) {
  const svg = useRef<SVGSVGElement | null>(null)
  // The part as a drag leaves it, shown until the drag ends.
  const [moving, setMoving] = useState<CreatorPart | null>(null)
  const drag = useRef<Drag | null>(null)
  // The points of the shape being drawn, on the figure.
  const [pending, setPending] = useState<Array<{ at: Pt; corner: boolean }>>([])
  useEffect(() => { setPending([]); setMoving(null); drag.current = null }, [part?.id, tool])

  const shown = moving ?? part
  const lib = useMemo(() => (moving ? { ...library, parts: library.parts.map(p => (p.id === moving.id ? moving : p)) } : library), [library, moving])
  const drawing = useMemo(() => renderLook(lib, look), [lib, look])
  const layout = useMemo(() => layoutOf(lib, look), [lib, look])
  const grey = useMemo(() => (view.others ? new Set<string>() : baseIds(library, look, part)), [library, look, part, view.others])
  const F = drawing.figure, sk = drawing.skeleton

  // The whole figure, with room on the left for the widths' names; or, close up, the part's own square. It does not follow a drag, so the stage holds still.
  const steady = useMemo(() => renderLook(library, look), [library, look])
  const box: Box = useMemo(() => {
    if (view.closeUp && part) {
      const b = cropOf(steady, tileCropOf(part))
      return { x: b.x - b.w * 0.15, y: b.y - b.h * 0.15, w: b.w * 1.3, h: b.h * 1.3 }
    }
    const b = steady.box
    const left = view.widths ? 40 : 6
    return { x: b.x - left, y: b.y - 6, w: b.w + left + 6, h: b.h + 12 }
  }, [steady, part, view.closeUp, view.widths])
  const unit = box.h / 600

  // A pointer's place on the figure (the picture keeps its proportions, centred in the stage).
  const at = (e: { clientX: number; clientY: number }): Pt => {
    const r = svg.current?.getBoundingClientRect()
    if (!r || r.width === 0 || r.height === 0) return [box.x, box.y]
    const s = Math.min(r.width / box.w, r.height / box.h)
    return [box.x + (e.clientX - r.left - (r.width - box.w * s) / 2) / s, box.y + (e.clientY - r.top - (r.height - box.h * s) / 2) / s]
  }

  const drawing_ = tool === 'draw' || tool === 'shadow'
  const close = () => {
    if (!part || pending.length < 3) return
    const drawn = shapeFrom(pending, drawOn ?? part.area, part, layout, tool === 'shadow' ? 'shadow' : 'base', pending[0].at[0] < 100 && part.paired ? -1 : 1)
    // (A point of a shape that hugs and does not hang is where a plain shape has it, so the clicks are its points as they are.)
    const shape = drawHug ? { ...drawn, hug: true } : drawn
    onChange?.(addShape(part, shape))
    onSelectShape(part.shapes.length)
    setPending([])
  }

  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    svg.current?.focus({ preventScroll: true })
    if (!part) return
    if (drawing_) {
      const p = at(e)
      const first = pending[0]?.at
      if (first && pending.length >= 3 && Math.hypot(p[0] - first[0], p[1] - first[1]) < unit * 7) { close(); return }
      setPending(list => [...list, { at: p, corner: e.shiftKey }])
      return
    }
    if (tool === 'points') onSelectPoint?.(null)
    else if (tool === 'pin') onChoose?.([])
    else onSelectShape(null)
  }
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current
    if (!d || !part) return
    if (d.kind === 'point') setMoving(movePoint(part, d.shape, d.index, at(e), layout))
    else { const p = at(e); setMoving(moveWhole(part, d.shape, p[0] - d.from[0], p[1] - d.from[1], layout)) }
    d.moved = true
  }
  const onUp = () => {
    const d = drag.current
    drag.current = null
    if (d?.moved && moving) onChange?.(moving)
    setMoving(null)
  }
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (!part) return
    if (drawing_ && pending.length) {
      if (e.key === 'Enter') { e.preventDefault(); close() }
      else if (e.key === 'Escape') { e.preventDefault(); setPending([]) }
      else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); setPending(list => list.slice(0, -1)) }
      return
    }
    if (e.key === 'Escape') { if (selectedPoint !== null) onSelectPoint?.(null); else onSelectShape(null); return }
    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedShape !== null) {
      e.preventDefault()
      if (tool === 'points' && selectedPoint !== null) { onChange?.(removePoint(part, selectedShape, selectedPoint)); onSelectPoint?.(null) }
      else if (tool === 'select') { onChange?.(removeShape(part, selectedShape)); onSelectShape(null) }
    }
  }

  // The points of the shape picked, on each side it is drawn on.
  const points = useMemo(() => {
    if (!shown || selectedShape === null) return []
    const out: Array<{ at: Pt; pinned: boolean; mirror: boolean; shape: number; index: number }> = []
    shown.shapes.forEach((shape, si) => {
      if (si !== selectedShape) return
      for (const k of (shown.paired ? [1, -1] : [1]) as Array<1 | -1>) {
        if (shape.side && shape.side !== (k === 1 ? 'R' : 'L')) continue
        shape.points.forEach((p, i) => {
          const pin = shape.pins?.[String(i)]
          out.push({ at: layout.place(p, pin, areaOf(shown, shape), k, shape), pinned: !!pin, mirror: k !== sideOf(shape), shape: si, index: i })
        })
      }
    })
    return out
  }, [layout, shown, selectedShape])

  const picked = useMemo(() => {
    const shape = shown && selectedShape !== null ? shown.shapes[selectedShape] : undefined
    if (!shown || !shape || shape.points.length < 3) return []
    return ((shown.paired ? [1, -1] : [1]) as Array<1 | -1>)
      .filter(k => !shape.side || shape.side === (k === 1 ? 'R' : 'L'))
      .map(k => layout.trace(shape, areaOf(shown, shape), k)?.d ?? '')
  }, [layout, shown, selectedShape])

  // Between each two points of the shape picked, where Points puts one in.
  const mids = useMemo(() => {
    if (tool !== 'points' || !shown || selectedShape === null) return []
    const own = points.filter(p => p.shape === selectedShape && !p.mirror)
    return own.map((p, i) => { const q = own[(i + 1) % own.length]; return { at: [(p.at[0] + q.at[0]) / 2, (p.at[1] + q.at[1]) / 2] as Pt, after: p.index } })
  }, [points, shown, selectedShape, tool])

  const namesAt = drawing.box.x - 2
  return (
    <svg
      ref={svg} className={`crEdStageSvg crEdStageSvg--${tool}`} viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} preserveAspectRatio="xMidYMid meet"
      role="img" aria-label={part ? `${part.name} on the base body` : 'The base body'} tabIndex={0}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey}
      onDoubleClick={() => { if (drawing_) close() }}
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
      {picked.map((d, i) => <path key={i} d={d} className="crEdPicked" strokeWidth={unit * 2.4} />)}
      {shown && !drawing_ && shown.shapes.map((shape, si) => (
        // A shape of the part can be picked on the stage (its panel and its points act on it), and with Select dragged whole.
        <path
          key={si} className="crEdHit" d={shapePath(layout, shown, si)}
          onPointerDown={e => {
            e.stopPropagation()
            svg.current?.focus({ preventScroll: true })
            onSelectShape(si)
            if (tool === 'select') { drag.current = { kind: 'shape', shape: si, from: at(e), moved: false }; svg.current?.setPointerCapture?.(e.pointerId) }
          }}
        >
          <title>{shape.name ?? (shape.tone === 'shadow' ? 'Shadow' : 'Shape')}</title>
        </path>
      ))}
      <g className="crEdPoints" aria-hidden="true">
        {points.map((p, i) => (
          <circle
            key={i} cx={p.at[0]} cy={p.at[1]} r={unit * (p.mirror ? 2.6 : 3.2)} strokeWidth={unit * 1.2}
            className={`${p.pinned ? 'crEdPoint crEdPoint--pinned' : 'crEdPoint'}${p.mirror ? ' crEdPoint--mirror' : ''}${p.shape === selectedShape ? ' crEdPoint--picked' : ''}${p.shape === selectedShape && p.index === selectedPoint && !p.mirror && tool === 'points' ? ' crEdPoint--on' : ''}${p.shape === selectedShape && chosen.includes(p.index) && !p.mirror && tool === 'pin' ? ' crEdPoint--chosen' : ''}`}
          />
        ))}
      </g>
      {(tool === 'points' || tool === 'pin') && shown && selectedShape !== null && (
        <g className="crEdHandles">
          {mids.map((m, i) => (
            <g
              key={`m${i}`} className="crEdMid" role="button" aria-label={`Put a point in after point ${m.after + 1}`}
              onPointerDown={e => { e.stopPropagation(); onChange?.(insertPoint(shown, selectedShape, m.after)); onSelectPoint?.(m.after + 1) }}
            >
              <circle cx={m.at[0]} cy={m.at[1]} r={unit * 2.6} strokeWidth={unit * 1} />
              <path d={`M${m.at[0] - unit * 1.4} ${m.at[1]}h${unit * 2.8}M${m.at[0]} ${m.at[1] - unit * 1.4}v${unit * 2.8}`} strokeWidth={unit * 0.8} />
            </g>
          ))}
          {tool === 'pin' && points.filter(p => p.shape === selectedShape && !p.mirror).map(p => (
            <circle
              key={`c${p.index}`} className="crEdGrab crEdGrab--choose" role="button" aria-label={`Point ${p.index + 1}`} aria-pressed={chosen.includes(p.index)}
              cx={p.at[0]} cy={p.at[1]} r={unit * 6}
              onPointerDown={e => {
                e.stopPropagation()
                onChoose?.(chosen.includes(p.index) ? chosen.filter(i => i !== p.index) : [...chosen, p.index].sort((a, b) => a - b))
              }}
            />
          ))}
          {tool === 'points' && points.filter(p => p.shape === selectedShape && !p.mirror).map(p => (
            <circle
              key={`h${p.index}`} className="crEdGrab" role="button" aria-label={`Point ${p.index + 1}`} cx={p.at[0]} cy={p.at[1]} r={unit * 6}
              onPointerDown={e => {
                e.stopPropagation()
                svg.current?.focus({ preventScroll: true })
                onSelectPoint?.(p.index)
                drag.current = { kind: 'point', shape: selectedShape, index: p.index, moved: false }
                svg.current?.setPointerCapture?.(e.pointerId)
              }}
              onDoubleClick={e => { e.stopPropagation(); onChange?.(toggleCorner(shown, selectedShape, p.index)) }}
            />
          ))}
        </g>
      )}
      {pending.length > 0 && (
        <g className="crEdPending" aria-hidden="true">
          {pending.length >= 3 && <path d={outline(pending.map(p => (p.corner ? [p.at[0], p.at[1], 1] : p.at)))} className="crEdPendingFill" />}
          <polyline points={pending.map(p => `${p.at[0]},${p.at[1]}`).join(' ')} strokeWidth={unit * 1.4} />
          {pending.map((p, i) => <circle key={i} cx={p.at[0]} cy={p.at[1]} r={unit * (i === 0 ? 4.4 : 3)} strokeWidth={unit * 1.2} className={p.corner ? 'crEdPendingCorner' : undefined} />)}
        </g>
      )}
    </svg>
  )
})

// A shape's outline on the side it is edited on (where it is picked).
function shapePath(layout: Layout, part: CreatorPart, index: number): string {
  const shape = part.shapes[index]
  if (!shape || shape.points.length < 3) return ''
  // (As it is drawn: a shape that hugs runs along the body between its points.)
  return layout.trace(shape, areaOf(part, shape), sideOf(shape))?.d ?? ''
}
