import type { PlotNode } from '../../../api/types'
import { plotColorVars, plotColors } from './plotColors'

// A plotpoint's colours.
//   the plotpoint itself  its category's colour, with its subcategory's edge (--wr-cat / --wr-sub), however often it is placed: it stays in its
//                         field (and the tray), where a counter says how many times it is placed
//   a placement on a chapter  its book's colour (edge and all)
//   a placement on a moment   the awareness shade of the book's hue (lib/desk/knows.ts: hollow where the reader does not know)
// (The Draft level's footnotes keep the category / subcategory colours: they use plotColorVars.)

// The plotpoint's own card.
export const valueLook = (point: PlotNode, plotById: Map<string, PlotNode>, projectHue?: number): Record<string, string> | undefined =>
  plotColorVars(plotColors(point, plotById, projectHue))
