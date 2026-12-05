import type { MapPlaceChange, MapPlaceState, MapShape, MapShapePoint } from '../../../../api/types'
import type { StoryPoint } from '../characters/story'
import type { MapDraft } from './mapModel'

// A place's history over the story (M3): a shape of a map (a building, a road, a river, a town's area) keeps its changes at points of the story, on the one
// map: built (not there before it), changed (a new shape or path from then on), ruined, gone. The map shown at a point draws every place as it is then: the
// last change at or before the point says how (a change at a point the outline no longer has is left out). Pure, so the console, the canvas and the tests
// read it the same way.

export const PLACE_STATES: Array<{ id: MapPlaceState; name: string; title: string }> = [
  { id: 'built', name: 'Built', title: 'Not there before this point: built, founded or first found here' },
  { id: 'changed', name: 'Changed', title: 'Changed from this point: a new shape or path (show the map at the point to reshape it there)' },
  { id: 'ruined', name: 'Ruined', title: 'Ruined from this point: drawn faded and broken' },
  { id: 'gone', name: 'Gone', title: 'Gone from this point: not drawn' },
]
export const MAP_MAX_CHANGES = 50
export const PLACE_STATE_NAMES: Record<MapPlaceState, string> = { built: 'Built', changed: 'Changed', ruined: 'Ruined', gone: 'Gone' }

// How a place is at a point: there as drawn (or with a change's shape), ruined, or not there. `change` is the change whose shape it has (none: its own).
export interface PlaceAt { state: 'standing' | 'ruined' | 'absent'; change: MapPlaceChange | null; points: MapShapePoint[] }

const orderOf = (points: StoryPoint[]) => new Map(points.map(p => [p.id, p.index]))
// A place's changes in the order of the story (those at a point the outline does not have left out).
export function changesInOrder(shape: Pick<MapShape, 'history'>, points: StoryPoint[]): MapPlaceChange[] {
  const order = orderOf(points)
  return (shape.history ?? []).filter(c => order.has(c.at)).sort((a, b) => order.get(a.at)! - order.get(b.at)!)
}
// Whether a place is there from the start (it is not when its first change is that it was built).
export const thereFromStart = (shape: Pick<MapShape, 'history'>, points: StoryPoint[]): boolean => changesInOrder(shape, points)[0]?.state !== 'built'

// How a place is at a point of the story ('' = from the start, before any change).
export function placeAt(shape: MapShape, points: StoryPoint[], at: string): PlaceAt {
  const order = orderOf(points)
  const here = at ? order.get(at) : -1
  const list = changesInOrder(shape, points)
  let out: PlaceAt = { state: list[0]?.state === 'built' ? 'absent' : 'standing', change: null, points: shape.points }
  if (here === undefined) return out
  for (const c of list) {
    if (order.get(c.at)! > here) break
    if (c.state === 'gone') out = { state: 'absent', change: null, points: out.points }
    else if (c.state === 'ruined') out = { ...out, state: 'ruined' }
    else {
      // Built (again) or changed: there, with the change's shape when it has one.
      const shaped = c.points.length > 0
      out = { state: 'standing', change: shaped ? c : out.change, points: shaped ? c.points : out.points }
    }
  }
  return out
}

// The map as it is at a point: places not there left out, a ruined one faded and broken (`ruined`, for this view only, never saved), and a changed one with
// its shape then. The same draft when nothing on it changes.
export function draftAt(draft: MapDraft, points: StoryPoint[], at: string): MapDraft {
  if (!at || !draft.shapes.some(s => s.history?.length)) return draft
  const shapes: MapShape[] = []
  for (const s of draft.shapes) {
    if (!s.history?.length) { shapes.push(s); continue }
    const p = placeAt(s, points, at)
    if (p.state === 'absent') continue
    if (p.state === 'ruined') shapes.push({ ...s, points: p.points, ruined: true, opacity: s.opacity * 0.45, style: s.style === 'solid' ? 'dashed' : s.style })
    else shapes.push(p.points === s.points ? s : { ...s, points: p.points })
  }
  return { ...draft, shapes }
}

// A shape as edited on the map shown at a point, back on the map as it is kept: its new points go to the change whose shape it has there (else to its own),
// and a place drawn faded keeps everything but its points.
export function shapeFromAt(base: MapShape, edited: MapShape, points: StoryPoint[], at: string): MapShape {
  if (!at || !base.history?.length) return { ...edited, history: base.history }
  const p = placeAt(base, points, at)
  const geometry = { points: edited.points, holes: edited.holes }
  const kept = p.state === 'ruined' ? { ...base } : { ...edited, history: base.history }
  delete (kept as Partial<MapShape>).ruined
  if (p.change) {
    const change = p.change
    return { ...kept, points: base.points, holes: base.holes, history: base.history!.map(c => (c.id === change.id ? { ...c, points: geometry.points } : c)) }
  }
  return p.state === 'ruined' ? { ...kept, ...geometry } : kept
}

