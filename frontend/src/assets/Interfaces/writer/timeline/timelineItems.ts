import type { CharacterDoc, ItemDoc, MapDoc, OutlineNode, PlotElement, PlotNode, TimeEra, TimeMoment, TimeSystem } from '../../../../api/types'
import { compareMoments, formatMoment, hasMoment, positionOf } from '../../../../lib/calendar'
import { storyPoints, type StoryPoint } from '../characters/story'
import { PLACE_STATE_NAMES } from '../maps/mapHistory'
import { elementOf } from '../plotElements'
import { fieldIndex } from '../plotFields'
import { kindOf } from '../plotKinds'
import { placementsOf } from '../plotPlacement'
import { nodeLabel } from '../plotTree'
import { momentKey, momentOf } from '../storyTime'

// The Timeline element's items (Setting and Timeline ST10; docs/requirements/setting-timeline-v1.md, Timeline): everything in the project that has a
// time, gathered from where it is kept, each at its moment (its own time, or its chapter's or scene's). Nothing is written here: a moment exists only
// where something is at it, is titled by its id (the moment written out in its calendar), lists what is at it, and goes with the last of them.

export type TimeItemKind =
  | 'scene' | 'chapter' | 'book' | 'plotpoint' | 'answer' | 'span' | 'change' | 'stop' | 'state' | 'arc' | 'event' | 'relationship' | 'holding' | 'itemState'
// What an item belongs to, for the filters: the scenes (the outline), or a plot element.
export type TimeGroup = 'scenes' | PlotElement
// Where an item opens: an outline node (in the Outline) or a plot node (in the Plot: a plotpoint, a plotline, a place, a character's or an item's).
export type TimeOpen = { outline: string } | { plot: string }

export interface TimeItem {
  id: string
  kind: TimeItemKind
  group: TimeGroup
  // What it is, in words ("The Mill ruined: the flood").
  label: string
  moment: TimeMoment
  // A span's end (a bar from `moment` to it).
  end?: TimeMoment | null
  open: TimeOpen
  // What it is of, for the filters: places, characters, the book, the plotline.
  places: string[]
  characters: string[]
  book: string | null
  line: string | null
}

export interface TimelineSources {
  outline: OutlineNode[]
  plot: PlotNode[]
  maps: MapDoc[]
  cast: CharacterDoc[]
  items: ItemDoc[]
}

const given = (m: TimeMoment | null | undefined): m is TimeMoment => hasMoment(m)

