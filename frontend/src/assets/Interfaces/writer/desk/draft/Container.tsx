import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import type { DraftMark } from '../../../../../api/marksApi'
import { UNIT_STATUSES, type OutlineNode, type OutlineNodeKind, type UnitStatus } from '../../../../../api/types'
import { STATUS_NAME } from '../../../../../lib/desk/unitStatus'
import { ChevronDownIcon, ChevronRightIcon, CloseIcon, GripIcon, PencilIcon, PeopleIcon, PinIcon, PlusIcon } from '../../../../icons'
import { an, KIND_NAME } from '../../bookcase/outline/levels'
import UnitStatusMark, { unitStatusLabel } from '../outline/UnitStatusMark'
import MenuButton, { type MenuItem } from './DeskMenu'
import type { DraftView } from './useDraftView'

// One container of the Draft's page (the Writer as a desk, D4): a chapter, an act, a scene or a moment, with its head and, inside it, its text or its lower
// level. The head is the node itself: its title and its one-line summary are typed there, its status is read from the work (or said), and the parts under
// the title line (the summary, its plotpoints, its place and time, who is named in it) each show or not from the View menu. The grip moves it, and holds
// the menu of what the keys do.

export type HeadKey = 'after' | 'parent' | 'break' | 'join' | 'up' | 'down' | 'out' | 'in' | 'head' | 'sibling' | 'delete' | 'loose'
// (D7: `placementId` is its placing on this node; who knows of it there: the reader, the characters, and which of them when some are picked.)
export interface HeadPoint { id: string; title: string; look: CSSProperties; pin: DraftMark | null; placementId: string; reader: boolean; characters: boolean; knownBy: string[] }
export interface HeadNamed { id: string; title: string; look: CSSProperties }
// What the containers ask of the page, the same for all of them.
export interface ContainerActs {
  patch: (id: string, patch: Partial<OutlineNode>) => void
  fold: (id: string) => void
  key: (id: string, key: HeadKey) => void
  add: (parentId: string, kind: OutlineNodeKind) => void
  // From the head down into the text (or the next head, where no text shows).
  down: (id: string) => void
  // The node's editor, in the Outline.
  edit: (id: string) => void
  openPlot: (id: string) => void
  pin: (pointId: string, nodeId: string) => void
  unpin: (markId: string) => void
  showPin: (nodeId: string, mark: DraftMark) => void
  grip: (e: PointerEvent<HTMLElement>, id: string) => void
  dragged: () => boolean
  hint: (id: string) => string
  // D7 (headPoints.tsx): a plotpoint added from the head, and who knows of one placed there.
  pointMenu?: (nodeId: string, onNew: (lineId: string, lineTitle: string) => void) => MenuItem[]
  newPoint?: (nodeId: string, lineId: string, text: string) => void
  knowsMenu?: (nodeId: string, point: HeadPoint) => MenuItem[]
}

const nf = (n: number) => n.toLocaleString('en-US')

