import { useState } from 'react'
import type { MapCrossingKind, MapRiver, MapRiverPace, MapRoadSurface, MapShape } from '../../../../api/types'
import { PlusIcon, RestoreIcon, TrashIcon } from '../../../icons'
import { ColourInput, CommitNumber, CommitText, Field } from './MapFields'
import type { MapDraft } from './mapModel'
import {
  PACES, PACE_NAMES, RIVER_SPEED, RIVER_WIDTH, addStretch, editStretch, joinsOf, lakeJoins, removeStretch, reverseRiver, riverOf, speedKept, speedShown,
  stretchesOf, withRiver,
} from './mapRivers'
import { RIVER_COLOUR } from './mapDrawWater'
import { CROSSINGS, SURFACES, crossingsOf, roadOf, roadsMet, setCrossing, withSurface } from './mapRoads'
import { formatHeight, heightUnit } from './mapUnits'

// The water of a map of land (Setting and Timeline ST7): the River and Lake tools and what new rivers and lakes are made with; a chosen river's widths,
// how it is drawn, its stretches and what it joins; a chosen lake's level and the rivers that feed and drain it; and the name of any line.

const newStretchId = () => Math.random().toString(36).slice(2, 8)
const pct = (f: number) => Math.round(f * 100)

export interface WaterTools {
  // The River tool runs a river downhill from a click (off: it is drawn point by point, as a line).
  downhill: boolean
  onDownhill: (on: boolean) => void
  // What a new river is made with, and the water a new lake is (freshwater or saltwater: the ones the map's level offers).
  river: MapRiver
  onRiver: (patch: Partial<MapRiver>) => void
  lakeBiome: string
  onLakeBiome: (id: string) => void
  lakeBiomes: Array<{ id: string; name: string }>
  // Pick the River or the Lake tool.
  onTool: (tool: 'river' | 'lake') => void
  // Whether the map has heights for a river to run down and a lake to fill.
  hasHeights: boolean
  // A lake filled again to a level (none: to the brim); none when there is no water there at that level.
  refill: (lake: MapShape, level?: number) => MapShape | null
}

// The Water panel: the two tools, and the fields new rivers and lakes are made with.
export function WaterPanel({ t }: { t: WaterTools }) {
  return (
    <section className="mapPanel" aria-label="Water">
      <header className="mapPanelHead"><h3 className="mapPanelTitle">Water</h3></header>
      <div className="mapSizes" role="group" aria-label="Water tools">
        <button type="button" className="mapChip" title={t.downhill && t.hasHeights ? 'Click a source: the river runs downhill by itself' : 'Draw a river point by point, from its source'} onClick={() => t.onTool('river')}>{t.downhill && t.hasHeights ? 'Run a river' : 'Draw a river'}</button>
        <button type="button" className="mapChip" title="Click in a hollow of the land: it fills with a lake to its lowest rim" onClick={() => t.onTool('lake')}>Fill a lake</button>
      </div>
      <h4 className="mapSubTitle">New rivers</h4>
      <div className="mapRow">
        <Field label="At the source" short>
          <CommitNumber label="Width of a new river at its source, in cells" value={t.river.source} min={RIVER_WIDTH.min} max={RIVER_WIDTH.max} step={0.05} onCommit={source => t.onRiver({ source })} />
        </Field>
        <Field label="At the mouth" short>
          <CommitNumber label="Width of a new river at its mouth, in cells" value={t.river.mouth} min={RIVER_WIDTH.min} max={RIVER_WIDTH.max} step={0.05} onCommit={mouth => t.onRiver({ mouth })} />
        </Field>
      </div>
      <label className="mapCheck"><input type="checkbox" checked={!!t.river.ribbon} onChange={e => t.onRiver({ ribbon: e.target.checked })} />A ribbon with banks</label>
      <label className="mapCheck">
        <input type="checkbox" checked={t.downhill} disabled={!t.hasHeights} onChange={e => t.onDownhill(e.target.checked)} />Runs downhill
      </label>
      <p className="mapHint">
        {!t.hasHeights ? 'This map has no heights to run down: rivers are drawn point by point, from the source.'
          : t.downhill ? 'Click a river\u2019s source: it runs down the land to the sea, another river or the edge, and fills each hollow it meets as a lake. Then reshape it.'
            : 'Click from the source to the mouth; double-click or Enter finishes. A river drawn onto another joins it.'}
      </p>
      <h4 className="mapSubTitle">New lakes</h4>
      <div className="mapSizes" role="group" aria-label="Water of a new lake">
        {t.lakeBiomes.map(b => <button key={b.id} type="button" className="mapChip" aria-pressed={t.lakeBiome === b.id} onClick={() => t.onLakeBiome(b.id)}>{b.name}</button>)}
      </div>
    </section>
  )
}

// The name of a line, written along it on the map (a river's, a road's).
export function LineName({ shape, onChange }: { shape: MapShape; onChange: (next: MapShape) => void }) {
  return (
    <Field label="Name">
      <CommitText label="Name of the line, written along it" value={shape.name ?? ''} max={80} onCommit={name => onChange({ ...shape, name: name.trim() })} />
    </Field>
  )
}

