import type { MapLevel, PlotElement, PlotNode } from '../../../../../api/types'
import { elementOf, elementOfCategory, plotlineHome } from '../../plotElements'
import { fieldGroups, isScrapField } from '../../plotFields'
import { isChoice } from '../../plotKinds'
import { MAP_LEVELS } from '../../maps/mapLevels'
import { worldOf } from '../../settingLevels'
import type { WriterWorkspace } from '../../useWriterWorkspace'

// An entry of the plot made in one step, with no category chosen for it first (the Writer as a desk, D6): a character, a place, an item or a plotline,
// from the Plot tab's Add menu or from words of the text. It goes to the first open spot, to be sorted later. The tree's levels are as they were:
// this is one more way in.

export type EntryKind = 'character' | 'item' | 'place' | 'plotline'
export const ENTRY_KINDS: readonly EntryKind[] = ['character', 'place', 'item', 'plotline']
export const ENTRY_ELEMENT: Record<EntryKind, PlotElement> = { character: 'character', item: 'items', place: 'setting', plotline: 'custom' }
export const ENTRY_NAME: Record<EntryKind, string> = { character: 'Character', item: 'Item', place: 'Place', plotline: 'Plotline' }
// The elements whose plotlines are things of their own (a character, an item, a place): a plain plotline is not filed there.
const THINGS: readonly PlotElement[] = ['character', 'items', 'setting', 'timeline']
// The group made for an entry when its element has none yet.
export const UNSORTED = 'Unsorted'

const isGroup = (n: PlotNode) => n.kind === 'category' || n.kind === 'subcategory' || n.kind === 'cluster'
// (As plotParts.tsx `mayAdd`: the admin's nodes take what the admin lets the writer add.)
const takesLine = (n: PlotNode) => !n.locked || (n.writerAdds ?? []).includes('plotline')

// Where a new entry goes. `parentId`: the node it is put under (a place: null is the top of Setting, where the project's first place, its world,
// goes; with no place chosen a later one goes inside the world, R0 FX3). `group`: there is no group for it yet, one
// is made first. The spot is the group that is open (the node chosen, or the nearest group above it) when that is of the entry's element and takes
// plotlines; else, for a character or an item, its element's first open group (the rule its plotline follows when it is made outside the plot,
// plotElements.ts `plotlineHome`), and for a plain plotline the first of the writer's own categories.
export function spotFor(nodes: readonly PlotNode[], kind: EntryKind, chosenId: string | null): { parentId: string | null; group: boolean } {
  const byId = new Map(nodes.map(n => [n.id, n]))
  const up = function* (): Generator<PlotNode> { for (let at = chosenId ? byId.get(chosenId) : undefined, guard = 0; at && guard < 16; at = at.parentId ? byId.get(at.parentId) : undefined, guard += 1) yield at }
  if (kind === 'place') {
    for (const at of up()) if (at.kind === 'place') return { parentId: at.id, group: false }
    return { parentId: worldOf(nodes)?.id ?? null, group: false }
  }
  const element = ENTRY_ELEMENT[kind]
  const fits = (n: PlotNode) => { const e = elementOf(n, byId); return takesLine(n) && (kind === 'plotline' ? !THINGS.includes(e) : e === element) }
  for (const at of up()) if (isGroup(at) && fits(at)) return { parentId: at.id, group: false }
  if (kind !== 'plotline') { const home = plotlineHome(nodes, element); return { parentId: home ?? null, group: !home } }
  const own = nodes.filter(n => n.kind === 'category' && n.parentId === null && elementOfCategory(n) === 'custom' && takesLine(n)).sort((a, b) => a.order - b.order)
  return { parentId: own[0]?.id ?? null, group: own.length === 0 }
}

// Where a new place goes when what it is has been said (R0 FX3): inside the nearest place, from the one that is open upward, that is larger than it
// (a town made with a town open lies beside it, in the same region); with no place open, inside the world; a place as large as the world, or
// larger, at the top of Setting. With no level said it is `spotFor`'s: inside the place that is open, or the world.
export function placeSpot(nodes: readonly PlotNode[], chosenId: string | null, level?: MapLevel): string | null {
  const byId = new Map(nodes.map(n => [n.id, n]))
  const chain: PlotNode[] = []
  for (let at = chosenId ? byId.get(chosenId) : undefined, guard = 0; at && guard < 16; at = at.parentId ? byId.get(at.parentId) : undefined, guard += 1) if (at.kind === 'place') chain.push(at)
  if (chain.length === 0) { const world = worldOf(nodes); if (world) chain.push(world) }
  if (!level) return chain[0]?.id ?? null
  const depth = MAP_LEVELS.indexOf(level)
  return chain.find(p => MAP_LEVELS.indexOf(p.level ?? 'local') < depth)?.id ?? null
}

type Makes = Pick<WriterWorkspace, 'plotNodes' | 'addPlace' | 'addCharacter' | 'addItem' | 'addPlotNode' | 'addElementCategory' | 'updatePlotNodeField'>
const clean = (title: string) => title.trim().replace(/\s+/g, ' ').slice(0, 200)

// The entry made, named, at its spot (`parentId` given: there, as the tree's own plus asks). A place is made at `level` (none: the next one down
// in use). Gives its node's id.
export async function makeEntry(w: Makes, kind: EntryKind, title: string, chosenId: string | null = null, parentId?: string | null, level?: MapLevel): Promise<string | null> {
  const name = clean(title)
  if (kind === 'place') return w.addPlace(parentId !== undefined ? parentId : placeSpot(w.plotNodes, chosenId, level), name || 'New place', level)
  const spot = parentId !== undefined ? { parentId, group: false } : spotFor(w.plotNodes, kind, chosenId)
  let under = spot.parentId
  if (!under) {
    // No group holds it yet: one is made, to be named and sorted later.
    under = kind === 'plotline' ? w.addPlotNode(null, 'category', UNSORTED) : w.addElementCategory(ENTRY_ELEMENT[kind])
    if (kind !== 'plotline') w.updatePlotNodeField(under, 'title', UNSORTED)
  }
  if (kind === 'character') return w.addCharacter(under, name || undefined)
  if (kind === 'item') return w.addItem(under, name || undefined)
  return w.addPlotNode(under, 'plotline', name)
}

// A plotpoint added to a plotline (or a place), with its words: in its first field that takes beats (one is made when it has none).
export function addPoint(w: Pick<WriterWorkspace, 'plotNodeById' | 'addPlotField' | 'addPlotValue' | 'updatePlotNodeField'>, line: PlotNode, text = ''): string | null {
  const groups = fieldGroups(line, w.plotNodeById)
  const first = [...groups.plotline, ...groups.cluster, ...groups.subcategory, ...groups.category, ...groups.element].find(f => !isChoice(f.def) && !isScrapField(f.def))
  const fieldId = first?.def.id ?? w.addPlotField(line.id, 'Beats')
  const made = fieldId ? w.addPlotValue(line.id, fieldId) : null
  if (made && clean(text)) w.updatePlotNodeField(made, 'title', clean(text))
  return made
}
