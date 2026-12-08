import { useMemo, type CSSProperties, type ReactNode } from 'react'
import { PencilIcon } from '../../../icons'
import { useStoredState } from '../shared'
import { formatTime, formatUnit } from '../timeSystem'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { ordinal, storySections, timelineBooks, timelineChapters, type TimelineChapter, type TimelineSection } from './timeline'

// The Outline console's Timeline tile (the WUI levels redesign, SL7; wui-v1.md, The Shelf level's consoles): the chapters of the books shown, in story
// order (when they happen: dated by their scenes, chapters in linked time systems together, the axis of each system above) or in reading order (as the
// book has them, each with its time), a lane a book. A chapter read after one that happens later is marked a flashback. The chosen chapter is told
// below, with Write.

type Order = 'story' | 'read'

function Block({ c, column, row, chosen, onChoose, w }: { c: TimelineChapter; column: number; row: number; chosen: boolean; onChoose: () => void; w: WriterWorkspace }) {
  const when = c.time ? formatTime(c.book.system, c.time) : 'not dated'
  return (
    <button
      type="button" className={`wrTimelineBlock${chosen ? ' on' : ''}`} aria-pressed={chosen}
      aria-label={`Chapter ${c.no}, ${c.name}: ${when}${c.flashback ? ', a flashback' : ''}`}
      style={{ gridColumn: column + 2, gridRow: row, '--wr-tl-fill': w.levelFillOf(c.node) } as CSSProperties} onClick={onChoose}
    >
      <b>{c.no} {c.name}</b>
      <small>{when}</small>
      {c.flashback && <i className="wrTimelineTag">flashback</i>}
    </button>
  )
}

// A run of labels along a grid row: each column's, shown only where it changes from the column before (an axis).
function Axis({ name, row, labels }: { name: string; row: number; labels: Array<string | null> }) {
  return (
    <>
      <span className="wrTimelineAxisName" style={{ gridColumn: 1, gridRow: row }}>{name}</span>
      {labels.map((l, i) => (l !== null && l !== labels[i - 1] ? <span key={i} className="wrTimelineTick" style={{ gridColumn: i + 2, gridRow: row }}>{l}</span> : null))}
    </>
  )
}

function Grid({ label, columns, children }: { label: string; columns: number; children: ReactNode }) {
  return (
    <div className="wrTimelineScroll">
      <div className="wrTimelineGrid" role="group" aria-label={label} style={{ gridTemplateColumns: `max-content repeat(${Math.max(columns, 1)}, minmax(8em, 1fr))` }}>{children}</div>
    </div>
  )
}

// The books' lanes: the books the chapters belong to, in reading order.
const lanesOf = (chapters: TimelineChapter[]) => [...new Map(chapters.map(c => [c.book.node.id, c.book])).values()]

function StorySection({ s, first, w, chosen, onChoose }: { s: TimelineSection; first: TimelineSection; w: WriterWorkspace; chosen: string | null; onChoose: (id: string) => void }) {
  const lanes = lanesOf([...s.chapters].sort((a, b) => a.read - b.read))
  const top = s.axis.units[0]
  const axisRows = [
    { name: s.axis.name, labels: s.tops.map(v => (v === null || !top ? null : formatUnit(top, v))) },
    ...s.linked.map(l => ({ name: l.system.name, labels: s.tops.map(v => (v === null || !l.system.units[0] ? null : formatUnit(l.system.units[0], v - l.offset))) })),
  ]
  const note = s === first
    ? `Dated in ${s.axis.name}${s.linked.length > 0 ? `; ${s.linked.map(l => l.system.name).join(', ')} ${s.linked.length === 1 ? 'follows its link' : 'follow their links'}` : ''}`
    : `${s.axis.name}, not linked to ${first.axis.name}: in an order of its own`
  return (
    <section className="wrTimelineSection" aria-label={`Story order: ${s.axis.name}`}>
      <p className="wrTimelineNote">{note}</p>
      <Grid label={`Story order: ${s.axis.name}`} columns={s.chapters.length}>
        {axisRows.map((r, i) => <Axis key={r.name + i} name={r.name} row={i + 1} labels={r.labels} />)}
        {lanes.map((b, li) => {
          const row = axisRows.length + li + 1
          return (
            <Lane key={b.node.id} name={b.system.id === s.axis.id ? b.label : `${b.label} (${b.system.name})`} row={row}>
              {s.chapters.map((c, ci) => (c.book.node.id === b.node.id
                ? <Block key={c.node.id} c={c} column={ci} row={row} chosen={chosen === c.node.id} onChoose={() => onChoose(c.node.id)} w={w} /> : null))}
            </Lane>
          )
        })}
      </Grid>
    </section>
  )
}

function Lane({ name, row, children }: { name: string; row: number; children: ReactNode }) {
  return (
    <>
      <span className="wrTimelineLaneName" style={{ gridColumn: 1, gridRow: row }}>{name}</span>
      {children}
    </>
  )
}

