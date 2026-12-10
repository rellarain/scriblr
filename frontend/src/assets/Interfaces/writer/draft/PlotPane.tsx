import { useMemo } from 'react'
import type { OutlineNode, PlotNode } from '../../../../api/types'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { BagIcon, ChevronDownIcon, ChevronRightIcon } from '../../../icons'
import { buildChildIndex, nearestOfKind } from '../outlineTree'
import { structureOfBook } from '../outline/outlineModel'
import { inheritedPlotlines } from '../outline/PlotlinesSection'
import { plotColorVars, plotColors } from '../plotColors'
import { nodeLabel } from '../plotTree'
import { textOf } from '../plotFields'
import { placementsOf } from '../plotPlacement'
import { elementOf } from '../plotElements'
import { useStoredState } from '../storage'
import ChapterItems from '../items/ChapterItems'

// The Draft console's plot pane (the four consoles, R5: wui-v1.md, The four consoles): the plotlines that matter to the open chapter (chosen on it
// or on its book, in the Outline's Plotlines section; an item's plotline is one of the Items element's, and shows here like the others), each a
// collapsible of its plotpoints. A plotpoint is dragged onto a scene's or a moment's box on the page to place it there, or onto a sentence to pin
// it to that sentence; each says where it is placed already. Drawn only while the chapter has plotlines, or while its items are shown (`items`: the
// Items button by the chapter's title): the chapter's items (who has each, the scenes it is in, a name to add one, the names spotted in the text:
// items/ChapterItems.tsx, the Draft level's Items tile before) sit at its foot.

// The plotlines of the chapter: its own, then its book's.
export function chapterPlotlines(w: WriterWorkspace, chapter: OutlineNode): Array<{ line: PlotNode; from: 'chapter' | 'book' }> {
  const inherited = inheritedPlotlines(w.outlineNodes, chapter.id)
  const own = (chapter.plotlineIds ?? []).filter(id => !inherited.has(id))
  return [...own.map(id => ({ id, from: 'chapter' as const })), ...[...inherited.keys()].map(id => ({ id, from: 'book' as const }))]
    .map(({ id, from }) => ({ line: w.plotNodeById.get(id), from }))
    .filter((x): x is { line: PlotNode; from: 'chapter' | 'book' } => x.line?.kind === 'plotline')
}

export function PlotPane({ w, chapter, bodies = null, items = false }: { w: WriterWorkspace; chapter: OutlineNode; bodies?: Record<string, string> | null; items?: boolean }) {
  const lines = chapterPlotlines(w, chapter)
  const [folded, setFolded] = useStoredState<string[]>('scriblr.writer.draft.plotPaneFolded', [])
  const index = useMemo(() => buildChildIndex(w.outlineNodes), [w.outlineNodes])
  const byId = useMemo(() => new Map(w.outlineNodes.map(n => [n.id, n])), [w.outlineNodes])
  const book = useMemo(() => nearestOfKind(w.outlineNodes, chapter.id, 'book'), [w.outlineNodes, chapter.id])
  const { numbers } = useMemo(() => structureOfBook(index, book?.id ?? chapter.id), [index, book, chapter.id])
  if (lines.length === 0 && !items) return null

  // Where a plotpoint is placed already: here (its scene or moment, "pinned" when on a sentence, and how many more times in the chapter), in
  // another chapter, or nowhere yet.
  const where = (point: PlotNode): string => {
    const placements = placementsOf(point).filter(p => byId.has(p.targetId))
    if (placements.length === 0) return '—'
    const inChapter = placements.filter(p => nearestOfKind(w.outlineNodes, p.targetId, 'chapter')?.id === chapter.id)
    if (inChapter.length > 0) {
      const here = inChapter[0]
      const target = byId.get(here.targetId)!
      const label = target.kind === 'scene' ? `Sc ${numbers.scene.get(target.id) ?? ''}`
        : target.kind === 'moment' ? (target.freeDraft ? 'Free draft' : `M ${numbers.moment.get(target.id) ?? ''}`) : 'here'
      const pinned = here.sentenceIndex != null || here.paragraphIndex != null ? ' · pinned' : ''
      return `${label}${pinned}${inChapter.length > 1 ? ` +${inChapter.length - 1}` : ''}`
    }
    const other = nearestOfKind(w.outlineNodes, placements[0].targetId, 'chapter')
    const n = other ? numbers.chapter.get(other.id) : undefined
    return n ? `ch ${n}` : 'elsewhere'
  }
  const toggle = (id: string) => setFolded(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]))
  return (
    <aside className="wrPlotPane" aria-label={`${nodeLabel(chapter)}: its plotlines`}>
      {lines.length > 0 && <span className="wrPaneHead">Plotlines</span>}
      {lines.map(({ line, from }) => {
        const open = !folded.includes(line.id)
        const item = elementOf(line, w.plotNodeById) === 'items'
        const points = w.plotNodes.filter(p => p.kind === 'plotpoint' && p.parentId === line.id).sort((a, b) => a.order - b.order)
        return (
          <section key={line.id} className="wrPaneLine" style={plotColorVars(plotColors(line, w.plotNodeById, w.projectHue))} aria-label={nodeLabel(line)}>
            <button type="button" className="wrPaneLineHead" aria-expanded={open} onClick={() => toggle(line.id)}>
              {open ? <ChevronDownIcon size={13} /> : <ChevronRightIcon size={13} />}
              {item && <BagIcon size={13} />}
              <span>{nodeLabel(line)}</span>
              <small>{item ? 'item' : from}</small>
            </button>
            {open && (points.length === 0
              ? <p className="wrHint">No plotpoints yet: add them in the Plot.</p>
              : points.map(p => (
                <div
                  key={p.id} className={`wrPanePoint${w.plotDragId === p.id && !w.plotDragPlacementId ? ' wrPanePoint--dragging' : ''}`} data-point={p.id} draggable
                  title="Drag onto a scene's or a moment's box to place it, onto a sentence to pin it"
                  onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', p.id); w.setPlotDragId(p.id) }}
                  onDragEnd={() => w.setPlotDragId(null)}
                >
                  <span className="wrPanePointGrip" aria-hidden="true" />
                  <span className="wrPanePointTitle">{textOf(p, w.plotNodeById).title || 'Untitled plotpoint'}</span>
                  <small>{where(p)}</small>
                </div>
              )))}
          </section>
        )
      })}
      {lines.length > 0 && <p className="wrHint">Drop one on a scene or a moment to place it there, on a sentence to pin it.</p>}
      {items && <div className="wrPaneItems"><ChapterItems w={w} chapter={chapter} bodies={bodies} /></div>}
    </aside>
  )
}

export default PlotPane
