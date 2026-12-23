import type { OutlineNode, OutlineNodeKind, PlotNode } from '../../../../../api/types'
import { DEFAULT_AWARENESS } from '../../awareness'
import { placementsOf } from '../../plotPlacement'

// What of the plot may be assigned to what of the outline (the Writer as a bookcase; the server's bookcase_rules.py has the same rules):
//   a plotline    to a book, an arc or a chapter. It goes down to all that is inside, until something inside switches it off.
//   a plotpoint   to a chapter, or to the lowest level used under one (an act, a scene or a moment with nothing in it).
// Everything here is pure.

export interface OutlineIndex {
  nodes: OutlineNode[]
  byId: Map<string, OutlineNode>
  // What is directly in a node (null: the top), in order; a free draft, which is only where text is kept, is left out.
  kids: (id: string | null) => OutlineNode[]
  // The node and all it is in, from itself up.
  chain: (id: string | null | undefined) => OutlineNode[]
}

export function outlineIndex(nodes: OutlineNode[]): OutlineIndex {
  const byId = new Map(nodes.map(n => [n.id, n]))
  const children = new Map<string | null, OutlineNode[]>()
  for (const n of nodes) {
    if (n.freeDraft) continue
    const list = children.get(n.parentId)
    if (list) list.push(n)
    else children.set(n.parentId, [n])
  }
  for (const list of children.values()) list.sort((a, b) => a.order - b.order)
  return {
    nodes, byId,
    kids: id => children.get(id) ?? [],
    chain: id => {
      const out: OutlineNode[] = []
      for (let at = id ? byId.get(id) : undefined; at && out.length < 20; at = at.parentId ? byId.get(at.parentId) : undefined) out.push(at)
      return out
    },
  }
}

export const LINE_LEVELS: OutlineNodeKind[] = ['book', 'arc', 'chapter']
const INNER: OutlineNodeKind[] = ['act', 'scene', 'moment']

// The node itself when nothing is in it, else the first of its lowest used level.
export function lowestOf(ix: OutlineIndex, node: OutlineNode): OutlineNode {
  let at = node
  for (let next = ix.kids(at.id)[0]; next; next = ix.kids(at.id)[0]) at = next
  return at
}
export const takesPlotpoint = (ix: OutlineIndex, node: OutlineNode | undefined): boolean =>
  !!node && !node.freeDraft && (node.kind === 'chapter' || (INNER.includes(node.kind) && ix.kids(node.id).length === 0))
export const takes = (ix: OutlineIndex, plot: { kind: string } | undefined, targetId: string): boolean => {
  const node = ix.byId.get(targetId)
  if (!plot || !node) return false
  return plot.kind === 'plotline' || plot.kind === 'place' ? LINE_LEVELS.includes(node.kind) : plot.kind === 'plotpoint' && takesPlotpoint(ix, node)
}
// The chapters in a node (a series, a book, an arc), in order.
export function chaptersOf(ix: OutlineIndex, id: string | null): OutlineNode[] {
  return ix.kids(id).flatMap(n => (n.kind === 'chapter' ? [n] : chaptersOf(ix, n.id)))
}
export const chapterOf = (ix: OutlineIndex, id: string | null | undefined): OutlineNode | undefined => ix.chain(id).find(n => n.kind === 'chapter')

// ---- plotlines ----

// A plotline that matters at a node: its own (`from` null) or from above, and whether it is switched off here. One switched off higher up is not here at all.
export interface LineHere { id: string; from: OutlineNode | null; off: boolean }
export function linesAt(ix: OutlineIndex, nodeId: string | null | undefined): LineHere[] {
  const chain = ix.chain(nodeId).filter(n => LINE_LEVELS.includes(n.kind)).reverse()
  // Inside a chapter it is the chapter's.
  const last = chain[chain.length - 1]
  const own = last !== undefined && last.id === nodeId
  const out = new Map<string, LineHere>()
  for (const level of chain) {
    const here = own && level === last
    for (const id of level.plotlineOffIds ?? []) {
      const line = out.get(id)
      if (line && here) line.off = true
      else out.delete(id)
    }
    for (const id of level.plotlineIds) if (!out.has(id)) out.set(id, { id, from: here ? null : level, off: false })
  }
  return [...out.values()]
}
export const relevantLines = (ix: OutlineIndex, nodeId: string | null | undefined): string[] => linesAt(ix, nodeId).filter(l => !l.off).map(l => l.id)

const change = (nodes: OutlineNode[], id: string, patch: (n: OutlineNode) => Partial<OutlineNode>): OutlineNode[] => nodes.map(n => (n.id === id ? { ...n, ...patch(n) } : n))

