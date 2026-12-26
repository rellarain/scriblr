import { useRef, type MutableRefObject } from 'react'
import { arrangeDrafts } from '../../../../../api/draftFetch'
import type { OutlineNodeKind } from '../../../../../api/types'
import { addInto, after, breakDown, dropBlank, gather, join, move, moveIn, moveOut, parentAfter, plan, sibling, treeOf, type Outcome, type Page, type Planned, type TreeStep } from '../../../../../lib/desk/treeMoves'
import { useDraftsHold, useShelfMarks } from '../../bookcase/draft/DraftsProvider'
import type { NodeKey } from '../../bookcase/draft/editor/createEditor'
import { textOf } from '../../bookcase/draft/pages'
import { an, KIND_NAME } from '../../bookcase/outline/levels'
import type { OutlineIndex } from '../../bookcase/plot/assigning'
import { placementsOf } from '../../plotPlacement'
import { newId, type WriterWorkspace } from '../../useWriterWorkspace'
import type { HeadKey } from './Container'

// The keys in the Draft's containers, done (the Writer as a desk, D4). The rules say what a key does to the page's tree and its texts
// (lib/desk/treeMoves.ts); here the words are moved on the server first, whole and with what is marked on them (POST /drafts/arrange), then the outline
// is changed in one step, and the caret is put where the writing goes on. A step that moved words is not undone by Undo (the words would be left without
// their node): the line that says what happened offers to put it back.

export type TreeKey = NodeKey | HeadKey
const INNER: OutlineNodeKind[] = ['act', 'scene', 'moment']
const why = (err: unknown, otherwise: string) => (err instanceof Error && err.message ? err.message : otherwise)

export interface KeysHost {
  w: WriterWorkspace
  ix: OutlineIndex
  used: ReadonlySet<OutlineNodeKind>
  // The plotpoints placed on a node.
  points: (id: string) => string[]
  // Where the caret is (or last was) in a node's text; none when it was never there.
  caretIn: (id: string) => number | null
  // The caret into a node's text (where no text shows, into its head).
  focus: (id: string, at: 'start' | 'end' | number) => void
  head: (id: string) => void
  say: (text: string, undo?: { label: string; run: () => void }) => void
  // What was last said is taken away (its offer to put something back is for the step before).
  hush: () => void
}
export interface TreeKeys {
  // False: the key is not for the page (it does what it does in any text).
  key: (id: string, key: TreeKey, offset?: number) => boolean
  add: (parentId: string, kind: OutlineNodeKind) => void
  // A node put elsewhere as it is (dragged).
  place: (id: string, parentId: string, after: string | null) => void
  // While a step is on its way no key is taken, and nothing is typed.
  busy: MutableRefObject<boolean>
}

