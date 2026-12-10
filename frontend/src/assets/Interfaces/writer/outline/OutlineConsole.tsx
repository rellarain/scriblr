import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { OutlineNode } from '../../../../api/types'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { ChevronDownIcon, ChevronRightIcon, DraftIcon, GripIcon, PencilIcon, PlusIcon } from '../../../icons'
import { buildChildIndex, chaptersOfBook } from '../outlineTree'
import { AutoTextarea, DeleteControl, Placeholder } from '../shared'
import { useNodeDnd } from '../useNodeDnd'
import { useNodeKeys } from '../../../../lib/nodeKeys'
import { useWordCounts } from '../useWordCounts'
import { formatWords } from '../wordCount'
import { outlineSat, stripeColorCss } from '../../../../theme/bookColors'
import { useStoredState } from '../storage'
import HueSlider from '../HueSlider'
import BookScope from '../BookScope'
import LevelPanel from '../levels/LevelPanel'
import { LevelDots } from '../LevelDots'
import { systemForBook } from '../timeSystem'
import { placedInChapters } from '../../../../lib/shelfAnalytics'
import { V2_FEATURES } from '../../../../features'
import GoalField from './GoalField'
import BookGoals from './BookGoals'
import BookPublish from './BookPublish'
import DraftStats from './DraftStats'
import { PreviewFormatFields } from './PreviewFormatFields'
import OutlineCards from './OutlineCards'
import { PlotlinesSection } from './PlotlinesSection'
import { stat, structureOfBook, type BookStructure } from './outlineModel'

// The Outline console (the four consoles, R4: wui-v1.md, The four consoles): the project's series, books, arcs and chapters as nested cards that
// fold, no tiles. Its head: + Series, + Book, and the circles that fold a whole level (series, books, arcs) and show every card's synopsis.
//   A series, a book or an arc opens its own editor in place, under its header (its pencil; one at a time): a series' and an arc's summary, colour
//   and Delete; a book's summary, colour, time system, chapter and word goals, Plotlines, goals and deadlines, stats, preview formatting,
//   Publish (WUI v2) and Delete.
//   A chapter, chosen, opens its outline: its acts, scenes and moments as cards (OutlineCards.tsx: their fields, cast, items, the plotpoints
//   placed on them, its free draft) with + Act; its pencil expands the chapter's own editor above them (summary, colour, Plotlines, Delete); its
//   Write button opens it in the Draft. The chosen chapter is the Writer's (the Draft and Review show it too).
// Cards are reordered and moved by their grips (a book into or out of a series, an arc into another book, a chapter into another arc or book).
// Only a scene or a moment takes a plotpoint dragged from the Plot console.

type Kind = OutlineNode['kind']
const LISTED: Record<string, Kind[]> = { root: ['series', 'book'], series: ['book'], book: ['arc', 'chapter'], arc: ['chapter'] }
const listedUnder = (parent: OutlineNode | undefined): Kind[] => LISTED[parent ? parent.kind : 'root'] ?? []
interface Place { structure: BookStructure | undefined; book: OutlineNode | undefined; bookName: string }

// Folds are remembered per card: a series and an arc start open, a book folded (until a chapter in it is chosen).
function useOutlineFolds() {
  const [openMap, setOpenMap] = useStoredState<Record<string, boolean>>('scriblr.writer.outline.folds', {})
  return {
    isOpen: (node: OutlineNode): boolean => openMap[node.id] ?? node.kind !== 'book',
    setOpen: (id: string, open: boolean) => setOpenMap(prev => (prev[id] === open ? prev : { ...prev, [id]: open })),
    setMany: (ids: string[], open: boolean) => setOpenMap(prev => ({ ...prev, ...Object.fromEntries(ids.map(id => [id, open])) })),
  }
}

