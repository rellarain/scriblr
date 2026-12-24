import { useState } from 'react'
import { formatMoment } from '../../../lib/calendar'
import type { StoryPoint } from './characters/story'
import { TimePicker } from './TimePicker'
import { momentKey, momentOfKey, storySystems } from './storyTime'

// A point of the story to choose (Setting and Timeline ST10): a chapter or a scene, or a moment. A moment is asked for in the time selector (the last
// choice, "A moment…") and kept as a moment key (storyTime.ts), so whatever takes a point id takes it. Its own chosen moment is shown with the selector
// beside the list, to change it.
export function PointSelect({ points, value, onChange, label, none = null, gone = 'A point the outline no longer has', prefix = '', className, title }: {
  points: readonly StoryPoint[]
  // A chapter's or scene's id, a moment key, or '' (the `none` choice).
  value: string
  onChange: (pointId: string) => void
  label: string
  // The choice for '' (From the start, Not placed yet ...); null: there is none.
  none?: string | null
  // Said for a point the outline no longer has.
  gone?: string
  // Put before each point's name ("At ").
  prefix?: string
  className?: string
  title?: string
}) {
  const [asking, setAsking] = useState(false)
  const systems = storySystems()
  const moment = momentOfKey(value)
  const lost = value !== '' && !moment && !points.some(p => p.id === value)
  return (
    <span className="wrPointSelect">
      <select
        className={className} aria-label={label} title={title} value={moment ? '@here' : value}
        onChange={e => { if (e.target.value === '@ask') setAsking(true); else if (e.target.value !== '@here') onChange(e.target.value) }}
      >
        {none !== null && <option value="">{none}</option>}
        {lost && <option value={value}>{gone}</option>}
        {points.map(p => <option key={p.id} value={p.id}>{prefix}{p.label}</option>)}
        {moment && <option value="@here">{prefix}{formatMoment(systems, moment)}</option>}
        {!moment && <option value="@ask">A moment…</option>}
      </select>
      {(moment || asking) && (
        <TimePicker
          systems={systems} value={moment} label={`${label}: a moment`} placeholder="A moment" autoOpen={asking && !moment}
          onClose={() => setAsking(false)}
          onChange={next => { setAsking(false); if (next) onChange(momentKey(next)); else if (none !== null) onChange('') }}
        />
      )}
    </span>
  )
}
