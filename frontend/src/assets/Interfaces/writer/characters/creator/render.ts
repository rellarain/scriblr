import type { CharacterLibrary, CreatorArea, CreatorCategory, CreatorLook, CreatorPart, CreatorPin, CreatorPoint, CreatorSlot } from '../../../../../api/types'
import { figureOf, skeletonOf, torsoWidth, widthAt, type Figure, type Side, type Width } from './figure'
import { lerp, outline, shade, type OutlinePoint, type Pt } from './geometry'

// The renderer: a look and the library in, flat shapes out (a path and a fill each, in the order they are drawn), the box the figure fills and its portrait crop. Pure, so
// the figure, the portrait, a tile and the character sheet all come from the same shapes.
//
// Each point of a part is in the frame of its area: the head's (across from the middle, down from the crown to the chin), the neck's, the torso's (its half width at each
// height) or a limb segment's (along it from joint to joint, across by its half width there). So a part follows the body when the sliders stretch it and when a pose moves it.
// A paired part is drawn on both sides (the left mirrored). A shape may be in another area than its part's (a garment's sleeves and legs). A pinned point follows another
// area, or a face landmark that the expression moves.

export interface DrawnShape { d: string; fill: string; z: number; part: string }
export interface Box { x: number; y: number; w: number; h: number }
export interface Drawing { shapes: DrawnShape[]; box: Box; portrait: Box }

// Colours for a slot the palettes leave empty.
const FALLBACK: Record<CreatorSlot, string> = {
  skin: '#c68e6a', hair: '#3b2a22', eyes: '#5a4632', lips: '#b5675e', cloth1: '#5b6d8c', cloth2: '#c9b38c', cloth3: '#7a4a5a', accent: '#c9a227', metal: '#a8a8b0', white: '#f4f1ea', dark: '#2a2326',
}

// The colour of a slot: the look's, else the palette's first, else a plain one.
export function colourOf(lib: Pick<CharacterLibrary, 'palettes'>, look: Pick<CreatorLook, 'colours'>, slot: CreatorSlot): string {
  return look.colours?.[slot] ?? lib.palettes.find(p => p.slot === slot)?.swatches[0]?.color ?? FALLBACK[slot]
}

// The categories a look has the first of when it names none (a face is whole); an empty list is a choice of none (no brows).
const FACE: CreatorCategory[] = ['head', 'ears', 'eyes', 'brows', 'nose', 'mouth']

// The parts a look draws: those chosen in each category; with none chosen, every part of the bare body and the first of each part of the face.
export function partsOf(lib: Pick<CharacterLibrary, 'parts'>, look: Pick<CreatorLook, 'parts'>): CreatorPart[] {
  const byId = new Map(lib.parts.map(p => [p.id, p]))
  const out: CreatorPart[] = []
  const categories = new Set<CreatorCategory>([...lib.parts.map(p => p.category), ...(Object.keys(look.parts ?? {}) as CreatorCategory[])])
  for (const cat of categories) {
    const chosen = look.parts?.[cat]
    if (chosen) { for (const id of chosen) { const p = byId.get(id); if (p && p.category === cat) out.push(p) } }
    else if (cat === 'body') out.push(...lib.parts.filter(p => p.category === 'body'))
    else if (FACE.includes(cat)) { const first = lib.parts.find(p => p.category === cat); if (first) out.push(first) }
  }
  return out
}

type Mapper = (u: number, v: number) => Pt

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

// Where a landmark is on one side, with the expression's move (keyed by the landmark, or by it and the side: "mouthCorner.L").
function landmarkAt(F: Figure, moves: Record<string, [number, number]>, id: string, k: 1 | -1): Pt | null {
  const base = F.landmarks[id]
  if (!base) return null
  const m = moves[`${id}.${k === 1 ? 'R' : 'L'}`] ?? moves[id] ?? [0, 0]
  return [base[0] + m[0], base[1] + m[1]]
}

export function renderLook(lib: CharacterLibrary, look: CreatorLook): Drawing {
  const F = figureOf(lib.body, look.body)
  const sk = skeletonOf(F, lib.poses.find(p => p.id === look.pose))
  const moves = lib.expressions.find(e => e.id === look.expression)?.moves ?? {}
  const sides = { 1: framesOf(F, sk.R, 1), [-1]: framesOf(F, sk.L, -1) } as Record<1 | -1, Record<CreatorArea, Mapper>>
  const drawn: Array<DrawnShape & { order: number }> = []
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  let order = 0

  for (const part of partsOf(lib, look)) {
    for (const k of (part.paired ? [1, -1] : [1]) as Array<1 | -1>) {
      const fr = sides[k]
      const place = (p: CreatorPoint, pin: CreatorPin | undefined, area: CreatorArea): OutlinePoint => {
        let at: Pt
        if (pin && 'landmark' in pin) {
          const lm = landmarkAt(F, moves, pin.landmark, k)
          at = lm ? fr.head(lm[0] + pin.du, lm[1] + pin.dv) : fr[area](p[0], p[1])
        } else if (pin) at = fr[pin.area](pin.u, pin.v)
        else at = fr[area](p[0], p[1])
        x0 = Math.min(x0, at[0]); x1 = Math.max(x1, at[0]); y0 = Math.min(y0, at[1]); y1 = Math.max(y1, at[1])
        return p[2] ? [at[0], at[1], 1] : at
      }
      for (const shape of part.shapes) {
        if (shape.points.length < 3 || (shape.side && shape.side !== (k === 1 ? 'R' : 'L'))) continue
        const pts = shape.points.map((p, i) => place(p, shape.pins?.[String(i)], shape.area ?? part.area))
        const colour = colourOf(lib, look, shape.slot ?? part.slot)
        drawn.push({ d: outline(pts), fill: shape.tone === 'shadow' ? shade(colour) : colour, z: shape.z ?? part.z, part: part.id, order: order++ })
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
  }
}
