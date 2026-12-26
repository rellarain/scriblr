import { OUTLINE_KIND_ORDER, type OutlineNode, type OutlineNodeKind } from '../../api/types'

// The keys in the Draft's containers (the Writer as a desk, D4): what each does to the page's tree and to its texts, worked out here and done elsewhere
// (desk/draft/useTreeKeys.ts). The page is one chapter (or one loose scene): the keys stay inside it. A text is in the lowest level there is: a node with
// nothing under it has the words, a moment in itself, any other in a hidden free draft under it.
//
//   Enter in a blank node     dropBlank     it goes, and the caret is in the next
//   Shift+Enter               after         a new node after this one, of its level; what follows the caret goes into it
//   Ctrl+Enter                parentAfter   a new one like what this is in, after that, with a first node to write in
//   Ctrl+Shift+Enter          breakDown     this node gets a lower level: what is before the caret in a first one, the rest in a second
//   Backspace at the start    join          its text goes to the end of the one above, and it goes
//   Alt+Up, Alt+Down          move          among what it is beside; past the edge, into the one beside what it is in
//   Alt+Right                 moveIn        into the one above it, a level lower when that is what fits
//   Alt+Left                  moveOut       out of what it is in, to after it, as one of those

export type TreeNode = Pick<OutlineNode, 'id' | 'kind' | 'parentId' | 'order'> & Pick<Partial<OutlineNode>, 'freeDraft' | 'loose'>
export interface Tree {
  nodes: readonly TreeNode[]
  byId: Map<string, TreeNode>
  // What is straight under a node, in order, without the hidden text.
  kids: (id: string | null) => TreeNode[]
  // The hidden free draft under a node, where its text is kept.
  free: (id: string) => TreeNode | undefined
}
export function treeOf(nodes: readonly TreeNode[]): Tree {
  const byId = new Map(nodes.map(n => [n.id, n]))
  const under = new Map<string | null, TreeNode[]>(), hidden = new Map<string, TreeNode>()
  for (const n of nodes) {
    if (n.freeDraft) { if (n.parentId) hidden.set(n.parentId, n); continue }
    const list = under.get(n.parentId)
    if (list) list.push(n)
    else under.set(n.parentId, [n])
  }
  for (const list of under.values()) list.sort((a, b) => a.order - b.order)
  return { nodes, byId, kids: id => under.get(id) ?? [], free: id => hidden.get(id) }
}

// A node added: after one of what it is beside (null: first). A hidden free draft has no place (`after` not said).
export interface StepAdd { id: string; kind: OutlineNodeKind; parentId: string; after?: string | null; patch?: Partial<OutlineNode> }
export interface StepPlace { id: string; parentId: string; after: string | null }
// A text as the step leaves it, made of pieces of texts as they were (`end` null: to its end). A text is named by the node it is of.
export interface StepText { to: string; pieces: Array<{ from: string; start: number; end: number | null }> }
export interface TreeStep {
  add: StepAdd[]
  // Taken away, with what is under them.
  remove: string[]
  kinds: Array<{ id: string; kind: OutlineNodeKind }>
  place: StepPlace[]
  texts: StepText[]
  // Where the caret goes: `keep` where it was in that text, `seam` where the second piece of that text starts.
  focus: { id: string; at: 'start' | 'end' | 'keep' | 'seam' } | null
  // The node the Draft is to show, when the step leaves the page (a new chapter).
  pick?: string
}
// A step, the reason there is none, or nothing to do.
export type Outcome = TreeStep | { why: string } | null

export interface Page {
  tree: Tree
  // The node the page is of.
  root: TreeNode
  // Whether a node's own text has words.
  written: (id: string) => boolean
  // The levels the project uses.
  used: ReadonlySet<OutlineNodeKind>
  fresh: () => string
}
// Where the caret is in its text: how far in, and whether there are words before it and after it.
export interface Caret { offset: number; lead: boolean; rest: boolean }

