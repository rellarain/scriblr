import { MAP_MAX_JOURNEYS, MAP_MAX_STOPS, type MapJourney, type MapJourneyStop } from '../../../../api/types'
import type { StoryPoint } from '../characters/story'
import { change, type Change, type MakeId, type MapDraft } from './mapModel'
import { inTimeOrder, lastAt, whenAt } from '../storyTime'

const randomId: MakeId = () => Math.random().toString(36).slice(2, 8)

// The journeys of characters over a map: a path of stops, each a place on the map from a point of the story (an outline chapter or scene). A character has one journey
// on a map. The stops are kept in the order of the story (a stop with no point yet goes last). Where everyone is at a point is the last stop at or before it.

// The colours a journey takes in turn when it has none of its own (the map's art, so fixed).
export const JOURNEY_COLOURS = ['#c0392b', '#2e86c1', '#1e8449', '#b9770e', '#7d3c98', '#117a8b', '#a04000', '#566573'] as const

export const journeysOf = (draft: Pick<MapDraft, 'journeys'>): MapJourney[] => draft.journeys ?? []
export const colourOf = (journey: MapJourney, index: number): string => journey.color ?? JOURNEY_COLOURS[index % JOURNEY_COLOURS.length]

// The stops in order (ST10: by time where they have one, else the story's); one with no point (or a point that is gone) goes last, keeping its place
// among such stops.
export function orderStops(stops: MapJourneyStop[], points: StoryPoint[]): MapJourneyStop[] {
  return inTimeOrder(points, stops, s => s)
}

// Every journey of the draft replaced (one undo step); null when nothing changed.
function setJourneys(draft: MapDraft, journeys: MapJourney[]): Change {
  const before = journeysOf(draft)
  if (JSON.stringify(before) === JSON.stringify(journeys)) return null
  // A map from before journeys had none: it is given the empty list first, so an undo has something to go back to.
  return change(draft.journeys ? draft : { ...draft, journeys: [] }, { journeys })
}

const edit = (draft: MapDraft, id: string, fn: (j: MapJourney) => MapJourney): Change => setJourneys(draft, journeysOf(draft).map(j => (j.id === id ? fn(j) : j)))

// A journey for a character (one each). Null when the character has one already or the map holds as many as it may.
export function addJourney(draft: MapDraft, characterId: string, makeId: MakeId = randomId): { change: NonNullable<Change>; id: string } | null {
  const list = journeysOf(draft)
  if (list.length >= MAP_MAX_JOURNEYS || list.some(j => j.characterId === characterId)) return null
  const id = makeId()
  const made = setJourneys(draft, [...list, { id, characterId, color: null, stops: [] }])
  return made ? { change: made, id } : null
}

export const removeJourney = (draft: MapDraft, id: string): Change => setJourneys(draft, journeysOf(draft).filter(j => j.id !== id))
export const setJourneyColour = (draft: MapDraft, id: string, color: string | null): Change => edit(draft, id, j => ({ ...j, color }))

// A stop at a place of the map, from a point of the story or a moment ('' = not placed yet); it goes where the story puts it.
export function addStop(draft: MapDraft, journeyId: string, x: number, y: number, at: string, points: StoryPoint[], makeId: MakeId = randomId): { change: NonNullable<Change>; id: string } | null {
  const journey = journeysOf(draft).find(j => j.id === journeyId)
  if (!journey || journey.stops.length >= MAP_MAX_STOPS) return null
  const id = makeId()
  const stop: MapJourneyStop = { id, x: Math.round(x * 2) / 2, y: Math.round(y * 2) / 2, ...whenAt(at), note: '' }
  const made = edit(draft, journeyId, j => ({ ...j, stops: orderStops([...j.stops, stop], points) }))
  return made ? { change: made, id } : null
}

export function editStop(draft: MapDraft, journeyId: string, stopId: string, patch: Partial<Pick<MapJourneyStop, 'x' | 'y' | 'at' | 'time' | 'note'>>, points: StoryPoint[]): Change {
  return edit(draft, journeyId, j => ({ ...j, stops: orderStops(j.stops.map(s => (s.id === stopId ? { ...s, ...patch } : s)), points) }))
}

// A stop moved to a place on the map (dragged), the order of the stops left as it is. Null when it did not move or is not there.
export function moveStop(draft: MapDraft, journeyId: string, stopId: string, x: number, y: number): Change {
  const stop = journeysOf(draft).find(j => j.id === journeyId)?.stops.find(s => s.id === stopId)
  if (!stop || (stop.x === x && stop.y === y)) return null
  return edit(draft, journeyId, j => ({ ...j, stops: j.stops.map(s => (s.id === stopId ? { ...s, x, y } : s)) }))
}

// The stop of a journey nearest to a place that lies within `reach` cells of it (the later stop wins a tie, being drawn on top).
export function stopNear(journey: MapJourney | undefined, x: number, y: number, reach: number): MapJourneyStop | null {
  let found: MapJourneyStop | null = null
  let best = reach
  for (const s of journey?.stops ?? []) {
    const d = Math.hypot(s.x - x, s.y - y)
    if (d <= best) { found = s; best = d }
  }
  return found
}

export const removeStop = (draft: MapDraft, journeyId: string, stopId: string): Change => edit(draft, journeyId, j => ({ ...j, stops: j.stops.filter(s => s.id !== stopId) }))

export interface Whereabouts { journeyId: string; characterId: string; x: number; y: number; stopId: string }

// Where each character is at a point of the story: the last stop of their journey whose point is at or before it. A character with no such stop is not on the map yet.
export function whereAt(journeys: MapJourney[], points: StoryPoint[], pointId: string): Whereabouts[] {
  const out: Whereabouts[] = []
  for (const j of journeys) {
    const best = lastAt(points, j.stops, s => s, pointId)
    if (best) out.push({ journeyId: j.id, characterId: j.characterId, x: best.x, y: best.y, stopId: best.id })
  }
  return out
}