// A book's editor, open in place under its header.
function BookPanel({ w, book, chapters, words, nodeWords }: { w: WriterWorkspace; book: OutlineNode; chapters: OutlineNode[]; words: number; nodeWords: Record<string, number> }) {
  const timeSystems = w.activeProject?.settings.timeSystems ?? []
  const ids = useMemo(() => new Set(chapters.map(c => c.id)), [chapters])
  const placed = useMemo(() => placedInChapters(w.outlineNodes, w.plotNodes).filter(p => ids.has(p.chapterId)).length, [w.outlineNodes, w.plotNodes, ids])
  const name = book.title.trim() || 'this book'
  return (
    <div className="wrOutlineEditor" role="region" aria-label={`${name}: its editor`}>
      <label className="wrOutlineField">
        <span className="wrLabel">Synopsis</span>
        <AutoTextarea className="wrProjSummary" rows={2} placeholder="What is this book about?" aria-label="Book synopsis" value={book.synopsis} onChange={text => w.updateOutlineNode(book.id, { synopsis: text })} />
      </label>
      <HueSlider label="Book colour" className="wrNodeHue wrProjHue" {...w.hueSliderOf(book)} />
      {timeSystems.length > 1 && (
        <label className="wrOutlineField">
          <span className="wrLabel">Time system</span>
          <select className="wrField" aria-label="Time system" value={systemForBook(timeSystems, book).id} onChange={e => w.updateOutlineNode(book.id, { timeSystemId: e.target.value })}>
            {timeSystems.map(sys => <option key={sys.id} value={sys.id}>{sys.name}</option>)}
          </select>
        </label>
      )}
      <div className="wrProjGoals">
        <GoalField label="Chapter target" current={chapters.length} goal={book.chapterCountTarget} onChange={n => w.updateOutlineNode(book.id, { chapterCountTarget: n })} />
        <GoalField label="Word goal" current={words} goal={book.wordCountGoal} onChange={n => w.updateOutlineNode(book.id, { wordCountGoal: n })} />
      </div>
      <PlotlinesSection w={w} node={book} />
      <details className="wrOutlineFold">
        <summary>Goals and deadlines</summary>
        <BookGoals w={w} book={book} nodeWords={nodeWords} />
      </details>
      <details className="wrOutlineFold">
        <summary>Stats<small>{stat(chapters.length, 'chapter')} · {formatWords(words)} · {stat(placed, 'plotpoint')} placed</small></summary>
        <DraftStats book={book} chapters={chapters} nodeWords={nodeWords} settings={w.activeProject?.settings} />
      </details>
      <details className="wrOutlineFold">
        <summary>Preview formatting</summary>
        <PreviewFormatFields w={w} book={book} />
      </details>
      {/* Publishing to readers comes in a later version (features.ts); it publishes the open book. */}
      {V2_FEATURES && w.activeBookId === book.id && <BookPublish w={w} />}
      <div className="wrOutlineEditorFoot">
        <DeleteControl tone="dark" message={`Delete ${name}${chapters.length ? ' and everything in it' : ''}?`} onConfirm={() => w.deleteOutlineNode(book.id)} />
      </div>
    </div>
  )
}