const depth = (kind: OutlineNodeKind) => OUTLINE_KIND_ORDER.indexOf(kind)
export const holds = (parent: OutlineNodeKind, child: OutlineNodeKind): boolean => depth(parent) < depth(child)
const INNER: OutlineNodeKind[] = ['act', 'scene', 'moment']
const NAME: Record<OutlineNodeKind, string> = { series: 'series', book: 'book', arc: 'arc', chapter: 'chapter', act: 'act', scene: 'scene', moment: 'moment' }
// The level a node is broken down into: the first one under it that the project uses, else scenes (moments, in a scene).
export function below(kind: OutlineNodeKind, used: ReadonlySet<OutlineNodeKind>): OutlineNodeKind | null {
  const under = INNER.filter(k => holds(kind, k))
  return under.find(k => used.has(k)) ?? (under.includes('scene') ? 'scene' : under[0] ?? null)
}

const step = (over: Partial<TreeStep>): TreeStep => ({ add: [], remove: [], kinds: [], place: [], texts: [], focus: null, ...over })
const like = (n: TreeNode): Partial<OutlineNode> | undefined => (n.loose ? { loose: true } : undefined)

// The nodes of a page that hold text, down the page.
export function leavesOf(tree: Tree, rootId: string): string[] {
  const out: string[] = []
  const walk = (id: string) => { const kids = tree.kids(id); if (kids.length) kids.forEach(k => walk(k.id)); else out.push(id) }
  walk(rootId)
  return out
}
const under = (tree: Tree, id: string): TreeNode[] => tree.kids(id).flatMap(k => [k, ...under(tree, k.id)])
const keep = (p: Page, id: string): TreeStep['focus'] => (p.tree.kids(id).length ? null : { id, at: 'keep' })

// Shift+Enter. On the page's own node (a chapter written in with nothing under it) there is no level to add one of: it is broken down instead.
export function after(p: Page, id: string, caret: Caret): Outcome {
  const node = p.tree.byId.get(id)
  if (!node || !node.parentId || p.tree.kids(id).length) return null
  if (id === p.root.id) return breakDown(p, id, caret)
  const made = p.fresh()
  return step({
    add: [{ id: made, kind: node.kind, parentId: node.parentId, after: id }],
    texts: caret.rest ? [{ to: id, pieces: [{ from: id, start: 0, end: caret.offset }] }, { to: made, pieces: [{ from: id, start: caret.offset, end: null }] }] : [],
    focus: { id: made, at: 'start' },
  })
}

// One more beside a node, of its level, with nothing in it (the plus on a container).
export function sibling(p: Page, id: string): Outcome {
  const node = p.tree.byId.get(id)
  if (!node || !node.parentId || id === p.root.id) return null
  const made = p.fresh()
  return step({ add: [{ id: made, kind: node.kind, parentId: node.parentId, after: id, patch: like(node) }], focus: { id: made, at: 'start' } })
}

// Ctrl+Enter. In the page's own node, or straight under it, what comes is a new page (a chapter after this one).
export function parentAfter(p: Page, id: string): Outcome {
  const node = p.tree.byId.get(id)
  if (!node || !node.parentId) return null
  const made = p.fresh()
  if (id === p.root.id) return step({ add: [{ id: made, kind: node.kind, parentId: node.parentId, after: id, patch: like(node) }], focus: { id: made, at: 'start' }, pick: made })
  const parent = p.tree.byId.get(node.parentId)
  if (!parent || !parent.parentId) return null
  const first = p.fresh()
  return step({
    add: [{ id: made, kind: parent.kind, parentId: parent.parentId, after: parent.id, patch: like(parent) }, { id: first, kind: node.kind, parentId: made, after: null }],
    focus: { id: first, at: 'start' }, ...(parent.id === p.root.id ? { pick: made } : {}),
  })
}

