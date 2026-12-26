import type { OutlineNode } from '../../../../../api/types'
import type { DraftRow } from '../../bookcase/draft/pages'

// The Draft's page as nested containers (the Writer as a desk, D4): the page's rows (bookcase/draft/pages.ts, down the page with how deep each is) put inside
// one another. A chapter, an act, a scene and a moment are containers; the project's own text, a book's or an arc's, and a loose text of those, stay rows.

export interface Box {
  node: OutlineNode
  // Its own row: with its text when nothing is under it.
  row: DraftRow
  // A text beside its lower level, from before that level was there.
  loose: DraftRow | null
  kids: Box[]
}
const BOXED = new Set<string>(['chapter', 'act', 'scene', 'moment'])

export function boxesOf(rows: DraftRow[]): Array<Box | DraftRow> {
  const top: Array<Box | DraftRow> = [], open: Box[] = []
  for (const row of rows) {
    const node = row.node
    if (!node || !BOXED.has(node.kind)) { top.push(row); continue }
    if (row.loose) { const of = open[row.depth]; if (of?.node.id === node.id) of.loose = row; else top.push(row); continue }
    const box: Box = { node, row, loose: null, kids: [] }
    if (row.depth === 0 || !open[row.depth - 1]) top.push(box)
    else open[row.depth - 1].kids.push(box)
    open.length = row.depth
    open[row.depth] = box
  }
  return top
}
export const isBox = (x: Box | DraftRow): x is Box => 'kids' in x

// Every container of a page, down it; and those that can be folded (all but the page's own).
export const everyBox = (list: Array<Box | DraftRow>): Box[] => list.flatMap(x => (isBox(x) ? [x, ...everyBox(x.kids)] : []))
