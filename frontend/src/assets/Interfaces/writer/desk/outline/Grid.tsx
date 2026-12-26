import { useMemo } from 'react'
import BeatMarks from '../guides/BeatMarks'
import type { BookGuide } from '../guides/useGuides'
import type { OutlineNode, PlotElement, PlotNode } from '../../../../../api/types'
import { hollow } from '../../../../../lib/desk/knows'
import { ChevronDownIcon, ChevronRightIcon, CloseIcon } from '../../../../icons'
import { ELEMENT_LABEL, PLOT_ELEMENTS, elementOf } from '../../plotElements'
import { fieldIndex, textOf } from '../../plotFields'
import { isChoice } from '../../plotKinds'
import { placementsOf } from '../../plotPlacement'
import { nodeLabel } from '../../plotTree'
import { isLine } from '../../settingLevels'
import { useStoredState } from '../../storage'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { chaptersOf, relevantLines, type OutlineIndex } from '../../bookcase/plot/assigning'
import { nodeLook } from '../../bookcase/plot/plotLook'

// The Grid (the Writer as a desk, D7): a book's chapters down, its plotlines across. A cell says that the plotline is meant to be in the chapter
// (it is assigned there) and holds the plotpoints of it placed there, hollow where the reader does not know yet; a chapter unfolds to its scenes.
// It shows: nothing is assigned in it (that is ticked from a plotline's or a chapter's editor). A plotline's name opens it in the Plot, a chapter's
// shows it in the Draft.

type Shown = PlotElement | 'all'
interface Cell { points: Array<{ node: PlotNode; hollow: boolean }> }

