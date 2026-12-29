import type { CharacterLibrary, CreatorArea, CreatorCategory, CreatorLayer, CreatorLook, CreatorPart, CreatorSlot, LibraryPick } from '../../../../api/types'
import { AVERAGE_BODY } from '../../writer/characters/creator/figure'
import { BODY_PRESETS, choose, defaultLook, presetBody } from '../../writer/characters/creator/look'

// The admin's editor of the character creator's library (AUI > Designer, C4): the pure part. The library as published, with the draft (the admin's changes not
// published yet) over it; the tree of the library; the names of the layers, the colour slots and the areas; and the looks the stage, the fit check and the
// writers' tile draw.

export const EMPTY_LAYER: CreatorLayer = {
  parts: [], items: [], poses: [], expressions: [], hands: [], emotions: [], removedParts: [], removedItems: [], removedPoses: [], removedExpressions: [], removedHands: [], removedEmotions: [],
  kinds: null,
}

// What a layer changes: each list of the library and the layer's ids taken out of it.
// (A library or a layer from before R2 has no emotions: every reading of a kind's list takes none for an empty one.)
export type LayerKind = 'parts' | 'items' | 'poses' | 'expressions' | 'hands' | 'emotions'
export const KINDS: LayerKind[] = ['parts', 'items', 'poses', 'expressions', 'hands', 'emotions']
const REMOVED = { parts: 'removedParts', items: 'removedItems', poses: 'removedPoses', expressions: 'removedExpressions', hands: 'removedHands', emotions: 'removedEmotions' } as const
const ids = (list: unknown): Array<{ id: string }> => (list ?? []) as Array<{ id: string }>
const gone = (draft: CreatorLayer, kind: LayerKind): string[] => draft[REMOVED[kind]] ?? []
type Entry<K extends LayerKind> = CharacterLibrary[K][number]