const nameOf = (s: MapShape, kind: string) => s.name || kind

// A chosen river: its name and colour, its widths at its source and mouth, a tapering line or a ribbon with banks, its stretches (each from and to a
// share of its length, at a pace, with a speed), turning its flow round, and what it joins.
export function RiverFields({ shape, draft, onChange, isWater }: { shape: MapShape; draft: MapDraft; onChange: (next: MapShape) => void; isWater: (s: MapShape) => boolean }) {
  const r = riverOf(shape)
  const imperial = draft.units === 'imperial'
  const unit = imperial ? 'mph' : 'km/h'
  const set = (patch: Partial<MapRiver>) => onChange(withRiver(shape, patch))
  const joins = joinsOf(draft.shapes, shape, isWater)
  const stretches = stretchesOf(r)
  return (
    <div className="mapFields" role="group" aria-label="River">
      <LineName shape={shape} onChange={onChange} />
      <Field label="Colour" short>
        <span className="mapRow">
          <ColourInput label="Colour of the water" value={shape.color ?? RIVER_COLOUR} onCommit={color => onChange({ ...withRiver(shape, {}), color })} />
          <button type="button" className="mapIconBtn" aria-label="Use the river blue" title="Use the river blue" disabled={(shape.color ?? RIVER_COLOUR) === RIVER_COLOUR} onClick={() => onChange({ ...withRiver(shape, {}), color: RIVER_COLOUR })}><RestoreIcon size={16} /></button>
        </span>
      </Field>
      <div className="mapRow">
        <Field label="At its source" short>
          <CommitNumber label="Width of the river at its source, in cells" value={r.source} min={RIVER_WIDTH.min} max={RIVER_WIDTH.max} step={0.05} onCommit={source => set({ source })} />
        </Field>
        <Field label="At its mouth" short>
          <CommitNumber label="Width of the river at its mouth, in cells" value={r.mouth} min={RIVER_WIDTH.min} max={RIVER_WIDTH.max} step={0.05} onCommit={mouth => set({ mouth })} />
        </Field>
      </div>
      <Field label="Drawn as">
        <select className="mapSelect" aria-label="How the river is drawn" value={r.ribbon ? 'ribbon' : 'taper'} onChange={e => set({ ribbon: e.target.value === 'ribbon' })}>
          <option value="taper">A tapering line</option>
          <option value="ribbon">A ribbon with banks</option>
        </select>
      </Field>
      <h4 className="mapSubTitle">Stretches</h4>
      {stretches.length === 0 && <p className="mapHint">One pace from source to mouth. Add a stretch to say how fast it runs, and where it has rapids or falls.</p>}
      {stretches.map(s => (
        <div key={s.id} className="mapOpening" role="group" aria-label={`Stretch from ${pct(s.start)}% to ${pct(s.end)}%, ${PACE_NAMES[s.pace].toLowerCase()}`}>
          <div className="mapRow">
            <Field label="From (%)" short>
              <CommitNumber label="Where the stretch begins, as a share of the river from its source" value={pct(s.start)} min={0} max={100} step={1} onCommit={v => set(editStretch(r, s.id, { start: v / 100 }))} />
            </Field>
            <Field label="To (%)" short>
              <CommitNumber label="Where the stretch ends, as a share of the river from its source" value={pct(s.end)} min={0} max={100} step={1} onCommit={v => set(editStretch(r, s.id, { end: v / 100 }))} />
            </Field>
            <button type="button" className="mapIconBtn" aria-label="Take the stretch away" title="Take the stretch away" onClick={() => set(removeStretch(r, s.id))}><TrashIcon size={14} /></button>
          </div>
          <div className="mapRow">
            <select className="mapSelect" aria-label="Pace of the stretch" value={s.pace} onChange={e => set(editStretch(r, s.id, { pace: e.target.value as MapRiverPace }))}>
              {PACES.map(p => <option key={p.id} value={p.id} title={p.title}>{p.name}</option>)}
            </select>
            <Field label={`Speed (${unit})`} short>
              <CommitNumber
                label={`Speed of the stretch, in ${unit} (0: not given)`} value={s.speed == null ? 0 : speedShown(s.speed, imperial)} min={RIVER_SPEED.min} max={RIVER_SPEED.max} step={0.5}
                onCommit={v => set(editStretch(r, s.id, { speed: v > 0 ? speedKept(v, imperial) : null }))}
              />
            </Field>
          </div>
        </div>
      ))}
      <div className="mapRow">
        <button type="button" className="mapChip" onClick={() => set(addStretch(r, newStretchId))}><PlusIcon size={14} />A stretch</button>
        <button type="button" className="mapChip" title="It flows the other way: its source is at the other end" onClick={() => onChange(reverseRiver(withRiver(shape, {})))}>Turn the flow round</button>
      </div>
      <h4 className="mapSubTitle">Joins</h4>
      <ul className="mapScenes">
        <li>{joins.outOf ? `Flows out of ${nameOf(joins.outOf, 'a lake')}` : 'Rises at its source'}</li>
        {joins.fedBy.map(j => <li key={j.shape.id}>{`${nameOf(j.shape, 'A river')} joins it ${pct(j.at)}% along`}</li>)}
        <li>{joins.into ? `Flows into ${nameOf(joins.into, joins.into.type === 'line' ? 'a river' : 'the water')}` : 'Ends at its mouth'}</li>
      </ul>
      <p className="mapHint">It flows from its first point to its last. Arrows show the way in the Water view; a river drawn to end on this one joins it, and it widens below.</p>
    </div>
  )
}

