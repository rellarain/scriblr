import { markDragEnded } from '../../../../components/tiles/tileDragBus'

// Follows the pointer from where it went down until it is let go: `move` with how far it has gone, then `end` (false when Escape or the system took the
// move back). Gives back a function that stops it without ending it, for a part that goes away while it is being dragged. The click a real move
// ends with is ignored by what listens to tileDragBus.
export function followPointer(from: { clientX: number; clientY: number }, move: (dx: number, dy: number, e: PointerEvent) => void, end: (commit: boolean) => void): () => void {
  let moved = false
  const onMove = (e: PointerEvent) => {
    const dx = e.clientX - from.clientX, dy = e.clientY - from.clientY
    if (Math.hypot(dx, dy) > 4) moved = true
    move(dx, dy, e)
  }
  const stop = () => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onCancel)
    window.removeEventListener('keydown', onKey, true)
  }
  const finish = (commit: boolean) => {
    stop()
    if (moved) markDragEnded()
    end(commit)
  }
  const onUp = () => finish(true)
  const onCancel = () => finish(false)
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); finish(false) } }
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onCancel)
  window.addEventListener('keydown', onKey, true)
  return stop
}