export function timelineItems(src: TimelineSources, points: StoryPoint[] = storyPoints(src.outline)): TimeItem[] {
  const out: TimeItem[] = []
  const outlineById = new Map(src.outline.map(n => [n.id, n]))
  const plotById = new Map(src.plot.map(n => [n.id, n]))
  const bookOf = (id: string | null | undefined): string | null => {
    for (let at = id ? outlineById.get(id) : undefined, guard = 0; at && guard < 20; at = at.parentId ? outlineById.get(at.parentId) : undefined, guard += 1) if (at.kind === 'book') return at.id
    return null
  }
  // The places a node of the outline is set at: its own and those of the scenes in it.
  const kids = new Map<string | null, OutlineNode[]>()
  for (const n of src.outline) kids.set(n.parentId, [...(kids.get(n.parentId) ?? []), n])
  const placesUnder = (id: string): string[] => {
    const own = outlineById.get(id)?.placeIds ?? []
    return [...own, ...(kids.get(id) ?? []).flatMap(k => placesUnder(k.id))]
  }
  const at = (x: { at?: string | null; time?: TimeMoment | null }): TimeMoment | null => momentOf(points, x)

  // ---- the outline: scenes, and the times a chapter or a book has of its own ----
  for (const n of src.outline) {
    if (n.freeDraft) continue
    const title = n.title.trim() || (n.kind === 'scene' ? 'Untitled scene' : `Untitled ${n.kind}`)
    if (n.kind === 'scene' && given(n.time)) {
      out.push({ id: `scene:${n.id}`, kind: 'scene', group: 'scenes', label: title, moment: n.time, open: { outline: n.id }, places: n.placeIds ?? [], characters: [], book: bookOf(n.id), line: null })
    }
    if (n.kind !== 'scene') {
      ;(n.times ?? []).filter(given).forEach((m, i) => out.push({
        id: `${n.kind}:${n.id}:${i}`, kind: n.kind === 'book' ? 'book' : 'chapter', group: 'scenes', label: title, moment: m, open: { outline: n.id },
        places: placesUnder(n.id), characters: [], book: bookOf(n.id), line: null,
      }))
    }
  }

  // ---- the plot: plotpoints (a Time field's answers too), and the spans of plotlines and places ----
  const fields = fieldIndex(src.plot)
  for (const n of src.plot) {
    const line = n.parentId ? plotById.get(n.parentId) : undefined
    if (n.kind === 'plotpoint' && given(n.time)) {
      const def = n.fieldId ? fields.get(n.fieldId)?.def : undefined
      const answer = def && kindOf(def) === 'time'
      const targets = placementsOf(n).map(p => p.targetId)
      out.push({
        id: `point:${n.id}`, kind: answer ? 'answer' : 'plotpoint', group: elementOf(n, plotById),
        label: answer ? `${def?.name || 'A time'}: ${line ? nodeLabel(line) : 'the plot'}` : n.title.trim() || 'An untitled plotpoint',
        moment: n.time, open: { plot: n.id },
        places: [...(line?.kind === 'place' ? [line.id] : []), ...targets.flatMap(placesUnder)],
        characters: line?.characterId ? [line.characterId] : [],
        book: targets.map(bookOf).find(b => b !== null) ?? null, line: line?.id ?? null,
      })
    }
    if ((n.kind === 'plotline' || n.kind === 'place') && n.span && (given(n.span.start) || given(n.span.end))) {
      const start = given(n.span.start) ? n.span.start : n.span.end!
      out.push({
        id: `span:${n.id}`, kind: 'span', group: n.kind === 'place' ? 'setting' : elementOf(n, plotById), label: nodeLabel(n), moment: start,
        end: given(n.span.start) && given(n.span.end) ? n.span.end : null, open: { plot: n.id },
        places: n.kind === 'place' ? [n.id] : [], characters: n.characterId ? [n.characterId] : [], book: null, line: n.id,
      })
    }
  }

  // ---- maps: a place's changes, and where characters are ----
  const placeOfMap = new Map(src.plot.filter(n => n.kind === 'place' && n.mapId).map(n => [n.mapId!, n]))
  const lineOfCharacter = new Map(src.plot.filter(n => n.characterId).map(n => [n.characterId!, n]))
  const nameOf = new Map(src.cast.map(c => [c.id, c.name.trim() || 'A character']))
  for (const doc of src.maps) {
    const home = placeOfMap.get(doc.id)
    for (const shape of doc.shapes) {
      const own = shape.outlineOf ? placeOfMap.get(shape.outlineOf) : undefined
      for (const c of shape.history ?? []) {
        const m = at(c)
        if (!m) continue
        const what = c.id === 'span-start' || c.id === 'span-end' ? null : `${shape.name || own?.title || 'A place'} ${PLACE_STATE_NAMES[c.state].toLowerCase()}${c.note ? `: ${c.note}` : ''}`
        // (A place's span is on the Timeline as its bar already.)
        if (!what) continue
        out.push({
          id: `change:${doc.id}:${shape.id}:${c.id}`, kind: 'change', group: 'setting', label: what, moment: m, open: { plot: own?.id ?? home?.id ?? 'el-setting' },
          places: [own?.id, home?.id].filter((x): x is string => !!x), characters: [], book: c.at ? bookOf(c.at) : null, line: own?.id ?? home?.id ?? null,
        })
      }
    }
    for (const j of doc.journeys ?? []) {
      for (const s of j.stops) {
        const m = at(s)
        if (!m) continue
        const who = nameOf.get(j.characterId) ?? 'A character'
        out.push({
          id: `stop:${doc.id}:${j.id}:${s.id}`, kind: 'stop', group: 'character', label: `${who} on ${home ? nodeLabel(home) : doc.title}${s.note ? `: ${s.note}` : ''}`, moment: m,
          open: { plot: lineOfCharacter.get(j.characterId)?.id ?? home?.id ?? 'el-character' }, places: home ? [home.id] : [], characters: [j.characterId],
          book: s.at ? bookOf(s.at) : null, line: lineOfCharacter.get(j.characterId)?.id ?? null,
        })
      }
    }
  }

  // ---- characters: states, arc stages, relationship changes, life events ----
  for (const c of src.cast) {
    const name = c.name.trim() || 'A character'
    const line = lineOfCharacter.get(c.id)?.id ?? null
    const push = (id: string, kind: TimeItemKind, label: string, m: TimeMoment | null, from?: string | null) => {
      if (m) out.push({ id: `${kind}:${c.id}:${id}`, kind, group: 'character', label, moment: m, open: { plot: line ?? 'el-character' }, places: [], characters: [c.id], book: from ? bookOf(from) : null, line })
    }
    for (const s of c.states) push(s.id, 'state', `${name}: ${s.mood || s.goal || s.where || s.note || 'a new state'}`, at(s), s.at)
    for (const a of c.arc) push(a.id, 'arc', `${name}: ${a.name || 'an arc stage'}`, at({ at: a.at, time: a.time }), a.at)
    for (const e of c.events) push(e.id, 'event', `${name}: ${e.title || 'a life event'}`, given(e.time) ? e.time : null)
    for (const r of c.relationships) {
      const other = nameOf.get(r.targetId) ?? 'another'
      for (const x of r.changes) push(`${r.id}:${x.id}`, 'relationship', `${name} and ${other}: ${x.label || r.label || 'a change'}`, at(x), x.at)
    }
  }

  // ---- items: who has them, and how they are ----
  const lineOfItem = new Map(src.plot.filter(n => n.itemId).map(n => [n.itemId!, n]))
  for (const it of src.items) {
    const name = it.name.trim() || 'An item'
    const line = lineOfItem.get(it.id)?.id ?? null
    for (const h of it.holdings) {
      const m = at(h)
      if (!m) continue
      const who = h.holders.map(r => (r.startsWith('char:') ? nameOf.get(r.slice(5)) ?? 'someone' : r.startsWith('item:') ? 'inside another item' : 'a place')).join(' and ') || 'nobody known'
      out.push({
        id: `holding:${it.id}:${h.id}`, kind: 'holding', group: 'items', label: `${name}: with ${who}`, moment: m, open: { plot: line ?? 'el-items' },
        places: [], characters: h.holders.filter(r => r.startsWith('char:')).map(r => r.slice(5)), book: h.at ? bookOf(h.at) : null, line,
      })
    }
    for (const s of it.states ?? []) {
      const m = at(s)
      if (m) out.push({ id: `itemState:${it.id}:${s.id}`, kind: 'itemState', group: 'items', label: `${name}: ${s.text || 'a new state'}`, moment: m, open: { plot: line ?? 'el-items' }, places: [], characters: [], book: s.at ? bookOf(s.at) : null, line })
    }
  }
  return out
}

