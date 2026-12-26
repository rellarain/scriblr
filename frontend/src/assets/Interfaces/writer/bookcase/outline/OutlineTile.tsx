import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { OutlineNode, OutlineNodeKind } from '../../../../../api/types'
import { focusNodeField, useNodeKeys } from '../../../../../lib/nodeKeys'
import { setKv } from '../../../../../settings/settingsStore'
import { CalendarIcon, ClockIcon, CloseIcon, PlusIcon, ShelfIcon } from '../../../../icons'
import { elementNodeId } from '../../plotElements'
import { TIMELINE_TAB } from '../../timeline/TimelinePane'
import TimelineTile from '../../shelf/TimelineTile'
import { useStoredState } from '../../storage'
import { hasTime } from '../../timeSystem'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { dropClass, useAssigning } from '../plot/assignTool'
import { useRowDrag } from '../rowDrag'
import { KIND_NAME, addable, goesInto } from './levels'
import OutlineRow from './OutlineRow'
import OutlineSpines from './OutlineSpines'
import { useOutlineDesk } from './useOutlineDesk'
import './outline.scss'

interface Shown { node: OutlineNode; depth: number }

// The Outline tile: the project's books along the top, and under them the book chosen: its arcs and chapters, and beside those the chapter chosen with what is in it.
// Every row opens to change it there; in a narrow tile the chapter is under the book, each scrolling on its own. Timeline shows the chapters as they happen instead.
export interface OutlineTileProps {
  w: WriterWorkspace
  onPlot: (id: string) => void
  // A first lower level is about to go under a node (null: the project gets its first book) that has `words` of its own. Says whether the text is to be cut into it
  // instead, and then nothing is added here.
  onSplit?: (parentId: string | null, kind: OutlineNodeKind, words: number, seriesId?: string | null) => boolean
  // The desk (desk/outline/OutlineTab.tsx): a node whose editor is asked for from elsewhere (the Draft); `n` goes up with each asking.
  edit?: { id: string; n: number } | null
  // The desk (D7), assigning by checkboxes: the plotline whose editor is open in the Plot (every book, arc and chapter here has a tick for it), and
  // the Plot told of the book, arc or chapter whose editor is open here.
  tickLine?: string | null
  onEditing?: (id: string | null) => void
  // The desk (D7): the Grid (the chapters down, the plotlines across) asks for a plot node to be shown.
}
export default function OutlineTile({ w, onPlot, onSplit }: OutlineTileProps) {
  const assign = useAssigning()!
  const ix = assign.index
  const d = useOutlineDesk(w, ix, onPlot)
  const [view, setView] = useStoredState<'shelf' | 'time'>('scriblr.writer.bookcase.outlineView', 'shelf')
  // The rows said to be open or shut. The book, and the chapter in its own list, are open by themselves while nothing is in them yet.
  const [rows, setRows] = useState<Record<string, boolean>>({})
  const box = useRef<HTMLDivElement>(null)
  const naming = useRef<string | null>(null)
  const picked = ix.byId.get(w.pickedId ?? '')
  const chain = ix.chain(w.pickedId)
  const book = chain.find(n => n.kind === 'book'), chapter = chain.find(n => n.kind === 'chapter')
  const isOpen = (n: OutlineNode, pane: 'book' | 'chapter') => rows[`${pane}:${n.id}`] ?? (n.kind === pane && ix.kids(n.id).length === 0)
  const setOpen = (pane: 'book' | 'chapter', id: string, open: boolean) => setRows(prev => ({ ...prev, [`${pane}:${id}`]: open }))
  const paneOf = (kind: OutlineNodeKind | undefined): 'book' | 'chapter' => (kind === 'act' || kind === 'scene' || kind === 'moment' ? 'chapter' : 'book')

  const flagged = useMemo(() => new Set(d.flags.flags.filter(f => !f.resolvedAt).flatMap(f => [f.tree === 'outline' ? f.nodeId : null, f.scope === 'passage' ? f.chapterId : null]).filter((x): x is string => !!x)), [d.flags.flags])

  // ---- adding, and naming what was added
  const opened = (id: string, kind: OutlineNodeKind) => { naming.current = id; setOpen(paneOf(kind), id, true) }
  useEffect(() => {
    const id = naming.current
    if (!id || !ix.byId.has(id)) return
    naming.current = null
    const t = setTimeout(() => focusNodeField(id, 'first'), 0)
    return () => clearTimeout(t)
  })
  const add = (parentId: string, kind: OutlineNodeKind): string | null => {
    if (ix.kids(parentId).length === 0 && onSplit?.(parentId, kind, d.words(parentId))) return null
    const id = w.addOutlineNode(parentId, kind)
    opened(id, kind)
    return id
  }
  // A chapter of the book goes into its last arc, if it has arcs.
  const addTo = (bookId: string, kind: OutlineNodeKind) => add(kind === 'chapter' ? ix.kids(bookId).filter(n => n.kind === 'arc').slice(-1)[0]?.id ?? bookId : bookId, kind)

  // ---- moving
  const nodeOf = (id: string | null | undefined) => (id ? ix.byId.get(id) : undefined)
  // Into the row it is dropped on when that is a level above and it is not there already, else beside it.
  const into = (id: string, row: string) => { const n = nodeOf(id), t = nodeOf(row); return !!n && !!t && goesInto(n.kind, t.kind) }
  const beside = (n: OutlineNode, t: OutlineNode) => { const p = nodeOf(t.parentId); return !!p && goesInto(n.kind, p.kind) && t.kind !== 'book' }
  const drag = useRowDrag({
    scope: '[data-outline]', into,
    can: (id, at) => { const n = nodeOf(id), t = nodeOf(at.row); return !!n && !!t && (into(id, t.id) || beside(n, t)) && !ix.chain(t.id).some(x => x.id === id) },
    onDrop: (id, at) => {
      const n = nodeOf(id), t = nodeOf(at.row)
      if (!n || !t) return
      if (into(id, t.id)) { w.moveOutlineNodeInto(id, t.id, null); return }
      const list = ix.kids(t.parentId).filter(x => x.id !== id)
      w.moveOutlineNodeInto(id, t.parentId, at.after ? list[list.findIndex(x => x.id === t.id) + 1]?.id ?? null : t.id)
    },
  })
  const gripKey = (e: KeyboardEvent, n: OutlineNode) => {
    const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
    if (!by) return
    e.preventDefault()
    const list = ix.kids(n.parentId), i = list.findIndex(x => x.id === n.id), to = i + by
    if (to >= 0 && to < list.length) { w.moveOutlineNodeInto(n.id, n.parentId, by < 0 ? list[to].id : list[to + 1]?.id ?? null); return }
    // Past the end of its arc, into the next one.
    const parent = nodeOf(n.parentId), around = ix.kids(parent?.parentId ?? null).filter(x => x.kind === parent?.kind), next = parent && around[around.findIndex(x => x.id === parent.id) + by]
    if (next && goesInto(n.kind, next.kind)) w.moveOutlineNodeInto(n.id, next.id, by > 0 ? ix.kids(next.id)[0]?.id ?? null : null)
  }

  // ---- the keys (lib/nodeKeys.ts), in a row that is open: Enter the next of its kind, Shift+Enter one in it, Ctrl+Enter the next of what it is in
  const keys = useNodeKeys({
    parentOf: id => { const p = nodeOf(nodeOf(id)?.parentId); return p && p.kind !== 'book' && p.kind !== 'series' ? p.id : null },
    siblingsOf: id => ix.kids(nodeOf(id)?.parentId ?? null).map(n => n.id),
    isEmpty: id => { const n = nodeOf(id); return !n || (ix.kids(id).length === 0 && !(d.points.get(id)?.length) && d.words(id) === 0 && !n.title.trim() && !n.synopsis.trim() && !(n.placeIds ?? []).length && !hasTime(n.time)) },
    createSibling: id => { const n = nodeOf(id); if (!n || n.kind === 'series') return null; const made = w.addOutlineNode(n.parentId, n.kind, {}, id); if (n.kind === 'book') w.pickOutline(made); opened(made, n.kind); return made },
    createChild: id => { const n = nodeOf(id), kind = n && addable(n.kind, d.used).slice(-1)[0]; return n && kind ? (n.kind === 'book' ? addTo(id, kind) : add(id, kind)) : null },
    canCreateChild: id => { const n = nodeOf(id); return !!n && addable(n.kind, d.used).length > 0 },
    createParentSibling: id => { const p = nodeOf(nodeOf(id)?.parentId); if (!p || p.kind === 'series') return null; const made = w.addOutlineNode(p.parentId, p.kind, {}, p.id); if (p.kind === 'chapter') w.pickOutline(made); opened(made, p.kind); return made },
    canCreateParentSibling: id => { const p = nodeOf(nodeOf(id)?.parentId); return !!p && p.kind !== 'series' },
    remove: id => w.deleteOutlineNode(id),
    focusNode: (id, which) => { const n = nodeOf(id); if (n) setOpen(paneOf(n.kind), id, true); return focusNodeField(id, which) },
  })

  // ---- what is listed
  const under = (id: string, depth: number): Shown[] => ix.kids(id).flatMap(n => [{ node: n, depth }, ...under(n.id, depth + 1)])
  const bookRows: Shown[] = book ? ix.kids(book.id).flatMap(n => [{ node: n, depth: 0 }, ...(n.kind === 'arc' ? ix.kids(n.id).map(c => ({ node: c, depth: 1 })) : [])]) : []
  const row = ({ node, depth }: Shown, pane: 'book' | 'chapter') => (
    <OutlineRow
      key={node.id} d={d} node={node} depth={depth} open={isOpen(node, pane)} chosen={node.id === picked?.id || (pane === 'book' && node.id === chapter?.id)} flagged={flagged.has(node.id)}
      dropping={dropClass(assign, node.id)} hint={drag.hint(node.id)} onOpen={() => setOpen(pane, node.id, !isOpen(node, pane))}
      onPick={() => (node.kind === 'arc' ? setOpen(pane, node.id, !isOpen(node, pane)) : w.pickOutline(node.id))}
      onAdd={() => { const kind = addable(node.kind, d.used)[0]; if (!kind) return; if (node.kind === 'chapter') w.pickOutline(node.id); add(node.id, kind) }}
      onGrip={e => drag.start(e, node.id)} onGripKey={e => gripKey(e, node)}
    />
  )
  const books = w.outlineNodes.some(n => n.kind === 'book')
  const head = (title: string, kinds: OutlineNodeKind[], to: OutlineNode, onClose?: () => void) => (
    <div className="bkRow">
      <span className="bkLab bkGrow">{title}</span>
      {kinds.map(k => <button key={k} type="button" className="bkBtn" onClick={() => (to.kind === 'book' ? addTo(to.id, k) : add(to.id, k))}><PlusIcon size={13} /> {KIND_NAME[k]}</button>)}
      {onClose && <button type="button" className="bkIcon" aria-label="Close the chapter outline" title="Close the chapter outline" onClick={onClose}><CloseIcon size={14} /></button>}
    </div>
  )
  const views = (
    <div className="bkPlotHead"><div className="bkSeg" role="group" aria-label="View">
      <button type="button" aria-pressed={view === 'shelf'} onClick={() => setView('shelf')}><ShelfIcon size={14} /> Shelf</button>
      <button type="button" aria-pressed={view === 'time'} onClick={() => setView('time')}><ClockIcon size={14} /> Timeline</button>
    </div>
    {/* Everything with a time, not only the chapters: the Timeline element's lanes (ST10). */}
    {view === 'time' && <button type="button" className="bkBtn bkTimelineLink" onClick={() => { setKv(TIMELINE_TAB, 'lanes'); onPlot(elementNodeId('timeline')) }}><CalendarIcon size={14} /> The Timeline element</button>}
    </div>
  )
  if (view === 'time') return <div className="bkOutline">{views}<div className="bkPane bkEdit bkTimeline"><TimelineTile w={w} /></div></div>
  return (
    <div ref={box} className="bkOutline" data-outline="" onKeyDown={keys.onKeyDown}>
      {views}
      <OutlineSpines d={d} onAdded={id => { naming.current = id }} onFirst={seriesId => !w.outlineNodes.some(n => n.kind === 'book') && !!onSplit?.(null, 'chapter', d.words(w.outlineNodes.find(n => n.freeDraft && n.parentId === null)?.id ?? ''), seriesId)} />
      {!book && <p className="bkNote">{books ? 'Choose a book to see its arcs and chapters.' : 'No books yet. Add one when you are ready: what you have written so far can be cut into its chapters.'}</p>}
      {book && (
        <div className={chapter ? 'bkPanes bkPanes--two' : 'bkPanes'}>
          <div className="bkPane" key={book.id}>
            {head('Book outline', addable('book', d.used), book)}
            {row({ node: book, depth: 0 }, 'book')}
            {bookRows.map(r => row(r, 'book'))}
            {bookRows.length === 0 && <p className="bkSoft">No chapters yet.</p>}
          </div>
          {chapter && (
            <div className="bkPane bkPane--node" key={chapter.id}>
              {head('Chapter outline', addable('chapter', d.used), chapter, () => w.pickOutline(book.id))}
              {row({ node: chapter, depth: 0 }, 'chapter')}
              {under(chapter.id, 0).map(r => row(r, 'chapter'))}
              {ix.kids(chapter.id).length === 0 && <p className="bkSoft">{addable('chapter', d.used).length ? 'Nothing in it yet.' : 'Acts, scenes and moments are switched on in Project settings.'}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
