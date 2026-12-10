import { useMemo, useState, type ReactNode } from 'react'
import type { OutlineNode, PlotNode } from '../../../../api/types'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { ChevronDownIcon, ChevronRightIcon, LinkIcon, ListIcon, NoteIcon, OutlineIcon, PencilIcon } from '../../../icons'
import { plotColorVars, plotColors } from '../plotColors'
import { nodeLabel, shownKeywords, sortByTitle } from '../plotTree'
import { ELEMENT_LABEL, PLOT_ELEMENTS, elementOf, elementOfCategory } from '../plotElements'
import { useStoredState } from '../storage'

// A book's or a chapter's Plotlines section (the four consoles, R4: wui-v1.md, The four consoles): which plotlines matter to it. A book's are
// inherited by its chapters (shown ringed, ticked and fixed there). Series and arcs take none. Three modes, the choice kept per user:
//   chips   the chosen plotlines' titles in a row, read only;
//   cards   the chosen plotlines nested by their place in the plot (element, category, subcategory, cluster), each in its colours, with buttons
//           to hide the descriptions and the keywords;
//   choose  the plot tree as collapsibles, a tick box on each plotline.

export type PlotlinesMode = 'chips' | 'cards' | 'choose'
const MODES: Array<{ id: PlotlinesMode; label: string; Icon: typeof ListIcon }> = [
  { id: 'chips', label: 'Chips', Icon: ListIcon },
  { id: 'cards', label: 'Cards', Icon: OutlineIcon },
  { id: 'choose', label: 'Choose plotlines', Icon: PencilIcon },
]

// The plotlines a node takes from above it (its book's, for a chapter): each plotline's id with the name of the node it was chosen on.
export function inheritedPlotlines(nodes: OutlineNode[], id: string): Map<string, string> {
  const byId = new Map(nodes.map(n => [n.id, n]))
  const out = new Map<string, string>()
  const seen = new Set<string>()
  for (let at = byId.get(byId.get(id)?.parentId ?? ''); at && !seen.has(at.id); at = at.parentId ? byId.get(at.parentId) : undefined) {
    seen.add(at.id)
    if (at.kind !== 'book' && at.kind !== 'chapter') continue
    for (const p of at.plotlineIds ?? []) if (!out.has(p)) out.set(p, at.title.trim() || (at.kind === 'book' ? 'the book' : 'the chapter'))
  }
  return out
}

// The chain above a plot node, top first (its element's name stands in for the element).
function chainOf(node: PlotNode, byId: Map<string, PlotNode>): PlotNode[] {
  const out: PlotNode[] = []
  for (let at = node.parentId ? byId.get(node.parentId) : undefined, guard = 0; at && guard < 8; at = at.parentId ? byId.get(at.parentId) : undefined, guard += 1) {
    if (at.kind !== 'element') out.unshift(at)
  }
  return out
}

interface Branch { node: PlotNode; kids: Branch[] }

