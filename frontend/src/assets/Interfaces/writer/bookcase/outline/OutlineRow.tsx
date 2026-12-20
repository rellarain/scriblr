import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'
import type { OutlineNode } from '../../../../../api/types'
import { stripeColorCss } from '../../../../../theme/bookColors'
import { ChevronDownIcon, ChevronRightIcon, CloseIcon, FlagIcon, GripIcon, PlusIcon } from '../../../../icons'
import { AwarenessEye } from '../../AwarenessEye'
import { textOf } from '../../plotFields'
import { nodeLabel } from '../../plotTree'
import { placeName } from '../plot/assignTool'
import { nodeLook } from '../plot/plotLook'
import { addable, an } from './levels'
import NodeForm from './NodeForm'
import StatusMark, { statusLabel } from './StatusMark'
import type { OutlineDesk } from './useOutlineDesk'

const nf = (n: number) => n.toLocaleString('en-US')
// "Chapter 4", "Scene 2": what a node is called beside its title.
export const rowLabel = (d: OutlineDesk, node: OutlineNode) => {
  const whole = placeName(d.ix, { ...node, title: '' } as OutlineNode)
  const last = whole.includes(', ') ? whole.slice(whole.lastIndexOf(', ') + 2) : whole
  return node.kind === 'arc' ? `Arc ${d.ix.kids(node.parentId).filter(n => n.kind === 'arc').findIndex(n => n.id === node.id) + 1}` : last.charAt(0).toUpperCase() + last.slice(1)
}

// A row of the outline: what it is and its working title (a press chooses it, for the Draft and the Plot to follow), how far a chapter has come, its words, and
// what can be added in it; the plotpoints assigned to it under that. The arrow opens everything about it to change.
export default function OutlineRow({ d, node, depth, open, chosen, flagged, dropping, hint, onOpen, onPick, onAdd, onGrip, onGripKey, short }: {
  d: OutlineDesk
  node: OutlineNode
  depth: number
  open: boolean
  chosen: boolean
  flagged: boolean
  // The classes of what is being dragged onto it: a plot square, or another row.
  dropping: string
  hint: string
  onOpen?: () => void
  onPick: () => void
  onAdd?: () => void
  onGrip?: (e: PointerEvent<HTMLElement>) => void
  onGripKey?: (e: KeyboardEvent) => void
  // At mini: the plotpoints only as a number, and nothing to edit.
  short?: boolean
}): ReactNode {
  const { w } = d
  const label = rowLabel(d, node), title = node.title.trim()
  const points = d.points.get(node.id) ?? []
  const status = node.kind === 'chapter' ? d.status(node) : null
  const counts = node.kind === 'book' || node.kind === 'arc' || node.kind === 'chapter'
  const words = d.words(node.id), goal = counts ? d.goalOf(node) : 0
  const next = addable(node.kind, d.used)[0]
  return (
    <div
      className={`bkORow bkORow--${node.kind}${chosen ? ' bkORow--on' : ''}${open ? ' bkORow--open' : ''}${dropping}${hint}`} data-row={node.id} data-drop={node.id} data-knode={node.id}
      style={{ marginLeft: depth * 14, borderLeftColor: stripeColorCss(w.levelHueOf(node)) }}
    >
      <div className="bkOTop">
        {!short && <button type="button" className="bkChev" aria-expanded={open} aria-label={`${open ? 'Close' : 'Edit'} ${label}`} title={open ? 'Close' : 'Edit'} onClick={onOpen}>{open ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}</button>}
        <button type="button" className="bkOName" aria-current={chosen || undefined} title={title || undefined} onClick={onPick}><b>{label}</b> {title || <i>Untitled</i>}</button>
        {flagged && <span role="img" aria-label="Has a revision flag" title="Has a revision flag"><FlagIcon size={12} /></span>}
        {status && <StatusMark status={status.status} label={statusLabel(status.status, status.byHand)} />}
        {!short && counts && <span className="bkNum bkOWords" title={goal ? `${nf(words)} of ${nf(goal)} words` : `${nf(words)} words`}>{goal ? `${nf(words)} / ${nf(goal)}` : nf(words)}</span>}
        {short && points.length > 0 && <span className="bkOCount" title={`${points.length} ${points.length === 1 ? 'plotpoint' : 'plotpoints'}`}>{points.length}</span>}
        {!short && next && node.kind !== 'book' && onAdd && <button type="button" className="bkIcon bkPTool" aria-label={`Add ${an(next)} in ${label}`} title={`Add ${an(next)}`} onClick={onAdd}><PlusIcon size={14} /></button>}
        {!short && onGrip && node.kind !== 'book' && <button type="button" className="bkIcon bkPTool bkGrip" aria-label={`Move ${label}: drag it, or use the up and down keys`} title="Drag to move it" onPointerDown={onGrip} onKeyDown={onGripKey}><GripIcon size={12} /></button>}
      </div>
      {!short && points.length > 0 && (
        <div className="bkChips bkOPoints" aria-label={`Plotpoints of ${label}`}>
          {points.map(({ point, placement }) => {
            const name = textOf(point, w.plotNodeById).title || nodeLabel(point)
            return (
              <span key={placement.id} className="bkChip bkChip--hued bkChip--own" style={nodeLook(point, w.plotNodeById, w.projectHue)}>
                {placement.awareness && <AwarenessEye state={placement.awareness} size={14} onCycle={() => w.cyclePlotAwareness(point.id, placement.id)} />}
                <button type="button" title="Open it in the Plot" onClick={() => d.openPlot(point.id)}>{name}</button>
                <button type="button" aria-label={`Take ${name} off ${label}`} title="Take it off" onClick={() => w.unplacePlotpoint(point.id, placement.id)}><CloseIcon size={12} /></button>
              </span>
            )
          })}
        </div>
      )}
      {open && <NodeForm d={d} node={node} />}
    </div>
  )
}
