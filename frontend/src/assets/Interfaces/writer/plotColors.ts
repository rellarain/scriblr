import type { PlotNode } from '../../../api/types'
import { SAT_LOUD, SAT_MIDDLE, SAT_QUIET, accentColorCss, fillColorCss, themeColorCss } from '../../../theme/bookColors'
import { placeChain, shownPlaceHue } from './settingLevels'

// Colour coding for the plot tree. A category has a hue drawn in the theme's
// colour; a subcategory and a cluster have a hue drawn in the accent's colour, a subcategory kept within 60 degrees of its category's and a
// cluster within 30 of its subcategory's (plotHues.ts).
// Saturation and brightness are the active zone's, through CSS variables, so the colours follow the theme; the saturation is in tiers,
// the quietest for a category (half the zone's), a subcategory in the middle (three quarters), a cluster the loudest (all of it).
//   - a category with no hue of its own shows the project's hue (the app theme's when the project's is not given)
//   - a subcategory with no hue of its own uses its category's
//   - a cluster with no hue of its own uses its subcategory's (its category's outside one)
//   - a plotline (and its plotpoints) wears its category's colour as its surface, with a left
//     edge of stripes stacked from the left edge inwards in the order of the tree: its category's, its subcategory's, its cluster's
//     (one for each it has; each in the accent colour of that level's hue, so the category's reads against its own surface)

// The hue used when nothing is stored: the app theme's own.
const APP_HUE = 'var(--color-theme-h)'

export interface PlotColors {
  category: string | null
  // The category's colour as a surface that carries white text (its row in the plot contents): the level fill of its hue at the quietest
  // tier, as for a subcategory and a cluster. The category's own colour stays what its plotlines and its editor card are drawn on.
  categoryFill: string | null
  subcategory: string | null
  // The subcategory's colour as a surface that carries text (a nav row, a card): the level's fill of its hue, held dark enough for white
  // text to read whatever the hue (the accent colour at a hue can be too bright). The edge stripe stays the accent colour.
  subcategoryFill: string | null
  cluster: string | null
  clusterFill: string | null
  // The left edge: the stripes side by side, each a flat colour drawn as a background image 4px wide. `edge` is the list of images,
  // `edgeSize` and `edgePos` the matching background-size and -position lists, `edgeWidth` the room the stripes take.
  edge: string | null
  edgeSize: string | null
  edgePos: string | null
  edgeWidth: string | null
}

export const STRIPE_PX = 4

// A place (ST3) and its plotpoints: the place's hue (its own, its parent's, or its level's) as the surface, louder deeper down (a top place at the
// quietest tier, its places in the middle, deeper ones the loudest), with a stripe for each place above it and its own (the last three).
const TIERS = [SAT_QUIET, SAT_MIDDLE, SAT_LOUD]
function placeColors(chain: PlotNode[], byId: Map<string, PlotNode>): PlotColors {
  const tierOf = (i: number) => TIERS[Math.min(i, TIERS.length - 1)]
  const own = chain.length - 1
  const hue = shownPlaceHue(chain[own], byId)
  const stripes = chain.map((p, i) => accentColorCss(shownPlaceHue(p, byId), tierOf(i))).slice(-3)
  return {
    category: themeColorCss(hue, tierOf(own)),
    categoryFill: fillColorCss(hue, tierOf(own)),
    subcategory: null, subcategoryFill: null, cluster: null, clusterFill: null,
    edge: stripes.map(c => `linear-gradient(${c}, ${c})`).join(', '),
    edgeSize: stripes.map(() => `${STRIPE_PX}px 100%`).join(', '),
    edgePos: stripes.map((_, i) => `${i * STRIPE_PX}px 0`).join(', '),
    edgeWidth: `${stripes.length * STRIPE_PX}px`,
  }
}

