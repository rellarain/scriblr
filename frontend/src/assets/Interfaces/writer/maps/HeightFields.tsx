import type { MapShape, MapUnits } from '../../../../api/types'
import { ContourIcon, RestoreIcon, SpotHeightIcon } from '../../../icons'
import { CommitNumber, CommitText, Field } from './MapFields'
import { contourAround, contourHeight, isHollow } from './mapContours'
import { HEIGHT_LIMIT } from './mapItems'
import { formatHeight, heightUnit } from './mapUnits'

// The heights of a map of land (Setting and Timeline ST8): the Contour and Spot height tools, the step between contours and whether new contours go a
// step up or down; a chosen contour's height (a step above or below the one round it, or typed); a chosen spot height's height and name.

export interface HeightTools {
  onTool: (tool: 'contour' | 'spot') => void
  // The step between contours (the map's own, or the level's round number), and setting the map's own (null: the level's).
  step: number
  ownStep: boolean
  onStep: (step: number | null) => void
  // New contours go a step below the one round them (hollows), not above.
  hollow: boolean
  onHollow: (on: boolean) => void
  units: MapUnits | undefined
  // The contours that can be round another (the map's own and those from above), and the height of the land at a point (without one shape).
  shapes: MapShape[]
  groundAt: (x: number, y: number, without?: string) => number
}

const unitWord = (units: MapUnits | undefined) => (heightUnit(units) === 'm' ? 'metres' : 'feet')

export function HeightsPanel({ t }: { t: HeightTools }) {
  const unit = heightUnit(t.units)
  return (
    <section className="mapPanel" aria-label="Heights">
      <header className="mapPanelHead"><h3 className="mapPanelTitle">Heights</h3></header>
      <div className="mapSizes" role="group" aria-label="Height tools">
        <button type="button" className="mapChip" title="Draw a contour point by point round a hill or a hollow" onClick={() => t.onTool('contour')}><ContourIcon size={14} />Draw a contour</button>
        <button type="button" className="mapChip" title="Click to mark a peak, a pass or the bottom of a hollow at its height" onClick={() => t.onTool('spot')}><SpotHeightIcon size={14} />Place a spot height</button>
      </div>
      <Field label={`A step is (${unit})`} short>
        <span className="mapRow">
          <CommitNumber label={`The step between one contour and the next, in ${unitWord(t.units)}`} value={t.step} min={0.01} max={HEIGHT_LIMIT} step={unit === 'm' ? 10 : 50} onCommit={n => t.onStep(n)} />
          <button type="button" className="mapIconBtn" aria-label="Use the step of the level" title="Use the step of the level" disabled={!t.ownStep} onClick={() => t.onStep(null)}><RestoreIcon size={16} /></button>
        </span>
      </Field>
      <div className="mapSizes" role="group" aria-label="New contours">
        <button type="button" className="mapChip" aria-pressed={!t.hollow} title="A new contour is a step higher than the one round it" onClick={() => t.onHollow(false)}>A step above</button>
        <button type="button" className="mapChip" aria-pressed={t.hollow} title="A new contour is a step lower than the one round it: a hollow" onClick={() => t.onHollow(true)}>A step below</button>
      </div>
      <p className="mapHint">
        Draw a contour round a hill: click its points, then click the first point again (or double-click, or Enter) to close it. Drawn inside another
        contour it is {t.hollow ? 'a step lower (a hollow)' : 'a step higher'}; the land between them is smoothed. A spot height marks the top of a peak or
        the bottom of a hollow. The Heights view shows them all with their heights.
      </p>
    </section>
  )
}

// A chosen contour: its height, typed or a step from the one round it.
export function ContourFields({ shape, t, onChange }: { shape: MapShape; t: HeightTools; onChange: (next: MapShape) => void }) {
  if (!shape.contour) return null
  const unit = heightUnit(t.units)
  const outer = contourAround(t.shapes, shape.points, shape.id)
  const ground = (x: number, y: number) => t.groundAt(x, y, shape.id)
  const hollow = isHollow(shape, t.shapes, ground)
  const setHeight = (height: number) => onChange({ ...shape, contour: { ...shape.contour!, height: Math.max(-HEIGHT_LIMIT, Math.min(HEIGHT_LIMIT, height)) } })
  return (
    <div className="mapFields">
      <Field label={`Height (${unit})`} short>
        <CommitNumber label={`Height of the contour in ${unitWord(t.units)}`} value={shape.contour.height} min={-HEIGHT_LIMIT} max={HEIGHT_LIMIT} step={t.step} onCommit={setHeight} />
      </Field>
      <div className="mapSizes" role="group" aria-label="Step from the contour round it">
        <button type="button" className="mapChip" aria-pressed={!hollow} title="A step higher than the contour round it" onClick={() => setHeight(contourHeight(t.shapes, shape.points, t.step, ground, false, shape.id))}>A step above</button>
        <button type="button" className="mapChip" aria-pressed={hollow} title="A step lower than the contour round it: a hollow" onClick={() => setHeight(contourHeight(t.shapes, shape.points, t.step, ground, true, shape.id))}>A step below</button>
      </div>
      <p className="mapHint">
        {outer?.contour ? `Inside the contour at ${formatHeight(outer.contour.height, t.units)}.` : 'No contour is round it: it is a step from the land there.'}
        {' '}Reshape it by its points; the land between the contours follows.
      </p>
    </div>
  )
}

// A chosen spot height: its height and a name (a peak's, a pass's), written beside it in the Heights view.
export function SpotFields({ shape, units, onChange }: { shape: MapShape; units: MapUnits | undefined; onChange: (next: MapShape) => void }) {
  if (!shape.contour) return null
  const unit = heightUnit(units)
  return (
    <div className="mapFields">
      <Field label={`Height (${unit})`} short>
        <CommitNumber label={`Height of the spot in ${unitWord(units)}`} value={shape.contour.height} min={-HEIGHT_LIMIT} max={HEIGHT_LIMIT} step={unit === 'm' ? 10 : 50} onCommit={height => onChange({ ...shape, contour: { ...shape.contour!, height } })} />
      </Field>
      <Field label="Name">
        <CommitText label="Name of the spot height (a peak, a pass)" value={shape.name ?? ''} max={80} onCommit={name => onChange({ ...shape, name: name.trim() })} />
      </Field>
    </div>
  )
}
