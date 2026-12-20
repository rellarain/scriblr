import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { CloseIcon, ExpandIcon, GripIcon, LayoutMaxIcon, LayoutMiniIcon, ShrinkIcon, type IconProps } from '../../../icons'
import { followPointer } from './followPointer'
import { fitColumns, moveDivider, nudgeTile, placeTiles, putBeside, sideAt, type Arrangement, type PlacedTile, type Side, type TileDivider, type TileMode } from './columns'

export interface ShelfTile<Id extends string = string> {
  id: Id
  title: string
  Icon: ComponentType<IconProps>
  // What is in it, for the mode it is shown in.
  body: (mode: TileMode) => ReactNode
  // Controls of its own in its title bar.
  extras?: (mode: TileMode) => ReactNode
}

const ARROWS: Record<string, Side> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'top', ArrowDown: 'bottom' }
const MOVE_FROM = 5
const STEP = 24
interface Dragged { id: string; over: string | null; side: Side }

// The tiles of the open shelf (columns.ts has the rules): each with the same title bar, its handle. Dragged, it leaves a highlighted gap where it would
// land and the others slide aside; the arrow keys on the title bar move it too. Its buttons make it mini or max, give it the whole shelf, and put it
// away. The strips between tiles resize them.
export default function ShelfTiles({ tiles, arrangement: stored, width, height, whole, onWhole, onChange, onMode, onHide, onFocusTile, children }: {
  tiles: ShelfTile[]
  arrangement: Arrangement
  width: number
  height: number
  // The tile that has the whole shelf to itself, if any.
  whole: string | null
  onWhole: (id: string | null) => void
  onChange: (next: Arrangement) => void
  onMode: (id: string, mode: TileMode) => void
  onHide: (id: string) => void
  onFocusTile?: (id: string) => void
  // What is shown when every tile is put away.
  children?: ReactNode
}) {
  const arrangement = fitColumns(stored, width)
  const stage = useRef<HTMLDivElement>(null)
  // The tile being dragged, and the one (with its side) it would go beside.
  const [drag, setDrag] = useState<Dragged | null>(null)
  const [resizing, setResizing] = useState(false)
  const pointer = useRef<{ dx: number; dy: number } | null>(null)
  const stop = useRef<(() => void) | null>(null)
  const refocus = useRef<string | null>(null)
  useEffect(() => () => stop.current?.(), [])

  const base = placeTiles(arrangement, width, height)
  const shown = drag?.over ? placeTiles(putBeside(arrangement, drag.id, drag.over, drag.side), width, height) : base
  const placed: PlacedTile[] = whole ? [{ id: whole, x: 0, y: 0, w: width, h: height, mode: 'max', auto: false }] : shown.tiles
  const live = useRef({ arrangement, base, onChange })
  live.current = { arrangement, base, onChange }

  const elementOf = (id: string) => stage.current?.querySelector<HTMLElement>(`[data-shelf-tile="${id}"]`) ?? null
  // The dragged tile follows the pointer by a transform, with no render for each move; a render keeps it there.
  useLayoutEffect(() => {
    const p = pointer.current
    const el = drag && p ? elementOf(drag.id) : null
    if (el && p) el.style.transform = `translate(${p.dx}px, ${p.dy}px)`
  })
  useLayoutEffect(() => {
    if (!refocus.current) return
    elementOf(refocus.current)?.querySelector<HTMLElement>('.bkTileHead')?.focus()
    refocus.current = null
  })

  function beginMove(e: PointerEvent<HTMLElement>, id: string) {
    if (e.button !== 0 || whole || (e.target as HTMLElement).closest('button, input, select, a')) return
    let now: Dragged | null = null
    stop.current = followPointer(e, (dx, dy, ev) => {
      if (!now && Math.hypot(dx, dy) < MOVE_FROM) return
      pointer.current = { dx, dy }
      const box = stage.current!.getBoundingClientRect()
      const x = ev.clientX - box.left, y = ev.clientY - box.top
      const hit = live.current.base.tiles.find(t => t.id !== id && x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h)
      const next: Dragged = { id, over: hit?.id ?? null, side: hit ? sideAt((x - hit.x) / hit.w, (y - hit.y) / hit.h) : 'left' }
      if (!now || now.over !== next.over || now.side !== next.side) { now = next; setDrag(next) } else {
        const el = elementOf(id)
        if (el) el.style.transform = `translate(${dx}px, ${dy}px)`
      }
    }, commit => {
      pointer.current = null
      elementOf(id)?.style.removeProperty('transform')
      setDrag(null)
      const to = now as Dragged | null
      if (commit && to?.over) live.current.onChange(putBeside(live.current.arrangement, id, to.over, to.side))
    })
  }

  function beginResize(e: PointerEvent<HTMLElement>, d: TileDivider) {
    if (e.button !== 0) return
    e.preventDefault()
    const from = arrangement
    setResizing(true)
    stop.current = followPointer(e, (dx, dy) => live.current.onChange(moveDivider(from, d, d.dir === 'col' ? dx : dy)), commit => {
      setResizing(false)
      if (!commit) live.current.onChange(from)
    })
  }

  function onHeadKey(e: KeyboardEvent<HTMLElement>, id: string) {
    const dir = ARROWS[e.key]
    if (e.target !== e.currentTarget || whole || !dir) return
    e.preventDefault()
    const next = nudgeTile(arrangement, id, dir)
    if (next !== arrangement) { refocus.current = id; onChange(next) }
  }

  const gap = drag?.over ? placed.find(t => t.id === drag.id) : undefined
  return (
    <div ref={stage} className={resizing ? 'bkTiles bkStill' : 'bkTiles'} style={{ width, height }} role="group" aria-label="Components">
      {placed.length === 0 && children}
      {/* In the tiles' own order, so a move shifts a box and never the element: what is typed in it stays. */}
      {tiles.map(t => {
        const at = placed.find(p => p.id === t.id)
        if (!at) return null
        const lifted = drag?.id === t.id
        const box = lifted ? base.tiles.find(p => p.id === t.id) ?? at : at
        const mini = box.mode === 'mini'
        const used = onFocusTile && (() => onFocusTile(t.id))
        return (
          <section
            key={t.id} data-shelf-tile={t.id} className={`bkTile bkTile--${box.mode}${lifted ? ' bkTile--lifted' : ''}`} aria-label={t.title}
            style={{ left: box.x, top: box.y, width: box.w, height: box.h }} onPointerDownCapture={used} onFocusCapture={used}
          >
            <header className="bkTileHead" tabIndex={0} aria-label={`${t.title}: drag to move it, or use the arrow keys`} onPointerDown={e => beginMove(e, t.id)} onKeyDown={e => onHeadKey(e, t.id)}>
              <GripIcon size={12} /><t.Icon size={14} />
              <h3>{t.title}</h3>
              {t.extras?.(box.mode)}
              {!whole && (
                <button
                  type="button" className="bkIcon" aria-label={mini ? `Open ${t.title} at full function` : `Make ${t.title} mini`}
                  title={box.auto ? 'Mini because it is narrow: full function makes room for it' : mini ? 'Max: full function' : 'Mini: one column'} onClick={() => onMode(t.id, mini ? 'max' : 'mini')}
                >
                  {mini ? <LayoutMaxIcon size={16} /> : <LayoutMiniIcon size={16} />}
                </button>
              )}
              <button type="button" className="bkIcon" aria-label={whole ? `Restore ${t.title}` : `Give ${t.title} the whole shelf`} title={whole ? 'Restore' : 'The whole shelf'} onClick={() => onWhole(whole ? null : t.id)}>
                {whole ? <ShrinkIcon size={16} /> : <ExpandIcon size={16} />}
              </button>
              <button type="button" className="bkIcon" aria-label={`Hide ${t.title}`} title="Hide" onClick={() => onHide(t.id)}><CloseIcon size={16} /></button>
            </header>
            <div className="bkTileBody">{t.body(box.mode)}</div>
          </section>
        )
      })}
      {gap && <div className="bkGap" aria-hidden="true" style={{ left: gap.x, top: gap.y, width: gap.w, height: gap.h }} />}
      {!whole && !drag && base.dividers.map(d => (
        <div
          key={d.key} className={`bkDivider bkDivider--${d.dir}`} role="separator" tabIndex={0} aria-orientation={d.dir === 'col' ? 'vertical' : 'horizontal'}
          aria-label={d.dir === 'col' ? 'Resize the columns: drag, or use the left and right keys' : 'Resize the tiles: drag, or use the up and down keys'}
          style={{ left: d.x, top: d.y, width: d.w, height: d.h }} onPointerDown={e => beginResize(e, d)}
          onKeyDown={e => {
            const by = d.dir === 'col' ? { ArrowLeft: -STEP, ArrowRight: STEP }[e.key] : { ArrowUp: -STEP, ArrowDown: STEP }[e.key]
            if (by) { e.preventDefault(); onChange(moveDivider(arrangement, d, by)) }
          }}
        />
      ))}
    </div>
  )
}
