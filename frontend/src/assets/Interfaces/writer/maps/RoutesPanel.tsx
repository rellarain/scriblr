import { useState } from 'react'
import type { MapShape } from '../../../../api/types'
import { CursorIcon } from '../../../icons'
import type { StoryPoint } from '../characters/story'
import { CommitText } from './MapFields'
import { draftAt } from './mapHistory'
import { isPlace, replaceShape, type ItemRef } from './mapItems'
import { addStop, journeysOf } from './mapJourneys'
import { metaEdit, type MapDraft } from './mapModel'
import { TRAVEL_MODES, routeLength, routeStops, routeTimes, routesOf, speedsOf, toggleMode } from './mapRoutes'
import { formatDistance } from './mapView'
import type { useMaps } from './useMaps'

type Maps = ReturnType<typeof useMaps>

// Routes (M4): the map's routes, each a line from one place to another (the Plan a route tool draws one), with how long it is at the point of the story the
// map is shown at (a route drawn along a road follows the road as it is then: its changes over the story) and how long it takes each way it can be
// travelled; a way is turned on or off by its chip. A route's ends can be other places; a character's journey can follow it (its points become stops).
export function RoutesPanel({ m, draft, points, at, cast, onPick }: {
  m: Maps; draft: MapDraft; points: StoryPoint[]; at: string; cast: Array<{ id: string; name: string }>; onPick: (ref: ItemRef) => void
}) {
  const shown = draftAt(draft, points, at)
  const routes = routesOf(draft)
  const speeds = speedsOf(draft)
  const places = draft.shapes.filter(isPlace)
  const point = points.find(p => p.id === at)
  const set = (shape: MapShape) => m.apply(replaceShape(draft, shape))
  const daily = TRAVEL_MODES.filter(t => speeds[t.id] !== null).map(t => `${t.short} ${formatDistance(speeds[t.id]!, draft.unit)}`).join(', ')
  return (
    <section className="mapPanel" aria-label="Routes">
      <header className="mapPanelHead"><h3 className="mapPanelTitle">Routes</h3></header>
      {routes.length === 0 && <p className="mapHint">Plan a route with the route tool: click from one place to another along the way; double-click or Enter finishes.</p>}
      <ul className="mapRoutes">
        {routes.map(r => {
          const now = shown.shapes.find(s => s.id === r.id)
          return (
            <li key={r.id} className="mapRoute" role="group" aria-label={`Route ${r.name || 'without a name'}`}>
              <div className="mapRow">
                <CommitText label="Name of the route" value={r.name ?? ''} max={80} onCommit={name => set({ ...r, name })} />
                <button type="button" className="mapIconBtn" aria-label={`Choose ${r.name || 'the route'} on the map`} title="Choose it on the map" onClick={() => onPick({ kind: 'shape', id: r.id })}><CursorIcon size={14} /></button>
              </div>
              <div className="mapRow">
                <select className="mapSelect" aria-label="From" value={r.route!.start} onChange={e => set({ ...r, route: { ...r.route!, start: e.target.value } })}>
                  <option value="">From no place</option>
                  {places.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <select className="mapSelect" aria-label="To" value={r.route!.end} onChange={e => set({ ...r, route: { ...r.route!, end: e.target.value } })}>
                  <option value="">To no place</option>
                  {places.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              {now ? (
                <>
                  <span className="mapHint">{formatDistance(routeLength(now, draft.cellSize), draft.unit)}{point ? ` at ${point.title}` : ''}</span>
                  <div className="mapTimes" role="group" aria-label="How long it takes">
                    {routeTimes(now, draft).map(t => (
                      <button
                        key={t.mode} type="button" className="mapTime" aria-pressed={t.on} title={t.on ? `Not ${t.name.toLowerCase()}` : `${t.name} too`}
                        onClick={() => set({ ...r, route: toggleMode(r.route!, t.mode) })}
                      ><b>{t.name}</b><span>{t.text}</span></button>
                    ))}
                  </div>
                </>
              ) : <span className="mapHint">Not there{point ? ` at ${point.title}` : ''}.</span>}
              <FollowRoute m={m} draft={draft} route={now ?? r} points={points} at={at} cast={cast} />
            </li>
          )
        })}
      </ul>
      <p className="mapHint">{daily ? `A day's travel: ${daily} (set on the Map panel).` : "Set a day's travel on the Map panel to see how long a route takes."} A route follows its line as it is at the point the map is shown at.</p>
    </section>
  )
}

// A character's journey follows a route: its points become stops from the point the map is shown at.
function FollowRoute({ m, draft, route, points, at, cast }: { m: Maps; draft: MapDraft; route: MapShape; points: StoryPoint[]; at: string; cast: Array<{ id: string; name: string }> }) {
  const journeys = journeysOf(draft)
  const [pick, setPick] = useState('')
  if (journeys.length === 0) return null
  const follow = (journeyId: string) => {
    let next = draft
    for (const [x, y] of routeStops(route)) {
      const made = addStop(next, journeyId, x, y, at, points)
      if (made) next = made.change.draft
    }
    if (next !== draft) m.apply({ draft: next, edit: metaEdit(draft, next) })
    setPick('')
  }
  return (
    <select className="mapSelect" aria-label="A journey to follow it" value={pick} onChange={e => { if (e.target.value) follow(e.target.value) }}>
      <option value="">A journey follows it…</option>
      {journeys.map(j => <option key={j.id} value={j.id}>{cast.find(c => c.id === j.characterId)?.name ?? 'A character'}</option>)}
    </select>
  )
}
