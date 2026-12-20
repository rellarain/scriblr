import type { CSSProperties } from 'react'
import type { PlotNode } from '../../../../../api/types'
import { plotColors, plotColorVars } from '../../plotColors'

// The colours of a plot node on a shelf: its own fill (a plotline's and a plotpoint's is their category's) in `--c`, with the stripes of its place in the tree
// along its left edge (the `--wr-edge` variables, drawn by the class `bkHued`). White text reads on every fill (theme/bookColors.ts).
export function nodeLook(node: PlotNode, byId: Map<string, PlotNode>, projectHue: number): CSSProperties {
  const colors = plotColors(node, byId, projectHue)
  const own = node.kind === 'subcategory' ? colors.subcategoryFill : node.kind === 'cluster' ? colors.clusterFill : colors.categoryFill
  return { ...plotColorVars(colors), ...(own ? { '--c': own } : {}) } as CSSProperties
}
