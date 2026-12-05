import type { CharacterLibrary, CreatorArea, CreatorCategory, CreatorLook, CreatorPart, CreatorPin, CreatorPoint, CreatorSlot } from '../../../../../api/types'
import { figureOf, skeletonOf, torsoWidth, widthAt, type Figure, type Side, type Skeleton, type Width } from './figure'
import { lerp, naturalLips, outline, shade, type OutlinePoint, type Pt } from './geometry'

// The renderer: a look and the library in, flat shapes out (a path and a fill each, in the order they are drawn), the box the figure fills and its portrait crop. Pure, so
// the figure, the portrait, a tile and the character sheet all come from the same shapes.
//
// Each point of a part is in the frame of its area: the head's (across from the middle, down from the crown to the chin), the neck's, the torso's (its half width at each
// height) or a limb segment's (along it from joint to joint, across by its half width there). So a part follows the body when the sliders stretch it and when a pose moves it.
// A paired part is drawn on both sides (the left mirrored). A shape may be in another area than its part's (a garment's sleeves and legs). A pinned point follows another
// area, or a face landmark that the expression moves.

export interface DrawnShape { d: string; fill: string; z: number; part: string; tone: 'base' | 'shadow' }
export interface Box { x: number; y: number; w: number; h: number }
export interface Drawing { shapes: DrawnShape[]; box: Box; portrait: Box; figure: Figure; skeleton: Skeleton }

// Colours for a slot the palettes leave empty.
const FALLBACK: Record<CreatorSlot, string> = {
  skin: '#c68e6a', hair: '#3b2a22', eyes: '#5a4632', lips: '#b5675e', cloth1: '#5b6d8c', cloth2: '#c9b38c', cloth3: '#7a4a5a', accent: '#c9a227', metal: '#a8a8b0', white: '#f4f1ea', dark: '#2a2326',
}

// The colour of a slot: the look's, else the palette's first, else a plain one. Lips the look leaves out follow the skin.
export function colourOf(lib: Pick<CharacterLibrary, 'palettes'>, look: Pick<CreatorLook, 'colours'>, slot: CreatorSlot): string {
  const own = look.colours?.[slot]
  if (own) return own
  if (slot === 'lips') return naturalLips(colourOf(lib, look, 'skin'))
  return lib.palettes.find(p => p.slot === slot)?.swatches[0]?.color ?? FALLBACK[slot]
}

// The categories a look has the first of when it names none (a face is whole); an empty list is a choice of none (no brows).
const FACE: CreatorCategory[] = ['head', 'ears', 'eyes', 'brows', 'nose', 'mouth']

// The parts a look draws: those chosen in each category; with none chosen, every part of the bare body and the first of each part of the face. A part of the face
// the library does not have (a look from a newer library, an odd old portrait) draws the first of its category, so a face is never without its eyes.
export function partsOf(lib: Pick<CharacterLibrary, 'parts'>, look: Pick<CreatorLook, 'parts'>): CreatorPart[] {
  const byId = new Map(lib.parts.map(p => [p.id, p]))
  const out: CreatorPart[] = []
  const categories = new Set<CreatorCategory>([...lib.parts.map(p => p.category), ...(Object.keys(look.parts ?? {}) as CreatorCategory[])])
  for (const cat of categories) {
    const chosen = look.parts?.[cat]
    if (chosen) {
      const found = chosen.map(id => byId.get(id)).filter((p): p is CreatorPart => !!p && p.category === cat)
      if (found.length === 0 && chosen.length > 0 && FACE.includes(cat)) { const first = lib.parts.find(p => p.category === cat); if (first) out.push(first) }
      else out.push(...found)
    }
    else if (cat === 'body') out.push(...lib.parts.filter(p => p.category === 'body'))
    else if (FACE.includes(cat)) { const first = lib.parts.find(p => p.category === cat); if (first) out.push(first) }
  }
  return out
}

export type Mapper = (u: number, v: number) => Pt