// The map as kept, from one edited as it was shown at a point (a drag, a point put in): each shape back as `shapeFromAt` says; the places not shown there
// kept as they are; a shape new on it built from that point.
export function draftFromAt(base: MapDraft, edited: MapDraft, points: StoryPoint[], at: string, makeId: () => string): MapDraft {
  if (!at) return edited
  const shownIds = new Set(draftAt(base, points, at).shapes.map(s => s.id))
  const editedById = new Map(edited.shapes.map(s => [s.id, s]))
  const baseIds = new Set(base.shapes.map(s => s.id))
  const shapes: MapShape[] = []
  for (const s of base.shapes) {
    const e = editedById.get(s.id)
    if (e) shapes.push(shapeFromAt(s, e, points, at))
    else if (!shownIds.has(s.id)) shapes.push(s)
    // (Shown, and not in the edited map: it was taken away.)
  }
  for (const e of edited.shapes) if (!baseIds.has(e.id)) shapes.push(builtAt(e, at, makeId))
  return { ...edited, shapes }
}

// A shape put on the map shown at a point is there from that point: built then.
export function builtAt(shape: MapShape, at: string, makeId: () => string): MapShape {
  if (!at) return shape
  return { ...shape, history: [{ id: `chg_${makeId()}`, at, state: 'built', note: '', points: [] }] }
}

// ---- the changes of a place ----
const setHistory = (shape: MapShape, history: MapPlaceChange[]): MapShape => ({ ...shape, history })
// A change at a point: changed, with the place's shape as it is there (so it can be reshaped there), unless another state is asked.
export function addChange(shape: MapShape, points: StoryPoint[], at: string, makeId: () => string, state: MapPlaceState = 'changed'): MapShape {
  if (!at || (shape.history?.length ?? 0) >= MAP_MAX_CHANGES) return shape
  const now = placeAt(shape, points, at)
  const change: MapPlaceChange = { id: `chg_${makeId()}`, at, state, note: '', points: state === 'changed' ? now.points.map(p => ({ ...p })) : [] }
  return setHistory(shape, [...(shape.history ?? []), change])
}
export function editChange(shape: MapShape, id: string, patch: Partial<Pick<MapPlaceChange, 'at' | 'state' | 'note'>>): MapShape {
  return setHistory(shape, (shape.history ?? []).map(c => {
    if (c.id !== id) return c
    const next = { ...c, ...patch, note: (patch.note ?? c.note).trim().slice(0, 200) }
    // A change that is not a new shape keeps none.
    if (next.state === 'ruined' || next.state === 'gone') next.points = []
    return next
  }))
}
export const removeChange = (shape: MapShape, id: string): MapShape => setHistory(shape, (shape.history ?? []).filter(c => c.id !== id))
// A change's shape back to the place's own (it is drawn as before, from that point).
export const plainChange = (shape: MapShape, id: string): MapShape => setHistory(shape, (shape.history ?? []).map(c => (c.id === id ? { ...c, points: [] } : c)))

// The points of the story where something on the map changes, in order, with what: the bar's chips.
export interface MapMoment { at: string; label: string; what: string }
export function momentsOf(draft: MapDraft, points: StoryPoint[]): MapMoment[] {
  const byPoint = new Map<string, string[]>()
  for (const s of draft.shapes) {
    for (const c of changesInOrder(s, points)) {
      const words = `${s.name || 'A place'} ${PLACE_STATE_NAMES[c.state].toLowerCase()}${c.note ? `: ${c.note}` : ''}`
      byPoint.set(c.at, [...(byPoint.get(c.at) ?? []), words])
    }
  }
  return points.filter(p => byPoint.has(p.id)).map(p => ({ at: p.id, label: p.title, what: byPoint.get(p.id)!.join('; ') }))
}
// A change in words ("From Chapter 7: ruined, the fire").
export function changeText(change: MapPlaceChange, points: StoryPoint[]): string {
  const point = points.find(p => p.id === change.at)
  return `From ${point?.title ?? 'a point the outline no longer has'}: ${PLACE_STATE_NAMES[change.state].toLowerCase()}${change.note ? `, ${change.note}` : ''}`
}
