import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { IconProps } from '../../assets/icons'
import { CloseIcon, GearIcon, ExpandIcon, HelpIcon, ShrinkIcon } from '../../assets/icons'
import Divider from './Divider'
import TileTabBar from './TileTabBar'
import { GRID_GAP, isOneColumn, STACKED_TILE_H } from './tileShapes'
import { nextFocus, type Direction } from './tileNav'
import { applyDrop, planAt, samePlan, type DropPlan } from './tileDrop'
import { markDragEnded, registerArea, type DragStart } from './tileDragBus'
import { tabDropAt } from './tabOrder'
import {
  computeGeometry, evenColumn, evenRow, fixedLeafIds, flattenOneColumn, getAtPath, leafIds, minSize, rectAtPath, syncFixed, type Path, type Rect, type SplitNode,
} from './splitTree'
import { useContainerSize } from './useContainerWidth'
import { useSplitLayout } from './useSplitLayout'
import './tiles.scss'

export interface AreaTile {
  id: string
  title: string
  Icon?: ComponentType<IconProps>
  children: ReactNode
  // Controls at the right end of the title bar (a tile's toggles).
  titleExtras?: ReactNode
  // The size of this tile's grip and icon in its title bar, when not the area's.
  iconSize?: number
  // Extra classes on the tile and on its body (the console's own look: a surface, a page).
  className?: string
  bodyClassName?: string
  // The tile starts minimized (until the user has moved it).
  defaultMinimized?: boolean
  // The tile has no icon in this area's rail: the console it belongs to turns it on and off itself (a level's Settings and Help buttons).
  railless?: boolean
  // The title bar has a button that fills the whole area with this tile (and puts it back).
  maximizable?: boolean
  // A Help button in the title bar (every console has its Help, the shell round, SH3) and a Settings button (the gear): pressed, the title bar's band
  // grows into it under the title, the body staying below; pressed again, or Escape in it, it folds; one at a time (the shell's round 2, SR4). In an
  // area given `helpColumn` (a side panel's consoles, PC3) the Help button opens the help in the panel's column instead.
  help?: ReactNode
  settings?: ReactNode
  // A Close button in the title bar (a panel's console: closing it from here is closing it from its rail).
  onClose?: () => void
  // How its tab in the area's rail looks, when not its icon and title: AUI's Outbox and Inbox are tall meters, named with their counts (SH4).
  rail?: { label: string; Icon: ComponentType<IconProps>; tall?: boolean }
}

// The tiles in two columns that alternate down the list (the first, third ... on the left), the rows of a column
// sharing its height evenly: where the tiles sit until one is moved.
export function columnsTree(ids: string[]): SplitNode {
  const column = (list: string[]): SplitNode => (list.length === 1 ? { id: list[0] } : { dir: 'col', ratio: 1 / list.length, a: { id: list[0] }, b: column(list.slice(1)) })
  const left = ids.filter((_, i) => i % 2 === 0)
  const right = ids.filter((_, i) => i % 2 === 1)
  return right.length === 0 ? column(left) : { dir: 'row', ratio: 0.5, a: column(left), b: column(right) }
}

const ARROWS: Record<string, Direction> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }
const MOVE_THRESHOLD = 4
// A tile restored from the tab bar is dragged at about this size, centred on the pointer.
const BAR_TILE = { w: 280, h: 200 }

interface Session {
  id: string
  source: 'tile' | 'bar'
  plan: DropPlan | null
  // The pointer is over the console's tab bar: letting go minimizes the tile.
  overBar: boolean
  // Where the dragged tile sits, in the grid's coordinates, before the pointer moves it.
  origin: Rect
}

