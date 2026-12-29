import type { OutlineNode, PlotNode } from '../../../../../api/types'
import { LockIcon } from '../../../../icons'
import { livePlacements } from '../../plotPlacement'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { useCast } from '../castStore'
import { storyPoints, type StoryPoint } from '../story'
import { areaOfField, statedParts } from './areas'
import { BAND_WORDS, HOLD_WORDS, bandOf, holdOf } from './canon'
import { formName } from './forms'

// What a plotpoint of a character's sheet shows beside its words (R3): the band on its right side (in the story, placed but not told, locked by hand, or free), the
// form it belongs to, a tick for each part of its area the story states, how long it holds, and the lock by hand.

// The story's points for an outline, worked out once for every card that asks.
const POINTS = new WeakMap<OutlineNode[], StoryPoint[]>()
export function pointsOf(outline: OutlineNode[]): StoryPoint[] {
  let p = POINTS.get(outline)
  if (!p) { p = storyPoints(outline); POINTS.set(outline, p) }
  return p
}

export function PointBand({ point, outlineById }: { point: PlotNode; outlineById: Map<string, OutlineNode> }) {
  const band = bandOf(point, outlineById)
  if (!band) return null
  return <span className={`wrBand wrBand--${band}`} role="img" aria-label={BAND_WORDS[band]} title={BAND_WORDS[band]} />
}

export function PointSheet({ w, point, outlineById }: { w: WriterWorkspace; point: PlotNode; outlineById: Map<string, OutlineNode> }) {
  const cast = useCast(w.activeProjectId)
  const trait = point.trait
  if (!trait) return null
  const line = point.parentId ? w.plotNodeById.get(point.parentId) : undefined
  const doc = line?.characterId ? cast.cast.find(c => c.id === line.characterId) : undefined
  const area = areaOfField(point.fieldId)
  const placed = livePlacements(point, outlineById).length > 0
  const name = point.title.trim() || 'the plotpoint'
  const stated = area ? statedParts(area, trait.stated) : []
  const hold = holdOf(point, area)
  const tick = (part: string, on: boolean) => {
    if (!area) return
    const next = area.parts.map(p => p.id).filter(id => (id === part ? on : stated.includes(id)))
    w.setPlotTrait(point.id, { stated: next.length === area.parts.length ? null : next })
  }
  return (
    <div className="wrSheetRow">
      <span className="wrSheetForm" title="The form of the character this belongs to">{doc ? formName(doc, pointsOf(w.outlineNodes), trait.form) : trait.form ? 'A later form' : 'At the start'}</span>
      {trait.made && <span className="wrSheetNote" title="Its words are written from the character's look: change the look to change them">From the look</span>}
      {trait.made && area && area.parts.length > 1 && (
        <span className="wrSheetTicks" role="group" aria-label={`What the story states of ${name}`}>
          {area.parts.map(p => (
            <label key={p.id} className="wrSheetTick" title={`The story states the ${p.name.toLowerCase()}`}>
              <input type="checkbox" className="wrAnswerBox" checked={stated.includes(p.id)} onChange={e => tick(p.id, e.target.checked)} />
              <span>{p.name}</span>
            </label>
          ))}
        </span>
      )}
      {area?.look && (
        <button
          type="button" className="wrSheetHold" title={`${HOLD_WORDS[hold]}. Press to change.`} aria-label={`${name}: ${HOLD_WORDS[hold].toLowerCase()}. Press to change.`}
          onClick={() => { const next = hold === 'on' ? 'here' : 'on'; w.setPlotTrait(point.id, { holds: next === area.hold ? null : next }) }}
        >{HOLD_WORDS[hold]}</button>
      )}
      {!placed && (
        <button
          type="button" className={`wrSheetLock${trait.lock ? ' wrSheetLock--on' : ''}`} aria-pressed={!!trait.lock}
          title={trait.lock ? 'Locked by hand: a roll leaves it alone. Press to unlock.' : 'Lock by hand: a roll will leave it alone'} aria-label={`Lock ${name} by hand`}
          onClick={() => w.setPlotTrait(point.id, { lock: !trait.lock })}
        ><LockIcon size={13} /></button>
      )}
    </div>
  )
}
