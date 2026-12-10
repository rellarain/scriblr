import { useMemo, useState, type DragEvent, type ReactNode } from 'react'
import type { OutlineNode } from '../../../../api/types'
import type { WordCounts } from '../../../../api/draftFetch'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { ChevronDownIcon, ChevronRightIcon, GripIcon, PlusIcon } from '../../../icons'
import { useNodeKeys } from '../../../../lib/nodeKeys'
import { buildChildIndex, descendantsOf } from '../outlineTree'
import { DeleteControl } from '../shared'
import { useOutlineOpen } from './useOutlineOpen'
import { PlotpointTile } from '../PlotpointTile'
import { hasTime, systemForBook } from '../timeSystem'
import { useNodeDnd } from '../useNodeDnd'
import { formatWords } from '../wordCount'
import { pointsByTarget, placementNumber } from '../plotPlacement'
import { outlinePositions } from '../plotTree'
import { stat, structureOfBook } from './outlineModel'
import { SceneFields } from './SceneFields'
import { SceneItemCount, SceneItems } from '../items/SceneItems'

// A plotpoint being dragged from an open plotline or the Draft's plot pane (or one of its placements, from another card) onto a card: a plotpoint dropped on a card is
// placed there once more; a placement (`placementId`) dropped on a card moves to it.
export interface PlotDrag {
  dragId: string | null
  placementId?: string | null
  setDragId: (id: string | null, placementId?: string | null) => void
}

// Drop what is being dragged on an outline node.
export function dropPlotpoint(w: WriterWorkspace, plotDrag: PlotDrag, targetId: string) {
  if (!plotDrag.dragId) return
  if (plotDrag.placementId) w.movePlotpointPlacement(plotDrag.dragId, plotDrag.placementId, targetId)
  else w.placePlotpoint(plotDrag.dragId, targetId)
}

// What a node may hold one level down.
const CHILD_KIND: Partial<Record<OutlineNode['kind'], OutlineNode['kind']>> = { arc: 'chapter', chapter: 'act', act: 'scene', scene: 'moment' }
// Only these take a plotpoint (see plotPlacement.placeValue).
// Only a scene or a moment takes a plotpoint (the four consoles, R1 and R4).
const TAKES_PLOTPOINTS = new Set<OutlineNode['kind']>(['scene', 'moment'])

const KIND_WORD: Partial<Record<OutlineNode['kind'], string>> = { arc: 'Arc', chapter: 'Chapter', act: 'Act', scene: 'Scene', moment: 'Moment' }

