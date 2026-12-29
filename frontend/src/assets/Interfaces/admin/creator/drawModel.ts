import type { CreatorArea, CreatorJoint, CreatorPart, CreatorPin, CreatorPoint, CreatorShape } from '../../../../api/types'
import type { Pt } from '../../writer/characters/creator/geometry'
import type { Layout } from '../../writer/characters/creator/render'

// Drawing on the base body (C4b), pure: a part's shapes changed by the stage's tools. A point is kept in the frame of its shape's area (or of the area or landmark
// it is pinned to), so the stage turns each place on the figure into that frame with the layout's inverse frames. Values are rounded to ten-thousandths (a hundredth of a unit along the longest limb).
// A shape that hugs (FG4) keeps its points as the body's lines put them, so the layout is asked with the shape: a point is where it is drawn, and stays there when moved.

const r4 = (n: number) => Math.round(n * 10000) / 10000
const pt = (u: number, v: number, corner: boolean): CreatorPoint => (corner ? [r4(u), r4(v), 1] : [r4(u), r4(v)])

// The side a shape is edited on: its own when it is drawn on one side only, else the right (the left of a mirrored part follows it).
export const sideOf = (shape: CreatorShape): 1 | -1 => (shape.side === 'L' ? -1 : 1)
export const areaOf = (part: CreatorPart, shape: CreatorShape): CreatorArea => shape.area ?? part.area

const withShapes = (part: CreatorPart, shapes: CreatorShape[]): CreatorPart => ({ ...part, shapes })
export function setShape(part: CreatorPart, index: number, shape: CreatorShape): CreatorPart {
  return withShapes(part, part.shapes.map((s, i) => (i === index ? shape : s)))
}

// A new shape from places on the figure, drawn in an area (its points in that area's frame), as the part's colour or its shadow.
export function shapeFrom(places: Array<{ at: Pt; corner: boolean }>, area: CreatorArea, part: CreatorPart, layout: Layout, tone: 'base' | 'shadow', k: 1 | -1 = 1): CreatorShape {
  const un = layout.unframe(area, k)
  const shape: CreatorShape = { points: places.map(p => { const [u, v] = un(p.at[0], p.at[1]); return pt(u, v, p.corner) }), tone }
  if (area !== part.area) shape.area = area
  if (k === -1 && part.paired) shape.side = 'L'
  return shape
}
export function addShape(part: CreatorPart, shape: CreatorShape): CreatorPart {
  return withShapes(part, [...part.shapes, shape])
}
export function removeShape(part: CreatorPart, index: number): CreatorPart {
  return withShapes(part, part.shapes.filter((_, i) => i !== index))
}
// A shape a step later (drawn over the next) or earlier in the part.
export function moveShape(part: CreatorPart, index: number, by: -1 | 1): CreatorPart {
  const to = index + by
  if (to < 0 || to >= part.shapes.length) return part
  const shapes = [...part.shapes]
  ;[shapes[index], shapes[to]] = [shapes[to], shapes[index]]
  return withShapes(part, shapes)
}

// A point moved to a place on the figure: in its shape's frame, or, where it is pinned, in the frame of the area or the landmark it is pinned to.
function placed(shape: CreatorShape, i: number, at: Pt, area: CreatorArea, layout: Layout, k: 1 | -1): CreatorShape {
  const pin = shape.pins?.[String(i)]
  const corner = shape.points[i]?.[2] === 1
  // A point that follows the face is where it is drawn (the editor shows the face without an expression), so it moves as any point does.
  if (pin && 'landmark' in pin) {
    const lm = layout.landmark(pin.landmark, k)
    const [u, v] = layout.unframe('head', k)(at[0], at[1])
    if (lm) return { ...shape, pins: { ...shape.pins, [String(i)]: { landmark: pin.landmark, du: r4(u - lm[0]), dv: r4(v - lm[1]) } } }
  } else if (pin && 'area' in pin) {
    const [u, v] = layout.unframe(pin.area, k, shape)(at[0], at[1])
    return { ...shape, pins: { ...shape.pins, [String(i)]: { area: pin.area, u: r4(u), v: r4(v) } } }
  }
  const [u, v] = layout.unframe(area, k, shape)(at[0], at[1])
  return { ...shape, points: shape.points.map((p, j) => (j === i ? pt(u, v, corner) : p)) }
}
export function movePoint(part: CreatorPart, si: number, i: number, at: Pt, layout: Layout): CreatorPart {
  const shape = part.shapes[si]
  if (!shape || !shape.points[i]) return part
  return setShape(part, si, placed(shape, i, at, areaOf(part, shape), layout, sideOf(shape)))
}

