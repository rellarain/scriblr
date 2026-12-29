import type { CharacterDoc, CreatorLook, OutlineNode, PlotNode, PlotPlacement } from '../../../../../api/types'
import { knows } from '../../../../../lib/desk/knows'
import { livePlacements } from '../../plotPlacement'
import { lookOf } from '../creator/look'
import type { StoryPoint } from '../story'
import { LOOK_AREAS, areaOfField, statedParts, valueOf, withValue, type Area, type Hold } from './areas'
import { FIRST, formOf, lookOfForm } from './forms'

// Canon (R3; docs/requirements/characters-maps-items.md, section 13): what of a character the story has said. A plotpoint of the sheet is canon when it is placed in
// the outline; the reader knows it when a placement says the reader is told (nothing said: told); a lock set by hand keeps it from rolls and counts for nothing with
// readers. Where it is placed it holds from there until it changes ('on'), or only there ('here': clothes, accessories, the stance and emotion, a hairstyle, facial
// hair), unless the plotpoint says otherwise. Pure.

// The band on a plotpoint's right side: in the story and told to the reader, placed but not told yet, locked by hand, or free.
export type Band = 'story' | 'hidden' | 'hand' | ''
export function bandOf(point: PlotNode, outlineById: Map<string, OutlineNode>): Band {
  const placed = livePlacements(point, outlineById)
  if (placed.some(p => knows(p).reader)) return 'story'
  if (placed.length > 0) return 'hidden'
  return point.trait?.lock ? 'hand' : ''
}
export const BAND_WORDS: Record<Band, string> = {
  story: 'In the story: placed in the outline, and the reader is told', hidden: 'Placed in the outline, but the reader is not told yet',
  hand: 'Locked by hand: a roll leaves it alone; readers\u2019 versions do not count it', '': 'Free: not placed in the story, so a roll may change it',
}
// How long a plotpoint holds where it is placed: its own word, else its area's.
export const holdOf = (point: PlotNode, area: Area | undefined): Hold => point.trait?.holds ?? area?.hold ?? 'on'
export const HOLD_WORDS: Record<Hold, string> = { on: 'Holds until it changes', here: 'Holds only where it is placed' }

// Where things are in the outline: every node's place in reading order, and the last place inside it (a chapter read is read to its end).
export interface Reading { at: Map<string, number>; end: Map<string, number>; up: Map<string, string | null> }
export function readingOf(outline: readonly OutlineNode[]): Reading {
  const kids = new Map<string | null, OutlineNode[]>()
  for (const n of outline) { const list = kids.get(n.parentId ?? null); if (list) list.push(n); else kids.set(n.parentId ?? null, [n]) }
  for (const list of kids.values()) list.sort((a, b) => a.order - b.order)
  const at = new Map<string, number>(), end = new Map<string, number>(), up = new Map<string, string | null>()
  let next = 0
  const walk = (parent: string | null): number => {
    let last = -1
    for (const n of kids.get(parent) ?? []) { at.set(n.id, next); up.set(n.id, parent); last = next; next += 1; const inner = walk(n.id); if (inner > last) last = inner; end.set(n.id, last) }
    return last
  }
  walk(null)
  return { at, end, up }
}
// Whether a place of the outline is inside another (or is it).
const within = (r: Reading, id: string, outer: string): boolean => { for (let x: string | null | undefined = id; x; x = r.up.get(x)) if (x === outer) return true; return false }

// What the story has said of each area of a look by a point (a chapter or a scene: read to its end), part by part: for each part, the plotpoint whose word still holds
// there. `told`: only what the reader has been told (a lock by hand never counts here). No point: everything placed anywhere.
export interface Said { area: Area; parts: string[]; point: PlotNode }
export function saidAt(points: readonly PlotNode[], outlineById: Map<string, OutlineNode>, r: Reading, pointId: string | null, told = true): Map<string, Said[]> {
  const reach = pointId ? r.end.get(pointId) ?? -1 : Infinity
  const out = new Map<string, Said[]>()
  // area -> part -> the best so far (the one placed latest)
  const best = new Map<string, Map<string, { point: PlotNode; when: number }>>()
  for (const point of points) {
    const area = areaOfField(point.fieldId)
    if (!area?.look || !point.trait?.made) continue
    const hold = holdOf(point, area)
    let when = -1
    for (const p of livePlacements(point, outlineById) as PlotPlacement[]) {
      if (told && !knows(p).reader) continue
      const at = r.at.get(p.targetId)
      if (at === undefined || at > reach) continue
      if (hold === 'here' && pointId && !(within(r, pointId, p.targetId) || within(r, p.targetId, pointId))) continue
      when = Math.max(when, at)
    }
    if (when < 0) continue
    const parts = best.get(area.id) ?? new Map<string, { point: PlotNode; when: number }>()
    for (const part of statedParts(area, point.trait.stated)) { const had = parts.get(part); if (!had || when >= had.when) parts.set(part, { point, when }) }
    best.set(area.id, parts)
  }
  for (const [id, parts] of best) {
    const area = LOOK_AREAS.find(a => a.id === id)!
    const by = new Map<string, Said>()
    for (const [part, b] of parts) { const s = by.get(b.point.id); if (s) s.parts.push(part); else by.set(b.point.id, { area, parts: [part], point: b.point }) }
    out.set(id, [...by.values()])
  }
  return out
}

// A look with what the story has said put into it: each part said takes the value its plotpoint's form has.
export function withSaid(look: CreatorLook, said: Map<string, Said[]>, doc: Pick<CharacterDoc, 'states' | 'creatorLook' | 'portrait'>, points: readonly StoryPoint[]): CreatorLook {
  let out = look
  const looks = new Map<string, CreatorLook>()
  const of = (form: string): CreatorLook => { let l = looks.get(form); if (!l) { l = form === FIRST || !formOf(doc, form) ? lookOf(doc) : lookOfForm(doc, points, form); looks.set(form, l) } return l }
  for (const list of said.values()) for (const s of list) out = withValue(out, s.area, valueOf(of(s.point.trait?.form ?? FIRST), s.area, s.parts), s.parts)
  return out
}
// How much of the look is pinned down: the areas with something said, of the areas the look has.
export function pinned(said: Map<string, Said[]>, areas: readonly Area[] = LOOK_AREAS): { said: number; of: number } {
  return { said: areas.filter(a => said.has(a.id)).length, of: areas.length }
}

// What a roll leaves alone in a form (the writer's own rolls): the parts whose plotpoint is placed anywhere in the story, and the whole of an area locked by hand.
export function keptParts(points: readonly PlotNode[], outlineById: Map<string, OutlineNode>, form: string, sourceOf: (area: Area) => string): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const point of points) {
    const area = areaOfField(point.fieldId)
    if (!area?.look || !point.trait?.made) continue
    // (Only the plotpoint that gives this form its value counts: the form's own, or the one it has it from.)
    if (point.trait.form !== sourceOf(area) && point.trait.form !== form) continue
    const placed = livePlacements(point, outlineById).length > 0
    if (!placed && !point.trait.lock) continue
    const parts = point.trait.lock ? area.parts.map(p => p.id) : statedParts(area, point.trait.stated)
    out.set(area.id, [...new Set([...(out.get(area.id) ?? []), ...parts])])
  }
  return out
}
