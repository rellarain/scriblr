import { useEffect, useRef, useState } from 'react'
import { PauseIcon, PlayIcon } from '../../../icons'
import type { StoryPoint } from '../characters/story'
import { momentsOf } from './mapHistory'
import type { MapDraft } from './mapModel'

// The map over the story (M3), above the canvas: the point of the story the map is shown at (from the start, or a chapter or scene), and a chip for each
// point where a place of this map changes (built, changed, ruined, gone), which shows the map there. Play steps through those points, one a second and a
// bit, and stops at the last. The same point is "Where everyone is at" of the journeys and the items' badges.
export function StoryBar({ draft, points, at, onAt }: { draft: MapDraft; points: StoryPoint[]; at: string; onAt: (pointId: string) => void }) {
  const moments = momentsOf(draft, points)
  const [playing, setPlaying] = useState(false)
  const step = useRef({ at, moments, onAt })
  step.current = { at, moments, onAt }
  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      const { at: now, moments: list, onAt: go } = step.current
      const i = list.findIndex(m => m.at === now)
      const next = list[i + 1]
      if (next) go(next.at)
      else setPlaying(false)
    }, 1200)
    return () => window.clearInterval(timer)
  }, [playing])
  useEffect(() => { setPlaying(false) }, [draft.id])
  if (points.length === 0) return null
  const play = () => {
    if (playing) { setPlaying(false); return }
    // From the start when the map is at the last change (or past it).
    if (moments.length === 0) return
    const i = moments.findIndex(m => m.at === at)
    if (i === moments.length - 1 || i < 0) onAt(moments[0].at)
    setPlaying(true)
  }
  return (
    <div className="mapStoryBar" role="group" aria-label="The map over the story">
      <span className="mapStoryTitle">The map over the story</span>
      <button
        type="button" className="mapIconBtn" aria-label={playing ? 'Pause' : 'Play the changes'} aria-pressed={playing} disabled={moments.length === 0}
        title={moments.length === 0 ? 'No place on this map changes over the story yet' : playing ? 'Pause' : 'Play: show the map at each point where a place changes'}
        onClick={play}
      >{playing ? <PauseIcon size={16} /> : <PlayIcon size={16} />}</button>
      <select className="mapSelect" aria-label="Show the map at" value={at} onChange={e => { setPlaying(false); onAt(e.target.value) }}>
        <option value="">From the start</option>
        {points.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
      <ul className="mapMoments">
        {moments.map(m => (
          <li key={m.at}>
            <button type="button" className="mapChip" aria-pressed={m.at === at} title={m.what} onClick={() => { setPlaying(false); onAt(m.at) }}>{m.label}</button>
          </li>
        ))}
      </ul>
    </div>
  )
}
