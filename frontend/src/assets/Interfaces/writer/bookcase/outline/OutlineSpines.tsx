import type { CSSProperties, KeyboardEvent } from 'react'
import { dragJustEnded } from '../../../../../components/tiles/tileDragBus'
import { SAT_MIDDLE, bookThemeHue, fillColorCss, outlineSat } from '../../../../../theme/bookColors'
import { PlusIcon } from '../../../../icons'
import { ownHue } from '../../levelHues'
import { shelfGroups } from '../../outlineTree'
import { nodeLabel } from '../../plotTree'
import { BOTTOM_BARS, Bar, NO_PROGRESS, TOP_BARS } from '../../Shelf'
import { dropClass, useAssigning } from '../plot/assignTool'
import { useRowDrag } from '../rowDrag'
import NodeForm from './NodeForm'
import { spineStep } from './spineMove'
import type { OutlineDesk } from './useOutlineDesk'

const HIGH = 132
const widthOf = (goal: number) => Math.max(24, Math.min(54, 16 + goal / 3800))
const heightOf = (goal: number) => Math.min(HIGH, 104 + goal / 4000)

// The project's books along the top of the Outline: a divider for each series (pressed, its settings open beside its name) and a spine for each book, which shows
// its cover while it is the one chosen. Spines are dragged into order, or moved by the arrow keys, and a plotline's square is dropped on them.
export default function OutlineSpines({ d, onAdded, onFirst, desk }: {
  d: OutlineDesk
  onAdded: (id: string) => void
  // The project's first book, going into this series (null: none): says whether the project's own text becomes it instead.
  onFirst: (seriesId: string | null) => boolean
  // The desk (D3): a series' settings open in the Outline's editor, not beside its name, and a series can be added whether or not the level is on
  // (`onLevel` switches it on).
  desk?: { onLevel: (kind: 'series') => void }
}) {
  const { w, ix } = d
  const assign = useAssigning()
  const groups = shelfGroups(w.outlineNodes)
  const picked = ix.byId.get(w.pickedId ?? '')
  const book = ix.chain(w.pickedId).find(n => n.kind === 'book')
  const progress = w.projectProgress[w.activeProjectId ?? '']
  const kind = (id: string) => ix.byId.get(id)?.kind
  const drag = useRowDrag({
    scope: '[data-spines]', across: true,
    into: (id, row) => kind(id) === 'book' && kind(row) === 'series',
    can: (id, at) => {
      const target = ix.byId.get(at.row ?? '')
      if (!target) return false
      return kind(id) === 'book' ? true : target.kind === 'series' || target.parentId === null
    },
    onDrop: (id, at) => {
      const target = ix.byId.get(at.row ?? '')
      if (!target) return
      if (kind(id) === 'book' && target.kind === 'series') { w.moveOutlineNodeInto(id, target.id, null); return }
      const beside = ix.kids(target.parentId).filter(n => n.id !== id)
      w.moveOutlineNodeInto(id, target.parentId, at.after ? beside[beside.findIndex(n => n.id === target.id) + 1]?.id ?? null : target.id)
    },
  })
  const onKey = (e: KeyboardEvent, id: string) => {
    const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!by) return
    e.preventDefault()
    const to = spineStep(groups, id, by)
    if (to) w.moveOutlineNodeInto(id, to.parentId, to.beforeId)
  }
  let n = 0
  const spines = (books: typeof w.outlineNodes, hue: number) => books.map(b => {
    n += 1
    const on = book?.id === b.id, label = nodeLabel(b), goal = d.goalOf(b), bars = progress?.[b.id], words = bars?.words ?? NO_PROGRESS
    const row = (defs: typeof TOP_BARS) => defs.map(x => (bars?.[x.key]?.total ?? 0) > 0 && <Bar key={x.key} measure={bars![x.key]} label={x.label} unit={x.unit} />)
    return (
      <button
        key={b.id} type="button" data-row={b.id} data-drop={b.id} aria-pressed={on} aria-label={`${label}, book ${n}. The arrow keys move it`} title={label}
        className={`bkSpine${on ? ' bkSpine--cover' : ''}${dropClass(assign, b.id)}${drag.hint(b.id)}`}
        style={{ width: on ? 108 : widthOf(goal), height: on ? HIGH : heightOf(goal), '--wr-spine': fillColorCss(bookThemeHue(b, hue), SAT_MIDDLE) } as CSSProperties}
        onPointerDown={e => drag.start(e, b.id)} onKeyDown={e => onKey(e, b.id)} onClick={() => { if (!dragJustEnded()) w.pickOutline(picked?.id === b.id ? null : b.id) }}
      >
        {on ? <><span className="bkCoverTitle">{label}</span><span className="bkNum">{d.words(b.id).toLocaleString('en-US')} words</span></> : (
          <>
            <b aria-hidden="true">{n}</b>
            <span className="wrSpineBars">{row(TOP_BARS)}</span>
            <span className="wrSpineWords">{words.total > 0 && <Bar vertical measure={words} label="Words" unit="words of the goal" />}</span>
            <span className="wrSpineBars">{row(BOTTOM_BARS)}</span>
          </>
        )}
      </button>
    )
  })
  return (
    <div className={book ? 'bkStrip bkStrip--picked' : 'bkStrip'} data-spines="" onWheel={e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && !(e.target as HTMLElement).closest('.bkSeriesEdit')) e.currentTarget.scrollLeft += e.deltaY }}>
      {groups.map((g, i) => {
        const hue = (g.series ? ownHue(g.series) : null) ?? w.projectHue
        if (!g.series) return <div key={`loose-${i}`} className="bkSpines">{spines(g.books, hue)}</div>
        const s = g.series, open = picked?.id === s.id, name = s.title.trim() || 'Untitled series'
        return (
          <div key={s.id} className={`bkSeries${drag.hint(s.id)}`} role="group" aria-label={`Series: ${name}`} style={{ '--c': fillColorCss(hue, outlineSat('series')) } as CSSProperties}>
            <button
              type="button" className="bkSeriesName" data-row={s.id} aria-expanded={open} aria-label={`${name}: series settings`} title={`${name}: series settings`}
              onPointerDown={e => drag.start(e, s.id)} onClick={() => { if (!dragJustEnded()) w.pickOutline(open ? null : s.id) }}
            >{name}</button>
            {open && !desk && <div className="bkSeriesEdit"><NodeForm d={d} node={s} /></div>}
            <div className="bkSpines">{spines(g.books, hue)}{g.books.length === 0 && <span className="bkSoft bkNoBooks">No books in it yet.</span>}</div>
          </div>
        )
      })}
      <div className="bkStripAdd">
        {(desk || d.used.has('series')) && <button type="button" className="bkBtn" onClick={() => { desk?.onLevel('series'); const id = w.addOutlineNode(null, 'series'); w.pickOutline(id); onAdded(id) }}><PlusIcon size={13} /> Series</button>}
        <button type="button" className="bkBtn" onClick={() => { const into = picked?.kind === 'series' ? picked.id : book?.parentId ?? null; if (onFirst(into)) return; const id = w.addOutlineNode(into, 'book'); w.pickOutline(id); onAdded(id) }}><PlusIcon size={13} /> Book</button>
      </div>
    </div>
  )
}