export default function OutlineConsole({ w }: { w: WriterWorkspace }) {
  const index = useMemo(() => buildChildIndex(w.outlineNodes), [w.outlineNodes])
  const nodeById = useMemo(() => new Map(w.outlineNodes.map(n => [n.id, n])), [w.outlineNodes])
  const dnd = useNodeDnd(w, { accepts: (dragged, parentId) => listedUnder(parentId ? nodeById.get(parentId) : undefined).includes(dragged.kind) })
  const counts = useWordCounts(w.activeProjectId)
  const fold = useOutlineFolds()
  // The series, book or arc whose editor is open (one at a time), and whether the chosen chapter's own editor is expanded above its outline.
  const [editing, setEditing] = useState<string | null>(null)
  const [chapterEditor, setChapterEditor] = useStoredState<boolean>('scriblr.writer.outline.chapterEditor', false)
  const [synopses, setSynopses] = useStoredState<boolean>('scriblr.writer.outline.synopses', false)
  const kidsOf = (parent: OutlineNode | undefined) => (index.get(parent ? parent.id : null) ?? []).filter(n => listedUnder(parent).includes(n.kind))
  const rootItems = kidsOf(undefined)
  const plotDrag = { dragId: w.plotDragId, placementId: w.plotDragPlacementId, setDragId: w.setPlotDragId }

  const bookNumber = useMemo(() => new Map(w.books.map((b, i) => [b.id, i + 1])), [w.books])
  const seriesNumber = new Map(rootItems.filter(n => n.kind === 'series').map((s, i) => [s.id, i + 1]))
  const structures = useMemo(() => new Map(w.books.map(b => [b.id, structureOfBook(index, b.id)])), [w.books, index])
  const above = (id: string): OutlineNode[] => {
    const out: OutlineNode[] = []
    for (let at = nodeById.get(nodeById.get(id)?.parentId ?? ''), guard = 0; at && guard < 8; at = at.parentId ? nodeById.get(at.parentId) : undefined, guard += 1) out.push(at)
    return out
  }
  const bookOf = (node: OutlineNode) => (node.kind === 'book' ? node : above(node.id).find(n => n.kind === 'book'))

  // A chapter chosen anywhere (here, the Draft, Review) shows: its book, arc and series unfold and its card comes into view.
  const rootRef = useRef<HTMLDivElement>(null)
  const chosen = w.activeChapterId
  useEffect(() => {
    if (!chosen) return
    fold.setMany(above(chosen).map(n => n.id), true)
    rootRef.current?.querySelector(`[data-node="${chosen}"]`)?.scrollIntoView?.({ block: 'nearest' })
    // Only a newly chosen chapter counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen])
  // A book opened from elsewhere (its spine on a shelf) unfolds and opens its editor.
  const opened = w.activeChapterId === null ? w.activeBookId : null
  useEffect(() => {
    if (!opened) return
    fold.setMany([opened, ...above(opened).map(n => n.id)], true)
    setEditing(opened)
    rootRef.current?.querySelector(`[data-node="${opened}"]`)?.scrollIntoView?.({ block: 'nearest' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened])

  // A new node goes where it belongs; one added inside a folded card unfolds it, so the new card is on view.
  const add = (parentId: string | null, kind: Kind, afterId?: string) => {
    if (parentId) fold.setOpen(parentId, true)
    return w.addOutlineNode(parentId, kind, {}, afterId)
  }
  const addAct = (chapterId: string) => w.addOutlineNode(chapterId, 'act')

  // Keyboard shortcuts (lib/nodeKeys.ts), as on the project outline: series and loose books are the top list, then each card's own.
  const parentOf = (id: string) => { const p = nodeById.get(id)?.parentId; return p ? nodeById.get(p) : undefined }
  const parentSibling = (id: string): { parent: OutlineNode; kind: Kind } | null => {
    const parent = parentOf(id)
    return parent && parent.kind !== 'chapter' ? { parent, kind: parent.kind } : null
  }
  const keys = useNodeKeys({
    parentOf: id => parentOf(id)?.id ?? null,
    siblingsOf: id => kidsOf(parentOf(id)).map(n => n.id),
    isEmpty: id => { const n = nodeById.get(id); return !n || (n.title.trim() === '' && n.synopsis.trim() === '' && (index.get(id) ?? []).length === 0) },
    createSibling: id => { const n = nodeById.get(id); return n ? add(n.parentId, n.kind, id) : null },
    createParentSibling: id => { const up = parentSibling(id); return up ? add(up.parent.parentId, up.kind, up.parent.id) : null },
    canCreateParentSibling: id => parentSibling(id) !== null,
    createChild: id => { const n = nodeById.get(id); if (!n || n.kind === 'chapter') return null; return add(id, n.kind === 'series' ? 'book' : 'chapter') },
    canCreateChild: id => { const kind = nodeById.get(id)?.kind; return kind === 'series' || kind === 'book' || kind === 'arc' },
    remove: id => (nodeById.get(id)?.kind === 'series' ? w.deleteSeries(id) : w.deleteOutlineNode(id)),
  })

  const colours = (node: OutlineNode) => ({
    '--wr-node-color': stripeColorCss(w.levelHueOf(node), outlineSat(node.kind)),
    ...(node.kind === 'series' ? { '--wr-node-tint': w.levelTintOf(node) } : {}),
  } as CSSProperties)
  const grip = (id: string) => (
    <span className="wrGrip" aria-label="Drag to reorder" title="Drag to reorder" {...dnd.gripProps(id)}><GripIcon size={14} /></span>
  )
  const foldButton = (node: OutlineNode, label: string, open: boolean) => (
    <button type="button" className="wrIconBtn" aria-expanded={open} aria-label={`${open ? 'Collapse' : 'Expand'} ${label}`} title={`${open ? 'Fold' : 'Unfold'} the ${node.kind}`} onClick={() => fold.setOpen(node.id, !open)}>
      {open ? <ChevronDownIcon size={15} /> : <ChevronRightIcon size={15} />}
    </button>
  )
  const editButton = (node: OutlineNode, label: string) => (
    <button
      type="button" className={`wrIconBtn${editing === node.id ? ' on' : ''}`} aria-expanded={editing === node.id} aria-label={`Edit ${label}`}
      title={editing === node.id ? `Close the ${node.kind}'s editor` : `Open the ${node.kind}'s editor`} onClick={() => setEditing(editing === node.id ? null : node.id)}
    >
      <PencilIcon size={15} />
    </button>
  )
  const addButton = (parentId: string, kind: Kind, label: string) => <button type="button" className="wrSmallBtn" onClick={() => add(parentId, kind)}><PlusIcon size={13} /> {label}</button>
  const hue = (node: OutlineNode, label: string) => <HueSlider label={`${label} colour`} className="wrNodeHue wrProjHue" {...w.hueSliderOf(node)} />
  const summary = (node: OutlineNode, label: string, placeholder: string) => (
    <AutoTextarea className="wrProjSummary" placeholder={placeholder} aria-label={`${label} summary`} rows={1} value={node.synopsis} keyField onChange={text => w.updateOutlineNode(node.id, { synopsis: text })} />
  )
  const stats = (items: string[]) => <div className="wrProjStats">{items.map(item => <span key={item}>{item}</span>)}</div>
  // The synopsis, read only, under a card that is not being edited (the head's circle shows them all).
  const synopsis = (node: OutlineNode) => (synopses && editing !== node.id && node.synopsis.trim() !== '' ? <p className="wrOutlineSynopsis">{node.synopsis}</p> : null)

  function frame(node: OutlineNode, name: string, label: string, placeholder: string, tools: ReactNode, body: ReactNode, extraClass = '') {
    return (
      <div key={node.id} data-node={node.id} data-knode={node.id} className={dnd.cardClass(`wrProjCard wrProj${node.kind[0].toUpperCase()}${node.kind.slice(1)} wrOutlineCard${extraClass}`, node.id)} style={colours(node)}>
        <div className="wrProjTop">
          {grip(node.id)}
          <div className="wrProjTitle">
            <span className="wrProjNumber">{name}</span>
            <input
              className={node.kind === 'series' ? 'wrProjInput wrProjInput--series' : 'wrProjInput'} value={node.title} placeholder={placeholder} data-kf=""
              aria-label={`${label} title`} onChange={e => w.updateOutlineNode(node.id, { title: e.target.value })}
            />
          </div>
          <span className="wrProjActions">{tools}</span>
        </div>
        {body}
      </div>
    )
  }

  function chapterCard(chapter: OutlineNode, place: Place) {
    const n = place.structure?.numbers.chapter.get(chapter.id) ?? 0
    const name = `Chapter ${n}`
    const label = `${place.bookName}, ${name}`
    const totals = place.structure?.totalsOfChapter.get(chapter.id) ?? { act: 0, scene: 0, moment: 0 }
    const inside = (index.get(chapter.id) ?? []).length
    const active = chapter.id === w.activeChapterId
    const book = place.book
    return frame(chapter, name, label, 'Chapter title', (
      <>
        {active
          ? (
            <button
              type="button" className={`wrIconBtn${chapterEditor ? ' on' : ''}`} aria-expanded={chapterEditor} aria-label={`${name}'s editor`}
              title={chapterEditor ? 'Fold the chapter’s editor' : 'Expand the chapter’s editor'} onClick={() => setChapterEditor(!chapterEditor)}
            >
              <PencilIcon size={15} />
            </button>
          )
          : <button type="button" className="wrIconBtn" aria-label={`Open ${label.toLowerCase()}`} title="Open its outline" onClick={() => w.selectChapter(chapter.id)}><ChevronRightIcon size={15} /></button>}
        <button type="button" className="wrIconBtn" aria-label={`Write ${label.toLowerCase()}`} title="Write it in the Draft" onClick={() => w.openChapter(chapter.id)}><DraftIcon size={15} /></button>
      </>
    ), (
      <>
        {stats([stat(totals.act, 'act'), stat(totals.scene, 'scene'), stat(totals.moment, 'moment'), formatWords(counts.nodes[chapter.id] ?? 0)])}
        {synopsis(chapter)}
        {active && chapterEditor && (
          <div className="wrOutlineEditor" role="region" aria-label={`${name}: its editor`}>
            {summary(chapter, label, 'Chapter synopsis')}
            {hue(chapter, label)}
            <PlotlinesSection w={w} node={chapter} />
            <div className="wrOutlineEditorFoot">
              <DeleteControl tone="dark" message={`Delete ${name}${inside ? ' and everything in it' : ''}?`} onConfirm={() => w.deleteOutlineNode(chapter.id)} />
            </div>
          </div>
        )}
        {active && book && (
          // The chapter's outline, in its book's colours, as the Book level drew it.
          <BookScope book={book} code={w.levelHueOf(book)} flow>
            <LevelPanel level="outline" size="max" headerless title={name} className="wrChapterOutline" hue={w.levelHueOf(book)} onPromote={() => {}} onSetSize={() => {}}>
              <div onKeyDown={e => e.stopPropagation()}>
                <OutlineCards w={w} book={book} counts={counts} chapterId={chapter.id} plotDrag={plotDrag} />
              </div>
              <div className="wrCardFoot wrCardFoot--tools">
                <span className="wrCardFootLeft">
                  <button type="button" className="wrSmallBtn wrSmallBtn--light" onClick={() => addAct(chapter.id)}><PlusIcon size={13} /> Act</button>
                </span>
              </div>
            </LevelPanel>
          </BookScope>
        )}
      </>
    ), active ? ' wrProjChapter--active' : '')
  }

  function arcCard(arc: OutlineNode, place: Place) {
    const n = place.structure?.numbers.arc.get(arc.id) ?? 0
    const name = `Arc ${n}`
    const label = `${place.bookName}, ${name}`
    const chapters = kidsOf(arc)
    const open = fold.isOpen(arc)
    return frame(arc, name, label, 'Arc title', <>{editButton(arc, label.toLowerCase())}{foldButton(arc, label.toLowerCase(), open)}</>, (
      <>
        {stats([stat(chapters.length, 'chapter'), formatWords(counts.nodes[arc.id] ?? 0)])}
        {synopsis(arc)}
        {editing === arc.id && (
          <div className="wrOutlineEditor" role="region" aria-label={`${name}: its editor`}>
            {summary(arc, label, 'Arc summary')}
            {hue(arc, label)}
            <div className="wrOutlineEditorFoot">
              <DeleteControl tone="dark" message={`Delete ${name}${chapters.length ? ` and its ${stat(chapters.length, 'chapter')}` : ''}?`} onConfirm={() => w.deleteOutlineNode(arc.id)} />
            </div>
          </div>
        )}
        {open && (
          <>
            {dnd.children(arc.id, chapters, c => chapterCard(c, place))}
            <div className="wrProjFoot">{addButton(arc.id, 'chapter', 'Chapter')}</div>
          </>
        )}
      </>
    ))
  }

  function bookCard(book: OutlineNode) {
    const n = bookNumber.get(book.id) ?? 0
    const name = `Book ${n}`
    const place: Place = { structure: structures.get(book.id), book, bookName: name }
    const chapters = chaptersOfBook(w.outlineNodes, book.id)
    const words = counts.books[book.id] ?? 0
    const open = fold.isOpen(book)
    return frame(book, name, name, 'Book title', <>{editButton(book, `book ${n}`)}{foldButton(book, `book ${n}`, open)}</>, (
      <>
        {stats([stat(chapters.length, 'chapter'), formatWords(words)])}
        {synopsis(book)}
        {editing === book.id && <BookPanel w={w} book={book} chapters={chapters} words={words} nodeWords={counts.nodes} />}
        {open && (
          <>
            {dnd.children(book.id, kidsOf(book), k => (k.kind === 'arc' ? arcCard(k, place) : chapterCard(k, place)))}
            <div className="wrProjFoot">{addButton(book.id, 'arc', 'Arc')}{addButton(book.id, 'chapter', 'Chapter')}</div>
          </>
        )}
      </>
    ))
  }

  function seriesCard(series: OutlineNode) {
    const n = seriesNumber.get(series.id) ?? 0
    const name = `Series ${n}`
    const books = kidsOf(series)
    const open = fold.isOpen(series)
    return frame(series, name, name, 'Series title', <>{editButton(series, `series ${n}`)}{foldButton(series, `series ${n}`, open)}</>, (
      <>
        {stats([stat(books.length, 'book')])}
        {synopsis(series)}
        {editing === series.id && (
          <div className="wrOutlineEditor" role="region" aria-label={`${name}: its editor`}>
            {summary(series, name, 'Series summary')}
            {hue(series, name)}
            <div className="wrOutlineEditorFoot">
              <DeleteControl tone="dark" message={`Delete ${name}?${books.length ? ' Its books stay.' : ''}`} onConfirm={() => w.deleteSeries(series.id)} />
            </div>
          </div>
        )}
        {open && (
          <>
            {dnd.children(series.id, books, bookCard)}
            <div className="wrProjFoot">{addButton(series.id, 'book', 'Book')}</div>
          </>
        )}
      </>
    ))
  }

  const render = (node: OutlineNode): ReactNode => {
    if (node.kind === 'series') return seriesCard(node)
    if (node.kind === 'book') return bookCard(node)
    const book = bookOf(node)
    const place: Place = { structure: book && structures.get(book.id), book, bookName: book ? `Book ${bookNumber.get(book.id) ?? 0}` : 'Book' }
    return node.kind === 'arc' ? arcCard(node, place) : chapterCard(node, place)
  }

  // The head's circles: fold every series, book or arc at once (lit while any is open), and show every card's synopsis.
  const ofKind = (kind: Kind) => w.outlineNodes.filter(n => n.kind === kind)
  const levelDot = (kind: Kind, plural: string) => {
    const nodes = ofKind(kind)
    const open = nodes.some(n => fold.isOpen(n))
    return { key: kind, plural, foldable: nodes.length, open, onClick: () => fold.setMany(nodes.map(n => n.id), !open) }
  }
  if (w.outlineStatus === 'loading') return <p className="wrMuted">Loading the outline…</p>
  return (
    <div className="wrOutlineConsole" ref={rootRef}>
      <div className="wrOutlineHead">
        <span className="wrProjHeadActions">
          <button type="button" className="wrSmallBtn" onClick={() => add(null, 'series')}><PlusIcon size={13} /> Series</button>
          <button type="button" className="wrSmallBtn" onClick={() => add(null, 'book')}><PlusIcon size={13} /> Book</button>
        </span>
        <LevelDots
          groupLabel="Fold a whole level"
          levels={[levelDot('series', 'series'), levelDot('book', 'books'), levelDot('arc', 'arcs')]}
          desc={{ on: synopses, disabled: !w.outlineNodes.some(n => n.synopsis.trim() !== ''), noun: 'synopses', onClick: () => setSynopses(!synopses) }}
        />
      </div>
      {rootItems.length === 0 && <Placeholder title="Outline" body="No books yet. Add a book or a series to begin." />}
      <div className="wrProjStack" onKeyDown={keys.onKeyDown}>
        {dnd.children(null, rootItems, render)}
      </div>
    </div>
  )
}
