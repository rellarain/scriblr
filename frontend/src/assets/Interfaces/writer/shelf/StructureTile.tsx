import { useMemo, useState } from 'react'
import type { OutlineNode, PlotElement } from '../../../../api/types'
import { BookOpenIcon, ChevronDownIcon, ChevronUpIcon, PencilIcon, PlusIcon, StampIcon } from '../../../icons'
import { DeleteControl } from '../shared'
import { useStoredState } from '../storage'
import HueSlider from '../HueSlider'
import { buildChildIndex, type ChildIndex } from '../outlineTree'
import { FromTemplate, SaveTemplate } from '../outline/OutlineTemplates'
import { ELEMENT_LABEL, PLOT_ELEMENTS, elementOf } from '../plotElements'
import { placedInChapters } from '../../../../lib/shelfAnalytics'
import { useWordCounts } from '../useWordCounts'
import type { WriterWorkspace } from '../useWriterWorkspace'

// The Outline console's Structure tile (the WUI levels redesign, SL6; wui-v1.md, The Shelf level's consoles): the project's series, books, arcs and
// chapters as a compact tree, and the chosen one's editor: its title and description, its place among its siblings, its colour, what it holds, and the
// plotlines that matter here (ticked here or above; one ticked above is kept all the way down, `plotlineIds`). A chapter's acts, scenes and moments
// are the next level's: Write opens it.

type Kind = 'series' | 'book' | 'arc' | 'chapter'
const KINDS = new Set<string>(['series', 'book', 'arc', 'chapter'])
const KIND_LABEL: Record<Kind, string> = { series: 'Series', book: 'Book', arc: 'Arc', chapter: 'Chapter' }

interface Row { node: OutlineNode; depth: number; label: string }

// The tree's rows in outline order: series, books, arcs and chapters, each named ("Book 2", "Chapter 3" when untitled; chapters numbered across their book).
export function structureRows(nodes: OutlineNode[], index: ChildIndex = buildChildIndex(nodes)): Row[] {
  const out: Row[] = []
  let bookNo = 0
  const walk = (parentId: string | null, depth: number, chapterNo: { n: number }) => {
    let arcNo = 0
    for (const n of index.get(parentId) ?? []) {
      if (!KINDS.has(n.kind)) continue
      if (n.kind === 'book') {
        bookNo += 1
        out.push({ node: n, depth, label: n.title.trim() || `Book ${bookNo}` })
        walk(n.id, depth + 1, { n: 0 })
      } else if (n.kind === 'series') {
        out.push({ node: n, depth, label: n.title.trim() || 'Untitled series' })
        walk(n.id, depth + 1, chapterNo)
      } else if (n.kind === 'arc') {
        arcNo += 1
        out.push({ node: n, depth, label: n.title.trim() || `Arc ${arcNo}` })
        walk(n.id, depth + 1, chapterNo)
      } else {
        chapterNo.n += 1
        out.push({ node: n, depth, label: `${chapterNo.n}  ${n.title.trim() || `Chapter ${chapterNo.n}`}` })
      }
    }
  }
  walk(null, 0, { n: 0 })
  return out
}

// The plotlines ticked on a node's ancestors (each with where it was ticked): kept all the way down.
export function inheritedPlotlines(nodes: OutlineNode[], id: string, label: (n: OutlineNode) => string): Map<string, string> {
  const byId = new Map(nodes.map(n => [n.id, n]))
  const out = new Map<string, string>()
  let at = byId.get(id)?.parentId ? byId.get(byId.get(id)?.parentId as string) : undefined
  const seen = new Set<string>()
  while (at && !seen.has(at.id)) {
    seen.add(at.id)
    for (const p of at.plotlineIds ?? []) if (!out.has(p)) out.set(p, label(at))
    at = at.parentId ? byId.get(at.parentId) : undefined
  }
  return out
}