// Every point of a shape moved by the same step on the figure (each in its own frame, pinned ones too).
export function moveWhole(part: CreatorPart, si: number, dx: number, dy: number, layout: Layout): CreatorPart {
  const shape = part.shapes[si]
  if (!shape) return part
  const k = sideOf(shape), area = areaOf(part, shape)
  let next = shape
  shape.points.forEach((p, i) => {
    const at = layout.place(p, shape.pins?.[String(i)], area, k, shape)
    next = placed(next, i, [at[0] + dx, at[1] + dy], area, layout, k)
  })
  return setShape(part, si, next)
}

// Pins are kept by a point's index: putting a point in or taking one out moves the pins after it.
function shiftPins(pins: Record<string, CreatorPin> | undefined, from: number, by: 1 | -1, drop?: number): Record<string, CreatorPin> | undefined {
  if (!pins) return pins
  const out: Record<string, CreatorPin> = {}
  for (const [key, pin] of Object.entries(pins)) {
    const i = Number(key)
    if (i === drop) continue
    out[String(i >= from ? i + by : i)] = pin
  }
  return Object.keys(out).length ? out : undefined
}
const withPins = (shape: CreatorShape, pins: Record<string, CreatorPin> | undefined): CreatorShape => {
  const { pins: _old, ...rest } = shape
  return pins ? { ...rest, pins } : rest
}

// A point put in halfway along the edge after point `i` (in the shape's frame), smooth.
export function insertPoint(part: CreatorPart, si: number, i: number): CreatorPart {
  const shape = part.shapes[si]
  if (!shape || shape.points.length === 0) return part
  const a = shape.points[i], b = shape.points[(i + 1) % shape.points.length]
  const mid = pt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, false)
  const points = [...shape.points.slice(0, i + 1), mid, ...shape.points.slice(i + 1)]
  return setShape(part, si, withPins({ ...shape, points }, shiftPins(shape.pins, i + 1, 1)))
}
// A point taken out (a shape keeps at least three).
export function removePoint(part: CreatorPart, si: number, i: number): CreatorPart {
  const shape = part.shapes[si]
  if (!shape || shape.points.length <= 3) return part
  return setShape(part, si, withPins({ ...shape, points: shape.points.filter((_, j) => j !== i) }, shiftPins(shape.pins, i + 1, -1, i)))
}
// A point made a corner (the outline turns sharply there), or smooth again.
export function toggleCorner(part: CreatorPart, si: number, i: number): CreatorPart {
  const shape = part.shapes[si]
  const p = shape?.points[i]
  if (!shape || !p) return part
  return setShape(part, si, { ...shape, points: shape.points.map((q, j) => (j === i ? pt(q[0], q[1], q[2] !== 1) : q)) })
}

// A shape drawn in another area: its points kept where they are on the figure, in the new area's frame (pinned points stay pinned).
export function moveToArea(part: CreatorPart, si: number, area: CreatorArea, layout: Layout): CreatorPart {
  const shape = part.shapes[si]
  if (!shape) return part
  const k = sideOf(shape), from = areaOf(part, shape), un = layout.unframe(area, k, shape)
  const points = shape.points.map(p => { const at = layout.place(p, undefined, from, k, shape); const [u, v] = un(at[0], at[1]); return pt(u, v, p[2] === 1) })
  const { area: _a, ...rest } = shape
  return setShape(part, si, area === part.area ? { ...rest, points } : { ...rest, points, area })
}

// The part made to follow another area: its shapes drawn in its own area keep their place on the figure, in the new area's frame.
export function followArea(part: CreatorPart, area: CreatorArea, layout: Layout): CreatorPart {
  if (area === part.area) return part
  const shapes = part.shapes.map(shape => {
    if (shape.area && shape.area !== area) return shape
    const k = sideOf(shape), from = areaOf(part, shape), un = layout.unframe(area, k, shape)
    const points = shape.points.map(p => { const at = layout.place(p, undefined, from, k, shape); const [u, v] = un(at[0], at[1]); return pt(u, v, p[2] === 1) })
    const { area: _a, ...rest } = shape
    return { ...rest, points }
  })
  return { ...part, area, shapes }
}

// ---- pinning (C4c) ----
// What a point can be pinned to: another area (it follows that area, at its place there) or a face landmark (it moves with the expression).
export type PinTarget = { area: CreatorArea } | { landmark: string }
export const LANDMARK_NAMES: Record<string, string> = {
  eye: 'Eye', lidUp: 'Upper lid', lidLo: 'Lower lid', browIn: 'Inner brow', browOut: 'Outer brow', noseTip: 'Nose tip', mouthCorner: 'Mouth corner',
  lipUp: 'Upper lip', lipLo: 'Lower lip', lidShut: 'Upper lid, closing', lidLoShut: 'Lower lid, closing', gaze: 'Where the eye looks', teeth: 'Teeth, covered',
}
export const landmarkName = (id: string) => LANDMARK_NAMES[id] ?? id