export function useTreeKeys(host: KeysHost): TreeKeys {
  const hold = useDraftsHold(), { marks } = useShelfMarks()
  const live = useRef({ host, marks })
  live.current = { host, marks }
  const busy = useRef(false)
  const made = useRef<TreeKeys | null>(null)
  if (made.current) return made.current

  const rootOf = (id: string) => live.current.host.ix.chain(id).find(n => n.kind === 'chapter' || n.loose)
  const body = (id: string): string => { const { ix } = live.current.host, node = ix.byId.get(id), at = node ? textOf(ix, node) : null; return at?.momentId ? hold.current.body(at.momentId) : '' }
  const pageOf = (rootId: string): Page | null => {
    const { w, used } = live.current.host, tree = treeOf(w.outlineNodes), root = tree.byId.get(rootId)
    return root ? { tree, root, written: id => body(id).trim() !== '', used, fresh: () => newId('node') } : null
  }
  // A plotpoint pinned to a sentence goes with it: where its sentence is now, it is placed; where none of its sentences is left, it is not.
  const followPins = async (rows: Array<{ id: string; momentId: string | null }>) => {
    const list = await live.current.marks.reload(), { w } = live.current.host, first = rows[0]?.id
    const pinned = new Map<string, Set<string>>()
    for (const m of list) {
      const row = rows.find(r => r.momentId === m.momentId)
      if (m.kind === 'pin' && m.plotpointId && row) pinned.set(m.plotpointId, (pinned.get(m.plotpointId) ?? new Set()).add(row.id))
    }
    for (const [pointId, ids] of pinned) {
      const point = w.plotNodeById.get(pointId)
      if (!point) continue
      const on = placementsOf(point).map(p => p.targetId)
      for (const id of ids) if (!on.includes(id)) w.assignPlot(pointId, id)
      if (first && on.includes(first) && !ids.has(first)) w.unassignPlot(pointId, first)
    }
  }

  // One step: the words, the outline, the caret. `parted`: the nodes a text was parted into (the pins follow their sentences).
  const run = async (todo: TreeStep, parted?: string[]): Promise<Planned | null> => {
    const { host } = live.current, { w } = host
    if (busy.current) return null
    busy.current = true
    host.hush()
    try {
      // A level is switched on where it is first used.
      const on = w.activeProject?.settings.outlineLevels ?? []
      for (const kind of new Set(todo.add.map(a => a.kind))) if (INNER.includes(kind) && !on.includes(kind)) void w.switchLevel(kind, true).catch(() => {})
      const f = todo.focus
      const keep = f?.at === 'keep' ? host.caretIn(f.id) : null
      const seam = f?.at === 'seam' ? (n => (n ? n + 2 : 0))(body(f.id).trim().length) : 0
      const planned = plan(todo, w.outlineNodes, id => hold.current.body(id), () => newId('node'))
      if (planned.targets.length) {
        const projectId = w.activeProjectId
        if (!projectId) return null
        // (What is typed is saved first, so the pieces are counted in what the server has.)
        await hold.current.flush()
        const changed = await arrangeDrafts(projectId, planned.targets.map(t => ({ chapterId: t.key, momentId: t.momentId, pieces: t.pieces.map(p => ({ chapterId: p.key, momentId: p.momentId, start: p.start, end: p.end })) })))
        w.stepOutline(planned, true)
        hold.current.take(changed)
        await w.saveNow()
        if (parted) await followPins(parted.map(id => ({ id, momentId: planned.home(id) })))
        else await live.current.marks.reload()
      } else w.stepOutline(planned, false)
      if (todo.pick) w.pickOutline(todo.pick)
      if (f) live.current.host.focus(f.id, f.at === 'keep' ? keep ?? 'end' : f.at === 'seam' ? seam : f.at)
      return planned
    } catch (err) {
      live.current.host.say(why(err, 'That could not be done. Nothing has changed.'))
      return null
    } finally { busy.current = false }
  }
  // The outcome of a rule: done, said, or not for the page.
  const go = (out: Outcome, opts: { parted?: (step: TreeStep) => string[]; done?: (step: TreeStep, planned: Planned) => void } = {}): boolean => {
    if (!out) return false
    if ('why' in out) { live.current.host.say(out.why); return true }
    void run(out, out.texts.length ? opts.parted?.(out) : undefined).then(planned => { if (planned) opts.done?.(out, planned) })
    return true
  }
  const shown = (step: TreeStep) => step.add.filter(a => a.after !== undefined).map(a => a.id)

  const key = (id: string, k: TreeKey, offset?: number): boolean => {
    const { host } = live.current, { ix, w } = host
    const node = ix.byId.get(id), root = rootOf(id), p = root ? pageOf(root.id) : null
    if (!node || !root || !p) return false
    if (busy.current) return true
    const leaf = ix.kids(id).length === 0, name = KIND_NAME[node.kind].toLowerCase(), text = body(id)
    const at = Math.max(0, Math.min(offset ?? host.caretIn(id) ?? text.length, text.length))
    const caret = { offset: at, lead: text.slice(0, at).trim() !== '', rest: text.slice(at).trim() !== '' }
    const gathered = (of: string) => () => { const now = pageOf(root.id); if (now) go(gather(now, of)) || live.current.host.say('There is more in it now, so it stays as it is.') }
    const broken = { parted: shown, done: (step: TreeStep) => { if (step.texts.length) host.say(`The ${name} is broken down: its words are in ${shown(step).length === 1 ? an(step.add[0].kind) : `two ${step.add[0].kind}s`} now.`, { label: 'Put it back', run: gathered(id) }) } }
    switch (k) {
      case 'head': host.head(id); return true
      case 'blank': return id !== root.id && !node.title.trim() && !node.synopsis.trim() && !host.points(id).length && !text.trim() && go(dropBlank(p, id))
      case 'sibling': return go(sibling(p, id))
      case 'after':
        if (!leaf) return go(sibling(p, id))
        if (id === root.id) return go(after(p, id, caret), broken)
        return go(after(p, id, caret), { parted: step => [id, step.add[0].id], done: step => { if (step.texts.length) host.say(`What followed is in a new ${name}.`, { label: 'Put it back', run: () => { key(step.add[0].id, 'join') } }) } })
      case 'parent': return go(parentAfter(p, id)) || true
      case 'break': return (leaf && go(breakDown(p, id, caret), broken)) || true
      case 'join': {
        const out = leaf ? join(p, id) : null
        if (!out || 'why' in out) return go(out)
        const to = out.focus!.id, mine = text.trim(), theirs = body(to).trim(), beside = ix.kids(node.parentId), before = beside[beside.findIndex(n => n.id === id) - 1]?.id ?? null
        // Its plotpoints go where its words go.
        for (const point of host.points(id)) { if (!host.points(to).includes(point)) w.assignPlot(point, to); w.unassignPlot(point, id) }
        const back = () => {
          const now = live.current.host
          if (now.ix.byId.has(id) || !now.ix.byId.has(to) || !node.parentId || !now.ix.byId.has(node.parentId) || body(to) !== [theirs, mine].filter(Boolean).join('\n\n')) { now.say('There is more in it now, so it stays as it is.'); return }
          const { id: _id, kind, parentId: _parent, order: _order, ...rest } = node, cut = theirs ? theirs.length + 2 : 0
          void run({ add: [{ id, kind, parentId: node.parentId, after: before, patch: rest }], remove: [], kinds: [], place: [], texts: mine ? [{ to, pieces: [{ from: to, start: 0, end: cut }] }, { to: id, pieces: [{ from: to, start: cut, end: null }] }] : [], focus: { id, at: 'start' } }, [to, id])
        }
        return go(out, { done: () => { if (mine || node.title.trim() || node.synopsis.trim()) host.say(mine ? `Its words are at the end of the ${KIND_NAME[ix.byId.get(to)?.kind ?? 'scene'].toLowerCase()} above.` : `The ${name} is gone.`, { label: 'Put it back', run: back }) } })
      }
      case 'up': case 'down': return go(move(p, id, k === 'up' ? -1 : 1)) || true
      case 'in': return go(moveIn(p, id)) || true
      case 'out': return go(moveOut(p, id)) || true
      case 'delete': {
        if (id === root.id) return true
        const words = ix.kids(id).length ? true : text.trim() !== '', label = node.title.trim() ? `\u201c${node.title.trim()}\u201d` : `The ${name}`
        w.deleteOutlineNode(id)
        host.say(`${label} is deleted.${words ? ' What was written in it is kept with the removed texts.' : ''}`)
        return true
      }
      case 'loose': {
        const book = ix.chain(id).find(n => n.kind === 'book')
        if (node.kind !== 'scene' || !book || id === root.id) return true
        void hold.current.flush().then(() => { w.moveOutlineNodeInto(id, book.id, null, { loose: true }); live.current.host.say('It is a loose scene now: it waits under the chapters in the Outline.') }, () => {})
        return true
      }
      default: return false
    }
  }

  made.current = {
    key, busy,
    add: (parentId, kind) => { const root = rootOf(parentId), p = root ? pageOf(root.id) : null; if (p) go(addInto(p, parentId, kind)) },
    place: (id, parentId, afterId) => { if (!busy.current) live.current.host.w.stepOutline({ place: [{ id, parentId, after: afterId }] }) },
  }
  return made.current
}
