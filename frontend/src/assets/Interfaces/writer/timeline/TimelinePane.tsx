import type { ReactNode } from 'react'
import { useStoredState } from '../storage'
import TimeSystemEditor from '../TimeSystemEditor'
import type { WriterWorkspace } from '../useWriterWorkspace'
import LanesView from './LanesView'
import MomentPane from './MomentPane'
import { useTimelineData } from './useTimelineData'
import './timeline.scss'

// The Timeline element (Setting and Timeline ST10): what it shows, a tab each: the lanes, its time systems, a moment, and the element (its card and its
// fields). Nothing is written in it but the calendars and the eras: everything else opens where it is kept.

export type TimelineTab = 'lanes' | 'tools' | 'moment' | 'beats'
export const TIMELINE_TAB = 'scriblr.writer.bookcase.timelineTab'
// The moment chosen (its key), shared by the lanes, the tree's moment rows and the moment's tab.
export const TIMELINE_MOMENT = 'scriblr.writer.bookcase.timelineMoment'
const TABS: Array<[TimelineTab, string]> = [['lanes', 'Lanes'], ['tools', 'Time systems'], ['moment', 'A moment'], ['beats', 'Element']]

export default function TimelinePane({ w, onPick, element }: {
  w: WriterWorkspace
  onPick: (id: string) => void
  // The element's own editor (its card and fields).
  element: ReactNode
}) {
  const [stored, setTab] = useStoredState<TimelineTab>(TIMELINE_TAB, 'lanes')
  const tab: TimelineTab = TABS.some(([t]) => t === stored) ? stored : 'lanes'
  const [chosen, setChosen] = useStoredState<string | null>(TIMELINE_MOMENT, null)
  const reading = tab === 'lanes' || tab === 'moment'
  return (
    <>
      <div className="bkRow">
        <div className="bkSeg" role="group" aria-label="What to show of the Timeline">
          {TABS.map(([t, say]) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{say}</button>)}
        </div>
      </div>
      {reading ? <Views w={w} tab={tab} chosen={chosen} onChoose={setChosen} onPick={onPick} />
        : tab === 'tools' ? <div className="bkEdit bkTimeSystems"><TimeSystemEditor w={w} /></div>
        : <div className="bkEdit">{element}</div>}
    </>
  )
}

// The lanes and a moment (what is in the project with a time is read only while one of them is shown).
function Views({ w, tab, chosen, onChoose, onPick }: { w: WriterWorkspace; tab: 'lanes' | 'moment'; chosen: string | null; onChoose: (key: string | null) => void; onPick: (id: string) => void }) {
  const { items, moments, ready } = useTimelineData(w)
  const systems = w.activeProject?.settings.timeSystems ?? []
  const moment = <MomentPane w={w} systems={systems} moments={moments} chosen={chosen} onChoose={onChoose} onPick={onPick} />
  return (
    <div className="bkEdit tlPane">
      {!ready && <p className="bkSoft" role="status">Reading the maps, the cast and the items…</p>}
      {tab === 'lanes' && <LanesView w={w} items={items} chosen={chosen} onMoment={onChoose} onPick={onPick} />}
      {(tab === 'moment' || chosen) && moment}
    </div>
  )
}
