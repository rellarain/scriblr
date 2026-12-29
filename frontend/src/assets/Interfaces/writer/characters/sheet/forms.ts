import type { CharacterDoc, CharacterState, CreatorLook, LookChange } from '../../../../../api/types'
import { CHARACTER_MAX_STATES } from '../../../../../api/types'
import { inTimeOrder, lastAt, pointIdOf, pointName, whenAt } from '../../storyTime'
import { lookOf, lookOfPortrait } from '../creator/look'
import { nextId, type StoryPoint } from '../story'
import { AREAS, LOOK_AREAS, OTHER, areaOf, hasSomething, sameIn, valueOf, withValue, type Area } from './areas'

// A character's forms (R3; docs/requirements/characters-maps-items.md, section 13). The first form is the character's own look, complete. A later form (a state of
// before) begins at a point of the story, or stands outside it (a memory, an idea not used), and holds only what it changes, by area. A form's look is the first
// form's with the changes of the forms before it in the story and its own; a form outside the story is the first form's with its own. A form from before R3 may still
// hold a whole copy of the look: it is read as every area set, and made changes when the character is opened (`normalizeForms`). Pure.

export const FIRST = ''
export const FIRST_NAME = 'At the start'
type Doc = Pick<CharacterDoc, 'states' | 'creatorLook' | 'portrait'>
const EVERY: Area[] = [...LOOK_AREAS, OTHER]

// A form's whole look of before, if it still holds one.
export const wholeLook = (s: CharacterState): CreatorLook | null => s.creatorLook ?? (s.portrait ? lookOfPortrait(s.portrait) : null)
export const isOutside = (s: CharacterState): boolean => !!s.outside

// The forms the story reaches, in its order (one whose point is gone last), and the ones outside it, as they were made.
export function formsOf(doc: Pick<CharacterDoc, 'states'>, points: readonly StoryPoint[]): { story: CharacterState[]; outside: CharacterState[] } {
  return { story: inTimeOrder(points, doc.states.filter(s => !isOutside(s)), s => s), outside: doc.states.filter(isOutside) }
}
export const formOf = (doc: Pick<CharacterDoc, 'states'>, id: string): CharacterState | undefined => (id ? doc.states.find(s => s.id === id) : undefined)
// A form's name: its own, else where it begins, else its place in the list.
export function formName(doc: Pick<CharacterDoc, 'states'>, points: readonly StoryPoint[], id: string): string {
  if (!id) return FIRST_NAME
  const s = formOf(doc, id)
  if (!s) return 'A form that is gone'
  return s.name?.trim() || (isOutside(s) ? 'Outside the story' : pointName(points, pointIdOf(s)) ?? 'A form')
}

// A look with a form laid over it: its whole look of before first (the card's tile stays the character's own), then its changes.
function over(base: CreatorLook, s: CharacterState): CreatorLook {
  const whole = wholeLook(s)
  let l: CreatorLook = whole ? { ...whole, tile: base.tile } : base
  for (const [id, change] of Object.entries(s.changes ?? {})) { const area = areaOf(id); if (area) l = withValue(l, area, change) }
  return l
}
// The forms a form's look is built from, in order, itself last.
function chainOf(doc: Pick<CharacterDoc, 'states'>, points: readonly StoryPoint[], id: string): CharacterState[] {
  const s = formOf(doc, id)
  if (!s) return []
  if (isOutside(s)) return [s]
  const story = formsOf(doc, points).story
  return story.slice(0, story.indexOf(s) + 1)
}
// How the character looks in a form, and in the form before it (what its own changes are measured against).
export function lookOfForm(doc: Doc, points: readonly StoryPoint[], id: string): CreatorLook {
  return chainOf(doc, points, id).reduce(over, lookOf(doc))
}
export function lookBefore(doc: Doc, points: readonly StoryPoint[], id: string): CreatorLook {
  return chainOf(doc, points, id).slice(0, -1).reduce(over, lookOf(doc))
}
// The form the character is in at a point of the story (the last that begins at or before it; none: the first form), and how they look there. No point: the first.
export function formAt(doc: Pick<CharacterDoc, 'states'>, points: readonly StoryPoint[], pointId: string | null | undefined): CharacterState | null {
  return pointId ? lastAt(points, doc.states.filter(s => !isOutside(s)), s => s, pointId) : null
}
export function lookAt(doc: Doc, points: readonly StoryPoint[], pointId: string | null | undefined): { look: CreatorLook; from: CharacterState | null } {
  const from = formAt(doc, points, pointId)
  return { look: from ? lookOfForm(doc, points, from.id) : lookOf(doc), from }
}