function segment(a: Pt, b: Pt, widths: Width[], k: 1 | -1): Mapper {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1
  const nx = (k * dy) / len, ny = (-k * dx) / len
  return (u, v) => { const w = widthAt(widths, v) * u; return [a[0] + dx * v + nx * w, a[1] + dy * v + ny * w] }
}

// The frames of the areas on one side (k: 1 the right, the side with x over 100; -1 the left, mirrored).
function framesOf(F: Figure, s: Side, k: 1 | -1): Record<CreatorArea, Mapper> {
  const L = F.limbs
  return {
    head: (u, v) => [100 + k * u * F.head.half, lerp(F.head.top, F.head.chin, v)],
    neck: (u, v) => [100 + k * u * F.neck.half, lerp(F.neck.top, F.neck.base, v)],
    torso: (u, v) => { const y = lerp(F.neck.base, F.crotch, v); return [100 + k * u * torsoWidth(F, y), y] },
    upperArm: segment(s.shoulder, s.elbow, L.upperArm.widths, k),
    foreArm: segment(s.elbow, s.wrist, L.foreArm.widths, k),
    hand: segment(s.wrist, s.fingertips, L.hand.widths, k),
    thigh: segment(s.hip, s.knee, L.thigh.widths, k),
    shin: segment(s.knee, s.ankle, L.shin.widths, k),
    foot: segment(s.ankle, s.toe, L.foot.widths, k),
  }
}

// The inverse of each frame on one side: a place on the figure as across (u) and along (v) the area.
type Unmapper = (x: number, y: number) => Pt
function unsegment(a: Pt, b: Pt, widths: Width[], k: 1 | -1): Unmapper {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1
  const nx = (k * dy) / len, ny = (-k * dx) / len
  return (x, y) => {
    const v = ((x - a[0]) * dx + (y - a[1]) * dy) / (len * len)
    const w = (x - a[0]) * nx + (y - a[1]) * ny
    return [w / (widthAt(widths, v) || 1), v]
  }
}
function unframesOf(F: Figure, s: Side, k: 1 | -1): Record<CreatorArea, Unmapper> {
  const L = F.limbs
  const across = (x: number, half: number) => (x - 100) / (k * (half || 1))
  const along = (y: number, a: number, b: number) => (y - a) / ((b - a) || 1)
  return {
    head: (x, y) => [across(x, F.head.half), along(y, F.head.top, F.head.chin)],
    neck: (x, y) => [across(x, F.neck.half), along(y, F.neck.top, F.neck.base)],
    torso: (x, y) => [across(x, torsoWidth(F, y)), along(y, F.neck.base, F.crotch)],
    upperArm: unsegment(s.shoulder, s.elbow, L.upperArm.widths, k),
    foreArm: unsegment(s.elbow, s.wrist, L.foreArm.widths, k),
    hand: unsegment(s.wrist, s.fingertips, L.hand.widths, k),
    thigh: unsegment(s.hip, s.knee, L.thigh.widths, k),
    shin: unsegment(s.knee, s.ankle, L.shin.widths, k),
    foot: unsegment(s.ankle, s.toe, L.foot.widths, k),
  }
}

// Where a landmark is on one side, with the expression's move (keyed by the landmark, or by it and the side: "mouthCorner.L").
function landmarkAt(F: Figure, moves: Record<string, [number, number]>, id: string, k: 1 | -1): Pt | null {
  const base = F.landmarks[id]
  if (!base) return null
  const m = moveOf(moves, id, k)
  return [base[0] + m[0], base[1] + m[1]]
}
// A landmark's move on one side (across away from the middle, and down, in the head's frame).
function moveOf(moves: Record<string, [number, number]>, id: string, k: 1 | -1): [number, number] {
  return moves[`${id}.${k === 1 ? 'R' : 'L'}`] ?? moves[id] ?? [0, 0]
}