export default function Grid({ w, ix, book, guide = null, onPlot, onClose }: {
  w: WriterWorkspace
  ix: OutlineIndex
  book: OutlineNode
  // The project's guide laid over this book (D11): a column of its own, the beats beside the chapters they fall in.
  guide?: BookGuide | null
  onPlot: (id: string) => void
  onClose: () => void
}) {
  const projectId = w.activeProjectId ?? ''
  const [element, setElement] = useStoredState<Shown>('scriblr.writer.desk.grid.element', 'all')
  const [open, setOpen] = useStoredState<string[]>(`scriblr.writer.desk.grid.open.${projectId}`, [])
  const byId = w.plotNodeById
  const chapters = useMemo(() => chaptersOf(ix, book.id), [ix, book.id])
  const nameOf = (n: PlotNode) => textOf(n, byId).title.trim() || nodeLabel(n)

  // Every plotpoint placed in the book, by the chapter and the node it is on.
  const { columns, at } = useMemo(() => {
    const inBook = new Set(chapters.map(c => c.id))
    const chapterOf = (targetId: string) => ix.chain(targetId).find(n => n.kind === 'chapter')?.id
    const fields = fieldIndex(w.plotNodes)
    const placed = new Map<string, Cell>()
    const key = (lineId: string, nodeId: string) => `${lineId}\n${nodeId}`
    const has = new Set<string>()
    for (const p of w.plotNodes) {
      if (p.kind !== 'plotpoint' || !p.parentId || (p.fieldId && isChoice(fields.get(p.fieldId)?.def ?? {}))) continue
      for (const pl of placementsOf(p)) {
        const chapter = chapterOf(pl.targetId)
        if (!chapter || !inBook.has(chapter)) continue
        has.add(p.parentId)
        // On the chapter's row, and on the row of each node it is in under the chapter.
        for (const n of ix.chain(pl.targetId)) {
          const k = key(p.parentId, n.id), cell = placed.get(k) ?? { points: [] }
          const was = cell.points.find(x => x.node.id === p.id)
          if (was) was.hollow = was.hollow && hollow(pl); else cell.points.push({ node: p, hollow: hollow(pl) })
          placed.set(k, cell)
          if (n.id === chapter) break
        }
      }
    }
    const meant = new Set([book, ...ix.kids(book.id).filter(n => n.kind === 'arc'), ...chapters].flatMap(n => relevantLines(ix, n.id)))
    const order = (n: PlotNode) => PLOT_ELEMENTS.indexOf(elementOf(n, byId))
    const lines = w.plotNodes.filter(n => isLine(n) && (meant.has(n.id) || has.has(n.id))).sort((a, b) => order(a) - order(b) || nameOf(a).localeCompare(nameOf(b)))
    return { columns: lines, at: (lineId: string, nodeId: string) => placed.get(key(lineId, nodeId))?.points ?? [] }
  }, [w.plotNodes, ix, chapters, book]) // eslint-disable-line react-hooks/exhaustive-deps

  const elements = PLOT_ELEMENTS.filter(e => columns.some(l => elementOf(l, byId) === e))
  const shown: Shown = element !== 'all' && elements.includes(element) ? element : 'all'
  const cols = shown === 'all' ? columns : columns.filter(l => elementOf(l, byId) === shown)
  const toggle = (id: string) => setOpen(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]))
  // The rows a chapter unfolds to: its scenes (an act's among them), or whatever is directly in it.
  const inside = (chapter: OutlineNode): OutlineNode[] => ix.kids(chapter.id).flatMap(n => (n.kind === 'act' ? [n, ...ix.kids(n.id)] : [n]))

  const cells = (node: OutlineNode, chapter: OutlineNode, own: boolean) => cols.map(line => {
    const meant = relevantLines(ix, chapter.id).includes(line.id), points = at(line.id, node.id), label = nameOf(line)
    return (
      <td key={line.id} style={nodeLook(line, byId, w.projectHue)} className={meant ? 'dkGridOn' : undefined}>
        <div>
          {points.map(p => {
            const said = textOf(p.node, byId).title.trim() || 'Untitled'
            return <button key={p.node.id} type="button" className={`dkGridPoint${p.hollow ? ' dkGridPoint--hollow' : ' bkHued'}`} title={`${label}: ${said}${p.hollow ? '. The reader does not know it yet' : ''}`} onClick={() => onPlot(p.node.id)}>{said}</button>
          })}
          {own && meant && points.length === 0 && <span className="dkGridMeant" role="img" aria-label={`${label} is meant to be here: no plotpoint yet`} title={`${label} is meant to be here: no plotpoint yet`} />}
        </div>
      </td>
    )
  })
  const chapterRow = (c: OutlineNode) => {
    const n = chapters.findIndex(x => x.id === c.id) + 1, title = c.title.trim() || 'Untitled', rows = inside(c), isOpen = open.includes(c.id)
    return [
      <tr key={c.id} className={w.pickedId === c.id ? 'dkGridRow dkGridRow--on' : 'dkGridRow'}>
        <th scope="row">
          {rows.length > 0
            ? <button type="button" className="dkGridFold" aria-expanded={isOpen} aria-label={`${isOpen ? 'Fold' : 'Unfold'} chapter ${n}`} title={isOpen ? 'Fold' : 'Its scenes'} onClick={() => toggle(c.id)}>{isOpen ? <ChevronDownIcon size={13} /> : <ChevronRightIcon size={13} />}</button>
            : <span className="dkGridFold" />}
          <button type="button" className="dkGridName" aria-label={`Chapter ${n}: ${title}`} title="Show it in the Draft" onClick={() => w.pickOutline(c.id)}><b>{n}</b>{title}</button>
        </th>
        {guide && <td className="dkGridBeats"><BeatMarks guide={guide} chapterId={c.id} name={`chapter ${n}`} inside /></td>}
        {cells(c, c, true)}
      </tr>,
      ...(isOpen ? rows.map(r => (
        <tr key={r.id} className={`dkGridRow dkGridRow--in dkGridRow--${r.kind}`}>
          <th scope="row"><span className="dkGridFold" /><button type="button" className="dkGridName" title="Show it in the Draft" onClick={() => w.pickOutline(r.id)}>{r.title.trim() || <i>{`Untitled ${r.kind}`}</i>}</button></th>
          {guide && <td />}
          {cells(r, c, false)}
        </tr>
      )) : []),
    ]
  }
  const title = book.title.trim() || 'Untitled book'
  return (
    <section className="dkoPane dkGrid" aria-label={`The Grid of ${title}`}>
      <div className="bkRow bkRow--wrap">
        <span className="bkLab">The Grid</span>
        <span className="bkSoft bkGrow">{title}: its chapters down, its plotlines across</span>
        {elements.length > 1 && (
          <div className="bkSeg" role="group" aria-label="Which plotlines">
            <button type="button" aria-pressed={shown === 'all'} onClick={() => setElement('all')}>All</button>
            {elements.map(e => <button key={e} type="button" aria-pressed={shown === e} onClick={() => setElement(e)}>{e === 'custom' ? 'Yours' : ELEMENT_LABEL[e]}</button>)}
          </div>
        )}
        <button type="button" className="bkIcon" aria-label="Close the Grid" title="Close the Grid" onClick={onClose}><CloseIcon size={14} /></button>
      </div>
      {chapters.length === 0 ? <p className="bkSoft">Nothing to lay out yet: the book has no chapters.</p>
        : cols.length === 0 && !guide ? <p className="bkSoft">No plotline is assigned in this book yet. Open a plotline&rsquo;s editor in the Plot: the Outline then has a tick for it on the book, its arcs and its chapters.</p>
        : (
          <div className="dkGridBox">
            <table>
              <thead><tr>
                <td />
                {guide && <th scope="col" className="dkGridGuide" title="The guide's beats, by share of the book's words">{guide.guide.name}</th>}
                {cols.map(line => <th key={line.id} scope="col" style={nodeLook(line, byId, w.projectHue)}><button type="button" className="bkHued" title={`${nameOf(line)}: show it in the Plot`} onClick={() => onPlot(line.id)}>{nameOf(line)}</button></th>)}
              </tr></thead>
              <tbody>
                {ix.kids(book.id).filter(n => !n.loose).flatMap(n => (n.kind === 'arc'
                  ? [<tr key={n.id} className="dkGridArc"><th scope="rowgroup" colSpan={cols.length + 1 + (guide ? 1 : 0)}>{n.title.trim() || 'Untitled arc'}</th></tr>, ...ix.kids(n.id).filter(c => c.kind === 'chapter').flatMap(chapterRow)]
                  : n.kind === 'chapter' ? chapterRow(n) : []))}
              </tbody>
            </table>
          </div>
        )}
    </section>
  )
}