// ---- the library with a layer of changes over it (as the server does, character_library_store.apply_layer) ----
function merged<T extends { id: string }>(base: T[], changed: T[], removed: string[]): T[] {
  const gone = new Set(removed)
  const fresh = new Map(changed.map(x => [x.id, x]))
  const out = base.filter(x => !gone.has(x.id)).map(x => { const c = fresh.get(x.id); if (c) fresh.delete(x.id); return c ?? x })
  return [...out, ...changed.filter(x => fresh.has(x.id) && !gone.has(x.id))]
}
export function applyLayer(base: CharacterLibrary, layer: CreatorLayer): CharacterLibrary {
  const out = { ...base }
  for (const k of KINDS) (out as Record<LayerKind, unknown>)[k] = merged<{ id: string }>(ids(base[k]), ids(layer[k]), layer[REMOVED[k]] ?? [])
  return out
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

// An entry (a part, a pose…) as it is now, in the draft: put in its place (a new one after the rest). One made the same as it is published again is no change.
export function withEntry<K extends LayerKind>(kind: K, draft: CreatorLayer, published: CharacterLibrary, entry: Entry<K>): CreatorLayer {
  const list = ids(draft[kind])
  const was = ids(published[kind]).find(p => p.id === entry.id)
  const rest = list.filter(p => p.id !== entry.id)
  const listed = list.some(p => p.id === entry.id)
  const next = was && same(was, entry) ? rest : listed ? list.map(p => (p.id === entry.id ? entry : p)) : [...list, entry]
  return { ...draft, [kind]: next, [REMOVED[kind]]: gone(draft, kind).filter(id => id !== entry.id) }
}
// An entry taken out: a published one stays for writers until the change is published.
export function withoutEntry(kind: LayerKind, draft: CreatorLayer, published: CharacterLibrary, id: string): CreatorLayer {
  const out = gone(draft, kind)
  const removed = ids(published[kind]).some(p => p.id === id) && !out.includes(id) ? [...out, id] : out
  return { ...draft, [kind]: ids(draft[kind]).filter(p => p.id !== id), [REMOVED[kind]]: removed }
}
// Where an entry stands: published as it is, changed since (or taken out), or new (never published).
export type PartStatus = 'published' | 'changed' | 'new' | 'removed'
export function statusIn(kind: LayerKind, draft: CreatorLayer, published: CharacterLibrary, id: string): PartStatus {
  if (gone(draft, kind).includes(id)) return 'removed'
  if (!ids(draft[kind]).some(p => p.id === id)) return 'published'
  return ids(published[kind]).some(p => p.id === id) ? 'changed' : 'new'
}
// The ids a kind's changes touch (to publish them all, or put them all back).
export const changedIds = (kind: LayerKind, draft: CreatorLayer): string[] => [...ids(draft[kind]).map(x => x.id), ...gone(draft, kind)]
export const removedIn = (kind: LayerKind, draft: CreatorLayer): string[] => gone(draft, kind)
// A pick of one kind only.
export const pickOf = (kind: LayerKind, ids: string[]): LibraryPick => ({ [kind]: ids })

export const withPart = (draft: CreatorLayer, published: CharacterLibrary, part: CreatorPart) => withEntry('parts', draft, published, part)
export const withoutPart = (draft: CreatorLayer, published: CharacterLibrary, id: string) => withoutEntry('parts', draft, published, id)
export const statusOf = (draft: CreatorLayer, published: CharacterLibrary, id: string) => statusIn('parts', draft, published, id)
export const STATUS_NAMES: Record<PartStatus, string> = { published: 'Published', changed: 'Changed', new: 'Draft', removed: 'Taken out' }
export function statusText(status: PartStatus): string {
  return status === 'published' ? 'published' : status === 'changed' ? 'changed · not published' : status === 'new' ? 'draft · not published' : 'taken out · not published'
}
// How many changes wait to be published.
export const changeCount = (draft: CreatorLayer, kinds: LayerKind[] = KINDS) => kinds.reduce((n, k) => n + changedIds(k, draft).length, 0)

// ---- the tree of the library ----
export interface TreeGroup { id: string; name: string; categories: Array<{ id: CreatorCategory; name: string }> }
export const GROUPS: TreeGroup[] = [
  { id: 'body', name: 'Base body', categories: [{ id: 'body', name: 'Body' }] },
  { id: 'face', name: 'Face', categories: [
    { id: 'head', name: 'Shapes' }, { id: 'eyes', name: 'Eyes' }, { id: 'brows', name: 'Brows' }, { id: 'nose', name: 'Noses' }, { id: 'mouth', name: 'Mouths' },
    { id: 'ears', name: 'Ears' }, { id: 'marks', name: 'Marks' },
  ] },
  { id: 'hair', name: 'Hair', categories: [{ id: 'hair', name: 'Styles' }, { id: 'facialHair', name: 'Facial hair' }] },
  { id: 'clothes', name: 'Clothes', categories: [
    { id: 'top', name: 'Tops' }, { id: 'bottom', name: 'Bottoms' }, { id: 'dress', name: 'Dresses' }, { id: 'outer', name: 'Outer' }, { id: 'shoes', name: 'Shoes' },
  ] },
  { id: 'accessories', name: 'Accessories', categories: [{ id: 'accessory', name: 'Belts, bags, scarves, glasses' }] },
]
// A category's name with its group's, as the Category field shows it ("Clothes › Outer").
export function categoryName(category: CreatorCategory): string {
  for (const g of GROUPS) {
    const c = g.categories.find(x => x.id === category)
    if (c) return g.id === 'body' ? g.name : g.id === 'accessories' ? 'Accessories' : `${g.name} › ${c.name}`
  }
  return category
}

// The tab of the writers' creator a category's tiles are on.
export function writerTab(category: CreatorCategory): string {
  const group = GROUPS.find(g => g.categories.some(c => c.id === category))?.id
  return group === 'face' ? 'Face' : group === 'hair' ? 'Hair and colours' : group === 'body' ? 'Body' : 'Clothes and accessories'
}

// The parts of the tree that a search finds (by name or id), by category.
export function partsByCategory(library: CharacterLibrary, search = ''): Map<CreatorCategory, CreatorPart[]> {
  const q = search.trim().toLowerCase()
  const out = new Map<CreatorCategory, CreatorPart[]>()
  for (const p of library.parts) {
    if (q && !p.name.toLowerCase().includes(q) && !p.id.toLowerCase().includes(q)) continue
    out.set(p.category, [...(out.get(p.category) ?? []), p])
  }
  return out
}

// ---- the names the panel shows ----
export const SLOT_NAMES: Record<CreatorSlot, string> = {
  skin: 'Skin', hair: 'Hair', eyes: 'Eyes', lips: 'Lips', cloth1: 'Clothes · first', cloth2: 'Clothes · second', cloth3: 'Clothes · third',
  accent: 'Accent', metal: 'Metal', white: 'White, fixed', dark: 'Dark, fixed',
}
// What a writer picks the colour of a slot from.
export function slotNote(slot: CreatorSlot): string {
  if (slot.startsWith('cloth')) return 'Writers pick the colour from the clothes swatches; the shadow tone follows it.'
  if (slot === 'white' || slot === 'dark') return 'Always this colour (eye whites, pupils); the shadow tone is a step darker.'
  if (slot === 'lips') return 'Writers pick the lips’ colour, or leave them natural, from the skin; the shadow tone follows it.'
  return `Writers pick the ${SLOT_NAMES[slot].toLowerCase()} colour; the shadow tone follows it.`
}
export const AREA_NAMES: Record<CreatorArea, string> = {
  head: 'Head', neck: 'Neck', torso: 'Torso', upperArm: 'Upper arm', foreArm: 'Forearm', hand: 'Hand', thigh: 'Thigh', shin: 'Shin', foot: 'Foot',
}
// The areas a part follows, in words: its own and those of its shapes, both sides when it is paired ("Torso, both arms").
const LIMB_WORDS: Partial<Record<CreatorArea, string>> = { upperArm: 'arm', foreArm: 'arm', hand: 'hand', thigh: 'leg', shin: 'leg', foot: 'foot' }
export function followsText(part: CreatorPart): string {
  const areas = [part.area, ...part.shapes.map(s => s.area).filter((a): a is CreatorArea => !!a)]
  const words: string[] = []
  for (const a of areas) {
    const limb = LIMB_WORDS[a]
    const w = limb ? (part.paired ? `both ${limb}s` : `the ${limb}`) : AREA_NAMES[a]
    if (!words.includes(w)) words.push(w)
  }
  const text = words.join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

// The layers a part may be drawn on (its z), low to high, as the starter set has them.
export const LAYERS: Array<{ z: number; name: string }> = [
  { z: 1, name: 'Hair, behind the body' }, { z: 2, name: 'Legs' }, { z: 3, name: 'Feet' }, { z: 4, name: 'Shoes' }, { z: 9, name: 'Neck' }, { z: 10, name: 'Torso' },
  { z: 10.3, name: 'Bottoms' }, { z: 10.5, name: 'Dress' }, { z: 10.6, name: 'Tops' }, { z: 10.8, name: 'Over the top (belts)' }, { z: 11, name: 'Outer (over tops)' },
  { z: 11.4, name: 'Over the outer layer (bags)' }, { z: 12, name: 'Arms' }, { z: 14, name: 'Hands' }, { z: 19, name: 'Ears' }, { z: 20, name: 'Head' },
  { z: 21, name: 'Marks' }, { z: 22, name: 'Brows' }, { z: 23, name: 'Eyes' }, { z: 24, name: 'Nose' }, { z: 25, name: 'Facial hair' }, { z: 26, name: 'Mouth' },
  { z: 28, name: 'On the face (glasses)' }, { z: 30, name: 'Hair, in front' },
]
export const layerName = (z: number) => LAYERS.find(l => l.z === z)?.name ?? `Layer ${z}`

// ---- new parts ----
// Where a new part of a category starts: its area, colour slot, layer and whether it is drawn on both sides.
const NEW_PART: Record<CreatorCategory, Pick<CreatorPart, 'area' | 'slot' | 'z' | 'paired'>> = {
  body: { area: 'torso', slot: 'skin', z: 10, paired: false }, head: { area: 'head', slot: 'skin', z: 20, paired: false },
  ears: { area: 'head', slot: 'skin', z: 19, paired: true }, eyes: { area: 'head', slot: 'eyes', z: 23, paired: true },
  brows: { area: 'head', slot: 'hair', z: 22, paired: true }, nose: { area: 'head', slot: 'skin', z: 24, paired: false },
  mouth: { area: 'head', slot: 'lips', z: 26, paired: false }, marks: { area: 'head', slot: 'skin', z: 21, paired: false },
  facialHair: { area: 'head', slot: 'hair', z: 25, paired: false }, hair: { area: 'head', slot: 'hair', z: 30, paired: false },
  top: { area: 'torso', slot: 'cloth1', z: 10.6, paired: true }, bottom: { area: 'torso', slot: 'cloth2', z: 10.3, paired: true },
  dress: { area: 'torso', slot: 'cloth1', z: 10.5, paired: true }, outer: { area: 'torso', slot: 'cloth3', z: 11, paired: true },
  shoes: { area: 'foot', slot: 'cloth3', z: 4, paired: true }, accessory: { area: 'torso', slot: 'accent', z: 10.8, paired: false },
}
// An id no part of the library has, from a stem ("outer.new", "outer.blazer.copy").
function freeId(library: CharacterLibrary, stem: string): string {
  const ids = new Set(library.parts.map(p => p.id))
  if (!ids.has(stem)) return stem
  let n = 2
  while (ids.has(`${stem}${n}`)) n += 1
  return `${stem}${n}`
}
export function newPart(library: CharacterLibrary, category: CreatorCategory): CreatorPart {
  return { id: freeId(library, `${category}.new`), name: 'New part', category, ...NEW_PART[category], shapes: [] }
}
export function copyOf(library: CharacterLibrary, part: CreatorPart): CreatorPart {
  return { ...structuredClone(part), id: freeId(library, `${part.id}.copy`), name: `${part.name} copy`.slice(0, 60) }
}

// ---- the looks the editor draws ----
export interface PreviewBody { id: string; name: string; body: CreatorLook['body'] }
export const PREVIEW_BODIES: PreviewBody[] = [
  { id: 'average', name: 'Average', body: { ...AVERAGE_BODY } },
  ...BODY_PRESETS.map(p => ({ id: p.id, name: p.name, body: { ...AVERAGE_BODY, ...presetBody(p, AVERAGE_BODY) } })),
  { id: 'child', name: 'Child', body: { ...AVERAGE_BODY, age: 'child' } },
  { id: 'elderly', name: 'Elderly', body: { ...AVERAGE_BODY, age: 'elderly' } },
]
// The fit check: the part on a slight, a heavy and a child's body.
export const FITS: PreviewBody[] = ['slight', 'heavy', 'child'].map(id => PREVIEW_BODIES.find(b => b.id === id) as PreviewBody)

// The face categories a bare base body leaves out (the first head shape stays: the base body has a head).
const FACE: CreatorCategory[] = ['ears', 'eyes', 'brows', 'nose', 'mouth']
// The stage's look: the base body (every body part and the first head shape) with the part, or, with the other parts shown, the starter character wearing it.
export function stageLook(library: CharacterLibrary, part: CreatorPart | null, body: CreatorLook['body'], others: boolean): CreatorLook {
  const start = defaultLook()
  if (others) {
    const look = { ...start, body }
    if (!part || part.category === 'body') return look
    return part.category === 'accessory' || part.category === 'marks' ? choose({ ...look, parts: { ...look.parts, [part.category]: [] } }, part.category, part.id) : choose(look, part.category, part.id)
  }
  const parts: CreatorLook['parts'] = { body: library.parts.filter(p => p.category === 'body').map(p => p.id), hair: [], ...Object.fromEntries(FACE.map(c => [c, []])) }
  if (part && part.category !== 'body') parts[part.category] = [...(part.category === 'head' ? [] : parts[part.category] ?? []), part.id]
  return { ...start, body, parts }
}
// The parts the stage draws in grey, as the base body: the body's and the head shape, unless it is the part being drawn.
export function baseIds(library: CharacterLibrary, look: CreatorLook, part: CreatorPart | null): Set<string> {
  const ids = new Set(library.parts.filter(p => p.category === 'body').map(p => p.id))
  const head = look.parts.head?.[0] ?? library.parts.find(p => p.category === 'head')?.id
  if (head) ids.add(head)
  if (part) ids.delete(part.id)
  return ids
}
// The fit check's look: the part on the starter character, with that body.
export function fitLook(part: CreatorPart, body: CreatorLook['body']): CreatorLook {
  const look = { ...defaultLook(), body }
  if (part.category === 'body') return look
  return part.category === 'accessory' || part.category === 'marks' ? choose({ ...look, parts: { ...look.parts, [part.category]: [] } }, part.category, part.id) : choose(look, part.category, part.id)
}
