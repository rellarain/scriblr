import type { CharacterDoc, CharacterLibrary, CharacterProfile, CharacterRelationship, CharacterState, CreatorLook, OutlineNode, RelationshipKind, TimeMoment } from '../../../../api/types'
import { hasMoment } from '../../../../lib/calendar'
import { inTimeOrder, lastAt, pointIdOf, whenAt } from '../storyTime'
import { CHARACTER_MAX_STATES } from '../../../../api/types'
import { buildChildIndex } from '../outlineTree'
import { lookOf, lookOfPortrait } from './creator/look'
import { lookDiff } from './creator/words'

// Pure helpers for the profile, the relationships and the story of a character: where in the book a state or a change sits, what is true at a point, how they look at a
// point and how a look differs from the one before, and the family tree. The story points are the chapters and scenes of the outline, in book order.

export const emptyProfile = (): CharacterProfile => ({
  role: '', age: '', occupation: '', aliases: '', summary: '', personality: '', goal: '', motivation: '', fear: '', flaw: '', strength: '', background: '',
  appearance: '', height: '', build: '', skin: '', hair: '', eyes: '', face: '', voice: '', bearing: '', style: '', marks: '', fields: [],
})
export type StoryFields = Pick<CharacterDoc, 'profile' | 'possessions' | 'relationships' | 'states' | 'arc' | 'events' | 'appearances'>
export const emptyStory = (): StoryFields => ({ profile: emptyProfile(), possessions: [], relationships: [], states: [], arc: [], events: [], appearances: [] })

// The smallest id with this prefix that the list does not have (a, b, c ... of one kind of thing).
export function nextId(list: Array<{ id: string }>, prefix: string): string {
  for (let i = 1; ; i += 1) if (!list.some(x => x.id === `${prefix}${i}`)) return `${prefix}${i}`
}

// ---- where in the book ----
// ST10: `moments` are its times (a scene's own; a chapter's own and its scenes'), so a point has the time storyTime.ts orders things by.
export interface StoryPoint { id: string; kind: 'chapter' | 'scene'; title: string; label: string; index: number; moments?: TimeMoment[] }

// A scene's time, or a chapter's own times and its scenes' (ST10).
function momentsUnder(index: Map<string | null, OutlineNode[]>, n: OutlineNode): TimeMoment[] {
  if (n.kind === 'scene') return hasMoment(n.time) ? [n.time] : []
  const out: TimeMoment[] = (n.times ?? []).filter(hasMoment)
  const down = (id: string) => { for (const k of index.get(id) ?? []) { if (k.kind === 'scene' && hasMoment(k.time)) out.push(k.time); down(k.id) } }
  down(n.id)
  return out
}

// The chapters and scenes of the outline in book order, each with a label that says where it is ("Book One > Chapter 2 > Arrival").
export function storyPoints(nodes: OutlineNode[]): StoryPoint[] {
  const index = buildChildIndex(nodes)
  const out: StoryPoint[] = []
  const walk = (parentId: string | null, trail: string[]) => {
    for (const n of index.get(parentId) ?? []) {
      const title = n.title.trim() || (n.kind === 'scene' ? 'Untitled scene' : `Untitled ${n.kind}`)
      if (n.kind === 'chapter' || n.kind === 'scene') out.push({ id: n.id, kind: n.kind, title, label: [...trail, title].join(' > '), index: out.length, moments: momentsUnder(index, n) })
      walk(n.id, n.kind === 'book' || n.kind === 'series' || n.kind === 'arc' || n.kind === 'chapter' ? [...trail, title] : trail)
    }
  }
  walk(null, [])
  return out
}

// The states in order (by time where they have one, else the story's; one whose point is gone from the outline sorts last).
export function statesInOrder(states: CharacterState[], points: StoryPoint[]): CharacterState[] {
  return inTimeOrder(points, states, s => s)
}

// What is true at a point (a chapter, a scene or a moment): the last state that starts at or before it (a state carries forward until the next one).
// Null before the first.
export function stateAt(states: CharacterState[], points: StoryPoint[], pointId: string): CharacterState | null {
  return lastAt(points, states, s => s, pointId)
}

// How a relationship reads at a point: its label and note after the last change at or before it (or its own, before any change).
export function relationshipAt(rel: CharacterRelationship, points: StoryPoint[], pointId: string | null): { label: string; note: string } {
  let label = rel.label
  let note = rel.description
  if (pointId) {
    const last = lastAt(points, rel.changes, c => c, pointId)
    if (last) { label = last.label || label; note = last.note || note }
  }
  return { label, note }
}

// ---- how they look through the story ----
// The look a state holds: the creator's look captured there, else the one an older captured portrait becomes; none = not captured.
export function stateLook(s: CharacterState): CreatorLook | null {
  return s.creatorLook ?? (s.portrait ? lookOfPortrait(s.portrait) : null)
}

// How the character looks at a point: the look of the last state at or before it that holds one (a look holds until the next), else their look from the start (`from` is
// null). No point (an empty id): their look from the start.
export function lookAtPoint(doc: Pick<CharacterDoc, 'states' | 'creatorLook' | 'portrait'>, points: StoryPoint[], pointId: string): { look: CreatorLook; from: CharacterState | null } {
  const from = pointId ? lastAt(points, doc.states, s => s, pointId, s => !!stateLook(s)) : null
  return { look: (from && stateLook(from)) ?? lookOf(doc), from }
}