// A plotline assigned to a node: switched on again where it was off, added where it does not come from above. The same list when it is there already.
export function assignLine(nodes: OutlineNode[], lineId: string, targetId: string): OutlineNode[] {
  const ix = outlineIndex(nodes), node = ix.byId.get(targetId)
  if (!node || !LINE_LEVELS.includes(node.kind)) return nodes
  const here = linesAt(ix, targetId).find(l => l.id === lineId)
  if (here?.off) return change(nodes, targetId, n => ({ plotlineOffIds: (n.plotlineOffIds ?? []).filter(x => x !== lineId) }))
  // (From above it is already relevant; assigned here as well, it stays when the one above goes.)
  if (node.plotlineIds.includes(lineId)) return nodes
  return change(nodes, targetId, n => ({ plotlineIds: [...n.plotlineIds, lineId] }))
}
// Taken away from a node: its own goes; one from above is switched off here.
export function dropLine(nodes: OutlineNode[], lineId: string, targetId: string): OutlineNode[] {
  const ix = outlineIndex(nodes), node = ix.byId.get(targetId)
  if (!node) return nodes
  if (node.plotlineIds.includes(lineId)) return change(nodes, targetId, n => ({ plotlineIds: n.plotlineIds.filter(x => x !== lineId) }))
  const here = linesAt(ix, targetId).find(l => l.id === lineId)
  return here?.from && !here.off ? change(nodes, targetId, n => ({ plotlineOffIds: [...(n.plotlineOffIds ?? []), lineId] })) : nodes
}
// A plotline that is gone leaves nothing behind in the outline.
export function forgetLines(nodes: OutlineNode[], gone: ReadonlySet<string>): OutlineNode[] {
  const has = (n: OutlineNode) => n.plotlineIds.some(id => gone.has(id)) || (n.plotlineOffIds ?? []).some(id => gone.has(id))
  if (!nodes.some(has)) return nodes
  return nodes.map(n => (has(n) ? { ...n, plotlineIds: n.plotlineIds.filter(id => !gone.has(id)), plotlineOffIds: (n.plotlineOffIds ?? []).filter(id => !gone.has(id)) } : n))
}

// ---- where a plotline or a plotpoint is ----

export interface PlaceHere { node: OutlineNode; placementId: string | null }
export function placesOf(ix: OutlineIndex, plot: PlotNode | undefined): PlaceHere[] {
  if (!plot) return []
  if (plot.kind === 'plotline' || plot.kind === 'place') return ix.nodes.filter(n => n.plotlineIds.includes(plot.id)).map(node => ({ node, placementId: null }))
  return placementsOf(plot).flatMap(p => { const node = ix.byId.get(p.targetId); return node ? [{ node, placementId: p.id }] : [] })
}

// ---- plotpoints following the outline ----

// Is the outline's shape the same (who is in whom)? Then no plotpoint has to move.
export const sameShape = (a: OutlineNode[], b: OutlineNode[]): boolean =>
  a.length === b.length && a.every((n, i) => n === b[i] || (n.id === b[i].id && n.parentId === b[i].parentId && n.order === b[i].order && n.kind === b[i].kind && !n.freeDraft === !b[i].freeDraft))

// After the outline changed: what was on a node that has got a lower level goes to the first of its lowest (so does anything on a level that takes none). One put
// on a chapter that had its acts already stays on the chapter. One on a node that is gone goes to what that node was in, if that is the lowest level now, else to
// the chapter, and away with the chapter. Two that meet on one node are one. The same list when nothing moves.
export function settlePlacements(plot: PlotNode[], before: OutlineIndex, after: OutlineIndex): PlotNode[] {
  let changed = false
  const next = plot.map(point => {
    if (point.kind !== 'plotpoint' || !(point.placements ?? []).length) return point
    let moved = false
    const placements = placementsOf(point).map(p => {
      let node = after.byId.get(p.targetId)
      if (!node) {
        const left = before.chain(p.targetId).map(n => after.byId.get(n.id)).find(n => n !== undefined)
        node = takesPlotpoint(after, left) ? left : chapterOf(after, left?.id)
        if (before.byId.has(p.targetId)) moved = true
        return node ? { ...p, targetId: node.id, paragraphIndex: null, sentenceIndex: null, awareness: node.kind === 'chapter' ? null : p.awareness ?? DEFAULT_AWARENESS } : before.byId.has(p.targetId) ? null : p
      }
      const grew = before.byId.has(node.id) && before.kids(node.id).length === 0 && after.kids(node.id).length > 0
      if (node.kind === 'chapter' ? !grew : !INNER.includes(node.kind) || after.kids(node.id).length === 0) return p
      moved = true
      return { ...p, targetId: lowestOf(after, node).id, paragraphIndex: null, sentenceIndex: null, awareness: p.awareness ?? DEFAULT_AWARENESS }
    }).filter((p): p is NonNullable<typeof p> => p !== null)
    if (!moved) return point
    changed = true
    const seen = new Set<string>()
    return { ...point, placements: placements.filter(p => !seen.has(p.targetId) && !!seen.add(p.targetId)) }
  })
  return changed ? next : plot
}
