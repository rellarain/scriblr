import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MutableRefObject, type PointerEvent, type ReactNode } from 'react'
import type { OutlineNode, PlotNode } from '../../../../../api/types'
import { dragJustEnded } from '../../../../../components/tiles/tileDragBus'
import { CloseIcon, PlusIcon } from '../../../../icons'
import { AwarenessEye } from '../../AwarenessEye'
import { textOf } from '../../plotFields'
import { placementsOf } from '../../plotPlacement'
import { nodeLabel } from '../../plotTree'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { followPointer } from '../followPointer'
import { underPointer } from '../underPointer'
import { chaptersOf, outlineIndex, placesOf, takes, type OutlineIndex } from './assigning'
import { nodeLook } from './plotLook'

// Assigning the plot to the outline: the square of a plotline or a plotpoint is dragged onto a book, a chapter or a row (anything with `data-drop`, the outline
// node's id), wherever on the shelf it is drawn. Pressed instead, it lights every place it is on and lists them, each with an X, with a list to choose another
// (which is the way with the keyboard). One of these is over the whole open shelf, so every tile shares what is being dragged and what is lit.

// The text of the Draft's page, where a plotpoint may be dropped on a sentence: `over` hears where it is held (null: no longer) and says whether it may go there,
// `drop` where it was let go, and says whether it took it.
export interface TextPlace { over: (node: PlotNode | null, x: number, y: number) => boolean; drop: (node: PlotNode, x: number, y: number) => boolean }

interface AssignTool {
  index: OutlineIndex
  // The plot node being dragged, and whether it may go on an outline node.
  dragging: PlotNode | null
  can: (outlineId: string) => boolean
  over: string | null
  // Is this outline node one of the places of the lit plot node?
  lit: string | null
  isLit: (outlineId: string) => boolean
  start: (e: PointerEvent<HTMLElement>, node: PlotNode) => void
  light: (nodeId: string | null, from?: HTMLElement) => void
  count: (node: PlotNode) => number
  text: MutableRefObject<TextPlace | null>
}
const Context = createContext<AssignTool | null>(null)
export const useAssigning = (): AssignTool | null => useContext(Context)
// The classes of a place in the outline (a spine, a row, a page): where the dragged square may go, where it is over, and where the lit node is.
export const dropClass = (tool: AssignTool | null, id: string): string =>
  !tool ? '' : `${tool.dragging && tool.can(id) ? ' bkDrop' : ''}${tool.over === id ? ' bkDropOver' : ''}${tool.isLit(id) ? ' bkLit' : ''}`

const KIND: Record<string, string> = { series: 'Series', book: 'Book', arc: 'Arc', chapter: 'Chapter', act: 'Act', scene: 'Scene', moment: 'Moment' }
// An outline node as a place: its chapter's number and its own name ("Chapter 4, scene 2: The vault door").
export function placeName(ix: OutlineIndex, node: OutlineNode): string {
  const number = (n: OutlineNode): number => {
    const book = n.kind === 'chapter' ? ix.chain(n.id).find(x => x.kind === 'book') : undefined
    return (book ? chaptersOf(ix, book.id) : ix.kids(n.parentId).filter(x => x.kind === n.kind)).findIndex(x => x.id === n.id) + 1
  }
  const chapter = ix.chain(node.id).find(n => n.kind === 'chapter')
  const name = node.title.trim()
  // (A loose scene has no number until it is put into a chapter.)
  if (node.loose) return name ? `Loose ${node.kind}: ${name}` : `Loose ${node.kind}`
  const where = node.kind === 'book' || node.kind === 'series' || node.kind === 'arc' ? KIND[node.kind] : node.kind === 'chapter' ? `Chapter ${number(node)}` : `${chapter ? `Chapter ${number(chapter)}, ` : ''}${node.kind} ${number(node)}`
  return name ? `${where}: ${name}` : where
}