// The tiles of one console on a split tree (splitTree.ts): they always fill the area exactly, with no gaps. Every tile has
// the same title bar -- grip, icon and name, its own controls, then Maximize where a tile asks for it. A tile has no
// Minimize button: it is turned off and on by its icon in the area's rail, the bar of tile tabs. The title bar is the handle: drag a tile by it and the others slide aside to open a highlighted gap where it would land. The
// tile under the pointer is cut into a 3x3 grid (tileDrop.ts): the middle swaps, the edges put the tile beside or
// above/below, a corner makes a new row or column across the whole grid. Drop it on the console's tab bar to minimize
// it (the bar shows one icon per tile; press one to bring the tile back, or drag it out into the layout). Drag a divider
// (or focus it and use the arrow keys) to resize the two tiles it separates. Where each tile sits, and which are minimized,
// is remembered per `gridId` with the other saved settings. Under 400px the tiles stack.
export function TileArea({ gridId, tiles, label, defaultTree, onFocusTile, iconSize, minimized, onMinimizedChange, maximized, onMaximizedChange, onReorderTabs, bar = false, barHost, columns = 'auto', gutter, keepMounted = false, helpColumn }: {
  gridId: string
  tiles: AreaTile[]
  label?: string
  // Told which tile the pointer or keyboard focus last went into (the level's Undo and Redo act on that tile).
  onFocusTile?: (id: string) => void
  // Where the tiles sit before the user has moved any (otherwise they split the area evenly).
  defaultTree?: SplitNode
  // The size of the grip and the tile's icon in a title bar (13 and 14 until a console wants them larger).
  iconSize?: number
  // The tiles that are minimized, when the console decides that itself (the Writer's tabs); `onMinimizedChange` hears the user's changes.
  minimized?: readonly string[]
  onMinimizedChange?: (id: string, minimized: boolean) => void
  // The tile that fills the whole area, when the console decides that itself (the Reader's full console); null for none.
  maximized?: string | null
  onMaximizedChange?: (id: string | null) => void
  // The user dragged a tab-bar icon to sit before another (null: last). Without it the area keeps the order itself (for its own bar).
  onReorderTabs?: (id: string, beforeId: string | null) => void
  // Draws the tab bar above the tiles (a console whose header has none of its own).
  bar?: boolean
  // Where the bar goes when it is not above the tiles: the slot in the title bar of the console tile that holds this area (null until drawn).
  barHost?: HTMLElement | null
  // 'one' stacks the tiles in one column at any width (the console in a level beside the focused one); 'auto' does so only when the area is narrow;
  // 'row' sets the open tiles side by side, sharing the width evenly (HUI's and AUI's consoles, one to a column of the panel).
  columns?: 'auto' | 'one' | 'row'
  // The space between the tiles and round them, to the area's edge (the Admin consoles: 10px); without it the tiles are the grid's 8px apart and
  // reach the edge.
  gutter?: number
  // The tiles a maximized one hides stay mounted, out of sight, so what is open in them stays as it was (the shell's interfaces, SR7).
  keepMounted?: boolean
  // A tile's help opens in a column the area's owner draws (a side panel's, the shell's round 3, PC3), not under its title bar: which tile's is open,
  // and the Help button's press.
  helpColumn?: { open: string | null; toggle: (id: string) => void }
}) {
  const layout = useSplitLayout(gridId, tiles.map(t => ({ id: t.id, defaultShape: t.defaultMinimized ? 'mini' as const : 'mid' as const })), { defaultTree, minimized, onMinimizedChange, maximized, onMaximizedChange })
  const [scrollRef, size] = useContainerSize<HTMLDivElement>()
  const stageRef = useRef<HTMLDivElement>(null)
  const refocus = useRef<string | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  // The band each tile has open under its title bar (its help or its settings), if any.
  const [bands, setBands] = useState<ReadonlyMap<string, 'help' | 'settings'>>(() => new Map())
  const toggleBand = (id: string, kind: 'help' | 'settings') => setBands(prev => { const next = new Map(prev); if (next.get(id) === kind) next.delete(id); else next.set(id, kind); return next })
  const helpOn = (id: string) => (helpColumn ? helpColumn.open === id : bands.get(id) === 'help')
  const foldBand = (id: string) => (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); setBands(prev => { const next = new Map(prev); next.delete(id); return next }) } }

  const oneColumn = columns === 'one' || (columns === 'auto' && isOneColumn(size.width))
  const maxId = layout.maximizedId
  const stored: SplitNode | null = tiles.length > 0 ? (maxId ? { id: maxId } : layout.tree) : null
  const flat = (t: SplitNode) => (columns === 'one' ? evenColumn(t) : columns === 'row' ? evenRow(t) : oneColumn ? flattenOneColumn(t) : t)
  const baseTree = stored ? flat(stored) : null
  const between = gutter ?? GRID_GAP, edge = gutter ?? 0
  const min = baseTree ? minSize(baseTree, between) : { w: 0, h: 0 }
  // A console held to one column keeps each open tile tall enough to use (the area scrolls when they do not all fit).
  const stacked = baseTree && columns === 'one' ? leafIds(baseTree).length - fixedLeafIds(baseTree).length : 0
  const minHeight = Math.max(min.h, stacked > 0 ? stacked * STACKED_TILE_H + (stacked - 1) * between : 0)
  // the whole stage, and the part of it the tiles fill (inside the gutter)
  const full = { w: Math.max(size.width, min.w + 2 * edge), h: Math.max(size.height, minHeight + 2 * edge) }
  const stage: Rect = { x: edge, y: edge, w: full.w - 2 * edge, h: full.h - 2 * edge }
  const baseGeometry = baseTree ? computeGeometry(baseTree, stage, [], between) : { tiles: [], dividers: [] }

  // While a tile is dragged, the tree it would make: laid out in place of the real one so the others slide aside.
  let previewTree = baseTree
  if (stored && session) {
    const open = session.source === 'bar' ? syncFixed(stored, new Set([...layout.minimized].filter(x => x !== session.id))) : stored
    if (session.overBar) previewTree = flat(syncFixed(stored, new Set([...layout.minimized, session.id])))
    else if (session.plan) previewTree = flat(applyDrop(open, session.id, session.plan))
    else previewTree = flat(open)
  }
  const geometry = previewTree ? computeGeometry(previewTree, stage, [], between) : { tiles: [], dividers: [] }
  const rectOf = new Map(geometry.tiles.map(g => [g.id, g.rect]))
  const gap = session && !session.overBar ? rectOf.get(session.id) ?? null : null

  // What the pointer handlers read, kept fresh each render (they are set up once per drag).
  const live = useRef({ baseGeometry, baseTree, stage, oneColumn, layout, gridId })
  live.current = { baseGeometry, baseTree, stage, oneColumn, layout, gridId }
  const pointer = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null)
  const cancelDrag = useRef<(() => void) | null>(null)

  // The dragged tile follows the pointer by a transform (no re-render per move); a render keeps it there.
  function placeLifted(s: Session | null) {
    const p = pointer.current
    if (!s || !p) return
    const el = stageRef.current?.querySelector<HTMLElement>(`[data-tile-id="${CSS.escape(s.id)}"]`)
    if (el) el.style.transform = `translate(${p.x - p.startX}px, ${p.y - p.startY}px)`
  }
  useLayoutEffect(() => { placeLifted(session) })

  // After a tile is moved, keep the focus on its handle.
  useLayoutEffect(() => {
    if (!refocus.current) return
    const el = stageRef.current?.querySelector<HTMLElement>(`[data-tile-id="${CSS.escape(refocus.current)}"] .gtHandle`)
    refocus.current = null
    el?.focus()
  })

  function beginDrag(id: string, source: 'tile' | 'bar', e: DragStart) {
    if (live.current.layout.maximizedId || cancelDrag.current) return
    const start = { x: e.clientX, y: e.clientY }
    let started = false
    let current: Session | null = null
    const bodyUserSelect = document.body.style.userSelect

    function localPoint(clientX: number, clientY: number) {
      const box = stageRef.current!.getBoundingClientRect()
      return { x: clientX - box.left, y: clientY - box.top }
    }
    function overBar(clientX: number, clientY: number) {
      const el = document.querySelector<HTMLElement>(`[data-tile-bar="${CSS.escape(live.current.gridId)}"]`)
      if (!el) return false
      const r = el.getBoundingClientRect()
      return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom
    }
    function barEl() { return document.querySelector<HTMLElement>(`[data-tile-bar="${CSS.escape(live.current.gridId)}"]`) }
    function setBarDrop(on: boolean) { barEl()?.classList.toggle('tileTabBar--drop', on) }
    // An icon dragged along the bar: a mark on the icon it would go beside shows where it lands.
    let reorder: { beforeId: string | null } | null = null
    function setReorder(clientX: number, clientY: number, over: boolean) {
      const bar = barEl()
      bar?.querySelectorAll('.tileTabBtn--before, .tileTabBtn--after, .wrTabBtn--before, .wrTabBtn--after').forEach(b => b.classList.remove('tileTabBtn--before', 'tileTabBtn--after', 'wrTabBtn--before', 'wrTabBtn--after'))
      reorder = null
      if (!bar || !over || source !== 'bar') return
      const buttons = Array.from(bar.querySelectorAll<HTMLElement>('[data-tab-id]'))
      const hit = tabDropAt(buttons.map(b => { const r = b.getBoundingClientRect(); return { id: b.dataset.tabId!, left: r.left, top: r.top, right: r.right, bottom: r.bottom } }), clientX, clientY)
      if (!hit || hit.markId === id) return
      reorder = { beforeId: hit.beforeId }
      const mark = buttons.find(b => b.dataset.tabId === hit.markId)
      mark?.classList.add(mark.classList.contains('wrTabBtn') ? `wrTabBtn--${hit.side}` : `tileTabBtn--${hit.side}`)
    }
    function update(next: Session) {
      if (current && current.overBar === next.overBar && samePlan(current.plan, next.plan)) return
      current = next
      setBarDrop(next.overBar)
      setSession(next)
    }
    function move(ev: globalThis.PointerEvent) {
      if (!started) {
        if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < MOVE_THRESHOLD) return
        started = true
        document.body.style.userSelect = 'none'
        const p = localPoint(ev.clientX, ev.clientY)
        const base = live.current.baseGeometry.tiles.find(t => t.id === id)?.rect
        const origin = source === 'tile' && base ? base : { x: p.x - BAR_TILE.w / 2, y: p.y - BAR_TILE.h / 2, w: BAR_TILE.w, h: BAR_TILE.h }
        pointer.current = { x: ev.clientX, y: ev.clientY, startX: source === 'tile' ? start.x : ev.clientX, startY: source === 'tile' ? start.y : ev.clientY }
        current = { id, source, plan: null, overBar: false, origin }
        setSession(current)
      }
      pointer.current = { ...pointer.current!, x: ev.clientX, y: ev.clientY }
      placeLifted(current)
      const inBar = overBar(ev.clientX, ev.clientY)
      setReorder(ev.clientX, ev.clientY, inBar)
      const p = localPoint(ev.clientX, ev.clientY)
      const { baseTree, stage, oneColumn, baseGeometry } = live.current
      const plan = inBar || !baseTree ? null : planAt(baseGeometry, p.x, p.y, { tree: baseTree, stage, draggedId: id, oneColumn })
      update({ ...current!, plan, overBar: inBar && source === 'tile' })
    }
    function finish(commit: boolean) {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', onKey)
      cancelDrag.current = null
      document.body.style.userSelect = bodyUserSelect
      setBarDrop(false)
      const moved = reorder
      setReorder(0, 0, false)
      if (!started) return
      markDragEnded()
      const s = current
      pointer.current = null
      stageRef.current?.querySelector<HTMLElement>(`[data-tile-id="${CSS.escape(id)}"]`)?.style.removeProperty('transform')
      setSession(null)
      if (!commit || !s) return
      if (moved) { (onReorderRef.current ?? live.current.layout.reorderTabs)(id, moved.beforeId); return }
      if (s.overBar) live.current.layout.setMinimized(id, true)
      else if (s.plan) live.current.layout.apply(id, s.plan)
    }
    function up() { finish(true) }
    function cancel() { finish(false) }
    function onKey(ev: globalThis.KeyboardEvent) { if (ev.key === 'Escape') finish(false) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', onKey)
    cancelDrag.current = () => finish(false)
  }

  const beginRef = useRef(beginDrag)
  beginRef.current = beginDrag
  const onReorderRef = useRef(onReorderTabs)
  onReorderRef.current = onReorderTabs
  useEffect(() => {
    const off = registerArea(gridId, (id, e) => beginRef.current(id, 'bar', e))
    return () => { off(); cancelDrag.current?.() }
  }, [gridId])

  // A tile is moved by its handle, the strip along its top (the user's word, 2026-12-20): the title bar under it no longer drags.
  function onHandleDown(e: PointerEvent<HTMLElement>, id: string) {
    if (e.button !== 0) return
    e.preventDefault()
    beginDrag(id, 'tile', e)
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const handle = e.target as HTMLElement
    if (!handle.classList.contains('gtHandle')) return
    const dir = ARROWS[e.key]
    if (!dir || e.altKey) return
    e.preventDefault()
    const handles = Array.from(stageRef.current!.querySelectorAll<HTMLElement>('[data-tile-id]:not([hidden]) > .gtHandle'))
    const boxes = handles.map(h => { const r = h.closest('[data-tile-id]')!.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height } })
    const to = handles[nextFocus(boxes, handles.indexOf(handle), dir)]
    if (to && to !== handle) to.focus()
  }

  function dragTo(path: Path, dir: 'row' | 'col', clientX: number, clientY: number) {
    const stageEl = stageRef.current
    if (!stageEl || !baseTree) return
    const box = stageEl.getBoundingClientRect()
    const branch = rectAtPath(baseTree, stage, path, between)
    const local = dir === 'row' ? clientX - box.left - branch.x : clientY - box.top - branch.y
    const total = (dir === 'row' ? branch.w : branch.h) - between
    if (total <= 0) return
    layout.resize(path, (local - between / 2) / total)
  }

  const isOpen = (id: string) => !layout.minimized.has(id)
  function toggle(id: string) {
    layout.setMinimized(id, isOpen(id))
    if (maxId === id) layout.setMaximized(null)
  }

  if (tiles.length === 0) return null
  const area = (
    <div className="gtScroll wrSplit" ref={scrollRef} onKeyDown={onKeyDown}>
      <div ref={stageRef} className="gtStage wrSplitStage" role="group" aria-label={label ?? 'Tiles'} style={{ position: 'relative', width: full.w, height: full.h }}>
        {/* In the tiles' own order, so a move shifts a box and never the element (what is typed in it stays). */}
        {tiles.map(t => {
          const lifted = session?.id === t.id
          const placed = lifted ? session.origin : rectOf.get(t.id)
          // Hidden behind the maximized tile, kept mounted when the area asks.
          const parked = !placed && keepMounted && maxId !== null && !layout.minimized.has(t.id)
          if (!placed && !parked) return null
          const rect = placed ?? { x: 0, y: 0, w: 0, h: 0 }
          const classes = ['gtTile', 'wrTabTile', 'wrSplitTile', t.className, lifted ? 'gtTile--lifted' : ''].filter(Boolean).join(' ')
          const sz = t.iconSize ?? iconSize
          return (
            <section
              key={t.id} className={classes} aria-label={t.title} data-tile-id={t.id} hidden={parked || undefined}
              style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h, display: parked ? 'none' : undefined }}
              onPointerDownCapture={onFocusTile ? () => onFocusTile(t.id) : undefined} onFocusCapture={onFocusTile ? () => onFocusTile(t.id) : undefined}
            >
              <button type="button" className="gtHandle" aria-label={`Move ${t.title}: drag it. The arrow keys go to the next tile`} title="Drag to move" onPointerDown={e => onHandleDown(e, t.id)}>
                <i className="gtNotch" aria-hidden="true" />
              </button>
              <h3 className="gtTitle wrTabTileTitle">
                <span className="gtTitleMain wrTabTileTitleMain">
                  {t.Icon && <t.Icon size={sz ?? 14} />} {t.title}
                </span>
                {t.titleExtras && <span className="gtTitleExtras wrTabTileTitleExtras">{t.titleExtras}</span>}
                <span className="gtTitleBtns">
                  {t.help !== undefined && (
                    <button
                      type="button" className={`gtTitleBtn${helpOn(t.id) ? ' gtTitleBtn--on' : ''}`} aria-label={`${t.title}: help`} title="Help" aria-expanded={helpOn(t.id)}
                      onClick={() => (helpColumn ? helpColumn.toggle(t.id) : toggleBand(t.id, 'help'))}
                    >
                      <HelpIcon size={sz ?? 14} />
                    </button>
                  )}
                  {t.settings !== undefined && (
                    <button type="button" className={`gtTitleBtn${bands.get(t.id) === 'settings' ? ' gtTitleBtn--on' : ''}`} aria-label={`${t.title}: settings`} title="Settings" aria-expanded={bands.get(t.id) === 'settings'} onClick={() => toggleBand(t.id, 'settings')}>
                      <GearIcon size={sz ?? 14} />
                    </button>
                  )}
                  {t.maximizable && (
                    <button type="button" className="gtTitleBtn" aria-label={maxId === t.id ? `Restore ${t.title}` : `Maximize ${t.title}`} title={maxId === t.id ? 'Restore' : 'Maximize'} onClick={() => layout.setMaximized(maxId === t.id ? null : t.id)}>
                      {maxId === t.id ? <ShrinkIcon size={sz ?? 14} /> : <ExpandIcon size={sz ?? 14} />}
                    </button>
                  )}
                  {t.onClose && (
                    <button type="button" className="gtTitleBtn" aria-label={`Close ${t.title}`} title="Close" onClick={t.onClose}>
                      <CloseIcon size={sz ?? 14} />
                    </button>
                  )}
                </span>
              </h3>
              {!helpColumn && bands.get(t.id) === 'help' && t.help !== undefined && <div className="gtBand" role="region" aria-label={`${t.title} help`} onKeyDown={foldBand(t.id)}>{t.help}</div>}
              {bands.get(t.id) === 'settings' && t.settings !== undefined && <div className="gtBand" role="region" aria-label={`${t.title} settings`} onKeyDown={foldBand(t.id)}>{t.settings}</div>}
              <div className={`gtBody wrTabTileBody${t.bodyClassName ? ` ${t.bodyClassName}` : ''}`}>{t.children}</div>
            </section>
          )
        })}
        {gap && <div className="gtGap" aria-hidden style={{ left: gap.x, top: gap.y, width: gap.w, height: gap.h }} />}
        {geometry.dividers.map(d => {
          const branch = previewTree ? getAtPath(previewTree, d.path) : null
          const ratio = branch && 'ratio' in branch ? branch.ratio : 0.5
          const key = d.path.join('.') || 'root'
          return (
            <Divider
              key={key} dir={d.dir} ratio={ratio}
              style={{ position: 'absolute', left: d.rect.x, top: d.rect.y, width: d.rect.w, height: d.rect.h, pointerEvents: session ? 'none' : undefined }}
              onDragTo={(x, y) => dragTo(d.path, d.dir, x, y)}
              onResize={r => layout.resize(d.path, r)}
            />
          )
        })}
      </div>
    </div>
  )
  if (!bar) return area
  const rail = (
    <TileTabBar
      gridId={gridId} label={label ? `${label} tabs` : 'Tile tabs'} isOpen={isOpen} onToggle={toggle} size={barHost === undefined ? iconSize ?? 18 : 18}
      tiles={layout.tabOrder.map(id => tiles.find(t => t.id === id)).filter((t): t is AreaTile => Boolean(t && t.Icon && !t.railless)).map(t => ({ id: t.id, label: t.rail?.label ?? t.title, Icon: t.rail?.Icon ?? t.Icon!, tall: t.rail?.tall }))}
    />
  )
  // In the title bar of the console tile that holds the area: the rail goes there (nowhere until the bar has drawn its slot).
  if (barHost !== undefined) return <>{barHost && createPortal(rail, barHost)}{area}</>
  return <div className="gtArea">{rail}{area}</div>
}

export default TileArea