// ---- moments ----
export interface Moment { key: string; moment: TimeMoment; items: TimeItem[] }

// The moments things are at, in time order (those that cannot be placed last), each with what is at it. A span is at its start and at its end.
export function momentsOf(items: TimeItem[], systems: TimeSystem[]): Moment[] {
  const by = new Map<string, Moment>()
  const add = (m: TimeMoment, item: TimeItem) => {
    const key = momentKey(m)
    const hit = by.get(key)
    if (hit) hit.items.push(item)
    else by.set(key, { key, moment: m, items: [item] })
  }
  for (const it of items) {
    add(it.moment, it)
    if (it.end) add(it.end, it)
  }
  return [...by.values()].sort((a, b) => compareMoments(systems, a.moment, b.moment))
}

// The moment written out: its id.
export const momentTitle = (systems: TimeSystem[], m: TimeMoment): string => formatMoment(systems, m) || 'A moment'

// ---- the filters ----
export interface TimeFilter {
  // The groups shown (none: every one).
  groups: TimeGroup[]
  line: string | null
  place: string | null
  character: string | null
  book: string | null
  era: string | null
}
export const NO_FILTER: TimeFilter = { groups: [], line: null, place: null, character: null, book: null, era: null }

export function filterItems(items: TimeItem[], f: TimeFilter, ctx: { systems: TimeSystem[]; plot: PlotNode[]; eras: TimeEra[] }): TimeItem[] {
  // A place stands for the places inside it too.
  let places: Set<string> | null = null
  if (f.place) {
    places = new Set([f.place])
    let grew = true
    while (grew) {
      grew = false
      for (const n of ctx.plot) if (n.kind === 'place' && n.parentId && places.has(n.parentId) && !places.has(n.id)) { places.add(n.id); grew = true }
    }
  }
  const era = f.era ? ctx.eras.find(e => e.id === f.era) : undefined
  const from = era ? positionOf(ctx.systems, era.start) : NaN
  const to = era?.end ? positionOf(ctx.systems, era.end) : Infinity
  return items.filter(it => {
    if (f.groups.length > 0 && !f.groups.includes(it.group)) return false
    if (f.line && it.line !== f.line) return false
    if (places && !it.places.some(p => places!.has(p))) return false
    if (f.character && !it.characters.includes(f.character)) return false
    if (f.book && it.book !== f.book) return false
    if (era) {
      const a = positionOf(ctx.systems, it.moment), b = it.end ? positionOf(ctx.systems, it.end) : a
      if (Number.isNaN(a) || Number.isNaN(from) || b < from || a > to) return false
    }
    return true
  })
}

// Where an item is on the line (base hours), and where its span ends; NaN when it cannot be placed.
export const placeOn = (systems: TimeSystem[], it: TimeItem): { a: number; b: number } => {
  const a = positionOf(systems, it.moment)
  return { a, b: it.end ? positionOf(systems, it.end) : a }
}