export default function Container({ node, name, root = false, leaf, into, status, byHand, words, folded, chosen = false, view, points, named, where, drop = '', pins = true, takesPoints = false, acts, children }: {
  node: OutlineNode
  // "Scene 2".
  name: string
  // The page's own node: a chapter (or a loose scene) with its title large, and no box, grip or fold.
  root?: boolean
  // Nothing is under it: it has the text.
  leaf: boolean
  // What a new one after what it is in would be (Ctrl+Enter).
  into: OutlineNodeKind | null
  status: UnitStatus
  byHand: boolean
  words: number
  folded: boolean
  chosen?: boolean
  view: DraftView
  points: HeadPoint[]
  named: HeadNamed[]
  // Where and when it happens, as words (none: not shown for this level).
  where: { place: string; time: string } | null
  // What a plotline or a plotpoint held over it makes of it (the assign tool's classes).
  drop?: string
  // Whether a plotpoint can be pinned to a sentence from here (not on a card: there is no text there).
  pins?: boolean
  // A plotpoint can be placed on it: a chapter, or the lowest level under one.
  takesPoints?: boolean
  acts: ContainerActs
  children?: ReactNode
}) {
  const id = node.id, kind = node.kind, title = node.title.trim(), label = title ? `${name}: ${title}` : name
  // A new plotpoint being worded here, once its plotline is picked.
  const [wording, setWording] = useState<{ lineId: string; line: string; text: string } | null>(null)
  const adds = takesPoints && !!acts.pointMenu
  const headKey = (e: KeyboardEvent<HTMLInputElement>, last: boolean) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault()
      const next = last ? null : e.currentTarget.closest('.dkc')?.querySelector<HTMLElement>(':scope > .dkcPart .dkcSum')
      if (next) next.focus(); else acts.down(id)
    } else if (e.key === 'ArrowUp' && last) { e.preventDefault(); e.currentTarget.closest('.dkc')?.querySelector<HTMLElement>(':scope > .dkcHead .dkcTitle')?.focus() }
    else if (e.key === 'Escape') { e.preventDefault(); acts.down(id) }
  }
  const menu: MenuItem[] = root ? [] : [
    { label: `A new ${kind} after this one`, keys: leaf ? 'Shift+Enter' : undefined, icon: <PlusIcon size={13} />, onPick: () => acts.key(id, leaf ? 'after' : 'sibling') },
    ...(into ? [{ label: `A new ${into} after this one\u2019s`, keys: leaf ? 'Ctrl+Enter' : undefined, onPick: () => acts.key(id, 'parent') }] : []),
    ...(leaf ? [{ label: 'Break it down a level', keys: 'Ctrl+Shift+Enter', disabled: kind === 'moment', onPick: () => acts.key(id, 'break') }, { label: 'Join to the one above', keys: 'Backspace at the start', onPick: () => acts.key(id, 'join') }] : []),
    { rule: true },
    { label: 'Move up', keys: 'Alt+Up', onPick: () => acts.key(id, 'up') }, { label: 'Move down', keys: 'Alt+Down', onPick: () => acts.key(id, 'down') },
    { label: 'Move out a level', keys: 'Alt+Left', onPick: () => acts.key(id, 'out') }, { label: 'Move in a level', keys: 'Alt+Right', onPick: () => acts.key(id, 'in') },
    { rule: true },
    { label: 'Its head: title, summary', keys: 'F2', onPick: () => acts.key(id, 'head') },
    { label: 'Its editor: place, time, notes', icon: <PencilIcon size={13} />, onPick: () => acts.edit(id) },
    { label: folded ? 'Unfold' : 'Fold', onPick: () => acts.fold(id) },
    ...(kind === 'scene' ? [{ label: 'Make it a loose scene', onPick: () => acts.key(id, 'loose') }] : []),
    { label: 'Delete', onPick: () => acts.key(id, 'delete') },
  ]
  const statuses: MenuItem[] = [
    ...UNIT_STATUSES.map((s): MenuItem => ({ label: STATUS_NAME[s], icon: <UnitStatusMark status={s} size={14} />, keys: s === status ? 'now' : undefined, onPick: () => acts.patch(id, { status: s }) })),
    { rule: true }, { label: 'Read it from the work', disabled: !byHand, onPick: () => acts.patch(id, { status: null }) },
  ]
  const shown = root || !folded
  return (
    <div className={`dkc dkc--${kind}${root ? ' dkc--root' : ''}${leaf ? ' dkc--leaf' : ''}${folded && !root ? ' dkc--folded' : ''}${chosen ? ' dkc--chosen' : ''}${drop}${acts.hint(id)}`} data-row={id} data-drop={id} role="group" aria-label={label}>
      <div className="dkcHead">
        {!root && <MenuButton className="dkcGrip" label={`${label}: move it, or open its menu`} title="Drag to move it with its text. Press for its menu" items={menu} canOpen={() => !acts.dragged()} onPointerDown={e => acts.grip(e, id)}><GripIcon size={13} /></MenuButton>}
        {!root && <button type="button" className="dkcFold" aria-expanded={!folded} aria-label={`${folded ? 'Unfold' : 'Fold'} ${label}`} title={folded ? 'Unfold' : 'Fold'} onClick={() => acts.fold(id)}>{folded ? <ChevronRightIcon size={14} /> : <ChevronDownIcon size={14} />}</button>}
        <span className={root ? 'bkDKick dkcKick' : 'dkcName'}>{name}</span>
        <input className="dkcTitle" value={node.title} placeholder="Untitled" aria-label={`${name}: title`} onChange={e => acts.patch(id, { title: e.target.value })} onKeyDown={e => headKey(e, !view.summary)} />
        <MenuButton className="dkcStatus" label={`${name} is ${unitStatusLabel(status, byHand).toLowerCase()}. Change it`} title={`${unitStatusLabel(status, byHand)}. Press to say it yourself`} items={statuses} wide={210}><UnitStatusMark status={status} /></MenuButton>
        <span className="bkNum dkcWords" title={`${nf(words)} ${words === 1 ? 'word' : 'words'}`}>{nf(words)}</span>
        {!root && <button type="button" className="dkcPlus" aria-label={`Add ${an(kind)} after ${label}`} title={`Add ${an(kind)} after it`} onClick={() => acts.key(id, 'sibling')}><PlusIcon size={13} /></button>}
      </div>
      {shown && view.summary && (
        <div className="dkcPart"><span className="dkcKey">Summary</span>
          <input className="dkcSum" value={node.synopsis} placeholder="A summary, in a line." aria-label={`${name}: summary`} onChange={e => acts.patch(id, { synopsis: e.target.value })} onKeyDown={e => headKey(e, true)} />
        </div>
      )}
      {shown && view.points && (points.length > 0 || adds) && (
        <div className="dkcPart"><span className="dkcKey">Plotpoints</span>
          <span className="dkcChips">{points.map(p => (
            <span key={p.id} className={`dkcPoint bkHued${p.reader ? '' : ' dkcPoint--hollow'}`} style={p.look} title={p.reader ? undefined : 'The reader does not know this yet'}>
              <button type="button" className="dkcPointName" title="Show it in the Plot" onClick={() => acts.openPlot(p.id)}>{p.title}</button>
              {acts.knowsMenu && <MenuButton className="dkcTool" label={`Who knows of ${p.title}`} title={`Who knows: ${p.reader ? 'the reader' : 'not the reader'}, ${p.characters ? (p.knownBy.length ? `${p.knownBy.length} of the characters` : 'the characters') : 'not the characters'}`} items={acts.knowsMenu(id, p)} wide={250}><PeopleIcon size={12} /></MenuButton>}
              {leaf && pins && (p.pin
                ? <><button type="button" className="dkcTool" aria-label={`${p.title} is pinned to a sentence: show it`} title={`Pinned: \u201c${p.pin.snippet.slice(0, 80)}\u201d. Press to show it`} aria-pressed="true" onClick={() => acts.showPin(id, p.pin!)}><PinIcon size={12} /></button>
                  <button type="button" className="dkcTool" aria-label={`Take the pin of ${p.title} off`} title="Take the pin off" onClick={() => acts.unpin(p.pin!.id)}><CloseIcon size={11} /></button></>
                : <button type="button" className="dkcTool" aria-label={`Pin ${p.title} to the sentence you are in`} title="Pin it to the sentence you are in" onMouseDown={e => e.preventDefault()} onClick={() => acts.pin(p.id, id)}><PinIcon size={12} /></button>)}
            </span>
          ))}
          {wording && (
            <input
              className="dkcSum dkcNewPoint" autoFocus value={wording.text} maxLength={200} placeholder={`What happens, in ${wording.line}`} aria-label={`A new plotpoint of ${wording.line}`}
              onChange={e => setWording({ ...wording, text: e.target.value })} onBlur={() => { if (!wording.text.trim()) setWording(null) }}
              onKeyDown={e => {
                if (e.key === 'Enter') { e.preventDefault(); if (wording.text.trim()) acts.newPoint?.(id, wording.lineId, wording.text); setWording(null) }
                else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setWording(null) }
              }}
            />
          )}
          </span>
          {adds && !wording && <MenuButton className="dkcTool" label={`Add a plotpoint to ${label}`} title="Add a plotpoint: pick its plotline first" items={acts.pointMenu!(id, (lineId, line) => setWording({ lineId, line, text: '' }))} wide={260}><PlusIcon size={12} /></MenuButton>}
        </div>
      )}
      {shown && view.where && where && (
        <div className="dkcPart"><span className="dkcKey">Place, time</span>
          <span className="dkcWhere">{[where.place, where.time].filter(Boolean).join(' \u00b7 ') || <i>Not said yet</i>}</span>
          <button type="button" className="dkcTool" aria-label={`Set the place and time of ${label}`} title="Set them in its editor" onClick={() => acts.edit(id)}><PencilIcon size={12} /></button>
        </div>
      )}
      {shown && view.named && named.length > 0 && (
        <div className="dkcPart"><span className="dkcKey">Named</span>
          <span className="dkcChips">{named.map(x => <button key={x.id} type="button" className="bkChip bkChip--hued bkHued" style={x.look} title="Show it in the Plot" onClick={() => acts.openPlot(x.id)}>{x.title}</button>)}</span>
        </div>
      )}
      {shown && children}
    </div>
  )
}

// The buttons under a page (and in a node with nothing in it yet): one more of a level at its end.
export function AddInto({ parentId, kinds, acts }: { parentId: string; kinds: OutlineNodeKind[]; acts: ContainerActs }) {
  return <div className="dkcAdd">{kinds.map(k => <button key={k} type="button" className="bkBtn" onClick={() => acts.add(parentId, k)}><PlusIcon size={13} /> {KIND_NAME[k]}</button>)}</div>
}
