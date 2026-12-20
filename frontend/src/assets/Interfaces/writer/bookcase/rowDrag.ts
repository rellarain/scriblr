import { useRef, useState, type PointerEvent } from 'react'
import { followPointer } from './followPointer'

// Rows put in order by dragging one by its grip: over another row, a line shows whether it would go before it or after it. A row says what it is in
// `data-row`, and a place with no rows of its own (an empty list) in `data-rows`. The keys on the grip are each list's own.

export interface RowTarget { row: string | null; place: string | null; after: boolean }

export function useRowDrag({ scope, can = () => true, into, across = false, onDrop }: {
  // The rows are looked for inside this element (a selector, from the grip up).
  scope: string
  // Dropped on this row it goes into it, not beside it (the row is then outlined); and whether the rows stand side by side.
  into?: (id: string, row: string) => boolean
  across?: boolean
  can?: (id: string, at: RowTarget) => boolean
  onDrop: (id: string, at: RowTarget) => void
}) {
  const [drag, setDrag] = useState<{ id: string; at: RowTarget | null } | null>(null)
  const live = useRef({ can, onDrop })
  live.current = { can, onDrop }

  const start = (e: PointerEvent<HTMLElement>, id: string) => {
    if (e.button !== 0) return
    e.preventDefault()
    const root = e.currentTarget.closest<HTMLElement>(scope) ?? document.body
    let at: RowTarget | null = null
    followPointer(e, (dx, dy, ev) => {
      if (!at && Math.hypot(dx, dy) < 5) return
      let next: RowTarget | null = null
      // The deepest row under the pointer (rows can be inside rows).
      for (const el of root.querySelectorAll<HTMLElement>('[data-row], [data-rows]')) {
        const r = el.getBoundingClientRect()
        if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) continue
        const row = el.dataset.row ?? null
        if (row === id) continue
        const found = { row, place: el.dataset.rows ?? null, after: row !== null && (across ? ev.clientX > r.left + r.width / 2 : ev.clientY > r.top + r.height / 2) }
        if (live.current.can(id, found)) next = found
      }
      at = next ?? { row: null, place: null, after: false }
      setDrag({ id, at: next })
    }, commit => {
      setDrag(null)
      if (commit && at && (at.row !== null || at.place !== null)) live.current.onDrop(id, at)
    })
  }
  const hint = (id: string): string => (drag?.id === id ? ' bkDragged' : drag?.at?.row === id ? (into?.(drag.id, id) ? ' bkInto' : drag.at.after ? ' bkAfter' : ' bkBefore') : '')
  return { start, hint, dragging: drag?.id ?? null, over: drag?.at ?? null }
}