function PlotlinesHere({ w, node, rows }: { w: WriterWorkspace; node: OutlineNode; rows: Row[] }) {
  const labelOf = (n: OutlineNode) => rows.find(r => r.node.id === n.id)?.label.replace(/^\d+\s+/, '') ?? n.title
  const inherited = inheritedPlotlines(w.outlineNodes, node.id, labelOf)
  const own = new Set(node.plotlineIds ?? [])
  const lines = w.plotNodes.filter(n => n.kind === 'plotline')
  const groups = PLOT_ELEMENTS.map(e => ({ e, lines: lines.filter(l => elementOf(l, w.plotNodeById) === e).sort((a, b) => a.title.localeCompare(b.title)) })).filter(g => g.lines.length > 0)
  const toggle = (id: string, on: boolean) => w.updateOutlineNode(node.id, { plotlineIds: on ? [...own, id] : [...own].filter(x => x !== id) })
  return (
    <section className="wrStructPlot" aria-label="Plotlines here">
      <h4 className="wrStructSub">Plotlines here</h4>
      <p className="wrHint">Ticked here or above; one ticked above is kept all the way down.</p>
      {groups.length === 0 && <p className="wrHint">The plot has no plotlines yet.</p>}
      {groups.map(({ e, lines: list }: { e: PlotElement; lines: typeof lines }) => (
        <fieldset key={e} className="wrStructGroup">
          <legend>{ELEMENT_LABEL[e]}</legend>
          {list.map(l => {
            const from = inherited.get(l.id)
            return (
              <label key={l.id} className="wrStructLine">
                <input type="checkbox" checked={own.has(l.id) || Boolean(from)} disabled={Boolean(from)} onChange={ev => toggle(l.id, ev.target.checked)} />
                <span>{l.title.trim() || 'Untitled plotline'}</span>
                {from && <small>from {from}</small>}
              </label>
            )
          })}
        </fieldset>
      ))}
    </section>
  )
}

function StructureEditor({ w, node, rows, index }: { w: WriterWorkspace; node: OutlineNode; rows: Row[]; index: ChildIndex }) {
  const kind = node.kind as Kind
  const counts = useWordCounts(w.activeProjectId)
  const [saving, setSaving] = useState(false)
  const byId = new Map(w.outlineNodes.map(n => [n.id, n]))
  const row = rows.find(r => r.node.id === node.id)
  const name = row?.label.replace(/^\d+\s+/, '') ?? node.title
  const parent = node.parentId ? byId.get(node.parentId) : undefined
  const siblings = (index.get(node.parentId) ?? []).filter(n => n.kind === node.kind)
  const at = siblings.findIndex(n => n.id === node.id)
  const parentName = parent ? rows.find(r => r.node.id === parent.id)?.label.replace(/^\d+\s+/, '') ?? parent.title : 'the project'
  const path: string[] = []
  for (let p = parent, guard = 0; p && guard < 8; p = p.parentId ? byId.get(p.parentId) : undefined, guard += 1) path.unshift(rows.find(r => r.node.id === p?.id)?.label.replace(/^\d+\s+/, '') ?? p.title)
  const chapters = (() => {
    const out: OutlineNode[] = []
    const walk = (id: string) => { for (const c of index.get(id) ?? []) { if (c.kind === 'chapter') out.push(c); else walk(c.id) } }
    if (kind === 'chapter') return [node]
    walk(node.id)
    return out
  })()
  const words = counts.nodes[node.id] ?? counts.books[node.id] ?? 0
  const placed = useMemo(() => {
    const ids = new Set(chapters.map(c => c.id))
    return placedInChapters(w.outlineNodes, w.plotNodes).filter(p => ids.has(p.chapterId)).length
  }, [chapters, w.outlineNodes, w.plotNodes])
  const move = (dir: -1 | 1) => {
    const target = siblings[at + dir]
    if (!target) return
    const before = dir === -1 ? target.id : siblings[at + 2]?.id ?? null
    w.moveOutlineNodeInto(node.id, node.parentId, before)
  }
  const add = (child: Kind) => w.addOutlineNode(node.id, child)
  const inside = (index.get(node.id) ?? []).length > 0
  return (
    <div className="wrStructEditor" aria-label={`${KIND_LABEL[kind]}: ${name}`}>
      <div className="wrStructHead">
        <span className="wrKindBadge">{kind}</span>
        <input className="wrField wrStructTitle" aria-label={`${KIND_LABEL[kind]} title`} placeholder={`${KIND_LABEL[kind]} title`} value={node.title} onChange={e => w.updateOutlineNode(node.id, { title: e.target.value })} />
        {kind === 'book' && <button type="button" className="wrIconBtn" aria-label="Open the book" title="Open the book" onClick={() => w.openBook(node.id)}><BookOpenIcon size={16} /></button>}
        {kind === 'chapter' && <button type="button" className="wrIconBtn" aria-label="Write the chapter" title="Write the chapter" onClick={() => w.openChapter(node.id)}><PencilIcon size={16} /></button>}
        <DeleteControl
          tone="dark" message={kind === 'series' ? `Delete ${name}? Its books stay.` : `Delete ${name}${inside ? ' and everything in it' : ''}?`}
          onConfirm={() => (kind === 'series' ? w.deleteSeries(node.id) : w.deleteOutlineNode(node.id))}
        />
      </div>
      {path.length > 0 && <p className="wrHint">{[...path, `${kind} ${at + 1} of ${siblings.length}`].join(' · ')}</p>}
      <div className="wrShelfField">
        <label htmlFor={`struct-desc-${node.id}`}>Description</label>
        <textarea id={`struct-desc-${node.id}`} className="wrField" rows={3} value={node.synopsis} placeholder="What happens here" onChange={e => w.updateOutlineNode(node.id, { synopsis: e.target.value })} />
      </div>
      <div className="wrStructOrder" role="group" aria-label="Order">
        <span>{at + 1} of {siblings.length} in {parentName}</span>
        <button type="button" className="wrIconBtn" aria-label="Move up" title="Move up" disabled={at <= 0} onClick={() => move(-1)}><ChevronUpIcon size={14} /></button>
        <button type="button" className="wrIconBtn" aria-label="Move down" title="Move down" disabled={at >= siblings.length - 1} onClick={() => move(1)}><ChevronDownIcon size={14} /></button>
      </div>
      <HueSlider label={`${KIND_LABEL[kind]} colour`} className="wrNodeHue" {...w.hueSliderOf(node)} />
      {kind !== 'series' && (
        <p className="wrHint">
          {kind === 'chapter' ? '' : `${chapters.length} ${chapters.length === 1 ? 'chapter' : 'chapters'} · `}{words.toLocaleString('en-US')} words · {placed} {placed === 1 ? 'plotpoint' : 'plotpoints'} placed
        </p>
      )}
      {kind === 'chapter' && <p className="wrHint">A chapter&apos;s acts, scenes and moments are edited on the next level: Write opens it, with its plotpoints to drag onto moments.</p>}
      <div className="wrStructAdd">
        {kind === 'series' && <FromTemplate kind="book" onPick={t => w.addFromTemplate(node.id, t)} onEmpty={() => add('book')} />}
        {kind === 'book' && <button type="button" className="wrSmallBtn" onClick={() => add('arc')}><PlusIcon size={13} /> Arc</button>}
        {(kind === 'book' || kind === 'arc') && <button type="button" className="wrSmallBtn" onClick={() => add('chapter')}><PlusIcon size={13} /> Chapter</button>}
        {kind === 'book' && <button type="button" className="wrSmallBtn" aria-expanded={saving} onClick={() => setSaving(s => !s)}><StampIcon size={13} /> Save as a template</button>}
      </div>
      {saving && kind === 'book' && <SaveTemplate w={w} rootId={node.id} kind="book" label={name} onClose={() => setSaving(false)} />}
      <PlotlinesHere w={w} node={node} rows={rows} />
    </div>
  )
}

