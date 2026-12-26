import type { BookGuide } from './useGuides'
import './guides.scss'

// A guide's markers at a chapter (the Writer as a desk, D11): the beats that begin in it, and (where asked for) the stretches it is inside. They
// are only said: nothing is pressed, nothing is filled.
export default function BeatMarks({ guide, chapterId, name, inside = false, className }: {
  guide: BookGuide | null
  chapterId: string
  // "Chapter 3".
  name: string
  inside?: boolean
  className?: string
}) {
  if (!guide) return null
  const at = guide.at(chapterId), within = inside ? at.inside : []
  if (at.starts.length + within.length === 0) return null
  return (
    <span className={className ? `dkBeats ${className}` : 'dkBeats'} role="group" aria-label={`${guide.guide.name} at ${name}`}>
      {within.map(m => <span key={m.beatId} className="dkBeat dkBeat--in" title={`Inside ${guide.says(m)}`}>{m.name}</span>)}
      {at.starts.map(m => <span key={m.beatId} className={m.end ? 'dkBeat dkBeat--span' : 'dkBeat'} title={guide.says(m)}>{m.name}</span>)}
    </span>
  )
}
