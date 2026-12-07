import { useRef, type PointerEvent } from 'react'
import type { Handedness } from '../interfaceShellTypes'

// AUI's inner edge, between its panel and the page: dragged, it resizes AUI through its sizes (App.tsx snaps the width: small, medium, max);
// the arrow keys step a column at a time; a double-click puts it back to small. AUI's rail can sit on either side, so the drag direction
// follows the rail's side.
export function AuiResize({ side, width, label, onWidthChange, onStep, onReset }: {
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
      className={`aUIResize aUIResize--${side}`} role="separator" aria-orientation="vertical" aria-label="Resize Admin panel" aria-valuetext={label} tabIndex={0}
      title="Drag to resize the Admin panel: small, medium, max (double-click: small)"
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onDoubleClick={onReset}
      onKeyDown={e => {
        const wider = side === 'left' ? 'ArrowRight' : 'ArrowLeft'
        const narrower = side === 'left' ? 'ArrowLeft' : 'ArrowRight'
        if (e.key === wider) { e.preventDefault(); onStep(1) } else if (e.key === narrower) { e.preventDefault(); onStep(-1) }
      }}
    />
  )
}

export default AuiResize
