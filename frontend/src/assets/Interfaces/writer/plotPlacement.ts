import type { Awareness, OutlineNode, PlotNode, PlotPlacement } from '../../../api/types'
import { setKnows } from '../../../lib/desk/knows'
import { DEFAULT_AWARENESS, awarenessNext } from './awareness'
import { levelOfTarget, type PlacedPoint } from './plotTree'

// Where plotpoints (the values of fields) are placed in the outline. A plotpoint can be placed on many outline nodes (a chapter, act, scene
// or moment), each place a PLACEMENT that stands alone: its own awareness (below a chapter), removed on its own.
// A plotpoint is on a target once at most, and PLACED once it has at least one placement. Placed, it stays in the tray (every value does).
// Everything here is pure: the workspace applies the results.
//
// A plotpoint saved before it could be placed many times held its one place in `assignedMomentId` (with `assignedParagraphIndex` and
// `awareness`); the backend reads those into a first placement on load, and migratePlot does the same for a plot that did not come through it.

// The same limit as the backend's.
export const MAX_PLACEMENTS = 100

const newPlacementId = () => `pl-${Math.random().toString(36).slice(2, 9)}`

// ---- reading ----

export const placementsOf = (point: PlotNode): PlotPlacement[] => point.placements ?? []

// The placements that are really somewhere: their target exists and takes plotpoints (a chapter, act, scene or moment).
export function livePlacements(point: PlotNode, outlineById: Map<string, OutlineNode>): PlotPlacement[] {
  return placementsOf(point).filter(p => levelOfTarget(p.targetId, outlineById) !== 'none')
}

// How many times a plotpoint is placed: the number the counters show.
export const placedCount = (point: PlotNode, outlineById: Map<string, OutlineNode>): number => livePlacements(point, outlineById).length
export const isPlaced = (point: PlotNode, outlineById: Map<string, OutlineNode>): boolean => placedCount(point, outlineById) > 0

// Every placement of every plotpoint, as (plotpoint, placement) pairs.
export const allPlacements = (plotNodes: PlotNode[]): PlacedPoint[] =>
  plotNodes.flatMap(point => (point.kind === 'plotpoint' ? placementsOf(point).map(placement => ({ point, placement })) : []))

// The placements on each outline node, in the plotpoints' own order.
export function pointsByTarget(plotNodes: PlotNode[]): Map<string, PlacedPoint[]> {
  const map = new Map<string, PlacedPoint[]>()
  for (const entry of allPlacements(plotNodes)) {
    const list = map.get(entry.placement.targetId)
    if (list) list.push(entry)
    else map.set(entry.placement.targetId, [entry])
  }
  for (const list of map.values()) list.sort((a, b) => a.point.order - b.point.order)
  return map
}

// ---- changing ----

// `nodes` with one plotpoint changed; the same array when `change` returns the plotpoint it was given.
function changePoint(nodes: PlotNode[], pointId: string, change: (point: PlotNode) => PlotNode): PlotNode[] {
  const point = nodes.find(n => n.id === pointId)
  if (!point || point.kind !== 'plotpoint') return nodes
  const next = change(point)
  return next === point ? nodes : nodes.map(n => (n.id === pointId ? next : n))
}

// What is below a chapter has an awareness (a plotpoint is there only on the lowest level used): front-stage at first, or the one it had before.
const awarenessOn = (target: OutlineNode | undefined, was: Awareness | null | undefined): Awareness | null =>
  target?.kind === 'moment' || target?.kind === 'scene' || target?.kind === 'act' ? was ?? DEFAULT_AWARENESS : null

// Place a plotpoint on a chapter, act, scene or moment. Nothing happens for anything else, for a target it is already on, or at the limit.
export function placeValue(
  nodes: PlotNode[], pointId: string, targetId: string, outlineById: Map<string, OutlineNode>, makeId: () => string = newPlacementId,
): PlotNode[] {
  const target = outlineById.get(targetId)
  if (levelOfTarget(targetId, outlineById) === 'none') return nodes
  return changePoint(nodes, pointId, point => {
    const have = placementsOf(point)
    if (have.some(p => p.targetId === targetId) || have.length >= MAX_PLACEMENTS) return point
    const placement: PlotPlacement = { id: makeId(), targetId, paragraphIndex: null, sentenceIndex: null, awareness: awarenessOn(target, null) }
    return { ...point, placements: [...have, placement] }
  })
}

