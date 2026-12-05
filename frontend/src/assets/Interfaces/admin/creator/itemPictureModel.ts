import type { CharacterLibrary, CreatorItemPicture, CreatorItemShape, CreatorPoint, ItemKind } from '../../../../api/types'

// AUI > Designer > Items (C4d): the pure part. An item's picture is shapes on its square (0 to 1 across and down), each the item's colour (the one a writer
// picks from the picture's colours) or a fixed one, as its base or its shadow; and the list of item kinds writers choose from, in order. Drawing on the square
// snaps to tenths when asked (else to ten-thousandths, as the starter set is written), and a point stays on the square.

export type SquarePt = [number, number]
const r4 = (n: number) => Math.round(n * 10000) / 10000 || 0
const onSquare = (n: number) => Math.max(0, Math.min(1, n))
// A place on the square as it is kept: in tenths with Snap, else in ten-thousandths.
export const snapped = (n: number, snap: boolean): number => onSquare(snap ? Math.round(n * 10) / 10 : r4(n))
const point = (u: number, v: number, corner: boolean, snap: boolean): CreatorPoint => (corner ? [snapped(u, snap), snapped(v, snap), 1] : [snapped(u, snap), snapped(v, snap)])

const setShape = (pic: CreatorItemPicture, si: number, shape: CreatorItemShape): CreatorItemPicture => ({ ...pic, shapes: pic.shapes.map((s, i) => (i === si ? shape : s)) })

