import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import type { OutlineNode, OutlineNodeKind, UnitStatus } from '../../../../../api/types'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { focusNodeField } from '../../../../../lib/nodeKeys'
import { stripeColorCss } from '../../../../../theme/bookColors'
import { ChevronDownIcon, ChevronRightIcon, CloseIcon, FlagIcon, GridViewIcon, GripIcon, MoveToIcon, PencilIcon, PlusIcon, StackIcon } from '../../../../icons'
import { shelfGroups } from '../../outlineTree'
import { useStoredState } from '../../storage'
import { KIND_NAME, goesInto } from '../../bookcase/outline/levels'
import NodeForm from '../../bookcase/outline/NodeForm'
import OutlineSpines from '../../bookcase/outline/OutlineSpines'
import { useOutlineDesk, type OutlineDesk } from '../../bookcase/outline/useOutlineDesk'
import { LINE_LEVELS, chaptersOf } from '../../bookcase/plot/assigning'
import TickBox from '../plot/TickBox'
import { tickOf } from '../plot/ticks'
import { dropClass, placeName, useAssigning } from '../../bookcase/plot/assignTool'
import { useRowDrag } from '../../bookcase/rowDrag'
import { useDeskSide } from '../Desk'
import ChapterCards, { CARDS_W } from './ChapterCards'
import Grid from './Grid'
import { nodeStatus, type StatusFacts } from './deskStatus'
import BeatMarks from '../guides/BeatMarks'
import GuidePicker from '../guides/GuidePicker'
import { useBookGuide, useGuides } from '../guides/useGuides'
import UnitStatusMark, { UnitStatusField, unitStatusLabel } from './UnitStatusMark'
import '../../bookcase/outline/outline.scss'
import './outlineTab.scss'

// How much wider the side is while an editor is open beside the list.
export const EDITOR_W = 360
const nf = (n: number) => n.toLocaleString('en-US')
// "Chapter 4", "Scene 2": what a node is called beside its title.
export const rowLabel = (d: OutlineDesk, node: OutlineNode) => {
  const whole = placeName(d.ix, { ...node, title: '' } as OutlineNode)
  const last = whole.includes(', ') ? whole.slice(whole.lastIndexOf(', ') + 2) : whole
  return node.kind === 'arc' ? `Arc ${d.ix.kids(node.parentId).filter(n => n.kind === 'arc').findIndex(n => n.id === node.id) + 1}` : last.charAt(0).toUpperCase() + last.slice(1)
}

export interface OutlineTabProps {
  w: WriterWorkspace
  onPlot: (id: string) => void
  // A first lower level is about to go under a node (null: the project gets its first book) that has `words` of its own. Says whether the text is to be cut into it
  // instead, and then nothing is added here.
  onSplit?: (parentId: string | null, kind: OutlineNodeKind, words: number, seriesId?: string | null) => boolean
  // A node whose editor is asked for from elsewhere (the Draft); `n` goes up with each asking.
  edit?: { id: string; n: number } | null
  // Assigning by checkboxes (D7): the plotline whose editor is open in the Plot (every book, arc and chapter here has a tick for it), and the Plot told
  // of the book, arc or chapter whose editor is open here.
  tickLine?: string | null
  onEditing?: (id: string | null) => void
}

