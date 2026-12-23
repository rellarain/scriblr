import type { OutlineNode, PlotNode } from '../../../../../api/types'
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
const asked = (v: Record<string, number> | undefined): v is Record<string, number> => !!v && Object.keys(v).length > 0
const same = (a: Record<string, number>, b: Record<string, number>) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort())
export function timesBelow(ix: OutlineIndex, node: OutlineNode): Setting<Record<string, number>>[] {
  const out: Setting<Record<string, number>>[] = []
  for (const n of within(ix, node.id)) {
    for (const value of [...(asked(n.timeValue) ? [n.timeValue] : []), ...(n.timeValues ?? []).filter(asked)]) if (!out.some(t => same(t.value, value))) out.push({ value, from: n })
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