// The points chosen pinned to a target, each at the place it has now (a point already pinned elsewhere moves its pin).
// With a weight, a point pinned to a landmark follows it by that much where it is drawn (a follow pin, C5b; following another landmark adds to the blend).
export function pinPoints(part: CreatorPart, si: number, indices: number[], target: PinTarget, layout: Layout, weight?: number): CreatorPart {
  const shape = part.shapes[si]
  if (!shape || indices.length === 0) return part
  const k = sideOf(shape), area = areaOf(part, shape)
  if ('landmark' in target && weight !== undefined) {
    // A point pinned elsewhere is first let go where it is, then follows.
    const free = unpinned(shape, indices.filter(i => { const p = shape.pins?.[String(i)]; return p && !('follow' in p) }), area, layout, k)
    const pins: Record<string, CreatorPin> = { ...(free.pins ?? {}) }
    const w = r4(Math.max(0, Math.min(1, weight)))
    for (const i of indices) {
      if (!free.points[i]) continue
      const was = pins[String(i)]
      const follow = { ...(was && 'follow' in was ? was.follow : {}), [target.landmark]: w }
      if (w === 0) delete follow[target.landmark]
      if (Object.keys(follow).length) pins[String(i)] = { follow }
      else delete pins[String(i)]
    }
    return setShape(part, si, withPins(free, Object.keys(pins).length ? pins : undefined))
  }
  // Pinned to its own area, a point is simply not pinned: its place is kept in the shape.
  if ('area' in target && target.area === area) return unpinPoints(part, si, indices, layout)
  const pins: Record<string, CreatorPin> = { ...(shape.pins ?? {}) }
  for (const i of indices) {
    const p = shape.points[i]
    if (!p) continue
    const at = layout.place(p, shape.pins?.[String(i)], area, k, shape)
    if ('area' in target) {
      const [u, v] = layout.unframe(target.area, k, shape)(at[0], at[1])
      pins[String(i)] = { area: target.area, u: r4(u), v: r4(v) }
    } else {
      const lm = layout.landmark(target.landmark, k)
      if (!lm) continue
      const [u, v] = layout.unframe('head', k)(at[0], at[1])
      pins[String(i)] = { landmark: target.landmark, du: r4(u - lm[0]), dv: r4(v - lm[1]) }
    }
  }
  return setShape(part, si, withPins(shape, pins))
}

// Points let go of their pins: each stays where it is, in its shape's own frame.
function unpinned(shape: CreatorShape, indices: number[], area: CreatorArea, layout: Layout, k: 1 | -1): CreatorShape {
  if (!indices.some(i => shape.pins?.[String(i)])) return shape
  const un = layout.unframe(area, k, shape)
  const points = shape.points.map((p, i) => {
    const pin = shape.pins?.[String(i)]
    if (!indices.includes(i) || !pin || 'follow' in pin) return p
    const at = layout.place(p, pin, area, k, shape)
    const [u, v] = un(at[0], at[1])
    return pt(u, v, p[2] === 1)
  })
  const pins = Object.fromEntries(Object.entries(shape.pins ?? {}).filter(([key]) => !indices.includes(Number(key))))
  return withPins({ ...shape, points }, Object.keys(pins).length ? pins : undefined)
}
export function unpinPoints(part: CreatorPart, si: number, indices: number[], layout: Layout): CreatorPart {
  const shape = part.shapes[si]
  if (!shape) return part
  return setShape(part, si, unpinned(shape, indices, areaOf(part, shape), layout, sideOf(shape)))
}