// The desk's Outline tab (the Writer as a desk, D3): the structure and order. The project's books along the top; under them the book chosen, its
// arcs (each folding) and its chapters, and nothing lower: acts, scenes and moments are in the Draft, which the outline is the container of. A press
// on a chapter (or on the book's own line) shows it in the Draft. A node's pencil opens its editor beside the list, the side widening over the Draft
// for it. A chapter's cards (ChapterCards.tsx: its acts, scenes and moments, without their text) open there too. Under the chapters wait the loose scenes:
// scenes written before they have a chapter, put into one from here.
export default function OutlineTab({ w, onPlot, onSplit, edit, tickLine = null, onEditing }: OutlineTabProps) {
  const assign = useAssigning()!
  const ix = assign.index
  const d = useOutlineDesk(w, ix, onPlot)
  const side = useDeskSide()
  const projectId = w.activeProjectId ?? ''
  // The arcs folded shut, and whether the loose scenes show, kept for each project.
  const [shut, setShut] = useStoredState<Record<string, boolean>>(`scriblr.writer.desk.outline.shut.${projectId}`, {})
  const [editing, setEditing] = useState<string | null>(null)
  // The chapter whose cards are open beside the list (an editor opened from a card lies over them until it is closed).
  const [cards, setCards] = useState<string | null>(null)
  const [placing, setPlacing] = useState<string | null>(null)
  // The Grid of the book chosen (D7): it has the Draft's whole room, and an editor or a chapter's cards opened meanwhile lie over it.
  const [grid, setGrid] = useState(false)
  const naming = useRef<string | null>(null)
  const picked = ix.byId.get(w.pickedId ?? ''), chain = ix.chain(w.pickedId)
  const book = chain.find(n => n.kind === 'book'), chapter = chain.find(n => n.kind === 'chapter')
  const editingNode = editing ? ix.byId.get(editing) : undefined
  const cardsNode = cards ? ix.byId.get(cards) : undefined
  const nodeOf = (id: string | null | undefined) => (id ? ix.byId.get(id) : undefined)

  // ---- the editor, beside the list in the widened side
  const openEditor = (id: string, name = false) => { setEditing(id); if (name) naming.current = id; side?.setWide(side.own + EDITOR_W) }
  const closeEditor = () => { setEditing(null); side?.setWide(cardsNode && side ? side.own + CARDS_W : grid ? 'full' : null) }
  const openCards = (id: string) => { setEditing(null); setCards(id); side?.setWide(side.own + CARDS_W) }
  const closeCards = () => { setCards(null); if (!editing) side?.setWide(grid ? 'full' : null) }
  const openGrid = () => { setEditing(null); setCards(null); setGrid(true); side?.setWide('full') }
  const closeGrid = () => { setGrid(false); if (!editing && !cards) side?.setWide(null) }
  // The side brought back to its column from its own button, or the node gone: the editor closes.
  const wide = side ? side.wide : undefined
  useEffect(() => { if (wide === null) { if (editing) setEditing(null); if (cards) setCards(null); if (grid) setGrid(false) } }, [wide]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (editing && !editingNode) closeEditor() })
  useEffect(() => { if (cards && !cardsNode) closeCards() })
  // A series is chosen from its name among the spines: its settings are its editor.
  const seriesId = picked?.kind === 'series' ? picked.id : null
  useEffect(() => { if (seriesId) openEditor(seriesId); else if (editingNode?.kind === 'series') closeEditor() }, [seriesId]) // eslint-disable-line react-hooks/exhaustive-deps
  // An editor asked for from the Draft (a container's menu: an act, a scene, a moment).
  const asked = edit?.n ?? 0
  useEffect(() => { if (asked && edit && ix.byId.has(edit.id)) openEditor(edit.id) }, [asked]) // eslint-disable-line react-hooks/exhaustive-deps
  // D7, assigning by checkboxes. The Plot is told of the book, arc or chapter being edited here; and while a plotline is edited there, every book,
  // arc and chapter here has a tick for it.
  const ticking = editingNode && LINE_LEVELS.includes(editingNode.kind) ? editingNode.id : null
  useEffect(() => { onEditing?.(ticking) }, [ticking]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onEditing?.(null), []) // eslint-disable-line react-hooks/exhaustive-deps
  const line = tickLine ? w.plotNodeById.get(tickLine) : undefined
  const lineName = line ? line.title.trim() || 'this plotline' : ''
  const tick = (node: OutlineNode, label: string) => (line && LINE_LEVELS.includes(node.kind) && !node.loose
    ? <TickBox tick={tickOf(ix, line.id, node.id)} label={`${lineName}: relevant to ${label}`} onPress={() => w.tickPlot(line.id, node.id)} />
    : null)
  // What was just added is named first.
  useEffect(() => {
    const id = naming.current
    if (!id || editing !== id || !ix.byId.has(id)) return
    naming.current = null
    // (Not taken back by the next drawing: the side widening draws again at once.)
    setTimeout(() => focusNodeField(id, 'first'), 0)
  })

  // ---- adding. A level switches on where it is first used: there is no trip to the project's settings.
  const ensureLevel = (kind: OutlineNodeKind) => {
    if (!(w.activeProject?.settings.outlineLevels ?? []).includes(kind)) void w.switchLevel(kind, true).catch(() => {})
  }
  const add = (parentId: string, kind: OutlineNodeKind, patch: Partial<OutlineNode> = {}): string | null => {
    // (A first lower level under a node already written in: its text is offered to be cut into it instead.)
    if (!patch.loose && ix.kids(parentId).every(n => n.loose) && onSplit?.(parentId, kind, d.words(parentId))) return null
    ensureLevel(kind)
    return w.addOutlineNode(parentId, kind, patch)
  }
  const addChapter = () => {
    if (!book) return
    // A chapter of the book goes into its last arc, if it has arcs.
    const id = add(ix.kids(book.id).filter(n => n.kind === 'arc').slice(-1)[0]?.id ?? book.id, 'chapter')
    if (id) { w.pickOutline(id); openEditor(id, true) }
  }
  const addArc = () => { const id = book ? add(book.id, 'arc') : null; if (id) openEditor(id, true) }
  const addLoose = () => {
    const id = book ? add(book.id, 'scene', { loose: true }) : null
    if (id) { setShut(prev => ({ ...prev, loose: false })); w.pickOutline(id) }
  }
  const place = (sceneId: string, chapterId: string) => { setPlacing(null); w.moveOutlineNodeInto(sceneId, chapterId, null, { loose: false }) }

  // ---- moving: a chapter into an arc or beside another, an arc beside another, a loose scene into a chapter
  const into = (id: string, row: string) => { const n = nodeOf(id), t = nodeOf(row); return !!n && !!t && !t.loose && goesInto(n.kind, t.kind) }
  const beside = (n: OutlineNode, t: OutlineNode) => {
    if (n.loose || t.loose) return !!n.loose && !!t.loose
    const p = nodeOf(t.parentId)
    return !!p && goesInto(n.kind, p.kind)
  }
  const drag = useRowDrag({
    scope: '[data-outline]', into,
    can: (id, at) => { const n = nodeOf(id), t = nodeOf(at.row); return !!n && !!t && (into(id, t.id) || beside(n, t)) && !ix.chain(t.id).some(x => x.id === id) },
    onDrop: (id, at) => {
      const n = nodeOf(id), t = nodeOf(at.row)
      if (!n || !t) return
      if (into(id, t.id)) { w.moveOutlineNodeInto(id, t.id, null, n.loose ? { loose: false } : undefined); return }
      const list = ix.kids(t.parentId).filter(x => x.id !== id)
      w.moveOutlineNodeInto(id, t.parentId, at.after ? list[list.findIndex(x => x.id === t.id) + 1]?.id ?? null : t.id)
    },
  })
  const gripKey = (e: KeyboardEvent, n: OutlineNode) => {
    const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
    if (!by) return
    e.preventDefault()
    const list = ix.kids(n.parentId).filter(x => !!x.loose === !!n.loose), i = list.findIndex(x => x.id === n.id), to = i + by
    if (to >= 0 && to < list.length) { w.moveOutlineNodeInto(n.id, n.parentId, by < 0 ? list[to].id : list[to + 1]?.id ?? null); return }
    // Past the end of its arc, into the next one.
    const parent = nodeOf(n.parentId), around = ix.kids(parent?.parentId ?? null).filter(x => x.kind === parent?.kind), next = parent && around[around.findIndex(x => x.id === parent.id) + by]
    if (next && goesInto(n.kind, next.kind)) w.moveOutlineNodeInto(n.id, next.id, by > 0 ? ix.kids(next.id)[0]?.id ?? null : null)
  }

  // ---- what is listed
  const facts: StatusFacts = { ix, words: d.words, points: id => d.points.get(id)?.length ?? 0, flags: d.flags.flags }
  const flagged = useMemo(() => new Set(d.flags.flags.filter(f => !f.resolvedAt).flatMap(f => [f.tree === 'outline' ? f.nodeId : null, f.scope === 'passage' ? f.chapterId : null]).filter((x): x is string => !!x)), [d.flags.flags])
  const inBook = book ? ix.kids(book.id) : []
  const parts = inBook.filter(n => !n.loose), loose = inBook.filter(n => n.loose)
  const chapters = book ? chaptersOf(ix, book.id) : []
  // The project's guide laid over this book: a chapter weighs the words it is to have, or its words once they pass that (or when it has no goal).
  const guides = useGuides(), guideId = w.activeProject?.settings.guideId || null
  const bookGuide = useBookGuide(guideId, chapters.map(c => ({ id: c.id, weight: Math.max(d.words(c.id), d.goalOf(c)) })))
  const bookNumber = book ? shelfGroups(w.outlineNodes).flatMap(g => g.books).findIndex(b => b.id === book.id) + 1 : 0
  const fold = (id: string) => setShut(prev => ({ ...prev, [id]: !prev[id] }))
  const tools = (node: OutlineNode, label: string) => (
    <>
      {tick(node, label)}
      {node.kind === 'chapter' && <button type="button" className="bkIcon bkPTool" aria-pressed={cards === node.id} aria-label={`The cards of ${label}`} title="Its cards: its acts, scenes and moments" onClick={() => (cards === node.id ? closeCards() : openCards(node.id))}><StackIcon size={13} /></button>}
      <button type="button" className="bkIcon bkPTool" aria-pressed={editing === node.id} aria-label={`Edit ${label}`} title="Edit" onClick={() => (editing === node.id ? closeEditor() : openEditor(node.id))}><PencilIcon size={13} /></button>
      <button type="button" className="bkIcon bkPTool bkGrip" aria-label={`Move ${label}: drag it, or use the up and down keys`} title="Drag to move it" onPointerDown={(e: PointerEvent<HTMLElement>) => drag.start(e, node.id)} onKeyDown={e => gripKey(e, node)}><GripIcon size={12} /></button>
    </>
  )
  const row = (node: OutlineNode, depth: number) => {
    // (A loose scene has no number in the book: it is told apart by its place among the loose ones.)
    const label = node.loose ? `Loose scene ${loose.findIndex(n => n.id === node.id) + 1}` : rowLabel(d, node)
    const title = node.title.trim(), on = node.id === picked?.id || node.id === chapter?.id
    const classes = `dkoRow dkoRow--${node.loose ? 'loose' : node.kind}${on ? ' dkoRow--on' : ''}${dropClass(assign, node.id)}${drag.hint(node.id)}`
    const style = { marginLeft: depth * 14, borderLeftColor: stripeColorCss(w.levelHueOf(node)) }
    if (node.kind === 'arc') {
      const open = !shut[node.id], inside = ix.kids(node.id).filter(n => n.kind === 'chapter')
      return (
        <div key={node.id} role="listitem">
          <div className={classes} data-row={node.id} data-drop={node.id} style={style}>
            <button type="button" className="dkoLead" aria-expanded={open} aria-label={`${open ? 'Fold' : 'Unfold'} ${label}`} title={open ? 'Fold' : 'Unfold'} onClick={() => fold(node.id)}>{open ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}</button>
            <button type="button" className="dkoName" title={title || undefined} onClick={() => fold(node.id)}>{title || <i>Untitled arc</i>}</button>
            <span className="bkNum dkoWords">{inside.length === 1 ? '1 chapter' : `${inside.length} chapters`}</span>
            {tools(node, label)}
          </div>
          {open && inside.length > 0 && <div className="dkoRows" role="list" aria-label={`Chapters of ${label}`}>{inside.map(c => row(c, depth + 1))}</div>}
        </div>
      )
    }
    const { status, byHand } = nodeStatus(facts, node), words = d.words(node.id), goal = node.kind === 'chapter' ? d.goalOf(node) : 0
    const number = node.kind === 'chapter' ? String(chapters.findIndex(c => c.id === node.id) + 1) : ''
    return (
      <div key={node.id} role="listitem">
        {node.kind === 'chapter' && <div style={{ marginLeft: depth * 14 }}><BeatMarks guide={bookGuide} chapterId={node.id} name={label} className="dkoBeats" /></div>}
        <div className={classes} data-row={node.id} data-drop={node.id} style={style}>
          <span className="dkoLead"><UnitStatusMark status={status} label={unitStatusLabel(status, byHand)} /></span>
          <button type="button" className="dkoName" aria-current={on || undefined} aria-label={title ? `${label}: ${title}` : label} title={title || undefined} onClick={() => w.pickOutline(node.id)}>{number && <b>{number}</b>}{title || <i>Untitled</i>}</button>
          {flagged.has(node.id) && <span role="img" aria-label="Has a note" title="Has a note"><FlagIcon size={12} /></span>}
          <span className="bkNum dkoWords" title={goal ? `${nf(words)} of ${nf(goal)} words` : `${nf(words)} words`}>{nf(words)}</span>
          {node.loose && <button type="button" className="bkIcon bkPTool" aria-expanded={placing === node.id} aria-label={`Put ${title || 'this scene'} into a chapter`} title="Put it into a chapter" disabled={chapters.length === 0} onClick={() => setPlacing(placing === node.id ? null : node.id)}><MoveToIcon size={13} /></button>}
          {tools(node, label)}
        </div>
        {node.loose && placing === node.id && (
          <select className="dkoPlace" autoFocus aria-label={`The chapter ${title || 'this scene'} goes into`} value="" onChange={e => { if (e.target.value) place(node.id, e.target.value) }} onBlur={() => setPlacing(null)} onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); setPlacing(null) } }}>
            <option value="">Put it into&hellip;</option>
            {chapters.map((c, i) => <option key={c.id} value={c.id}>{`Chapter ${i + 1}${c.title.trim() ? `: ${c.title.trim()}` : ''}`}</option>)}
          </select>
        )}
      </div>
    )
  }
  const books = w.outlineNodes.some(n => n.kind === 'book')
  const bookTitle = book ? book.title.trim() || 'Untitled book' : ''
  const status: { status: UnitStatus; byHand: boolean } | null = editingNode ? nodeStatus(facts, editingNode) : null

  return (
    <div className={editingNode || cardsNode || (grid && book) ? 'dko dko--editing' : 'dko'} data-outline="" style={side ? ({ '--dko-own': `${side.own}px` } as CSSProperties) : undefined}>
      <div className="dkoList">
        <OutlineSpines
          d={d} onLevel={ensureLevel} onAdded={id => openEditor(id, true)}
          onFirst={seriesId0 => !books && !!onSplit?.(null, 'chapter', d.words(w.outlineNodes.find(n => n.freeDraft && n.parentId === null)?.id ?? ''), seriesId0)}
        />
        {!book && <p className="bkNote">{books ? 'Choose a book to see its arcs and chapters.' : 'No books yet. Add one when you are ready: what you have written so far can be cut into its chapters.'}</p>}
        {book && (
          <div className="dkoBody" key={book.id}>
            {line && <p className="dkTickSay" role="status">Where <b>{lineName}</b> is relevant: tick the book, its arcs or its chapters.</p>}
            <div className="dkoHeadRow">
              <button type="button" className="dkoHead bkLab" aria-current={picked?.id === book.id || undefined} title="Show the whole book in the Draft" onClick={() => w.pickOutline(book.id)}>{`Book ${bookNumber} \u00b7 ${bookTitle}`}</button>
              <span className="bkNum dkoWords" title="Words in its chapters">{d.goalOf(book) ? `${nf(d.words(book.id))} / ${nf(d.goalOf(book))}` : nf(d.words(book.id))}</span>
              {tick(book, bookTitle)}
              <button type="button" className="bkIcon" aria-pressed={grid} aria-label={`The Grid of ${bookTitle}`} title="The Grid: its chapters down, its plotlines across" onClick={() => (grid ? closeGrid() : openGrid())}><GridViewIcon size={13} /></button>
              <button type="button" className="bkIcon" aria-pressed={editing === book.id} aria-label={`Edit ${bookTitle}`} title="Edit the book" onClick={() => (editing === book.id ? closeEditor() : openEditor(book.id))}><PencilIcon size={13} /></button>
            </div>
            <GuidePicker guides={guides} value={guideId} onChange={id => void w.setGuide(id)} />
            {bookGuide?.guide.about && <p className="dkGuideSays">{bookGuide.guide.about}</p>}
            {parts.length > 0 ? <div className="dkoRows" role="list" aria-label="Arcs and chapters">{parts.map(n => row(n, 0))}</div> : <p className="bkSoft">No chapters yet.</p>}
            <div className="bkRow">
              <button type="button" className="bkBtn" onClick={addChapter}><PlusIcon size={13} /> {KIND_NAME.chapter}</button>
              <button type="button" className="bkBtn" onClick={addArc}><PlusIcon size={13} /> {KIND_NAME.arc}</button>
            </div>
            <div className="dkoLoose">
              <div className="dkoRow dkoRow--head">
                <button type="button" className="dkoLead" aria-expanded={!shut.loose} aria-label={`${shut.loose ? 'Show' : 'Hide'} the loose scenes`} onClick={() => fold('loose')}>{shut.loose ? <ChevronRightIcon size={14} /> : <ChevronDownIcon size={14} />}</button>
                <button type="button" className="dkoName" onClick={() => fold('loose')}>Loose scenes</button>
                <span className="bkNum dkoWords">{loose.length}</span>
                <button type="button" className="bkIcon" aria-label="Add a loose scene" title="A scene to write now and put into a chapter later" onClick={addLoose}><PlusIcon size={14} /></button>
              </div>
              {!shut.loose && (loose.length > 0
                ? <div className="dkoRows" role="list" aria-label="Loose scenes">{loose.map(n => row(n, 1))}</div>
                : <p className="bkSoft dkoLooseNone">A scene written before it has a chapter waits here.</p>)}
            </div>
          </div>
        )}
      </div>
      {grid && book && !cardsNode && !editingNode && <Grid w={w} ix={ix} book={book} guide={bookGuide} onPlot={onPlot} onClose={closeGrid} />}
      {cardsNode && !editingNode && <ChapterCards key={cardsNode.id} w={w} chapter={cardsNode} name={rowLabel(d, cardsNode)} guide={bookGuide} onPlot={onPlot} onEdit={id => openEditor(id)} onClose={closeCards} />}
      {editingNode && (
        <section
          className="dkoPane" aria-label={`${rowLabel(d, editingNode)}: editor`} data-knode={editingNode.id}
          onKeyDown={e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); closeEditor() } }}
        >
          <div className="bkRow">
            <span className="bkLab bkGrow">{rowLabel(d, editingNode)}</span>
            <button type="button" className="bkIcon" aria-label="Close the editor" title="Close the editor (Escape)" onClick={closeEditor}><CloseIcon size={14} /></button>
          </div>
          <NodeForm
            key={editingNode.id} d={d} node={editingNode}
            status={status && <UnitStatusField node={editingNode} status={status.status} byHand={status.byHand} onSet={next => w.updateOutlineNode(editingNode.id, { status: next })} />}
          />
        </section>
      )}
    </div>
  )
}
