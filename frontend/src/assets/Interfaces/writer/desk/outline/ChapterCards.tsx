import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { OutlineNode } from '../../../../../api/types'
import { ChevronDownIcon, CloseIcon } from '../../../../icons'
import { useDraftsHere } from '../../bookcase/draft/DraftsProvider'
import { chapterRows, rowNames } from '../../bookcase/draft/pages'
import { usePlotBeside } from '../../bookcase/draft/usePlotBeside'
import { usedLevels } from '../../bookcase/outline/levels'
import { takesPlotpoint } from '../../bookcase/plot/assigning'
import { dropClass, useAssigning } from '../../bookcase/plot/assignTool'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import Container, { AddInto, type ContainerActs } from '../draft/Container'
import { boxesOf, everyBox, isBox, type Box } from '../draft/containers'
import { headPoint, pointActs } from '../draft/headPoints'
import MenuButton, { MenuRoot, type MenuItem } from '../draft/DeskMenu'
import { useDraftView, useFolds, VIEW_PARTS } from '../draft/useDraftView'
import { useBoxDrag, useHeads } from '../draft/useHeads'
import { useTreeKeys } from '../draft/useTreeKeys'
import BeatMarks from '../guides/BeatMarks'
import type { BookGuide } from '../guides/useGuides'
import '../draft/deskDraft.scss'

// How much wider the side is while a chapter's cards are open beside the list.
export const CARDS_W = 500