// ---- shapes ----
// A new shape from the points put down (Shift for a corner), of the base or the shadow tone, on top of the others.
export function addItemShape(pic: CreatorItemPicture, points: Array<{ at: SquarePt; corner: boolean }>, tone: 'base' | 'shadow', snap: boolean): CreatorItemPicture {
  if (points.length < 3) return pic
  return { ...pic, shapes: [...pic.shapes, { points: points.map(p => point(p.at[0], p.at[1], p.corner, snap)), tone }] }
}
export const removeItemShape = (pic: CreatorItemPicture, si: number): CreatorItemPicture => ({ ...pic, shapes: pic.shapes.filter((_, i) => i !== si) })
// A shape moved whole (by tenths with Snap), kept on the square.
export function moveItemShape(pic: CreatorItemPicture, si: number, du: number, dv: number, snap: boolean): CreatorItemPicture {
  const shape = pic.shapes[si]
  if (!shape) return pic
  const pts = shape.points
  // As far as it can go before a point leaves the square.
  const lo = (k: 0 | 1) => -Math.min(...pts.map(p => p[k])), hi = (k: 0 | 1) => 1 - Math.max(...pts.map(p => p[k]))
  const step = (d: number) => (snap ? Math.round(d * 10) / 10 : d)
  const mu = Math.max(lo(0), Math.min(hi(0), step(du))), mv = Math.max(lo(1), Math.min(hi(1), step(dv)))
  return setShape(pic, si, { ...shape, points: pts.map(p => (p[2] ? [r4(p[0] + mu), r4(p[1] + mv), 1] : [r4(p[0] + mu), r4(p[1] + mv)])) })
}
export function moveItemPoint(pic: CreatorItemPicture, si: number, i: number, at: SquarePt, snap: boolean): CreatorItemPicture {
  const shape = pic.shapes[si]
  const was = shape?.points[i]
  if (!shape || !was) return pic
  return setShape(pic, si, { ...shape, points: shape.points.map((p, j) => (j === i ? point(at[0], at[1], was[2] === 1, snap) : p)) })
}
// A point put in halfway between a point and the next.
export function insertItemPoint(pic: CreatorItemPicture, si: number, after: number): CreatorItemPicture {
  const shape = pic.shapes[si]
  const a = shape?.points[after], b = shape?.points[(after + 1) % (shape?.points.length ?? 1)]
  if (!shape || !a || !b) return pic
  const mid: CreatorPoint = [r4((a[0] + b[0]) / 2), r4((a[1] + b[1]) / 2)]
  return setShape(pic, si, { ...shape, points: [...shape.points.slice(0, after + 1), mid, ...shape.points.slice(after + 1)] })
}
// A point taken out (a shape keeps three).
export function removeItemPoint(pic: CreatorItemPicture, si: number, i: number): CreatorItemPicture {
  const shape = pic.shapes[si]
  if (!shape || shape.points.length <= 3) return pic
  return setShape(pic, si, { ...shape, points: shape.points.filter((_, j) => j !== i) })
}
export function toggleItemCorner(pic: CreatorItemPicture, si: number, i: number): CreatorItemPicture {
  const shape = pic.shapes[si]
  const p = shape?.points[i]
  if (!shape || !p) return pic
  return setShape(pic, si, { ...shape, points: shape.points.map((q, j) => (j === i ? (p[2] ? [p[0], p[1]] : [p[0], p[1], 1]) : q)) })
}
// A copy of a shape flipped across the middle of the square (the other side of a lantern), put just above it.
export function mirrorItemShape(pic: CreatorItemPicture, si: number): CreatorItemPicture {
  const shape = pic.shapes[si]
  if (!shape) return pic
  const copy: CreatorItemShape = {
    ...shape, points: [...shape.points].reverse().map(p => (p[2] ? [r4(1 - p[0]), p[1], 1] : [r4(1 - p[0]), p[1]])),
    ...(shape.name ? { name: `${shape.name}, mirrored`.slice(0, 40) } : {}),
  }
  return { ...pic, shapes: [...pic.shapes.slice(0, si + 1), copy, ...pic.shapes.slice(si + 1)] }
}
// A shape's name, its colour (the item's, or a fixed one: none is the item's) or its tone changed.
export function editItemShape(pic: CreatorItemPicture, si: number, patch: { name?: string; color?: string | null; tone?: 'base' | 'shadow' }): CreatorItemPicture {
  const shape = pic.shapes[si]
  if (!shape) return pic
  const next: CreatorItemShape = { ...shape }
  if (patch.tone) next.tone = patch.tone
  if (patch.name !== undefined) { if (patch.name.trim()) next.name = patch.name.slice(0, 40); else delete next.name }
  if (patch.color !== undefined) { if (patch.color) next.color = patch.color; else delete next.color }
  return setShape(pic, si, next)
}
// A shape's order: up is drawn later (over the others).
export function moveShapeInOrder(pic: CreatorItemPicture, si: number, dir: -1 | 1): CreatorItemPicture {
  const to = si + dir
  if (to < 0 || to >= pic.shapes.length) return pic
  const shapes = [...pic.shapes]
  ;[shapes[si], shapes[to]] = [shapes[to], shapes[si]]
  return { ...pic, shapes }
}

