import { useState } from 'react'
import type { MapLevel, MapShape } from '../../../../api/types'
import { AlignAcrossIcon, AlignDownIcon, CheckIcon, CloseIcon, FlipAcrossIcon, FlipDownIcon, GridSnapIcon, InfoIcon, LinkIcon, LockIcon, PathIcon, TurnIcon, UnlockIcon } from '../../../icons'
import { levelsBelow, levelName, nextLevelDown } from './mapLevels'
import type { CombineAction } from './mapCombine'
import { setSymmetry, wayOf } from './mapSymmetry'
import { flipShape, turnShape } from './mapTransform'

// The context bar of the map editor (ST4b, the old Designer's tools on maps): Snap to grid, and for the chosen shape Flip, Turn, Merge, Cut out and
// Symmetry; for its chosen point, Weld (to a point of another shape, picked on the map) or letting go of its weld.
// On a place's map (ST5) it also holds the lock of the place's outline, which is kept on the map above: locked, it is the edge of the map; unlocked, it is
// chosen and reshaped here like a shape (flipped, turned, made symmetric; not merged, cut nor welded), and every change is saved on the map above.
export function ShapeBar({ shape, node, snap, onSnap, welding, onWelding, onUnweld, combining, onCombine, onChange, outline = null, limited = false }: {
  shape: MapShape | null
  // The chosen point of the shape (null: none).
  node: number | null
  snap: boolean
  onSnap: (on: boolean) => void
  welding: boolean
  onWelding: (on: boolean) => void
  onUnweld: () => void
  combining: CombineAction | null
  onCombine: (action: CombineAction | null) => void
  // The shape changed by a button (one undo step).
  onChange: (next: MapShape) => void
  // The place's outline (ST5): whether it is locked, the map above's name, and locking it; none on a map that is no place's.
  outline?: { locked: boolean; above: string; onLock: (locked: boolean) => void; disabled?: string } | null
  // The chosen shape is the place's outline: only the tools that keep it one shape.
  limited?: boolean
}) {
  const shapes = shape && shape.type !== 'orbit' && shape.points.length >= 2 ? shape : null
  const way = wayOf(shapes?.mirror)
  const closed = shapes ? shapes.type !== 'line' : false
  const point = shapes && node !== null ? shapes.points[node] : undefined
  return (
    <div className="mapCtx" role="toolbar" aria-label="Shape tools">
      <button type="button" className="mapIconBtn" aria-pressed={snap} aria-label="Snap to grid" title={snap ? 'Snap to grid: on (Alt frees a point)' : 'Snap to grid: off'} onClick={() => onSnap(!snap)}><GridSnapIcon size={16} /></button>
      {outline && (
        <button
          type="button" className="mapIconBtn" aria-pressed={!outline.locked} disabled={Boolean(outline.disabled)}
          aria-label={outline.locked ? 'Unlock the outline' : 'Lock the outline'}
          title={outline.disabled ?? (outline.locked ? `The outline is locked: unlock it to reshape it here (it is kept on ${outline.above})` : `Reshaping the outline: each change is saved on ${outline.above}. Press to lock it again`)}
          onClick={() => outline.onLock(!outline.locked)}
        >{outline.locked ? <LockIcon size={16} /> : <UnlockIcon size={16} />}</button>
      )}
      {shapes && (
        <>
          <span className="mapCtxSep" aria-hidden="true" />
          <button type="button" className="mapIconBtn" aria-label="Flip across" title="Flip across (left for right)" onClick={() => onChange(flipShape(shapes, 'across'))}><FlipAcrossIcon size={16} /></button>
          <button type="button" className="mapIconBtn" aria-label="Flip down" title="Flip down (top for bottom)" onClick={() => onChange(flipShape(shapes, 'down'))}><FlipDownIcon size={16} /></button>
          <button type="button" className="mapIconBtn mapIconBtn--back" aria-label="Turn left 15 degrees" title="Turn left 15° (or drag the handle above the box; Shift: 15° steps)" onClick={() => onChange(turnShape(shapes, -15))}><TurnIcon size={16} /></button>
          <button type="button" className="mapIconBtn" aria-label="Turn right 15 degrees" title="Turn right 15°" onClick={() => onChange(turnShape(shapes, 15))}><TurnIcon size={16} /></button>
          {closed && !limited && (
            <>
              <button type="button" className="mapChip" aria-pressed={combining === 'merge'} title="Merge with another shape: pick it on the map" onClick={() => onCombine(combining === 'merge' ? null : 'merge')}>Merge…</button>
              <button type="button" className="mapChip" aria-pressed={combining === 'cut'} title="Cut another shape out of this one: pick it on the map" onClick={() => onCombine(combining === 'cut' ? null : 'cut')}>Cut out…</button>
            </>
          )}
          <span className="mapCtxSep" aria-hidden="true" />
          <button type="button" className="mapIconBtn" aria-pressed={way === 'across'} aria-label="Symmetry across" title={way === 'across' ? 'Symmetric left and right: press to stop' : 'Make it symmetric left and right (the side with more points is kept)'} onClick={() => onChange(setSymmetry(shapes, way === 'across' ? null : 'across'))}><AlignAcrossIcon size={16} /></button>
          <button type="button" className="mapIconBtn" aria-pressed={way === 'down'} aria-label="Symmetry down" title={way === 'down' ? 'Symmetric top and bottom: press to stop' : 'Make it symmetric top and bottom (the side with more points is kept)'} onClick={() => onChange(setSymmetry(shapes, way === 'down' ? null : 'down'))}><AlignDownIcon size={16} /></button>
          {shapes.mirror && way === null && <button type="button" className="mapChip" title="It is symmetric about a turned line" onClick={() => onChange(setSymmetry(shapes, null))}>Stop symmetry</button>}
          {!limited && <span className="mapCtxSep" aria-hidden="true" />}
          {limited ? <span className="mapHint">The outline of this place: kept on {outline?.above ?? 'the map above'}.</span> : point ? (
            <>
              <button type="button" className="mapIconBtn" aria-pressed={welding} aria-label="Weld this point to another" title={welding ? 'Click a point of another shape to weld to (Esc stops)' : 'Weld this point to a point of another shape: they move together'} onClick={() => onWelding(!welding)}><LinkIcon size={16} /></button>
              {point.weld && <button type="button" className="mapChip" title="Let this point go of its weld" onClick={onUnweld}>Unweld</button>}
            </>
          ) : <span className="mapHint">Choose a point to weld it.</span>}
        </>
      )}
      {welding && <span className="mapHint" role="status">Click a point of another shape to weld it here.</span>}
    </div>
  )
}

