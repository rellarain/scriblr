import type { CharacterDoc, CharacterLibrary, CreatorLook, OutlineNode, PlotNode } from '../../../../../api/types'
import { compareSpots, placed, pointSpot, spotOf } from '../../storyTime'
import { livePlacements } from '../../plotPlacement'
import { knows } from '../../../../../lib/desk/knows'
import { renderLook, standingBox, type Drawing } from '../creator/render'
import { CREATOR_LIMBS } from '../../../../../api/types'
import { DEVICE_NAMES, chainOf, limbIn } from '../creator/limbEnds'
import { bodyOf } from '../creator/look'
import type { StoryPoint } from '../story'
import { AREAS, areaOfField, type Area } from './areas'
import { holdOf } from './canon'
import { FIRST, changedAreas, formsOf, lookOfForm } from './forms'
import { wantedPoints } from './sync'

// The lineup on the story's timeline (R3; the board's "The lineup on the story's timeline", which the user asked for): a column for every chapter, wide where a
// form begins and narrow elsewhere, each form standing in the column of the chapter it begins at; forms the story reaches at no known chapter stand after the last
// column, and the ones outside the story after those. Under the floor, a row for each area that changes, across the same columns: a bar from where a form changes
// it to the next change, filled in the chapters where the story says it. Pure.

export interface Column { id: string; title: string; n: number; x: number; w: number; forms: string[] }
export interface Stood { form: string; x: number; group: 'story' | 'loose' | 'outside' }
export interface Lineup { columns: Column[]; stood: Stood[]; width: number; end: number }
export const WIDE = 132, NARROW = 22, LEFT = 104, GAP = 28
// The height a row of figures is drawn to, in centimetres: the tallest with a little room, to the next ten, and never under two metres (one scale for most casts).
export const standOf = (tallest: number): number => Math.max(200, Math.ceil((tallest + 4) / 10) * 10)

// The chapter a point of the story is in (a chapter itself, a scene's chapter, a moment's last chapter at or before it); -1 when it is nowhere known.
export function chapterAt(pointId: string, chapters: readonly StoryPoint[], points: readonly StoryPoint[], outline: readonly OutlineNode[]): number {
  if (!pointId) return -1
  const direct = chapters.findIndex(c => c.id === pointId)
  if (direct >= 0) return direct
  const byId = new Map(outline.map(n => [n.id, n]))
  for (let n = byId.get(pointId); n; n = n.parentId ? byId.get(n.parentId) : undefined) { const i = chapters.findIndex(c => c.id === n!.id); if (i >= 0) return i }
  // (A moment: the last chapter that is not after it. A point the outline no longer has is nowhere.)
  const sp = pointSpot(points, pointId)
  if (!placed(sp)) return -1
  let at = -1
  chapters.forEach((c, i) => { if (compareSpots(points, pointSpot(points, c.id), sp) <= 0) at = i })
  return at
}

export function lineupOf(doc: Pick<CharacterDoc, 'states'>, points: readonly StoryPoint[], outline: readonly OutlineNode[]): Lineup & { chapterOf: Map<string, number> } {
  const chapters = points.filter(p => p.kind === 'chapter')
  const { story, outside } = formsOf(doc, points)
  const chapterOf = new Map<string, number>([[FIRST, chapters.length > 0 ? 0 : -1]])
  for (const s of story) chapterOf.set(s.id, chapterAt(s.time ? spotKey(points, s) : s.at, chapters, points, outline))
  const inCol = (i: number) => [FIRST, ...story.map(s => s.id)].filter(id => chapterOf.get(id) === i)
  const columns: Column[] = []
  let x = LEFT
  chapters.forEach((c, i) => { const forms = inCol(i); const w = forms.length > 0 ? WIDE * forms.length : NARROW; columns.push({ id: c.id, title: c.title, n: i + 1, x, w, forms }); x += w })
  const end = x
  const stood: Stood[] = []
  for (const col of columns) col.forms.forEach((id, k) => stood.push({ form: id, x: col.x + WIDE * k + WIDE / 2, group: 'story' }))
  const loose = [FIRST, ...story.map(s => s.id)].filter(id => (chapterOf.get(id) ?? -1) < 0)
  if (loose.length > 0) x += GAP / 2
  for (const id of loose) { stood.push({ form: id, x: x + WIDE / 2, group: 'loose' }); x += WIDE }
  if (outside.length > 0) x += GAP
  for (const s of outside) { stood.push({ form: s.id, x: x + WIDE / 2, group: 'outside' }); x += WIDE }
  return { columns, stood, width: x + 12, end, chapterOf }
}
// A form's point as the key the story's order is read by (a moment is its own key).
const spotKey = (points: readonly StoryPoint[], s: { at?: string | null; time?: unknown }): string => {
  const sp = spotOf(points, s as never)
  let best = ''
  for (const p of points) if (compareSpots(points, pointSpot(points, p.id), sp) <= 0) best = p.id
  return best
}