export const shapeName = (shape: CreatorItemShape, i: number): string => shape.name ?? (shape.tone === 'shadow' ? `Shadow ${i + 1}` : `Shape ${i + 1}`)
// How light a colour is (0 to 1, as the eye sees it).
function lightness(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(x => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
// What a shape is coloured with, in words ("the item’s colour · shadow", "fixed, light").
export function shapeColourText(shape: CreatorItemShape): string {
  const colour = shape.color ? (lightness(shape.color) > 0.55 ? 'fixed, light' : 'fixed') : 'the item’s colour'
  return shape.tone === 'shadow' ? `${colour} · shadow` : colour
}

// ---- colours ----
export const MAX_COLOURS = 60
export function addColour(pic: CreatorItemPicture, colour: string): CreatorItemPicture {
  const c = colour.toLowerCase()
  if (!/^#[0-9a-f]{6}$/.test(c) || pic.colors.includes(c) || pic.colors.length >= MAX_COLOURS) return pic
  return { ...pic, colors: [...pic.colors, c] }
}
// A colour taken off (a picture keeps one, its own).
export const removeColour = (pic: CreatorItemPicture, colour: string): CreatorItemPicture => (pic.colors.length <= 1 ? pic : { ...pic, colors: pic.colors.filter(c => c !== colour) })
// A colour made the picture's own (first).
export const ownColour = (pic: CreatorItemPicture, colour: string): CreatorItemPicture => (pic.colors.includes(colour) ? { ...pic, colors: [colour, ...pic.colors.filter(c => c !== colour)] } : pic)

// ---- pictures ----
function uniqueId(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base}-${n}`)) n++
  return `${base}-${n}`
}
// A new picture of a kind: a plain square to start from, in grey.
export function newItemPicture(library: CharacterLibrary, kind: string): CreatorItemPicture {
  return {
    id: uniqueId('item.new', new Set(library.items.map(i => i.id))), name: 'New picture', kind, colors: ['#8a8f98'],
    shapes: [{ name: 'Body', tone: 'base', points: [[0.3, 0.3, 1], [0.7, 0.3, 1], [0.7, 0.7, 1], [0.3, 0.7, 1]] }],
  }
}
export function copyOfItemPicture(library: CharacterLibrary, pic: CreatorItemPicture): CreatorItemPicture {
  return { ...pic, id: uniqueId(`${pic.id}-copy`.slice(0, 80), new Set(library.items.map(i => i.id))), name: `${pic.name} (copy)`.slice(0, 60), shapes: pic.shapes.map(s => ({ ...s })) }
}
export const picturesOfKind = (library: CharacterLibrary, kind: string): CreatorItemPicture[] => library.items.filter(i => i.kind === kind)
// The pictures whose kind the list no longer has (they keep it).
export const strayPictures = (library: CharacterLibrary, kinds: ItemKind[]): CreatorItemPicture[] => library.items.filter(i => !kinds.some(k => k.id === i.kind))
export function searchPictures(library: CharacterLibrary, text: string): CreatorItemPicture[] {
  const q = text.trim().toLowerCase()
  return q ? library.items.filter(i => i.name.toLowerCase().includes(q)) : []
}

// ---- the list of item kinds ----
export const KIND_MAX = 60
export const kindName = (kinds: ItemKind[], id: string): string => kinds.find(k => k.id === id)?.name ?? `${id} (not in the list)`
// A kind's id from its name: lower case letters, digits and dashes (as items keep it), not one the list has.
export function kindIdFrom(name: string, kinds: ItemKind[]): string {
  const slug = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 34) || 'kind'
  return uniqueId(slug, new Set(kinds.map(k => k.id)))
}
export function addKind(kinds: ItemKind[], name = 'New kind'): { kinds: ItemKind[]; id: string } {
  if (kinds.length >= KIND_MAX) return { kinds, id: '' }
  const id = kindIdFrom(name, kinds)
  return { kinds: [...kinds, { id, name }], id }
}
// A kind renamed: its id stays, so items keep it.
export function renameKind(kinds: ItemKind[], id: string, name: string): ItemKind[] {
  const text = name.trim().slice(0, 60)
  return text ? kinds.map(k => (k.id === id ? { ...k, name: text } : k)) : kinds
}
// A kind taken off the list (a list keeps one; items and pictures keep the kind).
export const removeKind = (kinds: ItemKind[], id: string): ItemKind[] => (kinds.length <= 1 ? kinds : kinds.filter(k => k.id !== id))
// A kind put before another (null: last).
export function moveKind(kinds: ItemKind[], id: string, beforeId: string | null): ItemKind[] {
  const kind = kinds.find(k => k.id === id)
  if (!kind || id === beforeId) return kinds
  const rest = kinds.filter(k => k.id !== id)
  const at = beforeId === null ? rest.length : rest.findIndex(k => k.id === beforeId)
  return at < 0 ? kinds : [...rest.slice(0, at), kind, ...rest.slice(at)]
}
export const sameKinds = (a: ItemKind[], b: ItemKind[]) => a.length === b.length && a.every((k, i) => k.id === b[i].id && k.name === b[i].name)
