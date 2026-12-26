import { useMemo, useRef, type CSSProperties } from 'react'
import type { OutlineNode } from '../../../../../api/types'
import { formatMoment } from '../../../../../lib/calendar'
import { named, recogniser } from '../../../../../lib/desk/recognise'
import { holds } from '../../../../../lib/desk/treeMoves'
import type { UnitStatus } from '../../../../../api/types'
import { useDraftsHere, useDraftsHold, useShelfMarks } from '../../bookcase/draft/DraftsProvider'
import type { RowPoint } from '../../bookcase/draft/DraftRow'
import { textOf, type DraftRow } from '../../bookcase/draft/pages'
import { relevantLines, type OutlineIndex } from '../../bookcase/plot/assigning'
import { nodeLook } from '../../bookcase/plot/plotLook'
import { useRowDrag } from '../../bookcase/rowDrag'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { nodeStatus, type StatusFacts } from '../outline/deskStatus'
import type { HeadNamed } from './Container'
import type { TreeKeys } from './useTreeKeys'

// What the heads of a page's containers show (the Writer as a desk, D4), read from the work: each node's words (its own and those of what is in it), how
// far it has come, who and what is named in its text, and where and when it happens. The Draft's page and the Outline's cards both show them.

export interface Heads {
  words: (id: string) => number
  status: (node: OutlineNode) => { status: UnitStatus; byHand: boolean }
  // The plot's entries named in a node's own text. `rootId`: the page's node, whose plotlines say which keywords count.
  named: (node: OutlineNode, rootId: string) => HeadNamed[]
  where: (node: OutlineNode) => { place: string; time: string } | null
  // What finds the plot's entries in a text of a page (`rootId`: the page's node).
  finder: (rootId: string) => ReturnType<typeof recogniser>
}
const NONE: HeadNamed[] = []

export function useHeads(w: WriterWorkspace, ix: OutlineIndex, rows: DraftRow[], points: Map<string, RowPoint[]>, on = true): Heads {
  const drafts = useDraftsHere(), { flags } = useShelfMarks()
  const total = new Map<string, number>()
  if (on) for (const r of rows) { const n = r.text && r.node ? drafts.words(r.text.momentId) : 0; if (n) for (const a of ix.chain(r.node!.id)) total.set(a.id, (total.get(a.id) ?? 0) + n) }
  const facts: StatusFacts = { ix, words: id => total.get(id) ?? 0, points: id => points.get(id)?.length ?? 0, flags: flags.flags }
  // The plot's entries, each by its title, and by its keywords where its plotline matters.
  const entries = useMemo(() => (on ? w.plotNodes.filter(n => (n.kind === 'plotline' || n.kind === 'place') && n.title.trim()).map(n => ({ id: n.id, title: n.title, keywords: n.keywords })) : []), [on, w.plotNodes])
  const finders = useRef(new Map<string, { entries: unknown; ix: unknown; find: ReturnType<typeof recogniser> }>())
  const found = useRef(new Map<string, { body: string; find: unknown; looks: unknown; out: HeadNamed[] }>())
  const systems = w.activeProject?.settings.timeSystems ?? []
  const finder = (rootId: string) => {
    let f = finders.current.get(rootId)
    if (!f || f.entries !== entries || f.ix !== ix) { f = { entries, ix, find: recogniser(entries, new Set(relevantLines(ix, rootId))) }; finders.current.set(rootId, f) }
    return f.find
  }
  return {
    finder,
    words: id => total.get(id) ?? 0,
    status: node => nodeStatus(facts, node),
    named: (node, rootId) => {
      const at = textOf(ix, node), body = at.momentId ? drafts.body(at.momentId) : ''
      if (!body.trim() || !entries.length) return NONE
      const find = finder(rootId), had = found.current.get(node.id)
      if (had && had.body === body && had.find === find && had.looks === w.plotNodeById) return had.out
      const out = named(find(body)).flatMap((id): HeadNamed[] => { const e = w.plotNodeById.get(id); return e ? [{ id, title: e.title.trim(), look: nodeLook(e, w.plotNodeById, w.projectHue) as CSSProperties }] : [] })
      found.current.set(node.id, { body, find, looks: w.plotNodeById, out })
      return out
    },
    where: n => {
      if (n.kind !== 'scene' && n.kind !== 'chapter') return null
      const places = (n.placeIds ?? []).map(id => w.plotNodeById.get(id)?.title.trim()).filter(Boolean), times = [...(n.time ? [n.time] : []), ...(n.times ?? [])].map(t => formatMoment(systems, t)).filter(Boolean)
      return { place: places.length ? places.join(', ') : (n.location ?? '').trim(), time: times.join(', ') }
    },
  }
}

// A container dragged by its grip: beside one of its own level, or into one that holds its level (and is not written in itself). `scope`: where the
// containers are looked for.
export function useBoxDrag(ix: OutlineIndex, keys: TreeKeys, scope: string) {
  const drafts = useDraftsHere(), hold = useDraftsHold()
  const at = useRef(0)
  const into = (id: string, to: string) => {
    const n = ix.byId.get(id), t = ix.byId.get(to)
    if (!n || !t || !holds(t.kind, n.kind)) return false
    const inside = ix.kids(t.id)
    return inside.length ? inside[0].kind === n.kind : drafts.words(textOf(ix, t).momentId) === 0
  }
  const drag = useRowDrag({
    scope, into,
    can: (id, to) => { at.current = Date.now(); const n = ix.byId.get(id), t = to.row ? ix.byId.get(to.row) : undefined; return !!n && !!t && !ix.chain(t.id).some(x => x.id === id) && (into(id, t.id) || (t.kind === n.kind && !t.loose && t.parentId !== null)) },
    onDrop: (id, to) => {
      const t = to.row ? ix.byId.get(to.row) : undefined
      if (!t) return
      const inside = ix.kids(t.id), beside = ix.kids(t.parentId).filter(x => x.id !== id), i = beside.findIndex(x => x.id === t.id), goes = into(id, t.id)
      // (What is typed is saved first: a text that changes chapter is then filed with it.)
      void hold.current.flush().then(() => { if (goes) keys.place(id, t.id, inside[inside.length - 1]?.id ?? null); else if (t.parentId) keys.place(id, t.parentId, to.after ? t.id : beside[i - 1]?.id ?? null) })
    },
  })
  // (A grip that was just dragged does not open its menu.)
  return { start: drag.start, hint: drag.hint, dragged: () => Date.now() - at.current < 250 }
}
