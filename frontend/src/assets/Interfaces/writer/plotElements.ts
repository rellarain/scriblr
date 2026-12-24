import type { PlotElement, PlotNode } from '../../../api/types'

// The Plot's elements (the WUI levels redesign, SL3; wui-v1.md, The Shelf level's consoles): a level above the categories. Six are set up by the
// admin (Character, Items, Setting, Style, Conflict, Theme: their categories, subcategories, clusters and fields come from AUI); the seventh,
// Custom, holds the writer's own categories, and every category made before there were elements. Only a category carries its element; everything
// under it belongs to the same one.

// Timeline (ST9) is the eighth: mostly read-only, it holds the project's time systems; nothing is filed under it (no categories).
export const PLOT_ELEMENTS: PlotElement[] = ['character', 'items', 'setting', 'timeline', 'style', 'conflict', 'theme', 'custom']
export const ADMIN_ELEMENTS: PlotElement[] = PLOT_ELEMENTS.filter(e => e !== 'custom' && e !== 'timeline')
export const ELEMENT_LABEL: Record<PlotElement, string> = {
  character: 'Character', items: 'Items', setting: 'Setting', timeline: 'Timeline', style: 'Style', conflict: 'Conflict', theme: 'Theme', custom: 'Custom',
}

// Every element is a node too (the plot elements as a level, PE1): `el-<element>`, kind 'element', at the top of every project's plot, titled with
// its name (the backend keeps the seven: storage/plot_elements.py). It holds the element's description, keywords, fields, fieldsets and values; a
// category keeps its `element`, and its element's node is the next one up in its chain of fields and values (plotFields.ts chainOf).
export const ELEMENT_NODE_PREFIX = 'el-'
export const elementNodeId = (element: PlotElement): string => `${ELEMENT_NODE_PREFIX}${element}`
export const isElementNode = (node: { kind: string }): boolean => node.kind === 'element'

// A category's element (or an element node's own; a place's is Setting, ST3): Custom when it has none.
export const elementOfCategory = (node: PlotNode): PlotElement =>
  node.kind === 'place' ? 'setting' : (node.kind === 'category' || node.kind === 'element') && node.element ? node.element : 'custom'

// The node of the element a category belongs to (when the plot has it).
export const elementNodeOf = (category: PlotNode, byId: Map<string, PlotNode>): PlotNode | undefined => byId.get(elementNodeId(elementOfCategory(category)))

// The element any node belongs to: its category's (the top of its branch).
export function elementOf(node: PlotNode, byId: Map<string, PlotNode>): PlotElement {
  let top = node
  const seen = new Set<string>()
  while (top.parentId && byId.has(top.parentId) && !seen.has(top.id)) { seen.add(top.id); top = byId.get(top.parentId) as PlotNode }
  return elementOfCategory(top)
}

// How many plotlines each element holds (the counts beside the elements).
export function plotlinesByElement(nodes: PlotNode[]): Record<PlotElement, number> {
  const byId = new Map(nodes.map(n => [n.id, n]))
  const out = Object.fromEntries(PLOT_ELEMENTS.map(e => [e, 0])) as Record<PlotElement, number>
  for (const n of nodes) if (n.kind === 'plotline' || n.kind === 'place') out[elementOf(n, byId)] += 1
  return out
}

// Where a character's, an item's or a place's plotline goes when it is made outside the plot tree (backend storage/plot_elements.py `_home` is the same
// rule): the element's first category, the admin's first, then down its first subcategory and its first cluster, as far as they take plotlines.
// Undefined: the element has no category yet.
const takesLines = (n: PlotNode) => !n.locked || (n.writerAdds ?? []).includes('plotline')
export function plotlineHome(nodes: readonly PlotNode[], element: PlotElement): string | undefined {
  const admin = (n: PlotNode) => n.id.startsWith('adm-')
  const home = `sys-${element === 'items' ? 'items' : element}`
  const cats = nodes.filter(n => n.kind === 'category' && n.element === element)
    .sort((a, b) => Number(!admin(a)) - Number(!admin(b)) || Number(a.id === home) - Number(b.id === home) || a.order - b.order)
  let at = cats[0]
  for (let guard = 0; at && guard < 4; guard += 1) {
    const here: PlotNode = at
    const lower = nodes.filter(n => n.parentId === here.id && (n.kind === 'subcategory' || n.kind === 'cluster') && takesLines(n))
      .sort((a, b) => Number(a.kind !== 'subcategory') - Number(b.kind !== 'subcategory') || Number(!a.locked) - Number(!b.locked) || a.order - b.order)
    if (!lower.length) break
    at = lower[0]
  }
  return at?.id
}
