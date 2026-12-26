import { memo, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { DraftMark } from '../../../../../api/marksApi'
import type { PlotNode } from '../../../../../api/types'
import type { PlacedPoint } from '../../plotTree'
import { dropClass, useAssigning } from '../plot/assignTool'
import DraftText, { type Drawn, type TextDesk } from './DraftText'
import type { EditorHandle } from './editor/createEditor'
import type { TextRange } from './editor/layers'
import type { DraftRow as Row } from './pages'
import type { Passage } from './passages'
import { useDots } from './useDots'

// What the rows ask of the Draft, the same for all of them (see TextDesk).
export interface RowDesk extends TextDesk {
  openPlot: (id: string) => void
  // Pin a plotpoint to the sentence the caret is in.
  pin: (point: PlotNode, key: string) => void
  unpin: (markId: string) => void
  // Show a mark's words.
  show: (key: string, mark: DraftMark) => void
  // A loose text: cut it, or put it at the end of another.
  cut: (ownerId: string | null) => void
  join: (ownerId: string | null, toKey: string) => void
}
export interface RowPoint extends PlacedPoint { title: string; line: string; look: CSSProperties }
export interface RowLine { id: string; title: string; look: CSSProperties }

const TAG: Partial<Record<DraftMark['kind'], { className: string; title: string }>> = {
  placeholder: { className: 'bkPlaceholder', title: 'A placeholder: to come back to' }, setup: { className: 'bkSetup', title: 'A set-up' }, payoff: { className: 'bkPayoff', title: 'A payoff' },
}
const PLACEHOLDER = 'Write here.'

// One text of the page: what it is of, and its text. The plotpoints pinned to its sentences show as dots in the margin (the plotpoints themselves are on the
// container's head). Nothing of the outline is changed here.
function DraftRowView({ row, name, title, textName, status, saved, empty, version, awake, desk, marks, notes, feet, points, found, own, names = null, chosen, places, bare = false }: {
  row: Row
  // "Scene 2"; none over the project's own text.
  name: string
  title: string
  // The text's key on the page; none on a row that only heads what is in it.
  textName: string | null
  status: 'loading' | 'ready' | 'error' | undefined
  // The text the marks are counted in.
  saved: string
  empty: boolean
  version: number
  awake: boolean
  desk: RowDesk
  marks: DraftMark[]
  // What is noted on it, and the numbers of its footnotes (in their order).
  notes: Passage[]
  feet: string
  points: RowPoint[]
  found: Drawn | null
  own: ReadonlySet<string> | null
  names?: ((body: string) => TextRange[]) | null
  chosen: boolean
  // Where a loose text can go.
  places: Array<{ key: string; name: string }>
  // The text of a container (desk/draft/Container.tsx), which is the row itself and has its head.
  bare?: boolean
}) {
  const assign = useAssigning()
  const box = useRef<HTMLDivElement>(null)
  const [handle, setHandle] = useState<EditorHandle | null>(null)
  const pins = useMemo(() => marks.filter(m => m.kind === 'pin' && !m.stale), [marks])
  // The marks on words: a placeholder to come back to, a set-up, a payoff.
  const tags = useMemo(() => marks.filter(m => !m.stale && m.kind in TAG), [marks])
  // (Counted in the text as it was when the marks were read; or, when they were read before the text was, in the text as it is read.)
  const measured = useRef(saved)
  measured.current = saved
  const drawn = useMemo<Drawn>(() => {
    const numbers = feet.split(' ')
    let n = 0
    const noted = notes.flatMap(p => {
      const title = `${p.label}${p.text ? `: ${p.text}` : ''}`, at = { start: p.start, end: p.end, id: p.id, title }
      return p.kind === 'reaction' ? [] : p.kind === 'footnote' ? [{ ...at, className: 'bkFooted', after: numbers[n++] ?? '' }] : [{ ...at, className: p.kind === 'note' ? 'bkNoted' : 'bkFlagged' }]
    })
    return { body: measured.current, ranges: [...pins.map(m => ({ start: m.start, end: m.end, className: 'bkPinned', id: m.id })), ...tags.map(m => ({ start: m.start, end: m.end, id: m.id, ...TAG[m.kind]! })), ...noted] }
  }, [pins, tags, notes, feet, status]) // eslint-disable-line react-hooks/exhaustive-deps
  const ids = useMemo(() => pins.map(m => m.id), [pins])
  const { dots, measure } = useDots(handle, ids, box)
  const pointOf = (m: DraftMark) => points.find(p => p.point.id === m.plotpointId)
  const node = row.node, kind = node?.kind ?? 'project', heads = node !== null && !row.loose && !bare, own1 = node !== null && !row.loose && !bare
  const label = node ? `${name}${title ? `: ${title}` : ''}, draft` : 'Project draft'
  return (
    <div
      className={`bkDRow bkDRow--${kind}${row.text ? ' bkDRow--text' : ''}${row.loose ? ' bkDRow--loose' : ''}${chosen ? ' bkDRow--chosen' : ''}${bare ? ' bkDRow--bare' : ''}${own1 ? dropClass(assign, node!.id) : ''}`}
      data-drop={own1 ? node!.id : undefined} data-text={textName ?? undefined} data-row={bare ? undefined : node?.id}
    >
      <div className="bkDMain" ref={box}>
        {heads && (kind === 'chapter'
          ? <header className="bkDHead"><span className="bkDKick">{name}</span><h4 className="bkDTitle">{title || 'Untitled'}</h4></header>
          : <h5 className={kind === 'act' ? 'bkDAct' : 'bkDSub'}><b>{name}</b>{title && <> {title}</>}</h5>)}
        {row.loose && (
          <div className="bkDLoose">
            <span className="bkGrow"><b>{node ? `Loose text of ${name}` : 'Loose text of the project'}</b> It was written before there was anything lower to keep it in.</span>
            <button type="button" className="bkBtn" onClick={() => desk.cut(row.text!.ownerId)}>Cut it into rows</button>
            {places.length > 0 && <select aria-label="Put it at the end of" value="" onChange={e => { if (e.target.value) desk.join(row.text!.ownerId, e.target.value) }}><option value="">Put it at the end of{'\u2026'}</option>{places.map(p => <option key={p.key} value={p.key}>{p.name}</option>)}</select>}
          </div>
        )}
        {row.text && (status === 'ready'
          ? <div className="bkDWrite" data-empty={empty ? PLACEHOLDER : undefined}><DraftText at={row.text} name={textName!} label={label} version={version} awake={awake} desk={desk} marks={drawn} found={found} own={own} names={names} onHandle={setHandle} onTyped={measure} /></div>
          : <p className="bkDWait" role="status">{status === 'error' ? 'This text could not be read.' : 'Reading the text\u2026'}</p>)}
        {dots.map(d => {
          const mark = pins.find(m => m.id === d.id), point = mark && pointOf(mark), say = point ? `${point.line}: ${point.title}` : 'A plotpoint that is not assigned here'
          return mark && <button key={d.id} type="button" className="bkDot" style={{ ...(point?.look ?? {}), top: d.top, '--n': d.n } as CSSProperties} aria-label={`${say}. Show it in the plot`} title={say} onClick={() => { if (mark.plotpointId) desk.openPlot(mark.plotpointId) }} />
        })}
      </div>
    </div>
  )
}
export default memo(DraftRowView)