export function AssignProvider({ w, children }: { w: WriterWorkspace; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const index = useMemo(() => outlineIndex(w.outlineNodes), [w.outlineNodes])
  const [drag, setDrag] = useState<{ id: string; over: string | null; sentence: boolean } | null>(null)
  const text = useRef<TextPlace | null>(null)
  const ghost = useRef<HTMLDivElement>(null)
  const at = useRef({ x: 0, y: 0 })
  const [lit, setLit] = useState<{ id: string; x: number; y: number } | null>(null)
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])
  const dragging = drag ? w.plotNodeById.get(drag.id) ?? null : null
  const litNode = lit ? w.plotNodeById.get(lit.id) : undefined
  const litPlaces = useMemo(() => placesOf(index, litNode), [index, litNode])
  const litIds = useMemo(() => new Set(litPlaces.map(p => p.node.id)), [litPlaces])
  const live = useRef({ w, index })
  live.current = { w, index }

  const moveGhost = () => { const box = root.current?.getBoundingClientRect(); if (ghost.current && box) ghost.current.style.transform = `translate(${at.current.x - box.left + 12}px, ${at.current.y - box.top + 8}px)` }
  useLayoutEffect(() => { if (drag) moveGhost() }, [drag])

  const start = (e: PointerEvent<HTMLElement>, node: PlotNode) => {
    if (e.button !== 0) return
    e.stopPropagation()
    const scope = root.current
    let target: string | null = null
    let moved = false, sentence = false
    stop.current = followPointer(e, (dx, dy, ev) => {
      if (!moved && Math.hypot(dx, dy) < 5) return
      moved = true
      at.current = { x: ev.clientX, y: ev.clientY }
      const ix = live.current.index
      // The deepest place under the pointer that takes it (a row is inside its book's pane).
      target = (scope ? underPointer(scope, '[data-drop]', ev.clientX, ev.clientY) : []).find(el => takes(ix, node, el.dataset.drop!))?.dataset.drop ?? null
      sentence = node.kind === 'plotpoint' && (text.current?.over(node, ev.clientX, ev.clientY) ?? false)
      setDrag(now => (now && now.over === target && now.sentence === sentence ? now : { id: node.id, over: target, sentence }))
      moveGhost()
    }, commit => {
      setDrag(null)
      text.current?.over(null, 0, 0)
      if (commit && sentence && text.current?.drop(node, at.current.x, at.current.y)) return
      if (commit && target) live.current.w.assignPlot(node.id, target)
    })
  }
  const light = (id: string | null, from?: HTMLElement) => {
    if (!id || lit?.id === id) { setLit(null); return }
    const box = root.current?.getBoundingClientRect(), r = from?.getBoundingClientRect()
    setLit({ id, x: box && r ? r.right - box.left : 40, y: box && r ? r.bottom - box.top : 40 })
  }
  const tool: AssignTool = {
    index, dragging, over: drag?.over ?? null, can: id => !!dragging && takes(index, dragging, id), lit: lit?.id ?? null, isLit: id => litIds.has(id), start, light, text,
    count: node => placesOf(index, node).length,
  }
  const overNode = drag?.over ? index.byId.get(drag.over) : undefined
  return (
    <Context.Provider value={tool}>
      <div ref={root} className="bkAssign" data-dragging={dragging ? '' : undefined}>
        {children}
        {dragging && (
          <div ref={ghost} className="bkGhost" style={nodeLook(dragging, w.plotNodeById, w.projectHue)}>
            <span className="bkSq bkSq--ghost" aria-hidden="true" /><span><b>{textOf(dragging, w.plotNodeById).title || nodeLabel(dragging)}</b><br />
              {drag?.sentence ? 'Pin it to this sentence' : overNode ? placeName(index, overNode) : dragging.kind === 'plotline' || dragging.kind === 'place' ? 'Drop it on a book, an arc or a chapter' : 'Drop it on a chapter or its lowest level'}</span>
          </div>
        )}
        {lit && litNode && <Places key={lit.id} w={w} tool={tool} node={litNode} at={lit} places={litPlaces} onClose={() => setLit(null)} />}
      </div>
    </Context.Provider>
  )
}

