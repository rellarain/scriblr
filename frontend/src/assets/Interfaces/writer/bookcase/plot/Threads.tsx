import type { PlotElement, PlotNode } from '../../../../../api/types'
import { ELEMENT_LABEL, PLOT_ELEMENTS, elementOf } from '../../plotElements'
import { fieldIndex, textOf } from '../../plotFields'
import { isChoice } from '../../plotKinds'
import { nodeLabel } from '../../plotTree'
import { isLine } from '../../settingLevels'
import { useStoredState } from '../../storage'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { chaptersOf, type OutlineIndex } from './assigning'
import { nodeLook } from './plotLook'
import { bookFor, quietSay, threadOf } from './threadRules'

const ALWAYS: PlotElement[] = ['custom', 'character', 'items', 'setting']
const NAME: Partial<Record<PlotElement, string>> = { custom: 'My plots', character: 'Cast' }

// The plotlines along the chapters of a book: a row for each, a dot for each of its plotpoints in the chapter it is in, and the chapters where it is quiet. The
// writer's own plots, or one element's (the cast by chapter). A chapter opens by its number, a plotline by its name, a plotpoint by its dot.
export default function Threads({ w, ix, onOpen }: { w: WriterWorkspace; ix: OutlineIndex; onOpen: (lineId: string, pointId?: string) => void }) {
  const [element, setElement] = useStoredState<PlotElement>('scriblr.writer.bookcase.threads', 'custom')
  // (A place is Setting's plotline, ST3.)
  const lines = w.plotNodes.filter(isLine)
  const has = new Set(lines.map(l => elementOf(l, w.plotNodeById)))
  const offered = PLOT_ELEMENTS.filter(e => ALWAYS.includes(e) || has.has(e)).sort((a, b) => Number(b === 'custom') - Number(a === 'custom'))
  const shown = offered.includes(element) ? element : 'custom'
  const book = bookFor(ix, w.pickedId)
  const chapters = book ? chaptersOf(ix, book.id) : []
  const fields = fieldIndex(w.plotNodes)
  const beats = (line: PlotNode) => (w.plotChildrenByParentId.get(line.id) ?? []).filter(p => p.kind === 'plotpoint' && !(p.fieldId && isChoice(fields.get(p.fieldId)?.def ?? {})))
  // In the order of their first chapter, those not in the book last.
  const rows = lines.filter(l => elementOf(l, w.plotNodeById) === shown).map(line => ({ line, thread: threadOf(ix, beats(line), chapters) }))
    .sort((a, b) => (a.thread.first < 0 ? 1e6 : a.thread.first) - (b.thread.first < 0 ? 1e6 : b.thread.first) || nodeLabel(a.line).localeCompare(nodeLabel(b.line)))
  const nameOf = (n: PlotNode) => textOf(n, w.plotNodeById).title.trim() || nodeLabel(n)
  return (
    <div className="bkPane">
      <div className="bkTools">
        <div className="bkSeg" role="group" aria-label="Which plotlines">{offered.map(e => <button key={e} type="button" aria-pressed={e === shown} onClick={() => setElement(e)}>{NAME[e] ?? ELEMENT_LABEL[e]}</button>)}</div>
        {book && <span className="bkSoft">{book.title.trim() || 'Untitled book'}, chapter by chapter</span>}
      </div>
      {rows.length === 0 || chapters.length === 0
        ? <p>{chapters.length === 0 ? 'Nothing to follow yet: the book has no chapters.' : 'Nothing to follow yet: there is no plotline here.'}</p>
        : (
          <div className="bkThreadsBox">
            <table className="bkThreads">
              <thead><tr>
                <td />
                {chapters.map((c, i) => (
                  <th key={c.id} scope="col"><button type="button" aria-pressed={w.activeChapterId === c.id} title={c.title.trim() || 'Untitled'} aria-label={`Chapter ${i + 1}: ${c.title.trim() || 'untitled'}`} onClick={() => w.pickOutline(c.id)}><b>{i + 1}</b><span className="bkClip">{c.title.trim() || 'Untitled'}</span></button></th>
                ))}
                <td />
              </tr></thead>
              <tbody>
                {rows.map(({ line, thread }) => (
                  <tr key={line.id} style={nodeLook(line, w.plotNodeById, w.projectHue)}>
                    <th scope="row"><button type="button" className="bkHued" onClick={() => onOpen(line.id)}>{nameOf(line)}</button></th>
                    {thread.cells.map((cell, i) => (
                      <td key={chapters[i].id} className={cell.length ? 'bkHas' : thread.quiet && i >= thread.quiet.from && i <= thread.quiet.to ? 'bkQuiet' : undefined}>
                        <div>{cell.map(p => <button key={p.id} type="button" aria-label={`${nameOf(p)}, chapter ${i + 1}`} title={nameOf(p)} onClick={() => { w.pickOutline(chapters[i].id); onOpen(line.id, p.id) }} />)}</div>
                      </td>
                    ))}
                    <td className="bkThreadSay">{quietSay(thread)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </div>
  )
}