// Put one placement on another target. A plotpoint already on that target keeps the one it has there, and this one goes (they were the same
// place); a target that takes no plotpoints changes nothing. Moved onto a moment it keeps the awareness it had, else front-stage.
export function movePlacement(
  nodes: PlotNode[], pointId: string, placementId: string, targetId: string, outlineById: Map<string, OutlineNode>,
): PlotNode[] {
  const target = outlineById.get(targetId)
  if (levelOfTarget(targetId, outlineById) === 'none') return nodes
  return changePoint(nodes, pointId, point => {
    const moving = placementsOf(point).find(p => p.id === placementId)
    if (!moving || moving.targetId === targetId) return point
    if (placementsOf(point).some(p => p.targetId === targetId)) return { ...point, placements: placementsOf(point).filter(p => p.id !== placementId) }
    return {
      ...point,
      placements: placementsOf(point).map(p => (p.id === placementId ? { ...p, targetId, paragraphIndex: null, sentenceIndex: null, awareness: awarenessOn(target, p.awareness) } : p)),
    }
  })
}

// Take one placement away (the plotpoint stays, in the tray, with its other placements).
export function unplace(nodes: PlotNode[], pointId: string, placementId: string): PlotNode[] {
  return changePoint(nodes, pointId, point => (
    placementsOf(point).some(p => p.id === placementId) ? { ...point, placements: placementsOf(point).filter(p => p.id !== placementId) } : point
  ))
}

// Step one placement's awareness to the next of the four. It has none on a chapter.
export function cycleAwareness(nodes: PlotNode[], pointId: string, placementId: string): PlotNode[] {
  return changePoint(nodes, pointId, point => {
    const placement = placementsOf(point).find(p => p.id === placementId)
    if (!placement?.awareness) return point
    const awareness = awarenessNext(placement.awareness)
    return { ...point, placements: placementsOf(point).map(p => (p.id === placementId ? { ...p, awareness } : p)) }
  })
}

// Who knows of a placed plotpoint (the desk, D7; lib/desk/knows.ts): a switch set, or the characters who know picked (their plotlines' ids).
export function setPlacementKnows(nodes: PlotNode[], pointId: string, placementId: string, to: { reader?: boolean; characters?: boolean; knownBy?: string[] }): PlotNode[] {
  return changePoint(nodes, pointId, point => {
    if (!placementsOf(point).some(p => p.id === placementId)) return point
    return { ...point, placements: placementsOf(point).map(p => {
      if (p.id !== placementId) return p
      const next = setKnows(p, { ...(to.reader !== undefined ? { reader: to.reader } : {}), ...(to.characters !== undefined ? { characters: to.characters } : {}) })
      return to.knownBy && next.charactersKnow ? { ...next, knownBy: to.knownBy } : next
    }) }
  })
}

// ---- migration ----

// The placements a plot node should hold: the old single place read in as the first (when it is not already one), and then one to a target
// (the first wins), within the limit, none on a target that takes no plotpoints, and the awareness only on a moment (front-stage when it has none). Returns the node it was given when
// nothing changes. An outline that has not loaded (`outlineById` empty) leaves the placements as they are.
export function repairPlacements(point: PlotNode, outlineById: Map<string, OutlineNode>, makeId: () => string = newPlacementId): PlotNode {
  const old = point.assignedMomentId
  let placements = placementsOf(point)
  if (old && !placements.some(p => p.targetId === old)) {
    placements = [{ id: makeId(), targetId: old, paragraphIndex: point.assignedParagraphIndex ?? null, awareness: point.awareness ?? null }, ...placements]
  }
  // A target that exists but takes no plotpoints (a series, book or arc) is no place (only chapters, acts, scenes and moments are).
  const takes = (p: PlotPlacement) => outlineById.size === 0 || !outlineById.has(p.targetId) || levelOfTarget(p.targetId, outlineById) !== 'none'
  const seen = new Set<string>()
  const kept = placements.filter(p => takes(p) && !seen.has(p.targetId) && Boolean(seen.add(p.targetId))).slice(0, MAX_PLACEMENTS)
  const fixed = outlineById.size === 0 ? kept : kept.map(p => {
    const target = outlineById.get(p.targetId)
    if (!target) return p
    const awareness = awarenessOn(target, p.awareness)
    return awareness === (p.awareness ?? null) ? p : { ...p, awareness }
  })
  const changed = fixed.length !== placementsOf(point).length || fixed.some((p, i) => p !== placementsOf(point)[i])
  const hasOld = point.assignedMomentId != null || point.assignedParagraphIndex != null || point.awareness != null
  if (!changed && !hasOld) return point
  return { ...point, placements: fixed, assignedMomentId: null, assignedParagraphIndex: null, awareness: null }
}
