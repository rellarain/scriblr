import { OUTLINE_KIND_ORDER, type OutlineNode, type OutlineNodeKind } from '../../../../../api/types'

// The levels of the outline a project uses (Project settings): books and chapters always, the others switched on.

export const KIND_NAME: Record<OutlineNodeKind, string> = { series: 'Series', book: 'Book', arc: 'Arc', chapter: 'Chapter', act: 'Act', scene: 'Scene', moment: 'Moment' }
export const an = (kind: OutlineNodeKind) => `${/^a/.test(kind) ? 'an' : 'a'} ${kind}`
const ALWAYS: OutlineNodeKind[] = ['book', 'chapter']

// The levels switched on; one that is in the outline counts as on, so nothing written is ever out of reach.
export function usedLevels(settings: OutlineNodeKind[] | undefined, nodes: OutlineNode[]): ReadonlySet<OutlineNodeKind> {
  const used = new Set<OutlineNodeKind>([...(settings ?? []), ...ALWAYS])
  for (const n of nodes) if (!n.freeDraft) used.add(n.kind)
  return used
}

// What goes straight into a node: an arc or a chapter into a book, then the next level used. (None in a moment, or where no lower level is on.)
const BELOW: Record<OutlineNodeKind, OutlineNodeKind[]> = { series: ['book'], book: ['arc', 'chapter'], arc: ['chapter'], chapter: ['act', 'scene', 'moment'], act: ['scene', 'moment'], scene: ['moment'], moment: [] }
export function addable(kind: OutlineNodeKind, used: ReadonlySet<OutlineNodeKind>): OutlineNodeKind[] {
  const on = BELOW[kind].filter(k => used.has(k))
  return kind === 'book' ? on : on.slice(0, 1)
}
// May a node of one level be put into one of another, as things are?
export const goesInto = (child: OutlineNodeKind, parent: OutlineNodeKind): boolean =>
  OUTLINE_KIND_ORDER.indexOf(parent) < OUTLINE_KIND_ORDER.indexOf(child) && BELOW[parent].includes(child)