// The areas a form changes (its look against the form's before it), in the areas' order. The first form: every area of the look that has something.
export function changedAreas(doc: Doc, points: readonly StoryPoint[], id: string): Area[] {
  if (!id) { const l = lookOf(doc); return LOOK_AREAS.filter(a => hasSomething(l, a)) }
  if (!formOf(doc, id)) return []
  const now = lookOfForm(doc, points, id), was = lookBefore(doc, points, id)
  return LOOK_AREAS.filter(a => !sameIn(now, was, a))
}

// What a form has to hold so that its look is `look`: every area that differs from the form's before it.
function changesFor(look: CreatorLook, was: CreatorLook): Record<string, LookChange> {
  const out: Record<string, LookChange> = {}
  for (const a of EVERY) if (!sameIn(look, was, a)) out[a.id] = valueOf(look, a)
  return out
}
// Change how the character looks in a form: the first form's is the character's own look; a later form keeps only what differs from the form before it (so a change
// back to what it was is no change, and a whole look of before becomes changes).
export function editForm(doc: CharacterDoc, points: readonly StoryPoint[], id: string, change: (look: CreatorLook) => CreatorLook): CharacterDoc {
  if (!id) return { ...doc, creatorLook: change(lookOf(doc)) }
  const s = formOf(doc, id)
  if (!s) return doc
  const changes = changesFor(change(lookOfForm(doc, points, id)), lookBefore(doc, points, id))
  return { ...doc, states: doc.states.map(x => (x.id === id ? { ...x, changes, creatorLook: null, portrait: null } : x)) }
}
// A form no longer changes an area: it is as the form before has it.
export function clearArea(doc: CharacterDoc, points: readonly StoryPoint[], id: string, areaId: string): CharacterDoc {
  const area = areaOf(areaId)
  if (!id || !area) return doc
  const was = lookBefore(doc, points, id)
  return editForm(doc, points, id, l => withValue(l, area, valueOf(was, area)))
}
// Every form that still holds a whole look made changes, in the story's order, each looking as it did. The same document when there is nothing to do.
export function normalizeForms(doc: CharacterDoc, points: readonly StoryPoint[]): CharacterDoc {
  if (!doc.states.some(s => wholeLook(s))) return doc
  const { story, outside } = formsOf(doc, points)
  let out = doc
  for (const s of [...story, ...outside]) if (wholeLook(s)) out = editForm(out, points, s.id, l => l)
  return out
}

// A new form: at a point of the story (a chapter, a scene or a moment), or outside it. It changes nothing yet. The same document when there is no room for one.
export function addForm(doc: CharacterDoc, o: { at?: string | null; name?: string; outside?: boolean }): { doc: CharacterDoc; id: string | null } {
  if (doc.states.length >= CHARACTER_MAX_STATES) return { doc, id: null }
  const id = nextId(doc.states, 's')
  const form: CharacterState = { id, ...whenAt(o.outside ? '' : o.at ?? ''), storyTime: '', mood: '', goal: '', where: '', note: '', inventory: [], portrait: null, creatorLook: null, name: o.name ?? '', outside: !!o.outside, changes: {} }
  return { doc: { ...doc, states: [...doc.states, form] }, id }
}
// A form outside the story that looks as `look` does (a reader's version taken over, a candidate kept).
export function addFormLooking(doc: CharacterDoc, points: readonly StoryPoint[], name: string, look: CreatorLook): { doc: CharacterDoc; id: string | null } {
  const made = addForm(doc, { outside: true, name })
  return made.id ? { doc: editForm(made.doc, points, made.id, () => ({ ...look, tile: lookOf(doc).tile })), id: made.id } : made
}
export const removeForm = (doc: CharacterDoc, id: string): CharacterDoc => ({ ...doc, states: doc.states.filter(s => s.id !== id) })
export const patchForm = (doc: CharacterDoc, id: string, patch: Partial<CharacterState>): CharacterDoc => ({ ...doc, states: doc.states.map(s => (s.id === id ? { ...s, ...patch } : s)) })

// The form in which an area got the value a form shows: the last form of its chain that changes the area, else the first form.
export function sourceOf(doc: Doc, points: readonly StoryPoint[], id: string, area: Area): string {
  const chain = chainOf(doc, points, id)
  let look = lookOf(doc), source = FIRST
  for (const s of chain) { const next = over(look, s); if (!sameIn(next, look, area)) source = s.id; look = next }
  return source
}
export const WORD_AREAS: Area[] = AREAS.filter(a => !a.look)