// What a right-click on a drawn shape offers (ST4b): making a place of it, with a name and a level below the map's.
export function MakePlaceMenu({ shape, mapLevel, at, busy, problem, onMake, onCancel }: {
  shape: MapShape
  mapLevel: MapLevel
  at: { left: number; top: number }
  busy: boolean
  problem: string
  onMake: (title: string, level: MapLevel) => void
  onCancel: () => void
}) {
  const below = levelsBelow(mapLevel)
  const [title, setTitle] = useState(shape.name ?? '')
  const [level, setLevel] = useState<MapLevel>(below.length ? nextLevelDown(mapLevel) : mapLevel)
  return (
    <form
      className="mapMenu" role="dialog" aria-label="Make a place of this shape" style={{ left: at.left, top: at.top }}
      onSubmit={e => { e.preventDefault(); onMake(title, level) }} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onCancel() } }}
    >
      <span className="mapMenuHead">Make a place of it</span>
      <label className="mapMenuField">Name<input className="mapInput" aria-label="Name of the new place" value={title} maxLength={80} placeholder="New place" autoFocus onChange={e => setTitle(e.target.value)} /></label>
      <label className="mapMenuField">Level
        <select className="mapSelect" aria-label="Level of the new place" value={level} onChange={e => setLevel(e.target.value as MapLevel)}>
          {(below.length ? below : [mapLevel]).map(l => <option key={l} value={l}>{levelName(l)}</option>)}
        </select>
      </label>
      {problem && <p className="mapNote mapNote--error" role="alert">{problem}</p>}
      <div className="mapRow">
        <button type="submit" className="mapIconBtn" aria-label="Make the place" title="Make the place" disabled={busy}><CheckIcon size={16} /></button>
        <button type="button" className="mapIconBtn" aria-label="Cancel" title="Cancel" onClick={onCancel}><CloseIcon size={16} /></button>
      </div>
    </form>
  )
}

// What a right-click on a line taken from the map above offers (ST5): refining it here (its piece inside this map becomes this map's own line, drawn
// instead of the one from above), or the map above's details.
export function RefineMenu({ name, above, at, onRefine, onAbove, onCancel }: {
  name: string
  above: string
  at: { left: number; top: number }
  onRefine: () => void
  onAbove: () => void
  onCancel: () => void
}) {
  return (
    <div className="mapMenu" role="dialog" aria-label="A line from the map above" style={{ left: at.left, top: at.top }} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onCancel() } }}>
      <span className="mapMenuHead">{name || 'A line'} from {above}</span>
      <div className="mapRow">
        <button type="button" className="mapIconBtn" autoFocus aria-label="Refine it here" title="Refine it here: its piece inside this map becomes this map's own line, to reshape (the map above keeps its own)" onClick={onRefine}><PathIcon size={16} /></button>
        <button type="button" className="mapIconBtn" aria-label={`Details of ${above}`} title={`Details of ${above}`} onClick={onAbove}><InfoIcon size={16} /></button>
        <button type="button" className="mapIconBtn" aria-label="Close" title="Close" onClick={onCancel}><CloseIcon size={16} /></button>
      </div>
    </div>
  )
}