// A chosen lake that fills a hollow: its water level (the outline follows the land at that level), filled to the brim again, and the rivers that feed and
// drain it.
export function LakeFields({ shape, draft, onChange, refill }: { shape: MapShape; draft: MapDraft; onChange: (next: MapShape) => void; refill: WaterTools['refill'] }) {
  const [problem, setProblem] = useState('')
  const lake = shape.lake
  if (!lake) return null
  const unit = heightUnit(draft.units)
  const joins = lakeJoins(draft.shapes, shape)
  const fill = (level?: number) => {
    const next = refill(shape, level)
    if (!next) { setProblem(level === undefined ? 'There is no hollow here to fill.' : `The water does not reach the land there at ${formatHeight(level, draft.units)}.`); return }
    setProblem('')
    onChange(next)
  }
  return (
    <div className="mapFields" role="group" aria-label="Lake">
      <Field label={`Water level (${unit})`} short>
        <CommitNumber label={`Level of the water, in ${unit === 'm' ? 'metres' : 'feet'}`} value={Math.round(lake.level * 10) / 10} min={-100000} max={100000} step={unit === 'm' ? 1 : 5} onCommit={level => fill(level)} />
      </Field>
      <div className="mapRow">
        <button type="button" className="mapChip" title="Fill the hollow up to its lowest rim" onClick={() => fill()}>Fill to the brim</button>
      </div>
      {problem && <p className="mapNote mapNote--error" role="status">{problem}</p>}
      <ul className="mapScenes">
        {joins.fedBy.map(s => <li key={s.id}>{`Fed by ${nameOf(s, 'a river')}`}</li>)}
        {joins.drains.map(s => <li key={s.id}>{`Drains into ${nameOf(s, 'a river')}`}</li>)}
        {joins.fedBy.length === 0 && joins.drains.length === 0 && <li>No river feeds or drains it yet.</li>}
      </ul>
      <p className="mapHint">Its shore follows the land at its level; deeper water is shaded darker. Reshaping it by hand keeps its level.</p>
    </div>
  )
}

// A chosen road: its name, its surface (a trail is drawn dotted), the roads it meets at its junctions, and what is at each of its crossings of a river
// (a bridge unless it is made a ford, a ferry or nothing). `rivers`: the rivers it can cross (the map's own, and those taken from above).
export function RoadFields({ shape, draft, rivers, onChange }: { shape: MapShape; draft: MapDraft; rivers: MapShape[]; onChange: (next: MapShape) => void }) {
  const road = roadOf(shape)
  const crossings = crossingsOf([shape], rivers, draft.shapes)
  const met = roadsMet(draft.shapes, shape)
  return (
    <div className="mapFields" role="group" aria-label="Road">
      <LineName shape={shape} onChange={onChange} />
      <Field label="Surface">
        <select className="mapSelect" aria-label="What the road is laid with" value={road.surface} onChange={e => onChange(withSurface(shape, e.target.value as MapRoadSurface))}>
          {SURFACES.map(s => <option key={s.id} value={s.id} title={s.title}>{s.name}</option>)}
        </select>
      </Field>
      {met.length > 0 && <p className="mapHint">{`Meets ${met.map(s => s.name || 'a road').join(', ')} at its junctions: moving a junction moves every road there.`}</p>}
      {crossings.length > 0 && (
        <>
          <h4 className="mapSubTitle">Crossings</h4>
          {crossings.map(c => (
            <div key={`${c.river.id}|${c.n}`} className="mapRow" role="group" aria-label={`Crossing of ${c.river.name || 'a river'}`}>
              <span className="mapHint">{`Over ${c.river.name || 'a river'}`}</span>
              <select className="mapSelect" aria-label={`What is at the crossing of ${c.river.name || 'a river'}`} value={c.kind} onChange={e => onChange(setCrossing(shape, c.river.id, c.n, e.target.value as MapCrossingKind))}>
                {CROSSINGS.map(k => <option key={k.id} value={k.id} title={k.title}>{k.name}</option>)}
              </select>
            </div>
          ))}
        </>
      )}
      <p className="mapHint">A road drawn onto another joins it there. Where it crosses a river a bridge is drawn; make it a ford, a ferry or nothing here.</p>
    </div>
  )
}