// A new state at a point (nothing in it yet).
export const newState = (states: CharacterState[], at: string): CharacterState => ({
  id: nextId(states, 's'), ...whenAt(at), storyTime: '', mood: '', goal: '', where: '', note: '', inventory: [], portrait: null, creatorLook: null,
})

// Change the look at a point: from the start (no point), the character's own look; at a point, the look of the state there (the one whose look is shown, else the first
// state at that point, else a new state, when there is room for one), starting from the look shown there. So a change at a point keeps it from that point on.
export function withLookAt(doc: CharacterDoc, points: StoryPoint[], pointId: string, change: (look: CreatorLook) => CreatorLook): CharacterDoc {
  if (!pointId) return { ...doc, creatorLook: change(lookOf(doc)) }
  const { look, from } = lookAtPoint(doc, points, pointId)
  const target = from && pointIdOf(from) === pointId ? from : doc.states.find(s => pointIdOf(s) === pointId)
  if (target) return { ...doc, states: doc.states.map(s => (s.id === target.id ? { ...s, creatorLook: change(stateLook(s) ?? look) } : s)) }
  if (doc.states.length >= CHARACTER_MAX_STATES) return doc
  return { ...doc, states: [...doc.states, { ...newState(doc.states, pointId), creatorLook: change(look) }] }
}

// What changed in how the character looks from one state that holds a look to the next (states with none are skipped), as `lookDiff` lines.
export interface AppearanceGap { from: CharacterState; to: CharacterState; changes: string[] }
export function appearanceGaps(states: CharacterState[], points: StoryPoint[], lib: Pick<CharacterLibrary, 'parts' | 'palettes'>): AppearanceGap[] {
  const shown = statesInOrder(states, points).map(s => ({ s, look: stateLook(s) })).filter((x): x is { s: CharacterState; look: CreatorLook } => !!x.look)
  const out: AppearanceGap[] = []
  for (let i = 1; i < shown.length; i += 1) out.push({ from: shown[i - 1].s, to: shown[i].s, changes: lookDiff(lib, shown[i - 1].look, shown[i].look) })
  return out
}

// ---- the web and the tree ----
export const KIND_NAMES: Record<RelationshipKind, string> = { family: 'Family', friend: 'Friend', ally: 'Ally', rival: 'Rival', enemy: 'Enemy', romance: 'Romance', mentor: 'Mentor', other: 'Other' }

export interface Link { from: string; to: string; kind: RelationshipKind; label: string }
// Every relationship of the cast as links (one for each pair and kind: a link both characters have is one link).
export function webLinks(cast: CharacterDoc[]): Link[] {
  const seen = new Set<string>()
  const out: Link[] = []
  for (const c of cast) {
    for (const r of c.relationships) {
      const key = [c.id, r.targetId].sort().join('|') + `|${r.kind}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push({ from: c.id, to: r.targetId, kind: r.kind, label: r.label })
    }
  }
  return out
}

export interface TreeRow { generation: number; people: Array<{ id: string; name: string; partner: string | null }> }
// The family of one character as rows by generation (grandparents above, children below): parents, children, spouses and siblings, found through the family links either character has.
export function familyTree(cast: CharacterDoc[], rootId: string, depth = 3): TreeRow[] {
  const byId = new Map(cast.map(c => [c.id, c]))
  // parents[x] = the parents of x; spouses[x] = the spouses of x; both read from either side of a link.
  const parents = new Map<string, Set<string>>()
  const spouses = new Map<string, Set<string>>()
  const link = (map: Map<string, Set<string>>, a: string, b: string) => { map.set(a, (map.get(a) ?? new Set()).add(b)) }
  for (const c of cast) {
    for (const r of c.relationships) {
      if (r.kind !== 'family' || !r.family || !byId.has(r.targetId)) continue
      if (r.family === 'parent') link(parents, c.id, r.targetId)
      else if (r.family === 'child') link(parents, r.targetId, c.id)
      else if (r.family === 'spouse') { link(spouses, c.id, r.targetId); link(spouses, r.targetId, c.id) }
    }
  }
  const children = new Map<string, Set<string>>()
  for (const [child, ps] of parents) for (const p of ps) link(children, p, child)
  const gen = new Map<string, number>([[rootId, 0]])
  const queue: string[] = [rootId]
  while (queue.length > 0) {
    const id = queue.shift()!
    const g = gen.get(id)!
    const visit = (other: string, to: number) => {
      if (!gen.has(other) && Math.abs(to) <= depth && byId.has(other)) { gen.set(other, to); queue.push(other) }
    }
    for (const p of parents.get(id) ?? []) visit(p, g - 1)
    for (const c of children.get(id) ?? []) visit(c, g + 1)
    for (const s of spouses.get(id) ?? []) visit(s, g)
    // Siblings share a parent.
    for (const p of parents.get(id) ?? []) for (const sib of children.get(p) ?? []) visit(sib, g)
  }
  const rows = new Map<number, TreeRow>()
  for (const [id, g] of gen) {
    const row = rows.get(g) ?? { generation: g, people: [] }
    const partner = [...(spouses.get(id) ?? [])].find(s => gen.get(s) === g) ?? null
    row.people.push({ id, name: byId.get(id)!.name, partner })
    rows.set(g, row)
  }
  for (const row of rows.values()) row.people.sort((a, b) => a.name.localeCompare(b.name))
  return [...rows.values()].sort((a, b) => a.generation - b.generation)
}