export default function StructureTile({ w }: { w: WriterWorkspace }) {
  const [chosen, setChosen] = useStoredState<string | null>('scriblr.writer.shelf.structure.open', null)
  const index = useMemo(() => buildChildIndex(w.outlineNodes), [w.outlineNodes])
  const rows = useMemo(() => structureRows(w.outlineNodes, index), [w.outlineNodes, index])
  const node = rows.find(r => r.node.id === chosen)?.node ?? rows[0]?.node ?? null
  return (
    <div className="wrStructure">
      <div className="wrStructTree">
        <ul role="tree" aria-label="Structure">
          {rows.map(r => (
            <li key={r.node.id} role="none">
              <button
                type="button" role="treeitem" aria-selected={r.node.id === node?.id} className={`wrStructRow wrStructRow--${r.node.kind}${r.node.id === node?.id ? ' on' : ''}`}
                style={{ paddingLeft: `calc(var(--space-3) + ${r.depth * 14}px)` }} onClick={() => setChosen(r.node.id)}
              >
                <span className="wrStructRowName">{r.label}</span><small>{r.node.kind}</small>
              </button>
            </li>
          ))}
        </ul>
        <div className="wrStructFoot">
          <FromTemplate kind="book" onPick={t => setChosen(w.addFromTemplate(null, t))} onEmpty={() => setChosen(w.addOutlineNode(null, 'book'))} />
          <button type="button" className="wrSmallBtn" onClick={() => setChosen(w.addOutlineNode(null, 'series'))}><PlusIcon size={13} /> Series</button>
        </div>
      </div>
      {node ? <StructureEditor key={node.id} w={w} node={node} rows={rows} index={index} /> : <p className="wrMuted">No books yet: add the first.</p>}
    </div>
  )
}
