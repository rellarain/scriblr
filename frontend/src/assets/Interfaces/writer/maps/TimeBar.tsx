import { useEffect, useMemo, useRef, useState } from 'react'
import { PauseIcon, PlayIcon } from '../../../icons'
import type { StoryPoint } from '../characters/story'
import { PointSelect } from '../PointSelect'
import { inTimeOrder, pointName, whenAt } from '../storyTime'
import { momentsOf } from './mapHistory'
import type { MapDraft } from './mapModel'

// A map in time (Setting and Timeline ST10; it was the map over the story, M3), above the map: the moment it is shown at. A slider steps through the
// moments that change this map (a place built, changed, ruined or gone) and the times of the scenes set on its places, in time order (one that cannot be
// placed, at an undated scene, goes by the story); Play steps through them, one a second and a bit, and stops at the last; the list beside it takes any
// chapter, scene or moment. A chip for each change shows the map there, and one for each scene set here. The same point is "Where everyone is at" of
// the journeys, the doors' states and the items kept at places.

export interface SceneHere { id: string; title: string }

export function TimeBar({ draft, points, at, onAt, scenes = [], compact = false }: {
  draft: Pick<MapDraft, 'id' | 'shapes'>
  points: StoryPoint[]
  at: string
  onAt: (pointId: string) => void
  // The scenes set on this map's places (by id), and their titles.
  scenes?: SceneHere[]
  // In the Plot tile: the slider and the list only.
  compact?: boolean
}) {
  const moments = momentsOf(draft as MapDraft, points)
  const stops = useMemo(() => {
    const ids = [...new Set([...moments.map(m => m.at), ...scenes.map(s => s.id)])]
    return inTimeOrder(points, ids, id => whenAt(id))
  }, [moments, scenes, points])
  const [playing, setPlaying] = useState(false)
  const step = useRef({ at, stops, onAt })
  step.current = { at, stops, onAt }
  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      const { at: now, stops: list, onAt: go } = step.current
      const next = list[list.indexOf(now) + 1]
      if (next) go(next)
      else setPlaying(false)
    }, 1200)
    return () => window.clearInterval(timer)
  }, [playing])
  useEffect(() => { setPlaying(false) }, [draft.id])
  if (points.length === 0 && stops.length === 0) return null
  const index = at === '' ? 0 : stops.indexOf(at) + 1
  const say = (id: string) => pointName(points, id) ?? 'A point the outline no longer has'
  const play = () => {
    if (playing) { setPlaying(false); return }
    if (stops.length === 0) return
    // From the first stop when the map is at the last one (or at none of them).
    const i = stops.indexOf(at)
    if (i === stops.length - 1 || i < 0) onAt(stops[0])
    setPlaying(true)
  }
  return (
    <div className={`mapStoryBar${compact ? ' mapStoryBar--compact' : ''}`} role="group" aria-label="The map in time">
      {!compact && <span className="mapStoryTitle">The map in time</span>}
      <button
        type="button" className="mapIconBtn" aria-label={playing ? 'Pause' : 'Play the changes'} aria-pressed={playing} disabled={stops.length === 0}
        title={stops.length === 0 ? 'Nothing on this map changes, and no scene is set here, yet' : playing ? 'Pause' : 'Play: show the map at each change and each scene set here'}
        onClick={play}
      >{playing ? <PauseIcon size={16} /> : <PlayIcon size={16} />}</button>
      <input
        type="range" className="mapTimeSlider" min={0} max={stops.length} step={1} value={index < 0 ? 0 : index} disabled={stops.length === 0}
        aria-label="Step through this map's changes and scenes" aria-valuetext={index <= 0 ? 'From the start' : say(stops[index - 1])}
        onChange={e => { setPlaying(false); const i = Number(e.target.value); onAt(i === 0 ? '' : stops[i - 1]) }}
      />
      <PointSelect className="mapSelect" label="Show the map at" value={at} points={points} none="From the start" onChange={id => { setPlaying(false); onAt(id) }} />
      {!compact && (moments.length > 0 || scenes.length > 0) && (
        <ul className="mapMoments">
          {moments.map(m => (
            <li key={m.at}>
              <button type="button" className="mapChip" aria-pressed={m.at === at} title={m.what} onClick={() => { setPlaying(false); onAt(m.at) }}>{m.label}</button>
            </li>
          ))}
          {scenes.filter(s => !moments.some(m => m.at === s.id)).map(s => (
            <li key={s.id}>
              <button type="button" className="mapChip mapChip--scene" aria-pressed={s.id === at} title={`The scene ${s.title}, set here`} onClick={() => { setPlaying(false); onAt(s.id) }}>{s.title}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