export function PlotlinesSection({ w, node }: { w: WriterWorkspace; node: OutlineNode }) {
  const [mode, setMode] = useStoredState<PlotlinesMode>('scriblr.writer.outline.plotlinesMode', 'chips')
  const [showDesc, setShowDesc] = useStoredState<boolean>('scriblr.writer.outline.plotlinesDesc', true)
  const [showKeys, setShowKeys] = useStoredState<boolean>('scriblr.writer.outline.plotlinesKeys', true)
  const shown = MODES.some(m => m.id === mode) ? mode : 'chips'
  const byId = w.plotNodeById
  const own = useMemo(() => new Set(node.plotlineIds ?? []), [node.plotlineIds])
  const inherited = useMemo(() => inheritedPlotlines(w.outlineNodes, node.id), [w.outlineNodes, node.id])
  const chosen = useMemo(
    () => [...new Set([...inherited.keys(), ...own])].map(id => byId.get(id)).filter((n): n is PlotNode => n?.kind === 'plotline'),
    [inherited, own, byId],
  )
  const toggle = (id: string, on: boolean) => w.updateOutlineNode(node.id, { plotlineIds: on ? [...own, id] : [...own].filter(x => x !== id) })
  const what = node.kind === 'book' ? 'book' : 'chapter'
  const colours = (n: PlotNode) => plotColorVars(plotColors(n, byId, w.projectHue))

  const chip = (line: PlotNode) => {
    const from = inherited.get(line.id)
    return (
      <span key={line.id} role="listitem" className={`wrPlChip${from ? ' wrPlChip--inherited' : ''}`} style={colours(line)} title={from ? `From ${from}` : undefined}>
        {nodeLabel(line)}
      </span>
    )
  }

  // The chosen plotlines nested under the plot nodes above them, by element.
  const forest = useMemo(() => {
    const byElement = new Map<string, Branch[]>()
    const place = (list: Branch[], chain: PlotNode[], line: PlotNode) => {
      if (chain.length === 0) { list.push({ node: line, kids: [] }); return }
      let at = list.find(b => b.node.id === chain[0].id)
      if (!at) { at = { node: chain[0], kids: [] }; list.push(at) }
      place(at.kids, chain.slice(1), line)
    }
    for (const line of chosen) {
      const e = elementOf(line, byId)
      const list = byElement.get(e) ?? []
      place(list, chainOf(line, byId), line)
      byElement.set(e, list)
    }
    return PLOT_ELEMENTS.filter(e => byElement.has(e)).map(e => ({ element: e, branches: byElement.get(e)! }))
  }, [chosen, byId])

  const card = (b: Branch, depth: number): ReactNode => {
    const kw = shownKeywords(b.node)
    const keywords = [...(kw.name ? [kw.name] : []), ...kw.own]
    const from = b.node.kind === 'plotline' ? inherited.get(b.node.id) : undefined
    return (
      <div key={b.node.id} className={`wrPlCard wrPlCard--${b.node.kind}${from ? ' wrPlCard--inherited' : ''}`} style={colours(b.node)} data-depth={depth}>
        <b className="wrPlCardTitle">{nodeLabel(b.node)}{from && <small> · from {from}</small>}</b>
        {showDesc && b.node.body.trim() !== '' && <span className="wrPlCardDesc">{b.node.body}</span>}
        {showKeys && keywords.length > 0 && (
          <span className="wrPlCardKeys" role="list" aria-label={`Keywords of ${nodeLabel(b.node)}`}>{keywords.map(k => <span key={k} role="listitem">{k}</span>)}</span>
        )}
        {b.kids.map(k => card(k, depth + 1))}
      </div>
    )
  }

  return (
    <section className="wrPlotlines" aria-label="Plotlines">
      <div className="wrPlotlinesHead">
        <span className="wrLabel">Plotlines</span>
        {shown === 'cards' && (
          <span className="wrPlotlinesToggles">
            <button type="button" className={`wrIconBtn${showDesc ? ' on' : ''}`} aria-pressed={showDesc} aria-label="Descriptions" title={showDesc ? 'Hide the descriptions' : 'Show the descriptions'} onClick={() => setShowDesc(!showDesc)}><NoteIcon size={14} /></button>
            <button type="button" className={`wrIconBtn${showKeys ? ' on' : ''}`} aria-pressed={showKeys} aria-label="Keywords" title={showKeys ? 'Hide the keywords' : 'Show the keywords'} onClick={() => setShowKeys(!showKeys)}><LinkIcon size={14} /></button>
          </span>
        )}
        <span className="wrPlotlinesModes" role="group" aria-label="How the plotlines show">
          {MODES.map(m => (
            <button key={m.id} type="button" className={`wrIconBtn${shown === m.id ? ' on' : ''}`} aria-pressed={shown === m.id} aria-label={m.label} title={m.label} onClick={() => setMode(m.id)}>
              <m.Icon size={14} />
            </button>
          ))}
        </span>
      </div>
      {shown === 'chips' && (
        chosen.length === 0
          ? <p className="wrHint">None chosen for this {what} yet: choose them with the pencil.</p>
          : <div className="wrPlChips" role="list" aria-label={`Plotlines of this ${what}`}>{chosen.map(chip)}</div>
      )}
      {shown === 'cards' && (
        chosen.length === 0
          ? <p className="wrHint">None chosen for this {what} yet: choose them with the pencil.</p>
          : (
            <div className="wrPlCards">
              {forest.map(({ element, branches }) => (
                <div key={element} className="wrPlCard wrPlCard--element">
                  <b className="wrPlCardTitle">{ELEMENT_LABEL[element]}</b>
                  {branches.map(b => card(b, 1))}
                </div>
              ))}
            </div>
          )
      )}
      {shown === 'choose' && <PlotlinePicker w={w} own={own} inherited={inherited} onToggle={toggle} />}
    </section>
  )
}