// Where the parts of a look go: the figure the sliders make, its skeleton in the pose, each area's frame on each side and where a point of a shape is (pinned or not).
// The renderer draws with it, and the admin's editor shows the points of a part with it.
export interface Layout {
  figure: Figure
  skeleton: Skeleton
  frame: (area: CreatorArea, k: 1 | -1) => Mapper
  // The other way: a place on the figure in an area's frame on one side (the admin's editor draws with it).
  unframe: (area: CreatorArea, k: 1 | -1) => (x: number, y: number) => Pt
  place: (p: CreatorPoint, pin: CreatorPin | undefined, area: CreatorArea, k: 1 | -1) => Pt
  // A landmark on one side, in the head's frame, with the expression's move.
  landmark: (id: string, k: 1 | -1) => Pt | null
}
export function layoutOf(lib: CharacterLibrary, look: Pick<CreatorLook, 'body' | 'pose' | 'expression'>): Layout {
  const F = figureOf(lib.body, look.body)
  const sk = skeletonOf(F, lib.poses.find(p => p.id === look.pose))
  const moves = lib.expressions.find(e => e.id === look.expression)?.moves ?? {}
  const sides = { 1: framesOf(F, sk.R, 1), [-1]: framesOf(F, sk.L, -1) } as Record<1 | -1, Record<CreatorArea, Mapper>>
  return {
    figure: F, skeleton: sk,
    frame: (area, k) => sides[k][area],
    unframe: (area, k) => unframesOf(F, k === 1 ? sk.R : sk.L, k)[area],
    landmark: (id, k) => landmarkAt(F, moves, id, k),
    place: (p, pin, area, k) => {
      const fr = sides[k]
      if (pin && 'follow' in pin) {
        // Where it is drawn, moved by the blend of its landmarks' moves in the head's frame. A point of a part drawn once (a mouth) takes the moves of the side
        // of the face it is on.
        const at = fr[area](p[0], p[1])
        const s: 1 | -1 = p[0] < 0 && area === 'head' && k === 1 ? -1 : 1
        let du = 0, dv = 0
        for (const [id, w] of Object.entries(pin.follow)) {
          const m = moveOf(moves, id, s === -1 ? -1 : k)
          du += w * m[0] * s
          dv += w * m[1]
        }
        return [at[0] + k * du * F.head.half, at[1] + dv * (F.head.chin - F.head.top)]
      }
      if (pin && 'landmark' in pin) {
        const lm = landmarkAt(F, moves, pin.landmark, k)
        return lm ? fr.head(lm[0] + pin.du, lm[1] + pin.dv) : fr[area](p[0], p[1])
      }
      if (pin) return fr[pin.area](pin.u, pin.v)
      return fr[area](p[0], p[1])
    },
  }
}

export function renderLook(lib: CharacterLibrary, look: CreatorLook): Drawing {
  const layout = layoutOf(lib, look)
  const F = layout.figure, sk = layout.skeleton
  const drawn: Array<DrawnShape & { order: number }> = []
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  let order = 0

  for (const part of partsOf(lib, look)) {
    for (const k of (part.paired ? [1, -1] : [1]) as Array<1 | -1>) {
      const place = (p: CreatorPoint, pin: CreatorPin | undefined, area: CreatorArea): OutlinePoint => {
        const at = layout.place(p, pin, area, k)
        x0 = Math.min(x0, at[0]); x1 = Math.max(x1, at[0]); y0 = Math.min(y0, at[1]); y1 = Math.max(y1, at[1])
        return p[2] ? [at[0], at[1], 1] : at
      }
      for (const shape of part.shapes) {
        if (shape.points.length < 3 || (shape.side && shape.side !== (k === 1 ? 'R' : 'L'))) continue
        const pts = shape.points.map((p, i) => place(p, shape.pins?.[String(i)], shape.area ?? part.area))
        // A shape in the part's own slot takes the part's own colour when the look gives it one (a garment's); a shape in another slot (a buckle's metal) keeps that slot's.
        const own = !shape.slot || shape.slot === part.slot ? look.partColours?.[part.id] : undefined
        const colour = own ?? colourOf(lib, look, shape.slot ?? part.slot)
        drawn.push({ d: outline(pts), fill: shape.tone === 'shadow' ? shade(colour) : colour, z: shape.z ?? part.z, part: part.id, tone: shape.tone, order: order++ })
      }
    }
  }
  drawn.sort((a, b) => a.z - b.z || a.order - b.order)
  const H = F.head.chin - F.head.top
  const side = H * 2.2
  return {
    shapes: drawn.map(({ order: _o, ...s }) => s),
    box: Number.isFinite(x0) ? { x: x0 - 4, y: y0 - 4, w: x1 - x0 + 8, h: y1 - y0 + 8 } : { x: 0, y: 0, w: 200, h: 200 },
    portrait: { x: 100 - side / 2, y: F.head.top - H * 0.18, w: side, h: side },
    figure: F, skeleton: sk,
  }
}

