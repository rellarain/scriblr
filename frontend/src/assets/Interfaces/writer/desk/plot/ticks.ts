import type { OutlineNode } from '../../../../../api/types'
import { LINE_LEVELS, assignLine, dropLine, outlineIndex, relevantLines, type OutlineIndex } from '../../bookcase/plot/assigning'

// Assigning by checkboxes (the Writer as a desk, D7). A plotline's editor turns the Outline into checkboxes for where it is relevant; a book's, an
// arc's or a chapter's editor turns the Plot into checkboxes for the plotlines relevant to it. What a tick means is what assigning meant
// (bookcase/plot/assigning.ts): a plotline assigned to a node matters in all that is inside, until something inside switches it off.

// On: it matters here and in everything inside. Part: here but not everywhere inside, or only somewhere inside. Off: nowhere here.
export type Tick = 'on' | 'part' | 'off'

// The books, arcs and chapters inside a node.
function inside(ix: OutlineIndex, id: string): OutlineNode[] {
  return ix.kids(id).filter(n => LINE_LEVELS.includes(n.kind)).flatMap(n => [n, ...inside(ix, n.id)])
}

export function tickOf(ix: OutlineIndex, lineId: string, nodeId: string): Tick {
  const here = relevantLines(ix, nodeId).includes(lineId)
  const below = inside(ix, nodeId).map(n => relevantLines(ix, n.id).includes(lineId))
  if (here) return below.every(Boolean) ? 'on' : 'part'
  return below.some(Boolean) ? 'part' : 'off'
}

// A node ticked or unticked for a plotline: the outline after it. Ticked, the plotline is assigned to the node and nothing inside says otherwise;
// unticked, it is taken from the node and from everything inside. The same list when nothing changes.
export function setTick(nodes: OutlineNode[], lineId: string, nodeId: string, on: boolean): OutlineNode[] {
  const ix = outlineIndex(nodes), node = ix.byId.get(nodeId)
  if (!node || !LINE_LEVELS.includes(node.kind)) return nodes
  const below = new Set(inside(ix, nodeId).map(n => n.id))
  const has = (n: OutlineNode) => n.plotlineIds.includes(lineId) || (n.plotlineOffIds ?? []).includes(lineId)
  const cleared = nodes.some(n => below.has(n.id) && has(n))
    ? nodes.map(n => (below.has(n.id) && has(n) ? { ...n, plotlineIds: n.plotlineIds.filter(x => x !== lineId), plotlineOffIds: (n.plotlineOffIds ?? []).filter(x => x !== lineId) } : n))
    : nodes
  return on ? assignLine(cleared, lineId, nodeId) : dropLine(cleared, lineId, nodeId)
}

// What a press on a tick does: a full tick comes off, anything less becomes a full tick.
export const pressTick = (nodes: OutlineNode[], lineId: string, nodeId: string): OutlineNode[] =>
  setTick(nodes, lineId, nodeId, tickOf(outlineIndex(nodes), lineId, nodeId) !== 'on')

// The changes between two lists of the same nodes, as the workspace takes them in one step.
export function tickPatches(before: OutlineNode[], after: OutlineNode[]): Array<{ id: string; patch: Partial<OutlineNode> }> {
  const was = new Map(before.map(n => [n.id, n]))
  return after.filter(n => was.get(n.id) !== n).map(n => ({ id: n.id, patch: { plotlineIds: n.plotlineIds, plotlineOffIds: n.plotlineOffIds ?? [] } }))
}
