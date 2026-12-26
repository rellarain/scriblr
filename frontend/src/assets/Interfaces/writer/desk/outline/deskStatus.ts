import type { OutlineNode, UnitStatus } from '../../../../../api/types'
import { fromLegacy, sumStatus, unitStatus } from '../../../../../lib/desk/unitStatus'
import type { OutlineIndex } from '../../bookcase/plot/assigning'

// How far a node of the outline has come, as the desk says it (lib/desk/unitStatus.ts has the rule for one unit): a node with nothing under it is read
// from its own work; one with lower levels in it is as far as they are, unless the writer has said. A loose scene is not counted in what it is under.

export interface StatusFacts {
  ix: OutlineIndex
  words: (id: string) => number
  // How many plotpoints are placed on a node.
  points: (id: string) => number
  // Every note (flag) of the project, resolved ones too.
  flags: ReadonlyArray<{ scope: string; tree?: string | null; nodeId?: string | null; momentId: string | null; resolvedAt: string | null }>
}

// What is straight under a node, without its hidden text and without loose scenes.
const partsOf = (ix: OutlineIndex, id: string): OutlineNode[] => ix.kids(id).filter(n => !n.freeDraft && !n.loose)

// The node a text is of: a hidden free draft's is what it is under.
const ownerOf = (ix: OutlineIndex, momentId: string | null): string | null => {
  const m = momentId ? ix.byId.get(momentId) : undefined
  return m ? (m.freeDraft ? m.parentId : m.id) : null
}

export function notesOn(f: StatusFacts, id: string): Array<{ resolvedAt: string | null }> {
  return f.flags.filter(x => (x.tree === 'outline' && x.nodeId === id) || (x.scope === 'passage' && ownerOf(f.ix, x.momentId) === id))
}

export function nodeStatus(f: StatusFacts, node: OutlineNode): { status: UnitStatus; byHand: boolean } {
  const said = fromLegacy(node.status)
  if (said) return { status: said, byHand: true }
  const parts = partsOf(f.ix, node.id)
  const inside = parts.length ? sumStatus(parts.map(p => nodeStatus(f, p).status)) : null
  if (inside) return { status: inside, byHand: false }
  return unitStatus({ summary: node.synopsis, points: f.points(node.id), words: f.words(node.id), notes: notesOn(f, node.id) })
}