// The plot tree as collapsibles (each element, category, subcategory and cluster folds), a tick box on each plotline: ticked, it matters here.
// One chosen above (the book's, on a chapter) is ticked and fixed, with where it comes from.
function PlotlinePicker({ w, own, inherited, onToggle }: { w: WriterWorkspace; own: Set<string>; inherited: Map<string, string>; onToggle: (id: string, on: boolean) => void }) {
  const [open, setOpen] = useState<Set<string>>(new Set())
  const flip = (id: string) => setOpen(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const kids = (id: string | null) => (w.plotChildrenByParentId.get(id) ?? []).filter(n => n.kind !== 'plotpoint' && n.kind !== 'element')
  const fold = (id: string, label: string, depth: number, body: () => ReactNode, count: number) => {
    const isOpen = open.has(id)
    return (
      <div key={id} className="wrPlPickGroup">
        <button type="button" className="wrPlPickFold" style={{ paddingLeft: 4 + depth * 14 }} aria-expanded={isOpen} onClick={() => flip(id)}>
          {isOpen ? <ChevronDownIcon size={13} /> : <ChevronRightIcon size={13} />}<span>{label}</span><small>{count}</small>
        </button>
        {isOpen && body()}
      </div>
    )
  }
  const linesUnder = (n: PlotNode): number => kids(n.id).reduce((sum, k) => sum + (k.kind === 'plotline' ? 1 : linesUnder(k)), 0)
  const rows = (parentId: string, depth: number): ReactNode[] => {
    const here = kids(parentId)
    return [...sortByTitle(here.filter(n => n.kind === 'plotline')), ...sortByTitle(here.filter(n => n.kind !== 'plotline'))].map(n => {
      if (n.kind !== 'plotline') return fold(n.id, nodeLabel(n), depth, () => rows(n.id, depth + 1), linesUnder(n))
      const from = inherited.get(n.id)
      return (
        <label key={n.id} className="wrPlPickLine" style={{ paddingLeft: 4 + depth * 14 }}>
          <input type="checkbox" className="wrNavCheck" aria-label={`${nodeLabel(n)} matters here`} checked={own.has(n.id) || Boolean(from)} disabled={Boolean(from)} onChange={e => onToggle(n.id, e.target.checked)} />
          <span>{nodeLabel(n)}</span>
          {from && <small>from {from}</small>}
        </label>
      )
    })
  }
  const tops = kids(null).filter(n => n.kind === 'category')
  const elements = PLOT_ELEMENTS.map(e => ({ e, cats: sortByTitle(tops.filter(c => elementOfCategory(c) === e)) })).filter(x => x.cats.length > 0)
  return (
    <div className="wrPlPick" role="group" aria-label="Choose the plotlines">
      {elements.length === 0 && <p className="wrHint">The plot has no plotlines yet: add them in the Plot console.</p>}
      {elements.map(({ e, cats }) => fold(`element-${e}`, ELEMENT_LABEL[e], 0, () => cats.map(c => fold(c.id, nodeLabel(c), 1, () => rows(c.id, 2), linesUnder(c))), cats.reduce((s, c) => s + linesUnder(c), 0)))}
    </div>
  )
}

export default PlotlinesSection