// Ctrl+Shift+Enter. With no words before the caret there is nothing to part: the one lower node has all of it.
export function breakDown(p: Page, id: string, caret: Caret): Outcome {
  const node = p.tree.byId.get(id)
  if (!node || p.tree.kids(id).length) return null
  const kind = below(node.kind, p.used)
  if (!kind) return { why: 'A moment is the lowest level: there is nothing to break it into.' }
  const first = p.fresh()
  if (!caret.lead) return step({ add: [{ id: first, kind, parentId: id, after: null }], texts: caret.rest ? [{ to: first, pieces: [{ from: id, start: 0, end: null }] }] : [], focus: { id: first, at: 'start' } })
  const second = p.fresh()
  return step({
    add: [{ id: first, kind, parentId: id, after: null }, { id: second, kind, parentId: id, after: first }],
    texts: caret.rest ? [{ to: first, pieces: [{ from: id, start: 0, end: caret.offset }] }, { to: second, pieces: [{ from: id, start: caret.offset, end: null }] }] : [{ to: first, pieces: [{ from: id, start: 0, end: null }] }],
    focus: { id: second, at: 'start' },
  })
}

// The other way: a node whose lower level is only nodes with nothing under them gets their texts back, in order, and they go.
export function gather(p: Page, id: string): Outcome {
  const kids = p.tree.kids(id)
  if (!kids.length || kids.some(k => p.tree.kids(k.id).length)) return null
  return step({ remove: kids.map(k => k.id), texts: [{ to: id, pieces: kids.map(k => ({ from: k.id, start: 0, end: null })) }], focus: { id, at: 'start' } })
}

// A new node of a level at the end of what is in a node (the buttons under the page). In a node that is written in itself, its text goes into a first one.
export function addInto(p: Page, parentId: string, kind: OutlineNodeKind): Outcome {
  const parent = p.tree.byId.get(parentId)
  if (!parent || !holds(parent.kind, kind)) return null
  const inside = p.tree.kids(parentId), made = p.fresh()
  if (!inside.length && p.written(parentId)) {
    const first = p.fresh()
    return step({ add: [{ id: first, kind, parentId, after: null }, { id: made, kind, parentId, after: first }], texts: [{ to: first, pieces: [{ from: parentId, start: 0, end: null }] }], focus: { id: made, at: 'start' } })
  }
  return step({ add: [{ id: made, kind, parentId, after: inside[inside.length - 1]?.id ?? null }], focus: { id: made, at: 'start' } })
}

// Backspace at the very start of a text.
export function join(p: Page, id: string): Outcome {
  if (id === p.root.id || p.tree.kids(id).length) return null
  const all = leavesOf(p.tree, p.root.id), at = all.indexOf(id)
  if (at <= 0) return null
  const to = all[at - 1], words = p.written(id)
  return step({ remove: [id], texts: words ? [{ to, pieces: [{ from: to, start: 0, end: null }, { from: id, start: 0, end: null }] }] : [], focus: { id: to, at: words ? 'seam' : 'end' } })
}

// Enter in a node with nothing in it at all (the page says that it is blank).
export function dropBlank(p: Page, id: string): Outcome {
  if (id === p.root.id || p.tree.kids(id).length) return null
  const at = leavesOf(p.tree, p.root.id).indexOf(id)
  // What holds text once it is gone: where it was is the one after it (or what it was in, left with nothing under it).
  const left = leavesOf(treeOf(p.tree.nodes.filter(n => n.id !== id)), p.root.id)
  const next = left[at] ?? left[left.length - 1]
  return step({ remove: [id], focus: next ? { id: next, at: left[at] ? 'start' : 'end' } : null })
}

// Alt+Up, Alt+Down.
export function move(p: Page, id: string, by: -1 | 1): Outcome {
  const node = p.tree.byId.get(id)
  if (!node || !node.parentId || id === p.root.id) return null
  const beside = p.tree.kids(node.parentId), at = beside.findIndex(n => n.id === id), to = beside[at + by]
  if (to) return step({ place: [{ id, parentId: node.parentId, after: by < 0 ? beside[at - 2]?.id ?? null : to.id }], focus: keep(p, id) })
  const parent = p.tree.byId.get(node.parentId)
  if (!parent || parent.id === p.root.id) return null
  const around = p.tree.kids(parent.parentId), next = around[around.findIndex(n => n.id === parent.id) + by]
  if (!next || !holds(next.kind, node.kind)) return null
  const inside = p.tree.kids(next.id)
  if (!inside.length && p.written(next.id)) return { why: `The ${NAME[next.kind]} beside it has text of its own. Break that down first (Ctrl+Shift+Enter).` }
  return step({ place: [{ id, parentId: next.id, after: by < 0 ? inside[inside.length - 1]?.id ?? null : null }], focus: keep(p, id) })
}