// What an open chapter holds, as nested, editable cards: its acts hold scenes and its scenes hold moments (the arcs and
// chapters themselves, with their headers, are the Outline console's cards, outline/OutlineConsole.tsx, which shows this under the open chapter's header).
// Cards are reordered and moved by dragging their grip; plotpoints dragged from an open plotline (the Plot console) land on a scene or a
// moment and are boxed inside it; every card has a word count (the draft's) and a quiet trash icon
// that asks to confirm.
export function OutlineCards({ w, book, counts, plotDrag, chapterId }: {
  w: WriterWorkspace
  book: OutlineNode
  counts: WordCounts
  plotDrag: PlotDrag
  // The chapter shown (the open one); none shows a prompt to pick one.
  chapterId: string | null
}) {
  // Each card takes what the editor shows under it: the book arcs and chapters, an arc its chapters, a chapter its acts ...
  const dnd = useNodeDnd(w, {
    accepts: (dragged, parentId) => {
      const parent = parentId ? w.outlineNodes.find(n => n.id === parentId) : undefined
      if (!parent) return false
      return parent.kind === 'book' ? dragged.kind === 'arc' || dragged.kind === 'chapter' : CHILD_KIND[parent.kind] === dragged.kind
    },
  })
  const index = useMemo(() => buildChildIndex(w.outlineNodes), [w.outlineNodes])
  const nodeById = useMemo(() => new Map(w.outlineNodes.map(n => [n.id, n])), [w.outlineNodes])
  const { numbers, scenesOfChapter, chapterOf } = useMemo(() => structureOfBook(index, book.id), [index, book.id])
  const pointsByNode = useMemo(() => pointsByTarget(w.plotNodes), [w.plotNodes])
  const positions = useMemo(() => outlinePositions(w.outlineNodes), [w.outlineNodes])
  const [plotOverId, setPlotOverId] = useState<string | null>(null)
  const fold = useOutlineOpen()
  const isOpen = (n: OutlineNode) => fold.isOpen(n.id)
  const setOpen = fold.setOpen
  const system = useMemo(() => systemForBook(w.activeProject?.settings.timeSystems ?? [], book), [w.activeProject, book])
  const words = (id: string) => counts.nodes[id] ?? 0

  // ---- keyboard shortcuts (lib/nodeKeys.ts): the book's own arcs and chapters are the top level ----
  const parentNode = (id: string) => {
    const parent = nodeById.get(nodeById.get(id)?.parentId ?? '')
    return parent && parent.id !== book.id ? parent : undefined
  }
  const addChild = (parentId: string, kind: OutlineNode['kind']) => {
    setOpen(parentId, true)
    return w.addOutlineNode(parentId, kind)
  }
  const keys = useNodeKeys({
    parentOf: id => parentNode(id)?.id ?? null,
    siblingsOf: id => (index.get(nodeById.get(id)?.parentId ?? null) ?? []).filter(n => !n.freeDraft).map(n => n.id),
    isEmpty: id => {
      const n = nodeById.get(id)
      if (!n) return true
      if ((index.get(id) ?? []).length > 0 || (pointsByNode.get(id)?.length ?? 0) > 0) return false
      return [n.title, n.synopsis, n.location ?? '', n.action ?? ''].every(t => t.trim() === '') && !hasTime(n.timeValue)
    },
    createSibling: id => {
      const n = nodeById.get(id)
      return n ? w.addOutlineNode(n.parentId, n.kind, {}, id) : null
    },
    // moment -> a new scene after its scene, scene -> a new act, act -> a new chapter, chapter in an arc -> a new arc.
    createParentSibling: id => {
      const parent = parentNode(id)
      return parent ? w.addOutlineNode(parent.parentId, parent.kind, {}, parent.id) : null
    },
    canCreateParentSibling: id => Boolean(parentNode(id)),
    createChild: id => {
      const child = CHILD_KIND[nodeById.get(id)?.kind ?? 'moment']
      return child ? addChild(id, child) : null
    },
    canCreateChild: id => Boolean(CHILD_KIND[nodeById.get(id)?.kind ?? 'moment']),
    remove: id => w.deleteOutlineNode(id),
  })

  // ---- plain render functions (not components): a component defined in here would remount its inputs on every keystroke ----
  const grip = (id: string) => (
    <span className="wrGrip wrGrip--light" aria-label="Drag to reorder" title="Drag to reorder" {...dnd.gripProps(id)}>
      <GripIcon size={14} />
    </span>
  )

  const cardClass = (base: string, id: string) =>
    `${dnd.cardClass(base, id)}${plotOverId === id ? ' wrOutlineCard--plotOver' : ''}`

  // While a plotpoint is being dragged, a scene or moment card takes it (places it here).
  const dropProps = (node: OutlineNode) => {
    if (!plotDrag.dragId || !TAKES_PLOTPOINTS.has(node.kind)) return {}
    return {
      onDragOver: (e: DragEvent) => { e.preventDefault(); e.stopPropagation(); if (plotOverId !== node.id) setPlotOverId(node.id) },
      onDragLeave: () => setPlotOverId(prev => (prev === node.id ? null : prev)),
      onDrop: (e: DragEvent) => {
        e.preventDefault(); e.stopPropagation()
        dropPlotpoint(w, plotDrag, node.id)
        plotDrag.setDragId(null)
        setPlotOverId(null)
      },
    }
  }

  // The placements boxed inside a card; the x takes one away (the plotpoint stays in its plotline).
  const boxed = (node: OutlineNode) => {
    const list = pointsByNode.get(node.id)
    if (!list || list.length === 0) return null
    return (
      <div className="wrCardPoints">
        {list.map(({ point: p, placement }) => (
          <PlotpointTile
            key={placement.id} w={w} point={p} placement={placement} variant="placed" position={placementNumber(p, placement.id, positions)}
            dragging={plotDrag.dragId === p.id && plotDrag.placementId === placement.id}
            unassignTitle="Take this placement away" onUnassign={() => w.unplacePlotpoint(p.id, placement.id)}
            drag={{
              onDragStart: e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', p.id); plotDrag.setDragId(p.id, placement.id) },
              onDragEnd: () => plotDrag.setDragId(null),
            }}
          />
        ))}
      </div>
    )
  }

  const chevron = (node: OutlineNode, open: boolean, label: string) => (
    <button
      type="button" className="wrNodeToggle" aria-expanded={open} aria-label={`${open ? 'Collapse' : 'Expand'} ${label}`}
      onClick={() => setOpen(node.id, !open)}
    >
      {open ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}
    </button>
  )

  const addButton = (parent: OutlineNode, kind: OutlineNode['kind']) => (
    <button type="button" className="wrSmallBtn wrSmallBtn--light" onClick={() => addChild(parent.id, kind)}>
      <PlusIcon size={13} /> {KIND_WORD[kind]}
    </button>
  )

  // A card's footer: an add button for what it holds, its word count, and the trash at the right.
  const footer = (node: OutlineNode, add: OutlineNode['kind'] | null, deleteMessage: string) => (
    <div className="wrCardFoot">
      <span className="wrCardFootLeft">
        {add && addButton(node, add)}
        <span className="wrWordCount">{formatWords(words(node.id))}</span>
      </span>
      <DeleteControl message={deleteMessage} onConfirm={() => w.deleteOutlineNode(node.id)} />
    </div>
  )

  const childrenOf = (node: OutlineNode) => (index.get(node.id) ?? []).filter(k => !k.freeDraft)

  function renderNode(node: OutlineNode): ReactNode {
    const kids = childrenOf(node)
    const inside = descendantsOf(index, node.id)
    const common = { 'data-node': node.id, 'data-knode': node.id }

    if (node.kind === 'moment') {
      const n = numbers.moment.get(node.id)
      // The grip is centred down the left of the card; the first row previews the synopsis with the number at the right,
      // the second is the synopsis input.
      return (
        <div key={node.id} {...common} className={cardClass('wrMomentCard wrMomentCard--outline wrOutlineCard', node.id)} {...dropProps(node)}>
          {grip(node.id)}
          <div className="wrMomentCol">
            <div className="wrMomentTop">
              <span className="wrMomentPreview">{node.synopsis}</span>
              <span className="wrNodeLabel wrNodeLabel--moment">Moment {n}</span>
            </div>
            <input
              className="wrOutlineInput" placeholder="Moment synopsis" value={node.synopsis} data-kf=""
              onChange={e => w.updateOutlineNode(node.id, { synopsis: e.target.value })}
            />
            {boxed(node)}
            {footer(node, null, `Delete Moment ${n}?`)}
          </div>
        </div>
      )
    }

    if (node.kind === 'scene') {
      const n = numbers.scene.get(node.id)
      const scenes = scenesOfChapter.get(chapterOf.get(node.id) ?? '') ?? []
      const open = isOpen(node)
      return (
        <div key={node.id} {...common} className={cardClass('wrSceneCard wrOutlineCard', node.id)} {...dropProps(node)}>
          <div className="wrSceneHead">
            <span className="wrNodeHandle">{grip(node.id)}{chevron(node, open, `Scene ${n}`)}<span className="wrNodeLabel">Scene {n}</span></span>
            <SceneFields w={w} scene={node} scenes={scenes} system={system} />
          </div>
          {boxed(node)}
          {open && <SceneItems projectId={w.activeProjectId} outline={w.outlineNodes} scene={node} scenes={scenes} onShowProject={w.showProject} />}
          {open && dnd.children(node.id, kids, renderNode)}
          {open
            ? footer(node, 'moment', `Delete Scene ${n}${kids.length ? ` and its ${kids.length} ${kids.length === 1 ? 'moment' : 'moments'}` : ''}?`)
            : <div className="wrCardFoot"><span className="wrWordCount">{stat(kids.length, 'moment')} · {formatWords(words(node.id))}<SceneItemCount projectId={w.activeProjectId} outline={w.outlineNodes} scene={node} scenes={scenes} /></span></div>}
        </div>
      )
    }

    if (node.kind === 'act') {
      const n = numbers.act.get(node.id)
      const open = isOpen(node)
      return (
        <div key={node.id} {...common} className={cardClass('wrActCard wrOutlineCard', node.id)} {...dropProps(node)}>
          <div className="wrActHead">
            <span className="wrNodeHandle">{grip(node.id)}{chevron(node, open, `Act ${n}`)}<span className="wrNodeLabel">Act {n}</span></span>
            <input
              className="wrOutlineInput" placeholder="Act title" value={node.title} data-kf=""
              onChange={e => w.updateOutlineNode(node.id, { title: e.target.value })}
            />
          </div>
          {boxed(node)}
          {open && dnd.children(node.id, kids, renderNode)}
          {open
            ? footer(node, 'scene', `Delete Act ${n}${inside.length ? ' and everything in it' : ''}?`)
            : <div className="wrCardFoot"><span className="wrWordCount">{stat(kids.length, 'scene')} · {formatWords(words(node.id))}</span></div>}
        </div>
      )
    }

    return null
  }

  // What the chapter holds: the plotpoints placed on it, its free draft's words, then its acts. (Its header and footer are the contents'.)
  function renderChapter(chapter: OutlineNode): ReactNode {
    const free = (index.get(chapter.id) ?? []).find(k => k.freeDraft)
    return (
      <>
        {boxed(chapter)}
        {free && words(free.id) > 0 && (
          <div className="wrFreeCard wrFreeCard--readonly" data-testid="free-draft-card">
            <span className="wrNodeLabel">Free draft</span>
            <span className="wrWordCount">{formatWords(words(free.id))}</span>
          </div>
        )}
        {dnd.children(chapter.id, childrenOf(chapter), renderNode)}
      </>
    )
  }

  const chapter = chapterId ? nodeById.get(chapterId) : undefined
  return (
    <div className="wrOutlineCards" onKeyDown={keys.onKeyDown}>
      {chapter && chapter.kind === 'chapter'
        ? renderChapter(chapter)
        : <p className="wrPageMuted">{w.activeBookChapters.length === 0 ? 'No chapters yet. Add one in the contents to begin.' : 'Pick a chapter in the contents to outline it.'}</p>}
    </div>
  )
}

export default OutlineCards
