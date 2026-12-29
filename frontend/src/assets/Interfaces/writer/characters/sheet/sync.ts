import type { CharacterDoc, CharacterLibrary, PlotNode } from '../../../../../api/types'
import { BODY_MAX, TITLE_MAX, newPoint, randomId, type MakeId } from '../../plotFields'
import { lookOf } from '../creator/look'
import { areaWords } from '../creator/words'
import type { StoryPoint } from '../story'
import { LOOK_AREAS, areaOfField, fieldId, hasSomething } from './areas'
import { FIRST, changedAreas, formsOf, lookOfForm } from './forms'

// The plotpoints a character's look makes (R3): one in each area's field for the first form (every area that has something), and one for each later form in each
// area it changes, named and described from the look. `syncSheet` keeps a character's plotline in step with them: a plotpoint that follows the look (`trait.made`)
// is made, renamed or taken away as the look says; one that is no longer wanted but is placed in the story or locked by hand stays, as a plotpoint of the writer's
// own (it no longer follows the look). What the writer wrote is never touched. Pure.

export interface Wanted { form: string; area: string; title: string; body: string }
type Lib = Pick<CharacterLibrary, 'parts' | 'palettes'> & Partial<Pick<CharacterLibrary, 'poses' | 'emotions' | 'expressions'>>

export function wantedPoints(lib: Lib, doc: Pick<CharacterDoc, 'states' | 'creatorLook' | 'portrait'>, points: readonly StoryPoint[]): Wanted[] {
  const out: Wanted[] = []
  const say = (form: string, area: string, words: { title: string; body: string }) => { if (words.title) out.push({ form, area, title: words.title.slice(0, TITLE_MAX), body: words.body.slice(0, BODY_MAX) }) }
  const first = lookOf(doc)
  for (const a of LOOK_AREAS) if (hasSomething(first, a)) say(FIRST, a.id, areaWords(lib, first, a.id))
  const { story, outside } = formsOf(doc, points)
  for (const s of [...story, ...outside]) {
    const look = lookOfForm(doc, points, s.id)
    for (const a of changedAreas(doc, points, s.id)) say(s.id, a.id, areaWords(lib, look, a.id))
  }
  return out
}

const keyOf = (form: string, area: string) => `${form}\n${area}`
const inUse = (n: PlotNode): boolean => (n.placements ?? []).length > 0 || !!n.trait?.lock
// A character's plotpoints of the look, by form and area.
export const madePoints = (nodes: readonly PlotNode[], lineId: string): PlotNode[] => nodes.filter(n => n.kind === 'plotpoint' && n.parentId === lineId && !!n.trait?.made && !n.refId)

// `nodes` with the plotline `lineId` holding the wanted plotpoints. The same array when nothing is to change.
export function syncSheet(nodes: PlotNode[], lineId: string, wanted: readonly Wanted[], makeId: MakeId = randomId): PlotNode[] {
  if (!nodes.some(n => n.id === lineId)) return nodes
  const want = new Map(wanted.map(w => [keyOf(w.form, w.area), w]))
  const seen = new Set<string>()
  const patch = new Map<string, PlotNode | null>()
  for (const n of madePoints(nodes, lineId)) {
    const area = areaOfField(n.fieldId)
    const key = area ? keyOf(n.trait!.form, area.id) : ''
    const w = key && !seen.has(key) ? want.get(key) : undefined
    if (w) {
      seen.add(key)
      if (n.title !== w.title || n.body !== w.body) patch.set(n.id, { ...n, title: w.title, body: w.body })
    } else {
      // (No longer what the look says. In the story or locked, it stays as the writer's own; otherwise it goes.)
      patch.set(n.id, inUse(n) ? { ...n, trait: { ...n.trait!, made: false } } : null)
    }
  }
  const missing = wanted.filter(w => !seen.has(keyOf(w.form, w.area)))
  if (patch.size === 0 && missing.length === 0) return nodes
  let out = nodes.flatMap(n => { if (!patch.has(n.id)) return [n]; const next = patch.get(n.id); return next ? [next] : [] })
  for (const w of missing) out = [...out, newPoint(out, lineId, fieldId(w.area), makeId('plot'), { title: w.title, body: w.body, trait: { form: w.form, made: true } })]
  return out
}

// Every character's plotline in step with its look. `docs` are the characters whose looks are known (one not listed is left as it is).
export function syncSheets(nodes: PlotNode[], docs: readonly CharacterDoc[], lib: Lib, points: readonly StoryPoint[], makeId: MakeId = randomId): PlotNode[] {
  let out = nodes
  for (const doc of docs) {
    const line = out.find(n => n.kind === 'plotline' && n.characterId === doc.id)
    if (line) out = syncSheet(out, line.id, wantedPoints(lib, doc, points), makeId)
  }
  return out
}