// Alt+Right: into the node above it. It stays what it is where that fits (a scene into an act), and is otherwise one of what is in there (a scene into a
// scene is a moment of it). A node written in that takes its first one in keeps its own words in a first one before it.
export function moveIn(p: Page, id: string): Outcome {
  const node = p.tree.byId.get(id)
  if (!node || !node.parentId || id === p.root.id) return null
  const beside = p.tree.kids(node.parentId), into = beside[beside.findIndex(n => n.id === id) - 1]
  if (!into) return { why: 'There is nothing above it to go into.' }
  const inside = p.tree.kids(into.id)
  const kind = holds(into.kind, node.kind) ? node.kind : inside.length ? inside[inside.length - 1].kind : below(into.kind, p.used)
  if (!kind) return { why: 'A moment is the lowest level: nothing goes into it.' }
  if (under(p.tree, id).some(n => !holds(kind, n.kind))) return { why: `What is in it has no lower level to go to as part of ${/^a/.test(NAME[kind]) ? 'an' : 'a'} ${NAME[kind]}.` }
  const first = !inside.length && p.written(into.id) ? p.fresh() : null
  return step({
    add: first ? [{ id: first, kind, parentId: into.id, after: null }] : [],
    texts: first ? [{ to: first, pieces: [{ from: into.id, start: 0, end: null }] }] : [],
    kinds: node.kind === kind ? [] : [{ id, kind }],
    place: [{ id, parentId: into.id, after: first ?? inside[inside.length - 1]?.id ?? null }],
    focus: keep(p, id),
  })
}

// Alt+Left: out of what it is in, to after it, as one of those (a moment out of a scene is a scene).
export function moveOut(p: Page, id: string): Outcome {
  const node = p.tree.byId.get(id)
  if (!node || !node.parentId || id === p.root.id) return null
  const parent = p.tree.byId.get(node.parentId)
  if (!parent || !parent.parentId || parent.id === p.root.id) return { why: `It is at the top of its ${p.root.loose ? 'scene' : NAME[p.root.kind]} already.` }
  return step({ kinds: node.kind === parent.kind ? [] : [{ id, kind: parent.kind }], place: [{ id, parentId: parent.parentId, after: parent.id }], focus: keep(p, id) })
}

// ---------------------------------------------------------------- a step, ready to be done

// A text to make on the server (POST /drafts/arrange): a moment's, filed under `key`, of pieces of texts as they are.
export interface ArrangeTarget { key: string; momentId: string; pieces: Array<{ key: string; momentId: string; start: number; end: number }> }
export interface Planned {
  add: StepAdd[]
  remove: string[]
  patch: Array<{ id: string; patch: Partial<OutlineNode> }>
  place: StepPlace[]
  targets: ArrangeTarget[]
  // The moment a node's text is kept in once the step is done (none: it has no text yet).
  home: (id: string) => string | null
}

// What a text is filed under: its chapter; with none above it, what it is written in (bookcase/draft/pages.ts textOf; the backend's draft_homes.py).
function keyOf(byId: Map<string, TreeNode>, momentId: string): string {
  const self = byId.get(momentId)
  for (let at = self, n = 0; at && n < 20; n += 1, at = at.parentId ? byId.get(at.parentId) : undefined) if (at.kind === 'chapter') return at.id
  return self?.parentId ?? momentId
}

