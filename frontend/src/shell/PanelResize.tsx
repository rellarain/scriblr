import { useRef, type PointerEvent } from 'react'
import type { Handedness } from '../interfaceShellTypes'

// A panel's inner edge (HUI's or AUI's), between it and the page: dragged, it resizes the panel through its sizes in 300px columns (App.tsx
// snaps the width: small, medium, max; lib/panelSize.ts); the arrow keys step a column at a time; a double-click puts it back to small. A rail
// can sit on either side, so the drag direction follows the rail's side.
export function PanelResize({ name, side, width, label, onWidthChange, onStep, onReset }: {
  // The panel's name: Helper or Admin.
  name: string
  side: Handedness
  width: number
  // What the size is now, for screen readers (aria-valuetext).
  label: string
  onWidthChange: (width: number) => void
  onStep: (by: 1 | -1) => void
  onReset: () => void
}) {
  const sign = side === 'left' ? 1 : -1
  // The drag's own running (unsnapped) width: movementX deltas are only a few px per event, far smaller than a column, so feeding them
  // against the already-snapped `width` prop would round right back to where it started every time. Reset at the start of each drag.
  const raw = useRef(width)
  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    e.preventDefault()
    raw.current = width
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId) || !e.movementX) return
    raw.current += sign * e.movementX
    onWidthChange(raw.current)
  }
  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
  }
  return (
    <div
      className={`panelResize panelResize--${side}`} role="separator" aria-orientation="vertical" aria-label={`Resize ${name} panel`} aria-valuetext={label} tabIndex={0}
      title={`Drag to resize the ${name} panel in 300 px columns: small, medium, max (double-click: small)`}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onDoubleClick={onReset}
      onKeyDown={e => {
        const wider = side === 'left' ? 'ArrowRight' : 'ArrowLeft'
        const narrower = side === 'left' ? 'ArrowLeft' : 'ArrowRight'
        if (e.key === wider) { e.preventDefault(); onStep(1) } else if (e.key === narrower) { e.preventDefault(); onStep(-1) }
      }}
    />
  )
}

export default PanelResize
