import type { PlotNode, PlotNodeKind } from '../../../../../api/types'
import { chainOf, randomId, type MakeId } from '../../plotFields'
import { elementOf } from '../../plotElements'
import { MAP_LEVELS } from '../../maps/mapLevels'
import { isLine } from '../../settingLevels'

// A node of the plot moved to another place in its tree: a category among the categories of its element, a subcategory under a category, a cluster under a category or a
// subcategory, a plotline under any of them. What it answered in fields it no longer sees goes into a field of its own with the same name, so no plotpoint is
// lost. A character's, an item's or a place's plotline stays in its element; the admin's nodes stay where they are. A place (ST3) moves under a place of
// a larger level, or to the top of Setting.

const UNDER: Partial<Record<PlotNodeKind, PlotNodeKind[]>> = {
  subcategory: ['category'], cluster: ['category', 'subcategory'], plotline: ['category', 'subcategory', 'cluster'], place: ['place'],
}
const depthOf = (n: PlotNode) => MAP_LEVELS.indexOf(n.level ?? 'local')

export function mayMoveTo(nodes: Map<string, PlotNode>, node: PlotNode | undefined, parent: PlotNode | null): boolean {
  if (!node || node.locked || node.kind === 'element' || node.kind === 'plotpoint') return false
  if (parent === null) return node.kind === 'category' || node.kind === 'place'
  if (!UNDER[node.kind]?.includes(parent.kind)) return false
  if (node.kind === 'place' && depthOf(parent) >= depthOf(node)) return false
  // Not into itself, and only what the admin's node takes.
  for (let at: PlotNode | undefined = parent, guard = 0; at && guard < 20; at = at.parentId ? nodes.get(at.parentId) : undefined, guard += 1) if (at.id === node.id) return false
  if (parent.locked && !(parent.writerAdds ?? []).includes(node.kind as 'cluster' | 'plotline')) return false
  const here = elementOf(node, nodes), there = elementOf(parent, nodes)
  return here === there || (!node.characterId && !node.itemId && !node.mapId && !['character', 'items', 'setting'].includes(there))
}

// `shown`: the ids beside the new place in the order they are shown (A to Z, say), which becomes their own order.
export function movePlot(nodes: PlotNode[], id: string, parentId: string | null, beforeId: string | null, shown: string[] = [], makeId: MakeId = randomId): PlotNode[] {
  const byId = new Map(nodes.map(n => [n.id, n]))
  const node = byId.get(id), parent = parentId ? byId.get(parentId) : null
  if (!node || parent === undefined || beforeId === id || !mayMoveTo(byId, node, parent)) return nodes
  const place = (n: PlotNode) => { const i = shown.indexOf(n.id); return i < 0 ? shown.length : i }
  const beside = nodes.filter(n => n.parentId === parentId && n.id !== id && n.kind !== 'plotpoint').sort((a, b) => place(a) - place(b) || a.order - b.order)
  const at = beforeId ? beside.findIndex(n => n.id === beforeId) : -1
  beside.splice(at < 0 ? beside.length : at, 0, node)
  if (node.parentId === parentId && beside.every((n, i) => n.order === i)) return nodes
  const order = new Map(beside.map((n, i) => [n.id, i]))
  let next = nodes.map(n => (order.has(n.id) ? { ...n, order: order.get(n.id)!, ...(n.id === id ? { parentId } : {}) } : n))
  if (node.parentId === parentId) return next

  const now = new Map(next.map(n => [n.id, n]))
  const under = (n: PlotNode): boolean => chainOf(n, now).some(x => x.id === id)
  for (const line of next.filter(n => isLine(n) && under(n))) {
    const seen = new Set(chainOf(line, now).flatMap(n => n.customFieldDefs.map(d => d.id)))
    const lost = new Map<string, string>() // an old field's id -> the plotline's own
    for (const p of next.filter(n => n.kind === 'plotpoint' && n.parentId === line.id && !n.refId && n.fieldId && !seen.has(n.fieldId))) {
      const fieldId = p.fieldId!
      if (!lost.has(fieldId)) {
        const def = nodes.flatMap(n => n.customFieldDefs).find(d => d.id === fieldId)
        const own = next.find(n => n.id === line.id)!
        const name = def?.name ?? 'Default'
        const kept = own.customFieldDefs.find(d => d.name === name && (d.kind ?? null) === (def?.kind ?? null))
        const made = kept?.id ?? makeId('field')
        lost.set(fieldId, made)
        if (!kept) next = next.map(n => (n.id === line.id ? { ...n, customFieldDefs: [...n.customFieldDefs, { ...(def ?? { name }), id: made, name, setId: undefined, locked: undefined }] } : n))
      }
      next = next.map(n => (n.id === p.id ? { ...n, fieldId: lost.get(fieldId)! } : n))
    }
  }
  return next
}