// A step with its texts found: which moments they are kept in before and after (a node that becomes a moment keeps its words in itself, one that stops being
// one in a hidden free draft made for it), the free drafts that are made and those left with nothing, and the pieces by characters. `body`: a moment's text now.
export function plan(todo: TreeStep, nodes: readonly TreeNode[], body: (momentId: string) => string, fresh: () => string): Planned {
  const before = treeOf(nodes)
  const gone = new Set<string>()
  for (const id of todo.remove) { gone.add(id); for (const n of under(before, id)) gone.add(n.id); const f = before.free(id); if (f) gone.add(f.id) }
  for (const id of [...gone]) { const f = before.free(id); if (f) gone.add(f.id) }
  const kindOf = new Map(todo.kinds.map(k => [k.id, k.kind])), parentOf = new Map(todo.place.map(x => [x.id, x.parentId]))
  const next = new Map<string, TreeNode>()
  for (const n of nodes) if (!gone.has(n.id)) next.set(n.id, { ...n, kind: kindOf.get(n.id) ?? n.kind, parentId: parentOf.get(n.id) ?? n.parentId })
  for (const a of todo.add) next.set(a.id, { id: a.id, kind: a.kind, parentId: a.parentId, order: 0 })

  const add = [...todo.add], remove = [...todo.remove], texts = [...todo.texts]
  const isMoment = (n: TreeNode | undefined) => !!n && n.kind === 'moment' && !n.freeDraft
  const homeBefore = (id: string): string | null => { const n = before.byId.get(id); return !n ? null : isMoment(n) ? id : before.free(id)?.id ?? null }
  // A node that is a moment now and was not, or the other way: its words change where they are kept.
  for (const { id } of todo.kinds) {
    const was = before.byId.get(id), now = next.get(id)
    if (!was || !now || isMoment(was) === isMoment(now)) continue
    if (!texts.some(t => t.to === id)) texts.push({ to: id, pieces: [{ from: id, start: 0, end: null }] })
  }
  const made = new Map<string, string>(), spent = new Set<string>()
  const homeAfter = (id: string, make: boolean): string | null => {
    const n = next.get(id)
    if (!n) return null
    if (isMoment(n)) return id
    const had = isMoment(before.byId.get(id)) ? undefined : before.free(id)?.id
    if (had && !spent.has(had)) return had
    if (made.has(id) || !make) return made.get(id) ?? null
    const free = fresh()
    made.set(id, free)
    next.set(free, { id: free, kind: 'moment', parentId: id, order: -1, freeDraft: true })
    add.push({ id: free, kind: 'moment', parentId: id, patch: { freeDraft: true, order: -1 } })
    return free
  }

  // The pieces that have words. A free draft all of whose words go elsewhere is left with nothing, and goes (so does that of a node that is now a moment).
  const found = texts.map(t => ({ to: t.to, pieces: t.pieces.flatMap(p => {
    const from = homeBefore(p.from)
    if (!from) return []
    const end = p.end ?? body(from).length
    return body(from).slice(p.start, end).trim() ? [{ key: keyOf(before.byId, from), momentId: from, start: p.start, end }] : []
  }) })).filter(t => t.pieces.length)
  const kept = new Set(found.flatMap(t => { const n = next.get(t.to), had = n && !isMoment(n) && !isMoment(before.byId.get(t.to)) ? before.free(t.to)?.id : undefined; return had ? [had] : [] }))
  for (const t of found) for (const p of t.pieces) if (before.byId.get(p.momentId)?.freeDraft && !kept.has(p.momentId)) spent.add(p.momentId)
  for (const { id } of todo.kinds) { const f = isMoment(next.get(id)) ? before.free(id)?.id : undefined; if (f) spent.add(f) }
  const targets = found.flatMap((t): ArrangeTarget[] => { const momentId = homeAfter(t.to, true); return momentId ? [{ key: keyOf(next, momentId), momentId, pieces: t.pieces }] : [] })
  for (const id of spent) if (!gone.has(id)) remove.push(id)

  return { add, remove, patch: todo.kinds.map(k => ({ id: k.id, patch: { kind: k.kind } })), place: todo.place, targets, home: id => homeAfter(id, false) }
}
