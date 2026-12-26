import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import type { PlotNode } from '../../../../../api/types'
import { named, recogniser } from '../../../../../lib/desk/recognise'
import { compareByTitle, nodeLabel } from '../../plotTree'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { useDraftsHere } from '../../bookcase/draft/DraftsProvider'
import { draftPage } from '../../bookcase/draft/pages'
import { relevantLines, type OutlineIndex } from '../../bookcase/plot/assigning'
import { AssignSquare, placeName } from '../../bookcase/plot/assignTool'
import { nodeLook } from '../../bookcase/plot/plotLook'

// The top of the desk's Plot tab (D6): what of the plot is here, where the writing is. The plotlines assigned to the chapter chosen (or to the book,
// or whatever the Outline has chosen), then the entries named in its text that are not assigned to it, drawn as the tree draws what does not touch the
// place chosen: in outline. A press opens an entry's short card under its row.
export default function PlotHere({ w, ix, here, focusedId, allow, card, square, onPick, onShows }: {
  w: WriterWorkspace
  ix: OutlineIndex
  // What the Outline has chosen.
  here: string | null
  focusedId: string | null
  // The open node's card may be drawn here (it was not opened from the tree beneath).
  allow: boolean
  card: (node: PlotNode) => ReactNode
  // What stands at the end of a row (a tick, or how often it is assigned).
  square?: (node: PlotNode, label: string) => ReactNode
  onPick: (id: string) => void
  // Told whether the open node's card is here, so that the tree does not draw it too.
  onShows: (shows: boolean) => void
}) {
  const drafts = useDraftsHere()
  const byId = w.plotNodeById
  const node = here ? ix.byId.get(here) : undefined
  const page = useMemo(() => draftPage(ix, here), [ix, here])
  // The page's own node says which keywords count: the chapter the text is in, or the loose scene.
  const root = node ? ix.chain(node.id).find(n => n.kind === 'chapter' || n.loose) ?? node : undefined
  const assigned = useMemo(() => relevantLines(ix, here), [ix, here])
  const entries = useMemo(() => w.plotNodes.filter(n => (n.kind === 'plotline' || n.kind === 'place') && n.title.trim()).map(n => ({ id: n.id, title: n.title, keywords: n.keywords })), [w.plotNodes])
  const find = useMemo(() => recogniser(entries, new Set(relevantLines(ix, root?.id ?? here))), [entries, ix, root?.id, here])
  // The names in the page's texts, read again only when one of them (or what is looked for) has changed.
  const bodies = page.rows.map(r => (r.text?.momentId ? drafts.body(r.text.momentId) : '')).filter(b => b.trim() !== '')
  const read = useRef<{ find: unknown; bodies: string[]; ids: string[] } | null>(null)
  if (!read.current || read.current.find !== find || read.current.bodies.length !== bodies.length || read.current.bodies.some((b, i) => b !== bodies[i])) {
    read.current = { find, bodies, ids: [...new Set(bodies.flatMap(b => named(find(b))))] }
  }
  const lines = assigned.map(id => byId.get(id)).filter((n): n is PlotNode => !!n).sort(compareByTitle)
  const others = read.current.ids.filter(id => !assigned.includes(id)).map(id => byId.get(id)).filter((n): n is PlotNode => !!n).sort(compareByTitle)
  const shows = allow && focusedId !== null && [...lines, ...others].some(n => n.id === focusedId)
  useLayoutEffect(() => { onShows(shows) }, [shows]) // eslint-disable-line react-hooks/exhaustive-deps
  const where = node ? placeName(ix, node) : 'The project'
  const row = (n: PlotNode, apart: boolean) => {
    const label = nodeLabel(n), on = n.id === focusedId
    return [
      <div key={n.id} data-here={n.id} style={nodeLook(n, byId, w.projectHue)} className={`bkPRow bkPRow--${n.kind}${apart ? ' bkPRow--apart' : ' bkHued'}${on ? ' bkPRow--on' : ''}`}>
        <div className="bkGrow">
          <button type="button" className="bkPName" aria-current={on || undefined} aria-expanded={on && shows} onClick={() => onPick(n.id)}>{label}</button>
          {apart && <span className="bkPLevel">named, not assigned</span>}
        </div>
        {square?.(n, label) ?? <AssignSquare node={n} title={label} />}
      </div>,
      ...(on && shows ? [<div key={`${n.id}:card`}>{card(n)}</div>] : []),
    ]
  }
  return (
    <section className="dkPHere" aria-label={`Here: ${where}`}>
      <h4 className="bkLab dkPHead">Here <span>{where}</span></h4>
      <div className="bkPRows">
        {lines.flatMap(n => row(n, false))}
        {others.flatMap(n => row(n, true))}
        {lines.length === 0 && others.length === 0 && <p className="bkSoft">{node ? 'No plotline is assigned here, and none is named in its text yet.' : 'Choose a book or a chapter in the Outline: what of the plot is there shows here.'}</p>}
      </div>
    </section>
  )
}
