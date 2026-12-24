import type { MapLevel, OutlineNode, PlotNode } from '../../../../../api/types'
import { MAP_LEVELS } from '../../maps/mapLevels'
import { linesAt, type OutlineIndex } from './assigning'
import { threadOf } from './threadRules'

// Setting's Threads (Setting and Timeline ST10; docs/requirements/setting-timeline-v1.md, Before ST10): the places along the chapters of a book, a row
// each in the order of the tree, marked in each chapter that has a scene set there, that has the place assigned (from the chapter or what it is in),
// or that has one of its plotpoints. The rows fold to a level (the places down to it shown) and each by its chevron; a row whose places are folded away
// counts, in each chapter, how many of them are there.

export interface PlaceCell { scenes: OutlineNode[]; assigned: boolean; points: PlotNode[] }
export interface PlaceRow { place: PlotNode; depth: number; kids: PlotNode[]; cells: PlaceCell[] }
export const marked = (c: PlaceCell): boolean => c.scenes.length > 0 || c.assigned || c.points.length > 0

export function placeRows(ix: OutlineIndex, places: PlotNode[], chapters: OutlineNode[], beatsOf: (place: PlotNode) => PlotNode[]): PlaceRow[] {
  // What is in each chapter (the chapter itself too), and the places assigned there.
  const inside = chapters.map(c => {
    const all: OutlineNode[] = [c]
    const walk = (id: string) => { for (const k of ix.kids(id)) { all.push(k); walk(k.id) } }
    walk(c.id)
    return all
  })
  const assigned = chapters.map(c => new Set(linesAt(ix, c.id).filter(l => !l.off).map(l => l.id)))
  const ids = new Set(places.map(p => p.id))
  const under = new Map<string | null, PlotNode[]>()
  for (const p of places) {
    const parent = p.parentId && ids.has(p.parentId) ? p.parentId : null
    under.set(parent, [...(under.get(parent) ?? []), p])
  }
  for (const list of under.values()) list.sort((a, b) => a.order - b.order)
  const rows: PlaceRow[] = []
  const visit = (parent: string | null, depth: number, guard: number) => {
    if (guard > 16) return
    for (const place of under.get(parent) ?? []) {
      const thread = threadOf(ix, beatsOf(place), chapters)
      rows.push({
        place, depth, kids: under.get(place.id) ?? [],
        cells: chapters.map((_, i) => ({ scenes: inside[i].filter(n => (n.placeIds ?? []).includes(place.id)), assigned: assigned[i].has(place.id), points: thread.cells[i] })),
      })
      visit(place.id, depth + 1, guard + 1)
    }
  }
  visit(null, 0, 0)
  return rows
}

export interface ShownPlace {
  row: PlaceRow
  // Its places are not shown (folded, or deeper than the level): `inside` counts, in each chapter, how many of them are there.
  shut: boolean
  inside: number[]
}

// The rows shown: a top place always; one inside, while what it is in is shown and not folded, and it is no deeper than the level (or what it is in was
// opened past the level by its chevron).
export function placeView(rows: PlaceRow[], deepest: MapLevel | null, folded: ReadonlySet<string>, opened: ReadonlySet<string>): ShownPlace[] {
  const out: ShownPlace[] = []
  const standsFor = new Map<string, ShownPlace>()
  const shown = new Set<string>()
  const deep = deepest ? MAP_LEVELS.indexOf(deepest) : Infinity
  for (const row of rows) {
    const parent = row.depth > 0 ? row.place.parentId : null
    const fits = MAP_LEVELS.indexOf(row.place.level ?? 'local') <= deep || (!!parent && opened.has(parent))
    if (!parent || (shown.has(parent) && !folded.has(parent) && fits)) {
      const sp: ShownPlace = { row, shut: false, inside: row.cells.map(() => 0) }
      out.push(sp)
      standsFor.set(row.place.id, sp)
      shown.add(row.place.id)
      continue
    }
    const stand = standsFor.get(parent)
    if (!stand) continue
    stand.shut = true
    row.cells.forEach((c, i) => { if (marked(c)) stand.inside[i] += 1 })
    standsFor.set(row.place.id, stand)
  }
  return out
}

// What the row says at its end: in how many of the book's chapters the place (or a place in it, folded away) is.
export function placeSay(sp: ShownPlace): string {
  const n = sp.row.cells.filter((c, i) => marked(c) || sp.inside[i] > 0).length
  return n === 0 ? 'Not in this book yet' : `In ${n} of ${sp.row.cells.length} ${sp.row.cells.length === 1 ? 'chapter' : 'chapters'}`
}