// The squares a tile or a small picture shows: the whole figure, the portrait, the head (a scene's small head, a hairstyle's tile), the face and one feature of it, or a
// part of the body a garment is on (the torso, the body to the knees, the legs, the feet, the waist).
export type CreatorCrop = 'figure' | 'portrait' | 'head' | 'face' | 'eyes' | 'brows' | 'nose' | 'mouth' | 'ears' | 'torso' | 'long' | 'legs' | 'feet' | 'waist'
export function cropOf(drawing: Drawing, crop: CreatorCrop): Box {
  if (crop === 'figure') return drawing.box
  if (crop === 'portrait') return drawing.portrait
  const F = drawing.figure, sk = drawing.skeleton
  const top = F.head.top, H = F.head.chin - F.head.top, W = F.head.half
  const sq = (cx: number, cy: number, s: number): Box => ({ x: cx - s / 2, y: cy - s / 2, w: s, h: s })
  const lm = (id: string, u: number, v: number) => F.landmarks[id] ?? [u, v]
  const [eu, ev] = lm('eye', 0.42, 0.5)
  const browV = (lm('browIn', 0.22, 0.42)[1] + lm('browOut', 0.69, 0.44)[1]) / 2
  const noseV = lm('noseTip', 0, 0.715)[1], mouthV = lm('mouthCorner', 0.3, 0.805)[1]
  const y = (v: number) => top + H * v
  const at = (id: string) => F.torso.find(t => t.id === id)
  const neckBase = F.neck.base, hipY = at('hips')?.y ?? F.crotch, hipW = at('hips')?.half ?? 40, waist = at('waist')?.y ?? F.crotch - 40
  const shoulders = at('shoulders')?.half ?? 40
  const knee = Math.max(sk.R.knee[1], sk.L.knee[1]), ankle = Math.max(sk.R.ankle[1], sk.L.ankle[1]), sole = ankle + 14
  switch (crop) {
    case 'head': return sq(100, y(0.55), W * 2.9)
    case 'face': return sq(100, y(0.56), W * 2.3)
    case 'eyes': return sq(100 - eu * W * 0.5, y(ev), W * 1.25)
    case 'brows': return sq(100 - eu * W * 0.5, y(browV) + 2, W * 1.3)
    case 'nose': return sq(100, (y(browV) + y(noseV)) / 2 + 4, W * 1.25)
    case 'mouth': return sq(100, y(mouthV) + 1, W * 1.15)
    case 'ears': return sq(100 + W * 0.95 + 4, (y(browV) + y(noseV)) / 2 - 7, W * 1.75)
    case 'torso': { const t = neckBase - 34, b = hipY + 20; return sq(100, (t + b) / 2, Math.max(2 * (shoulders + 30), b - t)) }
    case 'long': { const t = neckBase - 40, b = knee + 30; return sq(100, (t + b) / 2, b - t) }
    case 'waist': return sq(100, waist + 30, 2 * hipW + 40)
    case 'legs': { const t = waist - 6, b = sole + 12; return sq(100, (t + b) / 2, b - t) }
    case 'feet': return sq(100, ankle + 8, 2 * hipW + 30)
  }
}