const POP_W = 300
function Places({ w, tool, node, at, places, onClose }: { w: WriterWorkspace; tool: AssignTool; node: PlotNode; at: { x: number; y: number }; places: ReturnType<typeof placesOf>; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [adding, setAdding] = useState(places.length === 0)
  const [find, setFind] = useState('')
  const [spot, setSpot] = useState<CSSProperties>({ left: 0, top: 0, width: POP_W, visibility: 'hidden' })
  const from = useRef(document.activeElement as HTMLElement | null)
  useLayoutEffect(() => {
    const el = box.current, room = el?.parentElement
    if (!el || !room) return
    const W = room.clientWidth, H = room.clientHeight, h = el.offsetHeight
    setSpot({ width: POP_W, left: Math.max(8, Math.min(W - POP_W - 8, at.x - POP_W)), top: at.y + 6 + h > H ? Math.max(8, H - h - 8) : at.y + 6 })
  }, [at, adding, places.length])
  useEffect(() => { box.current?.focus({ preventScroll: true }) }, [])
  const close = () => { onClose(); from.current?.focus?.({ preventScroll: true }) }
  const { index } = tool
  const open = useMemo(() => {
    const out: OutlineNode[] = []
    const walk = (id: string | null) => { for (const n of index.kids(id)) { if (takes(index, node, n.id) && !places.some(p => p.node.id === n.id)) out.push(n); walk(n.id) } }
    walk(null)
    return out
  }, [index, node, places])
  const found = open.map(n => ({ n, name: placeName(index, n) })).filter(x => x.name.toLowerCase().includes(find.trim().toLowerCase()))
  const title = textOf(node, w.plotNodeById).title || nodeLabel(node)
  const eyeOf = (placementId: string | null) => placementsOf(node).find(p => p.id === placementId)?.awareness
  return (
    <div ref={box} className="bkPop" role="dialog" aria-label={`Where ${title} is assigned`} tabIndex={-1} style={spot} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}>
      <div className="bkRow"><b className="bkGrow bkClip">{title}</b><button type="button" className="bkIcon" aria-label="Close" title="Close" onClick={close}><CloseIcon size={14} /></button></div>
      {places.length === 0 && <p className="bkSoft">Not assigned yet. Drag its square onto the outline, or choose a place here.</p>}
      {places.map(p => {
        const name = placeName(index, p.node)
        return (
          <div key={p.node.id} className="bkPlace"><button type="button" className="bkGrow" onClick={() => w.pickOutline(p.node.id)}>{name}</button>
            {eyeOf(p.placementId) && <AwarenessEye state={eyeOf(p.placementId)!} size={14} onCycle={() => w.cyclePlotAwareness(node.id, p.placementId!)} />}
            <button type="button" className="bkIcon" aria-label={`Take it off ${name}`} title="Take it off" onClick={() => { w.unassignPlot(node.id, p.node.id); box.current?.focus({ preventScroll: true }) }}><CloseIcon size={14} /></button></div>
        )
      })}
      {open.length > 0 && <div><button type="button" className="bkBtn" aria-expanded={adding} onClick={() => setAdding(a => !a)}><PlusIcon size={14} /> Assign to</button></div>}
      {adding && open.length > 0 && (
        <>
          {open.length > 8 && <input aria-label="Find a place" placeholder="Find a place" value={find} onChange={e => setFind(e.target.value)} />}
          <div className="bkPopList">{found.map(x => <button key={x.n.id} type="button" onClick={() => { w.assignPlot(node.id, x.n.id); setFind('') }}>{x.name}</button>)}{found.length === 0 && <p>No place has that name.</p>}</div>
        </>
      )}
      {open.length === 0 && places.length === 0 && <p>There is no {node.kind === 'plotline' || node.kind === 'place' ? 'book or chapter' : 'chapter'} yet. Make one in the Outline.</p>}
    </div>
  )
}

// The square at the top right of a plotline or a plotpoint: how many places it is on. Dragged onto the outline it is assigned; pressed, its places are lit and listed.
export function AssignSquare({ node, title }: { node: PlotNode; title: string }) {
  const tool = useAssigning()
  if (!tool) return null
  const n = tool.count(node), on = tool.lit === node.id
  const label = `${title}: assigned to ${n} ${n === 1 ? 'place' : 'places'}. Press to see them, or drag it onto the outline`
  return (
    <button
      type="button" className={`bkSq${on ? ' bkSq--on' : ''}${n === 0 ? ' bkSq--none' : ''}`} aria-expanded={on} aria-label={label} title={n === 0 ? 'Not assigned. Drag it onto the outline' : `Assigned to ${n} ${n === 1 ? 'place' : 'places'}`}
      onPointerDown={e => tool.start(e, node)} onClick={e => { if (!dragJustEnded()) tool.light(node.id, e.currentTarget) }}
    >
      {n}
    </button>
  )
}