// ---- the rows of changes ----
export interface Bar { form: string; from: number; to: number; text: string; said: Array<[number, number]>; hidden: boolean }
export interface Row { area: Area; bars: Bar[] }
// One row for each area that changes after the first form (or, with no later form, none): the first form's and each later form's bar, in the story's order.
// `nodes`: the character's plotpoints (to know where the story says each; none: nothing is filled).
export function rowsOf(lib: Pick<CharacterLibrary, 'parts' | 'palettes'> & Partial<Pick<CharacterLibrary, 'poses' | 'emotions' | 'expressions'>>, doc: Pick<CharacterDoc, 'states' | 'creatorLook' | 'portrait'>, points: readonly StoryPoint[], outline: readonly OutlineNode[], line: Lineup & { chapterOf: Map<string, number> }, nodes: readonly PlotNode[] = []): Row[] {
  const chapters = line.columns.length
  if (chapters === 0) return []
  const story = formsOf(doc, points).story.filter(s => (line.chapterOf.get(s.id) ?? -1) >= 0)
  const wanted = wantedPoints(lib, doc, points)
  const outlineById = new Map(outline.map(n => [n.id, n]))
  const chapterIds = line.columns.map(c => c.id)
  const colOf = (target: string): number => { for (let n = outlineById.get(target); n; n = n.parentId ? outlineById.get(n.parentId) : undefined) { const i = chapterIds.indexOf(n.id); if (i >= 0) return i } return -1 }
  const rows: Row[] = []
  for (const area of AREAS.filter(a => a.look)) {
    const later = story.filter(s => changedAreas(doc, points, s.id).some(a => a.id === area.id))
    if (later.length === 0) continue
    const starts = [{ form: FIRST, col: 0 }, ...later.map(s => ({ form: s.id, col: line.chapterOf.get(s.id)! }))].sort((a, b) => a.col - b.col)
    const bars: Bar[] = starts.map((st, k) => {
      const to = k + 1 < starts.length ? Math.max(st.col, starts[k + 1].col - 1) : chapters - 1
      const text = wanted.find(w => w.form === st.form && w.area === area.id)?.title ?? ''
      const point = nodes.find(n => n.trait?.made && n.trait.form === st.form && areaOfField(n.fieldId)?.id === area.id)
      const placed = point ? livePlacements(point, outlineById) : []
      const cols = [...new Set(placed.map(p => colOf(p.targetId)).filter(c => c >= 0))].sort((a, b) => a - b)
      const said: Array<[number, number]> = []
      if (point && cols.length > 0) {
        if (holdOf(point, area) === 'on') { if (cols[0] <= to) said.push([Math.max(st.col, cols[0]), to]) } else for (const c of cols) if (c >= st.col && c <= to) { const last = said[said.length - 1]; if (last && last[1] === c - 1) last[1] = c; else said.push([c, c]) }
      }
      return { form: st.form, from: st.col, to, text, said, hidden: placed.length > 0 && !placed.some(p => knows(p).reader) }
    })
    if (bars.some(b => b.text)) rows.push({ area, bars })
  }
  return rows
}

// ---- callouts: the small marks a line and a word point out ----
export interface Callout { text: string; x: number; y: number; side: 1 | -1 }
// Where a figure's small marks are, in the picture's own fractions (0 to 1 across and down the picture `stand` centimetres tall): a scar or a mole on the face, and
// a limb that ends or is made. `lib` names the parts.
export function calloutsOf(lib: CharacterLibrary, look: CreatorLook, stand: number, drawing: Drawing = renderLook(lib, look)): Callout[] {
  const box = standingBox(drawing, stand)
  const at = (p: [number, number]) => ({ x: (p[0] - box.x) / box.w, y: (p[1] - box.y) / box.h })
  const F = drawing.figure, sk = drawing.skeleton, head = F.head.chin - F.head.top
  const out: Callout[] = []
  let k = 0
  for (const id of look.parts.marks ?? []) {
    const part = lib.parts.find(p => p.id === id)
    if (!part || part.passing || /freckle|line|feet|under|blush/i.test(`${part.name} ${part.id}`)) continue
    const spot = k % 2 === 0 ? [100 + F.head.half * 0.45, F.head.top + head * 0.36] : [100 - F.head.half * 0.4, F.head.top + head * 0.66]
    out.push({ text: part.name.toLowerCase(), ...at(spot as [number, number]), side: k % 2 === 0 ? 1 : -1 })
    k += 1
  }
  const b = bodyOf(look)
  for (const id of CREATOR_LIMBS) {
    const limb = limbIn(b, id)
    if (!limb) continue
    const side = id.endsWith('R') ? sk.R : sk.L, chain = chainOf(id)
    const device = limb.device && limb.device !== 'none' ? (DEVICE_NAMES[chain][limb.device] ?? limb.device).toLowerCase() : null
    out.push({ text: device ?? (chain === 'arm' ? 'arm ends' : 'leg ends'), ...at(chain === 'arm' ? side.wrist : side.ankle), side: id.endsWith('R') ? 1 : -1 })
  }
  return out
}
export { lookOfForm }