// A chapter's cards (the Writer as a desk, D4): its acts, scenes and moments as stacked and nested cards, one chapter at a time, in the Outline's side widened
// over the Draft. A card is the node's head, the same as over its text in the Draft (the same parts, chosen by the same View menu), with no text: titles
// and summaries are typed here, cards are moved by their grips, and the grip's menu holds what the keys do in the Draft.
export default function ChapterCards({ w, chapter, name, guide = null, onPlot, onEdit, onClose }: {
  w: WriterWorkspace
  chapter: OutlineNode
  // "Chapter 2".
  name: string
  // The project's guide laid over the chapter's book (D11): the beats that begin in this chapter and the stretches it is inside.
  guide?: BookGuide | null
  onPlot: (id: string) => void
  // A card's own editor (its place, its time, its notes): it takes the cards' place until it is closed.
  onEdit: (id: string) => void
  onClose: () => void
}) {
  const assign = useAssigning()!, ix = assign.index
  const drafts = useDraftsHere(), { need } = drafts
  const root = useRef<HTMLDivElement>(null)
  const rows = useMemo(() => chapterRows(ix, chapter), [ix, chapter])
  useEffect(() => { need([chapter.id]) }, [chapter.id, need])
  const names = useMemo(() => rowNames(ix, rows), [ix, rows])
  const { points } = usePlotBeside(w, ix, rows)
  const heads = useHeads(w, ix, rows, points)
  const [dview, setDview] = useDraftView()
  const folds = useFolds(w.activeProjectId ?? '')
  const used = useMemo(() => usedLevels(w.activeProject?.settings.outlineLevels, w.outlineNodes), [w.activeProject?.settings.outlineLevels, w.outlineNodes])
  const [said, setSaid] = useState<{ text: string; undo?: { label: string; run: () => void } } | null>(null)
  useEffect(() => { if (!said) return undefined; const t = setTimeout(() => setSaid(null), said.undo ? 20_000 : 6000); return () => clearTimeout(t) }, [said])

  const focusHead = (id: string) => setTimeout(() => { const el = root.current?.querySelector<HTMLInputElement>(`[data-row="${id.replace(/["\\]/g, '\\$&')}"] > .dkcHead .dkcTitle`); el?.focus(); el?.select() }, 0)
  const keys = useTreeKeys({
    w, ix, used, points: id => (points.get(id) ?? []).map(p => p.point.id), caretIn: () => null,
    focus: id => { folds.open(ix.chain(id).map(n => n.id)); focusHead(id) }, head: focusHead, say: (text, undo) => setSaid({ text, undo }), hush: () => setSaid(null),
  })
  const drag = useBoxDrag(ix, keys, '[data-cards]')
  const acts: ContainerActs = {
    patch: (id, change) => w.updateOutlineNode(id, change), fold: id => folds.toggle(id), key: (id, pressed) => { keys.key(id, pressed) }, add: (parentId, kind) => keys.add(parentId, kind),
    down: () => {}, edit: onEdit, openPlot: onPlot, pin: () => {}, unpin: () => {}, showPin: () => {}, grip: drag.start, dragged: drag.dragged, hint: drag.hint,
    ...pointActs(() => ({ w, ix, onEdit, named: nodeId => { const n = ix.byId.get(nodeId); return n ? heads.named(n, chapter.id) : [] } })),
  }
  const view = { ...dview, text: false }
  const tops = boxesOf(rows), inner = everyBox(tops).filter(b => b.node.id !== chapter.id).map(b => b.node.id)
  const box = (b: Box, top: boolean): ReactNode => {
    const n = b.node, st = heads.status(n), parent = n.parentId ? ix.byId.get(n.parentId) : undefined, leaf = b.kids.length === 0
    return (
      <Container
        key={n.id} node={n} name={names.get(n.id) ?? ''} root={top} leaf={leaf} into={top ? null : parent?.kind ?? null} status={st.status} byHand={st.byHand} words={heads.words(n.id)}
        folded={!top && folds.has(n.id)} view={view} drop={dropClass(assign, n.id)} acts={acts} pins={false}
        points={(points.get(n.id) ?? []).map(p => headPoint(p, null))} takesPoints={takesPlotpoint(ix, n)} named={leaf ? heads.named(n, chapter.id) : []} where={heads.where(n)}
      >
        {b.kids.map(k => box(k, false))}
        {top && <AddInto parentId={n.id} kinds={['act', 'scene', 'moment']} acts={acts} />}
      </Container>
    )
  }
  const allFolded = inner.length > 0 && inner.every(id => folds.has(id))
  const viewMenu: MenuItem[] = [
    { head: true, label: 'A card shows' },
    ...VIEW_PARTS.map(([part, label]): MenuItem => ({ label, checked: dview[part], onPick: () => setDview({ [part]: !dview[part] }) })),
    { rule: true }, { label: 'Fold every card', checked: allFolded, disabled: inner.length === 0, onPick: () => folds.all(inner, !allFolded) },
  ]
  const title = chapter.title.trim()
  const beats = guide?.at(chapter.id) ?? null
  return (
    <MenuRoot.Provider value={root}>
      <section ref={root} className="dkCards" data-cards="" aria-label={`${name}: cards`} onKeyDown={e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); onClose() } }}>
        <div className="bkRow">
          <span className="bkLab bkGrow bkClip">{`${name}${title ? ` \u00b7 ${title}` : ''}`}</span>
          <MenuButton className="bkBtn" label="View" title="What a card shows" items={viewMenu} wide={230}>View <ChevronDownIcon size={12} /></MenuButton>
          <button type="button" className="bkIcon" aria-label="Close the cards" title="Back to the list (Escape)" onClick={onClose}><CloseIcon size={14} /></button>
        </div>
        {beats && beats.starts.length + beats.inside.length > 0 && <div className="dkCardsBeats"><span className="bkLab">{guide!.guide.name}</span><BeatMarks guide={guide} chapterId={chapter.id} name={name} inside /></div>}
        {tops.map(t => (isBox(t) ? box(t, true) : null))}
        {said && <p className="dkCardsSaid" role="status"><span className="bkGrow">{said.text}</span>{said.undo && <button type="button" className="bkBtn" onClick={() => { const { undo } = said; setSaid(null); undo!.run() }}>{said.undo.label}</button>}</p>}
      </section>
    </MenuRoot.Provider>
  )
}