// `projectHue` is what a category with no hue of its own shows (it inherits the project's); without it, the app theme's.
export function plotColors(node: PlotNode, byId: Map<string, PlotNode>, projectHue?: number): PlotColors {
  if (node.kind === 'place' || node.kind === 'plotpoint') {
    const chain = placeChain(node, byId)
    if (chain.length > 0) return placeColors(chain, byId)
  }
  const inherited: number | string = projectHue ?? APP_HUE
  let category: PlotNode | undefined
  let subcategory: PlotNode | undefined
  let cluster: PlotNode | undefined
  for (let current: PlotNode | undefined = node, guard = 0; current && guard < 8; guard += 1) {
    if (current.kind === 'category') category = current
    else if (current.kind === 'subcategory') subcategory = current
    else if (current.kind === 'cluster') cluster = current
    current = current.parentId ? byId.get(current.parentId) : undefined
  }
  const categoryHue = category?.hue ?? null
  const categoryCss = category ? themeColorCss(categoryHue ?? inherited, SAT_QUIET) : null
  const subcategoryHue = subcategory ? subcategory.hue ?? categoryHue ?? inherited : null
  const clusterHue = cluster ? cluster.hue ?? subcategoryHue ?? categoryHue ?? inherited : null
  const subcategoryCss = subcategoryHue !== null ? accentColorCss(subcategoryHue, SAT_MIDDLE) : null
  const clusterCss = clusterHue !== null ? accentColorCss(clusterHue, SAT_LOUD) : null
  const stripes = [category ? accentColorCss(categoryHue ?? inherited, SAT_QUIET) : null, subcategoryCss, clusterCss].filter((c): c is string => c !== null)
  const edged = stripes.length > 0
  return {
    category: categoryCss,
    categoryFill: category ? fillColorCss(categoryHue ?? inherited, SAT_QUIET) : null,
    subcategory: subcategoryCss,
    subcategoryFill: subcategoryHue !== null ? fillColorCss(subcategoryHue, SAT_MIDDLE) : null,
    cluster: clusterCss,
    clusterFill: clusterHue !== null ? fillColorCss(clusterHue, SAT_LOUD) : null,
    edge: edged ? stripes.map(c => `linear-gradient(${c}, ${c})`).join(', ') : null,
    edgeSize: edged ? stripes.map(() => `${STRIPE_PX}px 100%`).join(', ') : null,
    edgePos: edged ? stripes.map((_, i) => `${i * STRIPE_PX}px 0`).join(', ') : null,
    edgeWidth: edged ? `${stripes.length * STRIPE_PX}px` : null,
  }
}

// The hue a node shows as the origin of a link (PlotChipField.tsx): its own for a category, subcategory or cluster, its category's for a plotline or plotpoint,
// inherited as plotColors inherits it. A link chip wears it at the category's quiet saturation whatever the node's kind, so only the hue tells links apart.
export function linkHueOf(node: PlotNode, byId: Map<string, PlotNode>, projectHue?: number): number | string {
  const places = node.kind === 'place' || node.kind === 'plotpoint' ? placeChain(node, byId) : []
  if (places.length > 0) return shownPlaceHue(places[places.length - 1], byId)
  const chain: PlotNode[] = []
  for (let current: PlotNode | undefined = node, guard = 0; current && guard < 8; guard += 1) {
    chain.push(current)
    current = current.parentId ? byId.get(current.parentId) : undefined
  }
  const own = (kind: PlotNode['kind']) => chain.find(n => n.kind === kind)
  const order: PlotNode['kind'][] = node.kind === 'cluster' ? ['cluster', 'subcategory', 'category'] : node.kind === 'subcategory' ? ['subcategory', 'category'] : ['category']
  for (const kind of order) { const hue = own(kind)?.hue; if (hue !== null && hue !== undefined) return hue }
  return projectHue ?? APP_HUE
}
export const linkHueCss = (node: PlotNode, byId: Map<string, PlotNode>, projectHue?: number): string => themeColorCss(linkHueOf(node, byId, projectHue), SAT_QUIET)

// The style that hands a node's colours to its CSS: `var(--wr-cat)`, `var(--wr-cat-fill)`, `var(--wr-sub)`, `var(--wr-sub-fill)`, `var(--wr-cluster)`,
// `var(--wr-cluster-fill)`, and the edge: `var(--wr-edge)`, `var(--wr-edge-size)`, `var(--wr-edge-pos)` and `var(--wr-edge-w)` (each set only when the
// node has that colour, so `var(--wr-edge, none)` works).
export function plotColorVars(colors: PlotColors) {
  const vars: Record<string, string> = {}
  if (colors.category) vars['--wr-cat'] = colors.category
  if (colors.categoryFill) vars['--wr-cat-fill'] = colors.categoryFill
  if (colors.subcategory) vars['--wr-sub'] = colors.subcategory
  if (colors.subcategoryFill) vars['--wr-sub-fill'] = colors.subcategoryFill
  if (colors.cluster) vars['--wr-cluster'] = colors.cluster
  if (colors.clusterFill) vars['--wr-cluster-fill'] = colors.clusterFill
  if (colors.edge) vars['--wr-edge'] = colors.edge
  if (colors.edgeSize) vars['--wr-edge-size'] = colors.edgeSize
  if (colors.edgePos) vars['--wr-edge-pos'] = colors.edgePos
  if (colors.edgeWidth) vars['--wr-edge-w'] = colors.edgeWidth
  return Object.keys(vars).length > 0 ? vars : undefined
}
