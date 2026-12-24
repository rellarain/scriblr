import type { TimeSystem } from '../../../../api/types'
import { ChevronLeftIcon, ChevronRightIcon } from '../../../icons'
import { requestShelf } from '../bookcase/shelfRequests'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { sameMoment } from '../timeSystem'
import { momentTitle, type Moment, type TimeItem, type TimeItemKind } from './timelineItems'

// A moment of the Timeline (ST10): written out in its calendar (its id), with what is at it, each opening where it is kept; the moments before and after
// it a step away. A moment is only there while something is at it.

export const KIND_SAYS: Record<TimeItemKind, string> = {
  scene: 'Scene', chapter: 'Chapter', book: 'Book', plotpoint: 'Plotpoint', answer: 'Time field', span: 'Span', change: 'Map change', stop: 'Journey',
  state: 'State', arc: 'Arc stage', event: 'Life event', relationship: 'Relationship', holding: 'Who has it', itemState: 'Item',
}

// Where an item opens: an outline node in the Outline (shown), a plot node in the Plot.
export function openItem(w: WriterWorkspace, it: TimeItem, onPick: (id: string) => void): void {
  if ('outline' in it.open) { w.pickOutline(it.open.outline); requestShelf({ tile: 'outline' }) }
  else onPick(it.open.plot)
}

export default function MomentPane({ w, systems, moments, chosen, onChoose, onPick }: {
  w: WriterWorkspace
  systems: TimeSystem[]
  moments: Moment[]
  chosen: string | null
  onChoose: (key: string | null) => void
  onPick: (id: string) => void
}) {
  const i = chosen ? moments.findIndex(m => m.key === chosen) : -1
  const m = i >= 0 ? moments[i] : null
  return (
    <div className="tlMoment" role="region" aria-label="A moment">
      <div className="bkRow">
        <button type="button" className="bkIcon" aria-label="The moment before" title="The moment before" disabled={i <= 0} onClick={() => onChoose(moments[i - 1].key)}><ChevronLeftIcon size={16} /></button>
        <div className="bkGrow">
          <span className="bkLab">A moment</span>
          <h4 className="tlMomentTitle">{m ? momentTitle(systems, m.moment) : chosen ? 'Gone' : 'None chosen'}</h4>
        </div>
        <button type="button" className="bkIcon" aria-label="The moment after" title="The moment after" disabled={i < 0 || i >= moments.length - 1} onClick={() => onChoose(moments[i + 1].key)}><ChevronRightIcon size={16} /></button>
      </div>
      {!m && <p className="bkSoft">{chosen ? 'Nothing is at that moment any more: it went with the last thing at it.' : moments.length ? 'Choose a moment on the lanes, or under Timeline in the tree.' : 'Nothing has a time yet: give a scene, a plotpoint, a Time field or a span one.'}</p>}
      {m && (
        <ul className="tlMomentList">
          {m.items.map((it, k) => (
            <li key={`${it.id}:${k}`}>
              <span className="bkLab">{it.kind === 'span' ? (it.end && sameMoment(it.end, m.moment) && !sameMoment(it.moment, m.moment) ? 'Span ends' : 'Span starts') : KIND_SAYS[it.kind]}</span>
              <button type="button" className="tlMomentItem" onClick={() => openItem(w, it, onPick)} title={'outline' in it.open ? 'Open it in the Outline' : 'Open it in the Plot'}>{it.label}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