function Detail({ c, sections, w }: { c: TimelineChapter; sections: TimelineSection[]; w: WriterWorkspace }) {
  const section = sections.find(s => s.chapters.includes(c))
  const at = section ? section.chapters.indexOf(c) : -1
  const told = c.time && section
    ? `${formatTime(c.book.system, c.time)}. Read ${ordinal(c.no)} in ${c.book.label}, happens ${ordinal(at + 1)} of ${section.chapters.length} in story order${c.flashback && c.before ? `: a flashback, set before chapter ${c.before.no}, ${c.before.name}` : ''}.`
    : 'Not dated yet: give a scene in it a time, and the chapter takes the earliest.'
  return (
    <div className="wrTimelineDetail" aria-label="The chosen chapter">
      <div className="wrTimelineDetailHead">
        <b>Chapter {c.no}, {c.name}</b>
        <button type="button" className="wrIconBtn" aria-label="Write the chapter" title="Write the chapter" onClick={() => w.openChapter(c.node.id)}><PencilIcon size={16} /></button>
      </div>
      <p className="wrHint">{told}</p>
    </div>
  )
}

export default function TimelineTile({ w }: { w: WriterWorkspace }) {
  const systems = useMemo(() => w.activeProject?.settings.timeSystems ?? [], [w.activeProject?.settings.timeSystems])
  const [order, setOrder] = useStoredState<Order>('scriblr.writer.shelf.timeline.order', 'story')
  const [hidden, setHidden] = useStoredState<string[]>('scriblr.writer.shelf.timeline.hidden', [])
  const [chosen, setChosen] = useStoredState<string | null>('scriblr.writer.shelf.timeline.chosen', null)
  const books = useMemo(() => timelineBooks(w.outlineNodes, systems), [w.outlineNodes, systems])
  const shown = useMemo(() => new Set(books.map(b => b.node.id).filter(id => !hidden.includes(id))), [books, hidden])
  const chapters = useMemo(() => timelineChapters(w.outlineNodes, systems, shown), [w.outlineNodes, systems, shown])
  const { sections, undated } = useMemo(() => storySections(chapters, systems), [chapters, systems])
  const pick = chapters.find(c => c.node.id === chosen) ?? null
  const toggle = (id: string) => setHidden(hidden.includes(id) ? hidden.filter(x => x !== id) : [...hidden, id])

  if (books.length === 0) return <p className="wrMuted">No books yet: add one in Structure.</p>
  const lanes = lanesOf(chapters)
  return (
    <div className="wrTimeline">
      <div className="wrTimelineHead">
        <div className="wrChoice" role="group" aria-label="Order">
          <button type="button" className={order === 'story' ? 'on' : undefined} aria-pressed={order === 'story'} onClick={() => setOrder('story')}>Story order</button>
          <button type="button" className={order === 'read' ? 'on' : undefined} aria-pressed={order === 'read'} onClick={() => setOrder('read')}>Reading order</button>
        </div>
        {books.length > 1 && (
          <div className="wrChoice" role="group" aria-label="Books shown">
            {books.map(b => <button key={b.node.id} type="button" className={shown.has(b.node.id) ? 'on' : undefined} aria-pressed={shown.has(b.node.id)} onClick={() => toggle(b.node.id)}>{b.label}</button>)}
          </div>
        )}
      </div>
      {shown.size === 0 && <p className="wrMuted">Choose a book to see its chapters.</p>}
      {shown.size > 0 && chapters.length === 0 && <p className="wrMuted">No chapters yet.</p>}
      {order === 'story' && sections.map(s => <StorySection key={s.axis.id} s={s} first={sections[0]} w={w} chosen={pick?.node.id ?? null} onChoose={setChosen} />)}
      {order === 'story' && chapters.length > 0 && sections.length === 0 && <p className="wrHint">No chapter is dated yet: give the scenes a time in the Outline, and each chapter takes its earliest.</p>}
      {order === 'story' && undated.length > 0 && (
        <div className="wrTimelineUndated" role="group" aria-label="Not dated yet">
          <span className="wrTimelineNote">Not dated yet</span>
          {undated.map(c => (
            <button key={c.node.id} type="button" className={`wrTimelineChip${pick?.node.id === c.node.id ? ' on' : ''}`} aria-pressed={pick?.node.id === c.node.id} onClick={() => setChosen(c.node.id)}>
              {c.book.label}: {c.no} {c.name}
            </button>
          ))}
        </div>
      )}
      {order === 'read' && chapters.length > 0 && (
        <section className="wrTimelineSection" aria-label="Reading order">
          <p className="wrTimelineNote">As the books are read, each chapter with its time</p>
          <Grid label="Reading order" columns={chapters.length}>
            <Axis name="Read" row={1} labels={chapters.map(c => String(c.read + 1))} />
            {lanes.map((b, li) => (
              <Lane key={b.node.id} name={b.label} row={li + 2}>
                {chapters.filter(c => c.book.node.id === b.node.id).map(c => (
                  <Block key={c.node.id} c={c} column={c.read} row={li + 2} chosen={pick?.node.id === c.node.id} onChoose={() => setChosen(c.node.id)} w={w} />
                ))}
              </Lane>
            ))}
          </Grid>
        </section>
      )}
      {pick && <Detail c={pick} sections={sections} w={w} />}
    </div>
  )
}
