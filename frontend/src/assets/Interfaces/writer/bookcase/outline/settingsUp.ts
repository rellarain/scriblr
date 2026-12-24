import type { OutlineNode, PlotNode, TimeMoment } from '../../../../../api/types'
import { hasTime, sameMoment } from '../../timeSystem'
import { elementOf } from '../../plotElements'
import { placementsOf } from '../../plotPlacement'
import type { OutlineIndex } from '../plot/assigning'

// What a node of the outline has by what is inside it (the Writer as a bookcase): the places and the times of its scenes go up to its chapter and its book, where
// they are only read, beside the ones the chapter and the book have of their own; and the cast and the items are those whose plotpoints are assigned there.

export interface Setting<T> { value: T; from: OutlineNode }

const within = (ix: OutlineIndex, id: string): OutlineNode[] => ix.kids(id).flatMap(k => [k, ...within(ix, k.id)])
export const insideOf = within

// The places of what is inside a node, each once with the first that has it, less the node's own.
export function placesBelow(ix: OutlineIndex, node: OutlineNode): Setting<string>[] {
  const own = new Set(node.placeIds ?? [])
  const out = new Map<string, OutlineNode>()
  for (const n of within(ix, node.id)) for (const id of n.placeIds ?? []) if (!own.has(id) && !out.has(id)) out.set(id, n)
  return [...out].map(([value, from]) => ({ value, from }))
}
// The times of what is inside a node (ST9: each in its own calendar), each once with the first that has it.
export function timesBelow(ix: OutlineIndex, node: OutlineNode): Setting<TimeMoment>[] {
  const out: Setting<TimeMoment>[] = []
  for (const n of within(ix, node.id)) {
    for (const value of [...(hasTime(n.time) ? [n.time] : []), ...(n.times ?? []).filter(hasTime)]) if (!out.some(t => sameMoment(t.value, value))) out.push({ value, from: n })
  }
  return out
}

// The plotpoints assigned to a node or to anything inside it, in the outline's order.
export function pointsIn(ix: OutlineIndex, plot: PlotNode[], nodeId: string): PlotNode[] {
  const order = new Map([nodeId, ...within(ix, nodeId).map(n => n.id)].map((id, i) => [id, i]))
  return plot.flatMap(p => {
    const at = p.kind === 'plotpoint' ? placementsOf(p).map(x => order.get(x.targetId)).filter((i): i is number => i !== undefined) : []
    return at.length ? [{ p, i: Math.min(...at) }] : []
  }).sort((a, b) => a.i - b.i || a.p.order - b.p.order).map(x => x.p)
}
// Who and what is there: the characters' and the items' plotlines with a plotpoint in it.
export function castIn(points: PlotNode[], byId: Map<string, PlotNode>): { characters: PlotNode[]; items: PlotNode[] } {
  const lines = [...new Set(points.map(p => p.parentId))].map(id => (id ? byId.get(id) : undefined)).filter((n): n is PlotNode => n?.kind === 'plotline')
  return { characters: lines.filter(l => elementOf(l, byId) === 'character'), items: lines.filter(l => elementOf(l, byId) === 'items') }
}
// The places there are to choose from: the Setting element's places, at any level (ST3). (`byId` is kept for the callers from before places.)
export const placeLines = (plot: PlotNode[], _byId?: Map<string, PlotNode>): PlotNode[] => plot.filter(n => n.kind === 'place')

// The places used nearest before a node in its book (ST9: offered first when a place is chosen), latest first; then the ones used after it.
export function recentPlaces(ix: OutlineIndex, node: OutlineNode, max = 5): string[] {
  const book = ix.chain(node.id).find(n => n.kind === 'book')
  const order = book ? [book, ...within(ix, book.id)] : ix.nodes.filter(n => !n.freeDraft)
  const at = order.findIndex(n => n.id === node.id)
  const before = (at < 0 ? order : order.slice(0, at)).reverse(), after = at < 0 ? [] : order.slice(at + 1)
  const out: string[] = []
  for (const n of [...before, ...after]) {
    if (n.id === node.id) continue
    for (const id of n.placeIds ?? []) if (!out.includes(id)) out.push(id)
    if (out.length >= max) break
  }
  return out.slice(0, max)
}

// The places a search finds (a word of the name), with the places they are in, so a tree can show the way to them.
export function placesFound(places: readonly PlotNode[], query: string, byId: Map<string, PlotNode>): { found: Set<string>; shown: Set<string> } {
  const q = query.trim().toLowerCase()
  const found = new Set(places.filter(p => (p.title || '').toLowerCase().includes(q)).map(p => p.id))
  const shown = new Set<string>()
  for (const id of found) for (let at = byId.get(id), guard = 0; at && at.kind === 'place' && guard < 16; at = at.parentId ? byId.get(at.parentId) : undefined, guard += 1) shown.add(at.id)
  return { found, shown }
}
