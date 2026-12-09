import type { PlotElement, PlotNode } from '../../../api/types'

// The Plot's elements (the WUI levels redesign, SL3; wui-v1.md, The Shelf level's consoles): a level above the categories. Six are set up by the
// admin (Character, Items, Setting, Style, Conflict, Theme: their categories, subcategories, clusters and fields come from AUI); the seventh,
// Custom, holds the writer's own categories, and every category made before there were elements. Only a category carries its element; everything
// under it belongs to the same one.

export const PLOT_ELEMENTS: PlotElement[] = ['character', 'items', 'setting', 'style', 'conflict', 'theme', 'custom']
export const ADMIN_ELEMENTS: PlotElement[] = PLOT_ELEMENTS.filter(e => e !== 'custom')
export const ELEMENT_LABEL: Record<PlotElement, string> = {
  character: 'Character', items: 'Items', setting: 'Setting', style: 'Style', conflict: 'Conflict', theme: 'Theme', custom: 'Custom',
}

// Every element is a node too (the plot elements as a level, PE1): `el-<element>`, kind 'element', at the top of every project's plot, titled with
// its name (the backend keeps the seven: storage/plot_elements.py). It holds the element's description, keywords, fields, fieldsets and values; a
// category keeps its `element`, and its element's node is the next one up in its chain of fields and values (plotFields.ts chainOf).
export const ELEMENT_NODE_PREFIX = 'el-'
export const elementNodeId = (element: PlotElement): string => `${ELEMENT_NODE_PREFIX}${element}`
export const isElementNode = (node: { kind: string }): boolean => node.kind === 'element'

// A category's element (or an element node's own): Custom when it has none.
export const elementOfCategory = (node: PlotNode): PlotElement => ((node.kind === 'category' || node.kind === 'element') && node.element ? node.element : 'custom')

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
  for (const n of nodes) if (n.kind === 'plotline') out[elementOf(n, byId)] += 1
  return out
}