// The pins of the whole part by where they are pinned to ("Thigh", "Eye"; a point that follows several landmarks is in each of their groups), with the points of each.
export interface PinGroup { key: string; name: string; points: Array<{ shape: number; index: number }> }
export function pinGroups(part: CreatorPart, areaName: (a: CreatorArea) => string): PinGroup[] {
  const groups = new Map<string, PinGroup>()
  const add = (id: string, name: string, si: number, key: string) => {
    const g = groups.get(id) ?? { key: id, name, points: [] }
    g.points.push({ shape: si, index: Number(key) })
    groups.set(id, g)
  }
  part.shapes.forEach((s, si) => {
    for (const [key, pin] of Object.entries(s.pins ?? {})) {
      if ('follow' in pin) for (const lm of Object.keys(pin.follow)) add(`follow:${lm}`, `${landmarkName(lm)} (follows the face)`, si, key)
      else if ('landmark' in pin) add(`landmark:${pin.landmark}`, `${landmarkName(pin.landmark)} (the face)`, si, key)
      else add(`area:${pin.area}`, areaName(pin.area), si, key)
    }
  })
  return [...groups.values()]
}
// Every point of a group let go of its pin (of following that landmark, for a point that follows several).
export function unpinGroup(part: CreatorPart, group: PinGroup, layout: Layout): CreatorPart {
  if (group.key.startsWith('follow:')) {
    const lm = group.key.slice(7)
    let next = part
    for (const { shape: si, index } of group.points) {
      const shape = next.shapes[si]
      const pin = shape?.pins?.[String(index)]
      if (!shape || !pin || !('follow' in pin)) continue
      const { [lm]: _gone, ...rest } = pin.follow
      const pins = { ...(shape.pins ?? {}) }
      if (Object.keys(rest).length) pins[String(index)] = { follow: rest }
      else delete pins[String(index)]
      next = setShape(next, si, withPins(shape, Object.keys(pins).length ? pins : undefined))
    }
    return next
  }
  let next = part
  const byShape = new Map<number, number[]>()
  for (const p of group.points) byShape.set(p.shape, [...(byShape.get(p.shape) ?? []), p.index])
  for (const [si, indices] of byShape) next = unpinPoints(next, si, indices, layout)
  return next
}

// ---- cloth (FG5) ----
// What a shape says of how it is drawn as cloth, tidied: one that does not run along the body says nothing of hanging, of a made shadow or of a fold; a hang
// or a flare of nothing and a hang from the bust (where cloth hangs from unless it says the hips) are left out.
function tidyCloth(shape: CreatorShape): CreatorShape {
  const { hug, hang, hangFrom, flare, shaded, drape, ...rest } = shape
  if (!hug) return rest
  const out: CreatorShape = { ...rest, hug: true }
  const amount = (n: number | null | undefined) => (typeof n === 'number' && n > 0 ? Math.min(1, Math.round(n * 100) / 100) : 0)
  if (amount(hang)) out.hang = amount(hang)
  if (hangFrom === 'hips') out.hangFrom = 'hips'
  if (amount(flare)) out.flare = amount(flare)
  if (shaded && rest.tone === 'base') out.shaded = true
  if (drape && rest.tone === 'shadow') out.drape = true
  return out
}
// A shape made to run along the body or not, or to hang another way: each of its points stays where it is drawn (a point of a shape that hugs is kept as the
// body's lines put it, so it is worked out again).
export function recloth(part: CreatorPart, si: number, change: Pick<CreatorShape, 'hug' | 'hang' | 'hangFrom' | 'flare'>, layout: Layout): CreatorPart {
  const shape = part.shapes[si]
  if (!shape) return part
  const k = sideOf(shape), area = areaOf(part, shape)
  let next = tidyCloth({ ...shape, ...change })
  shape.points.forEach((p, i) => {
    const pin = shape.pins?.[String(i)]
    if (pin && !('area' in pin)) return
    // (Where it is drawn as it was, without a fold's start held to where the cloth comes off the body: that is not the point's own place.)
    const at = layout.place(p, pin, area, k, { ...shape, drape: false })
    next = placed(next, i, at, area, layout, k)
  })
  return setShape(part, si, next)
}
// A switch of a shape that changes no point: its band of shadow made, or a fold of hanging cloth.
export function clothFlag(part: CreatorPart, si: number, key: 'shaded' | 'drape', on: boolean): CreatorPart {
  const shape = part.shapes[si]
  return shape ? setShape(part, si, tidyCloth({ ...shape, [key]: on })) : part
}
// A shape drawn only while a joint of its side is turned so far from hanging (degrees; either end left out), or always (`null`).
export function setWhen(part: CreatorPart, si: number, when: { joint: CreatorJoint; from?: number | null; to?: number | null } | null): CreatorPart {
  const shape = part.shapes[si]
  if (!shape) return part
  const { when: _was, ...rest } = shape
  const deg = (n: number | null | undefined) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(180, Math.round(n))) : undefined)
  if (!when) return setShape(part, si, rest)
  const from = deg(when.from), to = deg(when.to)
  // (With neither end it would be always drawn: it starts as "while lifted".)
  return setShape(part, si, { ...rest, when: { joint: when.joint, ...(from !== undefined ? { from } : {}), ...(to !== undefined ? { to } : from === undefined ? { from: 45 } : {}) } })
}
// A change to a part's shapes made by hand ends what it was made from (a garment's choices): it is the admin's own drawing from then on.
export function byHand(part: CreatorPart, was: CreatorPart): CreatorPart {
  if (!part.garment || part.shapes === was.shapes) return part
  const { garment: _made, ...rest } = part
  return rest
}
