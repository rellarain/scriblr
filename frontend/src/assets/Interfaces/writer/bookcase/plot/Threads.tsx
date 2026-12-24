import type { MapLevel, OutlineNode, PlotElement, PlotNode } from '../../../../../api/types'
import { ChevronDownIcon, ChevronRightIcon } from '../../../../icons'
import { MAP_LEVELS, levelName } from '../../maps/mapLevels'
import { ELEMENT_LABEL, PLOT_ELEMENTS, elementOf } from '../../plotElements'
import { fieldIndex, textOf } from '../../plotFields'
import { isChoice } from '../../plotKinds'
import { nodeLabel } from '../../plotTree'
import { isLine, levelsHeld, placeLevelName } from '../../settingLevels'
import { useStoredState } from '../../storage'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { chaptersOf, type OutlineIndex } from './assigning'
import { marked, placeRows, placeSay, placeView } from './placeThreads'
import { nodeLook } from './plotLook'
import { bookFor, quietSay, threadOf } from './threadRules'

const ALWAYS: PlotElement[] = ['custom', 'character', 'items', 'setting']
const NAME: Partial<Record<PlotElement, string>> = { custom: 'My plots', character: 'Cast' }

// The plotlines along the chapters of a book: a row for each, a dot for each of its plotpoints in the chapter it is in, and the chapters where it is quiet. The
// writer's own plots, or one element's (the cast by chapter); Setting's are its places by chapter (ST10, PlaceThreads). A chapter opens by its number, a
// plotline by its name, a plotpoint by its dot.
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
      {shown === 'setting' && chapters.length > 0
        ? <PlaceThreads w={w} ix={ix} chapters={chapters} beats={beats} nameOf={nameOf} onOpen={onOpen} />
        : rows.length === 0 || chapters.length === 0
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

// Setting's Threads (ST10): the places along the chapters, in the order of the tree, folding to a level and by each row's chevron. A chapter is marked where a
// scene is set at the place (a square: it opens the scene), where the place is assigned (the line runs through), and where a plotpoint of its is (a dot);
// a row whose places are folded away counts how many of them are in each chapter.
function PlaceThreads({ w, ix, chapters, beats, nameOf, onOpen }: {
  w: WriterWorkspace
  ix: OutlineIndex
  chapters: OutlineNode[]
  beats: (line: PlotNode) => PlotNode[]
  nameOf: (n: PlotNode) => string
  onOpen: (lineId: string, pointId?: string) => void
}) {
  const project = w.activeProjectId ?? ''
  const [level, setLevel] = useStoredState<MapLevel | ''>(`scriblr.writer.bookcase.threadsLevel.${project}`, '')
  const [folded, setFolded] = useStoredState<string[]>(`scriblr.writer.bookcase.threadsFolds.${project}`, [])
  const [opened, setOpened] = useStoredState<string[]>(`scriblr.writer.bookcase.threadsOpened.${project}`, [])
  const places = w.plotNodes.filter(n => n.kind === 'place')
  const held = levelsHeld(places)
  const levels = MAP_LEVELS.filter(l => held.has(l))
  const deepest = level && levels.includes(level) ? level : null
  const rows = placeRows(ix, places, chapters, beats)
  const view = placeView(rows, deepest, new Set(folded), new Set(opened))
  const toggle = (id: string, shut: boolean) => {
    if (shut) { setFolded(prev => prev.filter(x => x !== id)); setOpened(prev => (prev.includes(id) ? prev : [...prev, id])) }
    else { setFolded(prev => (prev.includes(id) ? prev : [...prev, id])); setOpened(prev => prev.filter(x => x !== id)) }
  }
  if (rows.length === 0) return <p>Nothing to follow yet: Setting has no places.</p>
  return (
    <>
      <div className="bkTools">
        <label className="bkRow bkThreadsLevel">
          <span className="bkLab">Down to</span>
          <select aria-label="Show the places down to a level" value={deepest ?? ''} onChange={e => { setLevel(e.target.value as MapLevel | ''); setFolded([]); setOpened([]) }}>
            <option value="">Every level</option>
            {levels.map(l => <option key={l} value={l}>{levelName(l)}</option>)}
          </select>
        </label>
      </div>
      <div className="bkThreadsBox">
        <table className="bkThreads bkThreads--places">
          <thead><tr>
            <td />
            {chapters.map((c, i) => (
              <th key={c.id} scope="col"><button type="button" aria-pressed={w.activeChapterId === c.id} title={c.title.trim() || 'Untitled'} aria-label={`Chapter ${i + 1}: ${c.title.trim() || 'untitled'}`} onClick={() => w.pickOutline(c.id)}><b>{i + 1}</b><span className="bkClip">{c.title.trim() || 'Untitled'}</span></button></th>
            ))}
            <td />
          </tr></thead>
          <tbody>
            {view.map(sp => {
              const { place, depth, kids } = sp.row
              const name = nameOf(place)
              return (
                <tr key={place.id} style={nodeLook(place, w.plotNodeById, w.projectHue)}>
                  <th scope="row">
                    <div className="bkPlaceHead bkHued" style={{ paddingLeft: `calc(var(--wr-edge-w, 0px) + ${4 + depth * 12}px)` }}>
                      {kids.length > 0
                        ? <button type="button" className="bkChev" aria-expanded={!sp.shut} aria-label={`${sp.shut ? 'Unfold' : 'Fold'} ${name}`} title={sp.shut ? 'Unfold' : 'Fold'} onClick={() => toggle(place.id, sp.shut)}>{sp.shut ? <ChevronRightIcon size={12} /> : <ChevronDownIcon size={12} />}</button>
                        : <span className="bkChev" aria-hidden="true" />}
                      <button type="button" title={placeLevelName(place)} onClick={() => onOpen(place.id)}>{name}</button>
                    </div>
                  </th>
                  {sp.row.cells.map((cell, i) => {
                    const scenes = cell.scenes.map(n => n.title.trim() || 'an untitled scene').join(', ')
                    return (
                      <td key={chapters[i].id} className={[marked(cell) || sp.inside[i] > 0 ? 'bkHas' : '', cell.assigned ? 'bkOn' : ''].filter(Boolean).join(' ') || undefined} title={cell.assigned ? `${name} is assigned to chapter ${i + 1}` : undefined}>
                        <div>
                          {cell.scenes.length > 0 && <button type="button" className="bkSet" aria-label={`Set at ${name} in chapter ${i + 1}: ${scenes}`} title={`Set here: ${scenes}`} onClick={() => w.pickOutline(cell.scenes[0].id)} />}
                          {cell.points.map(p => <button key={p.id} type="button" aria-label={`${nameOf(p)}, chapter ${i + 1}`} title={nameOf(p)} onClick={() => { w.pickOutline(chapters[i].id); onOpen(place.id, p.id) }} />)}
                          {sp.inside[i] > 0 && <span className="bkInside" title={`${sp.inside[i]} ${sp.inside[i] === 1 ? 'place' : 'places'} in ${name}, in chapter ${i + 1}`}>+{sp.inside[i]}</span>}
                        </div>
                      </td>
                    )
                  })}
                  <td className="bkThreadSay">{placeSay(sp)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}
