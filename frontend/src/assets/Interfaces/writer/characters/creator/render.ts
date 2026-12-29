import type { CharacterLibrary, CreatorArea, CreatorBody, CreatorCategory, CreatorLook, CreatorPart, CreatorPin, CreatorPoint, CreatorPose, CreatorPoseHand, CreatorShape, CreatorSlot } from '../../../../../api/types'
import { figureOf, skeletonOf, torsoWidth, trunkOf, widthAt, type Figure, type Side, type Skeleton, type Trunk, type Width } from './figure'
import { bandOf, bodyLines, hugOutline, huggerOf, pathOf, thin, turned, type Hugger, type Mapper, type Node, type Sample } from './cloth'
import { posedOf } from './emotions'
import { clamp, cutBy, cutPoints, lerp, mix, naturalLips, outline, outlinePoints, shade, type OutlinePoint, type Pt } from './geometry'
import { drawHand, handShapeOf, handTurn, HAND_CM, type HandView } from './hand'
import { CAP, LIMB_AREAS, LIMB_CHAIN, PIN_FOLD, clothPast, clothPieces, endSamples, limbOf, limbPieces, shapedLike, spansOf, type LimbChain, type LimbEnd } from './limbEnds'

// The renderer: a look and the library in, flat shapes out (a path and a fill each, in the order they are drawn), the box the figure fills and its portrait crop. Pure, so
// the figure, the portrait, a tile and the character sheet all come from the same shapes.
//
// Each point of a part is in the frame of its area: the head's (across from the middle, down from the crown to the chin), the neck's, the torso's (its half width at each
// height) or a limb segment's (along it from joint to joint, across by its half width there). So a part follows the body when the sliders stretch it and when a pose moves it.
// A limb is one frame that bends (FG1): its segments are straight, and round a joint the frame turns smoothly from one to the next, so what is drawn on a limb goes
// through its joints in one piece. An arm is drawn beside the body, behind the torso, unless its pose brings it in front.
// A paired part is drawn on both sides (the left mirrored). A shape may be in another area than its part's (a garment's sleeves and legs). A pinned point follows another
// area, or a face landmark that the expression moves. The hand is made, not drawn point by point (FG3, hand.ts): a palm and five fingers, bent as the pose's hand
// shape says.
// A shape that hugs (FG4, cloth.ts) is drawn along the body between its points, so a garment is a few points on any body: its band of shadow is made, it can
// hang from the bust or the hips, and close cloth shows the body's lines under it.
// A limb can end (FG7, limbEnds.ts): the body's own shapes are drawn to its end, what is worn on it ends there or is drawn over a device in its place, and the
// rounded end and each device are made, not drawn point by point.

// (`shoulder`: the outer top of a shape on the upper arm, drawn a second time over the end of the chest.)
export interface DrawnShape { d: string; fill: string; z: number; part: string; tone: 'base' | 'shadow'; shoulder?: true }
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

export type { Mapper } from './cloth'

// A limb's frames, one for each of its segments (`joints` from the body outward, a list of widths for each segment). Away from a joint a segment's frame is
// straight: along it from joint to joint, across by its half width there (each side's own, where they differ). Within a short way of a joint (about the limb's
// half width there) the frame turns from the one segment's direction to the next one's, about the joint: the outside of a bend goes round the joint, the inside
// folds to a crease, and a shape that runs past the end of its segment carries on along the next.
export function limbFrames(joints: Pt[], widths: Width[][], k: 1 | -1): Mapper[] {
  const n = joints.length - 1
  const len: number[] = [], ang: number[] = []
  for (let i = 0; i < n; i += 1) {
    const dx = joints[i + 1][0] - joints[i][0], dy = joints[i + 1][1] - joints[i][1]
    len.push(Math.hypot(dx, dy) || 1)
    ang.push(Math.atan2(dy, dx))
  }
  // How far each way from a joint the frame turns (none at the limb's root).
  const turn: number[] = [0]
  for (let j = 1; j < n; j += 1) turn.push(Math.min(TURN * widthAt(widths[j], 0), 0.45 * len[j - 1], 0.45 * len[j]))
  const at = (o: Pt, a: number, along: number, across: number): Pt => {
    const c = Math.cos(a), s = Math.sin(a)
    return [o[0] + c * along + k * s * across, o[1] + s * along - k * c * across]
  }
  // Round the joint `j`: `d` is how far past it along the limb (before it: under zero).
  const round = (j: number, d: number, across: number): Pt => {
    let by = ang[j] - ang[j - 1]
    while (by > Math.PI) by -= 2 * Math.PI
    while (by < -Math.PI) by += 2 * Math.PI
    const t = Math.max(0, Math.min(1, (d + turn[j]) / (2 * turn[j] || 1)))
    return at(joints[j], ang[j - 1] + by * t * t * (3 - 2 * t), d, across)
  }
  return Array.from({ length: n }, (_, i): Mapper => (u, v) => {
    const along = v * len[i], across = widthAt(widths[i], v, u >= 0 ? 1 : -1) * u
    if (i > 0 && along < turn[i]) return round(i, along, across)
    if (i < n - 1 && along > len[i] - turn[i + 1]) return round(i + 1, along - len[i], across)
    return at(joints[i], ang[i], along, across)
  })
}
// How far from a joint a limb's frame turns, as a share of the limb's half width at the joint.
const TURN = 0.9
const ease = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x) }

// The frames of the areas on one side (k: 1 the right, the side with x over 100; -1 the left, mirrored). The head, the neck and the torso follow the trunk as the
// pose moves it: the neck runs from the head to the shoulders.
function framesOf(F: Figure, s: Side, k: 1 | -1, T: Trunk): Record<CreatorArea, Mapper> {
  const L = F.limbs
  const arm = limbFrames([s.shoulder, s.elbow, s.wrist, s.fingertips], [L.upperArm.widths, L.foreArm.widths, L.hand.widths], k)
  const leg = limbFrames([s.hip, s.knee, s.ankle, s.toe], [L.thigh.widths, L.shin.widths, L.foot.widths], k)
  return {
    head: (u, v) => {
      // Weight fills the face (FG2): the lower face is wider, most at the jaw, and the chin a little lower; everything on the head goes with it.
      if (!F.jaw) return T.head([100 + k * u * F.head.half, lerp(F.head.top, F.head.chin, v)])
      const full = ease((v - 0.42) / 0.44) * (1 - 0.45 * ease((v - 0.88) / 0.15))
      return T.head([100 + k * u * F.head.half * (1 + F.jaw * 0.13 * full), lerp(F.head.top, F.head.chin, v + F.jaw * 0.028 * ease((v - 0.75) / 0.24))])
    },
    neck: (u, v) => {
      const x = k * u * F.neck.half, y = lerp(F.neck.top, F.neck.base, v)
      if (!T.moved) return [100 + x, y]
      const a = T.head([100 + x, y]), b = T.at(x, y), t = Math.max(0, Math.min(1, v))
      return [lerp(a[0], b[0], t * t * (3 - 2 * t)), lerp(a[1], b[1], t * t * (3 - 2 * t))]
    },
    torso: (u, v) => { const y = lerp(F.neck.base, F.crotch, v); return T.at(k * u * torsoWidth(F, y), y) },
    upperArm: arm[0], foreArm: arm[1], hand: arm[2],
    thigh: leg[0], shin: leg[1], foot: leg[2],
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
// The place in a frame that draws at (x, y): from a first guess (the straight frame's answer), stepped until the frame puts it there. A frame that bends or that
// the trunk moves has no simple way back, so this finds it.
function back(frame: Mapper, guess: Unmapper): Unmapper {
  return (x, y) => {
    let [u, v] = guess(x, y)
    for (let i = 0; i < 16; i += 1) {
      const p = frame(u, v), ex = x - p[0], ey = y - p[1]
      if (ex * ex + ey * ey < 1e-8) break
      const h = 1e-4, pu = frame(u + h, v), pv = frame(u, v + h)
      const a = (pu[0] - p[0]) / h, b = (pv[0] - p[0]) / h, c = (pu[1] - p[1]) / h, d = (pv[1] - p[1]) / h
      const det = a * d - b * c
      if (Math.abs(det) < 1e-9) break
      u += (d * ex - b * ey) / det
      v += (a * ey - c * ex) / det
    }
    return [u, v]
  }
}
function unframesOf(F: Figure, s: Side, k: 1 | -1, frames: Record<CreatorArea, Mapper>, T: Trunk): Record<CreatorArea, Unmapper> {
  const L = F.limbs
  const across = (x: number, half: number) => (x - 100) / (k * (half || 1))
  const along = (y: number, a: number, b: number) => (y - a) / ((b - a) || 1)
  const straight: Record<CreatorArea, Unmapper> = {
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
  const out = {} as Record<CreatorArea, Unmapper>
  for (const area of Object.keys(straight) as CreatorArea[]) {
    const limb = area !== 'head' && area !== 'neck' && area !== 'torso'
    out[area] = limb || T.moved || (area === 'head' && F.jaw > 0) ? back(frames[area], straight[area]) : straight[area]
  }
  return out
}

// Where a landmark is on one side, with the expression's move (keyed by the landmark, or by it and the side: "mouthCorner.L").
function landmarkAt(F: Figure, moves: Record<string, [number, number]>, id: string, k: 1 | -1): Pt | null {
  const base = F.landmarks[id]
  if (!base) return null
  const m = moveOf(moves, id, k)
  return [base[0] + m[0], base[1] + m[1]]
}
// A landmark's move on one side (across away from the middle, and down, in the head's frame).
// (R2) Where the eyes look (`gaze`) is the same way on the page for both eyes, not mirrored.
function moveOf(moves: Record<string, [number, number]>, id: string, k: 1 | -1): [number, number] {
  const own = moves[`${id}.${k === 1 ? 'R' : 'L'}`]
  if (own) return own
  const m = moves[id] ?? [0, 0]
  return id === 'gaze' && k === -1 && m[0] !== 0 ? [-m[0], m[1]] : m
}

// Where the parts of a look go: the figure the sliders make, its skeleton in the pose, each area's frame on each side and where a point of a shape is (pinned or not).
// The renderer draws with it, and the admin's editor shows the points of a part with it.
export interface Layout {
  figure: Figure
  skeleton: Skeleton
  // How the pose moves the trunk, the limbs it brings in front of the body, and its hands.
  trunk: Trunk
  front: NonNullable<CreatorPose['front']>
  hands: NonNullable<CreatorPose['hands']>
  frame: (area: CreatorArea, k: 1 | -1) => Mapper
  // The other way: a place on the figure in an area's frame on one side (the admin's editor draws with it). For a shape that hugs: as the point it keeps there.
  unframe: (area: CreatorArea, k: 1 | -1, shape?: CreatorShape) => (x: number, y: number) => Pt
  // Where a point is drawn. (`shape`: its shape, where that hugs: its points are placed along the body as the shape hangs.)
  place: (p: CreatorPoint, pin: CreatorPin | undefined, area: CreatorArea, k: 1 | -1, shape?: CreatorShape) => Pt
  // (FG4) A shape's outline on one side, as it is drawn: its path, the close points along it, and (a shape that hugs) where each is on the body. None for a
  // fold of hanging cloth on a body the cloth does not hang from.
  // (`dv`: moved down its area by so much, as a nod moves the features of the face.)
  trace: (shape: CreatorShape, area: CreatorArea, k: 1 | -1, dv?: number) => Trace | null
  hug: (k: 1 | -1) => Hugger
  // A landmark on one side, in the head's frame, with the expression's move.
  landmark: (id: string, k: 1 | -1) => Pt | null
  // (R2) How far the head nods (the features move down the head, as a share of its height; under zero: the chin up), whether the eyes look aside, and
  // the passing marks the emotion brings (parts' ids).
  nod: number
  gazed: boolean
  marks: string[]
}
// (`placed`: a plain shape's points, which its path curves through; `samples`: a hugging shape's outline with each point's place on the body.)
export interface Trace { d: string; points: Pt[]; placed?: OutlinePoint[]; samples?: Sample[] }
// The close points of a traced shape (for cutting it: a curve cannot be).
export const closeOf = (t: Trace): Pt[] => (t.placed ? outlinePoints(t.placed) : t.points)

export function layoutOf(lib: CharacterLibrary, look: Pick<CreatorLook, 'body' | 'pose' | 'expression' | 'emotion'>): Layout {
  const F = figureOf(lib.body, look.body)
  // (R2) The look's stance with its emotion laid over it, and the face's moves (with no emotion: its pose and its expression, as they are).
  const posed = posedOf(lib, look)
  const pose = posed.pose
  const T = trunkOf(F, pose)
  const sk = skeletonOf(F, pose, T)
  const moves = posed.moves
  const sides = { 1: framesOf(F, sk.R, 1, T), [-1]: framesOf(F, sk.L, -1, T) } as Record<1 | -1, Record<CreatorArea, Mapper>>
  const tiltSin = Math.sin((T.headTilt * Math.PI) / 180), tiltCos = Math.cos((T.headTilt * Math.PI) / 180)
  // Where a point is drawn in its area's frame, or where its pin puts it.
  const plain = (p0: CreatorPoint, pin: CreatorPin | undefined, area: CreatorArea, k: 1 | -1, dv0 = 0): Pt => {
    const fr = sides[k]
    const p: CreatorPoint = dv0 !== 0 && !(pin && 'area' in pin) ? [p0[0], p0[1] + dv0] : p0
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
      // (The move is in the head's frame, so it tilts with the head.)
      const mx = k * du * F.head.half, my = dv * (F.head.chin - F.head.top)
      return [at[0] + mx * tiltCos - my * tiltSin, at[1] + mx * tiltSin + my * tiltCos]
    }
    if (pin && 'landmark' in pin) {
      const lm = landmarkAt(F, moves, pin.landmark, k)
      return lm ? fr.head(lm[0] + pin.du, lm[1] + pin.dv + dv0) : fr[area](p[0], p[1])
    }
    if (pin) return fr[pin.area](pin.u, pin.v)
    return fr[area](p[0], p[1])
  }
  // (FG4) Each side's way of drawing along the body, made when a shape that hugs first asks for it. Below the hips the body's side is the leg's: its outer
  // edge down the thigh and the shin, in the torso's frame.
  const huggers: Partial<Record<1 | -1, Hugger>> = {}
  const hugOf = (k: 1 | -1): Hugger => {
    const made = huggers[k]
    if (made) return made
    const s = k === 1 ? sk.R : sk.L, un = unframesOf(F, s, k, sides[k], T).torso
    const leg: Array<[number, number]> = []
    for (const area of ['thigh', 'shin'] as const) for (let i = area === 'thigh' ? 0 : 1; i <= 8; i += 1) {
      const at = sides[k][area](1, i / 8), [u, v] = un(at[0], at[1])
      leg.push([v, u * torsoWidth(F, lerp(F.neck.base, F.crotch, v))])
    }
    const legSide = (v: number) => {
      // (Above the top of the thigh the leg's side is the hip's own, so the body's side has no step where the leg begins.)
      let out = v < leg[0][0] ? leg[0][1] : 0
      for (let i = 0; i < leg.length - 1; i += 1) {
        const a = leg[i], b = leg[i + 1]
        if ((a[0] - v) * (b[0] - v) <= 0 && a[0] !== b[0]) out = Math.max(out, lerp(a[1], b[1], (v - a[0]) / (b[0] - a[0])))
      }
      return out
    }
    return (huggers[k] = huggerOf(F, sides[k], s, legSide))
  }
  // A point of a hugging shape that is in an area's frame (its own, or the area it is pinned to), as its place on the body; a fold of hanging cloth starts
  // no higher than where the cloth comes off the body.
  const onOf = (p: CreatorPoint, pin: CreatorPin | undefined, area: CreatorArea, k: 1 | -1, shape: CreatorShape) => {
    if (pin && !('area' in pin)) return null
    const hug = hugOf(k), on = pin ? hug.on(pin.area, pin.u, pin.v) : hug.on(area, p[0], p[1])
    if (shape.drape && on.chain === 'torso') on.w = Math.max(on.w, hug.free(shape))
    return on
  }
  const place: Layout['place'] = (p, pin, area, k, shape) => {
    if (shape?.hug) {
      const on = onOf(p, pin, area, k, shape)
      if (on && Number.isFinite(on.w)) return hugOf(k).at(on.chain, on.q, on.w, shape)
    }
    return plain(p, pin, area, k)
  }
  const trace: Layout['trace'] = (shape, area, k, dv = 0) => {
    if (!shape.hug) {
      const placed = shape.points.map((p, i): OutlinePoint => { const at = plain(p, shape.pins?.[String(i)], area, k, dv); return p[2] ? [at[0], at[1], 1] : at })
      return { d: outline(placed), points: placed.map(p => [p[0], p[1]] as Pt), placed }
    }
    const hug = hugOf(k)
    const nodes = shape.points.map((p, i): Node => {
      const pin = shape.pins?.[String(i)], on = onOf(p, pin, area, k, shape)
      return on && Number.isFinite(on.w) ? { at: hug.at(on.chain, on.q, on.w, shape), corner: !!p[2], on } : { at: plain(p, pin, area, k), corner: !!p[2] }
    })
    if (shape.drape) {
      // (A fold with nowhere to hang, or with too little room left under where the cloth comes off the body, is not drawn.)
      const ws = nodes.filter(n => n.on?.chain === 'torso').map(n => n.on!.w), free = hug.free(shape)
      if (!Number.isFinite(free) || ws.length === 0 || (Math.max(...ws) - Math.min(...ws)) * hug.length('torso', 0) < 16) return null
    }
    const samples = hugOutline(nodes, hug, shape)
    const points = thin(samples.map(s => s.at))
    return { d: pathOf(points), points, samples }
  }
  return {
    figure: F, skeleton: sk, trunk: T, front: pose?.front ?? {}, hands: pose?.hands ?? {},
    frame: (area, k) => sides[k][area],
    unframe: (area, k, shape) => {
      const un = unframesOf(F, k === 1 ? sk.R : sk.L, k, sides[k], T)[area]
      if (!shape?.hug) return un
      // (The point a hugging shape keeps for a place: from the plain frame's answer, stepped until the shape puts it there.)
      const hug = hugOf(k)
      return back((u, v) => { const on = hug.on(area, u, v); return hug.at(on.chain, on.q, on.w, shape) }, (x, y) => { const [u, v] = un(x, y); return hug.back(area, u, v, shape) })
    },
    landmark: (id, k) => landmarkAt(F, moves, id, k),
    place, trace, hug: hugOf,
    nod: posed.nod, gazed: Object.keys(moves).some(m => m.startsWith('gaze')), marks: posed.marks,
  }
}

// The layer a shape is drawn at. An arm lies beside the body: whatever is on the upper arm and the forearm (the arm, a sleeve over it, a cuff over that) keeps its
// own order but is drawn behind the torso, so the chest's side is in front of the arm and never the other way. Only the shoulder's muscle lies over the end of the
// chest: the outer top of the upper arm (`SHOULDER`) is drawn a second time at the layer the library gives it. A pose that brings a limb in front of the body
// lifts all of it (the hand and the foot too) over everything else. A hand stays where the library puts it.
// (FG5) A leg in front (a knee toward the viewer, sitting) is over the body and what is worn close on it, under an arm in front, and under cloth that hangs
// over the legs: see `overLegsOf`.
const BESIDE = 4, BESIDE_STEP = 0.045, IN_FRONT = 100, LEG_FRONT = 50
// A hand tucked under the arms its pose brings in front: over everything else, under them.
const TUCKED = IN_FRONT - 1
// The shoulder's muscle, in the upper arm's frame: what is on the outer side of the line from inside the top of the arm (`inU` across, at the joint) down to its
// outer edge at `toV` along it: a wedge that ends about halfway down the outside of the arm. (`z`: the layer of the arm itself in the starter set.)
export const SHOULDER = { inU: -0.45, toV: 0.52, z: 12 }
export function layerOf(z: number, area: CreatorArea, k: 1 | -1, front: NonNullable<CreatorPose['front']>): number {
  const S = k === 1 ? 'R' : 'L'
  if (area === 'upperArm' || area === 'foreArm') return front[`arm${S}`] ? IN_FRONT + z : BESIDE + Math.max(0, Math.min(100, z)) * BESIDE_STEP
  if (area === 'hand') return front[`arm${S}`] ? IN_FRONT + z : z
  if (area === 'thigh' || area === 'shin' || area === 'foot') return front[`leg${S}`] ? LEG_FRONT + z : z
  return z
}
// Cloth that hangs over the legs: a shape on the torso that hangs (from the bust or the hips) to below the crotch, as a skirt, a dress, a tunic and a long
// coat do. Where a pose brings a leg in front of the body, such cloth lies over the leg, not under it; and so does everything worn over that cloth. This is
// the lowest layer of such cloth in a look (none: nothing is).
const HANGS_OVER = 1.08
export function overLegsOf(parts: CreatorPart[], front: NonNullable<CreatorPose['front']>): number {
  if (!front.legR && !front.legL) return Infinity
  let z = Infinity
  for (const part of parts) for (const shape of part.shapes) {
    if ((shape.area ?? part.area) === 'torso' && shape.hug && shape.tone === 'base' && (shape.hang ?? 0) > 0 && shape.points.some(p => p[1] > HANGS_OVER)) z = Math.min(z, shape.z ?? part.z)
  }
  return z
}
// A layer with that taken in: what is at or over the hanging cloth (and not an arm beside the body, which is behind it all) goes over the legs in front.
const overLegs = (layer: number, z: number, area: CreatorArea, from: number) => (z >= from && layer < LEG_FRONT && area !== 'upperArm' && area !== 'foreArm' ? LEG_FRONT + z : layer)

// Which of a part's side-only shapes an instance draws. The light comes from the upper left, so a shadow keeps to the side away from it: on the head, the neck and
// the torso that is the right of the picture, so the right instance draws the R shapes and the left the L ones. On a limb it depends on which way the limb points:
// hanging, a right limb's outer side is away from the light (its R shapes) and a left limb's inner side (its L shapes); raised, it is the side underneath, whichever
// that is. So an arm held out is shaded underneath, not on top.
const LIMB_ENDS: Partial<Record<CreatorArea, [keyof Side, keyof Side]>> = {
  upperArm: ['shoulder', 'elbow'], foreArm: ['elbow', 'wrist'], hand: ['wrist', 'fingertips'], thigh: ['hip', 'knee'], shin: ['knee', 'ankle'], foot: ['ankle', 'toe'],
}
export function shadowSide(area: CreatorArea, k: 1 | -1, s: Side): 'R' | 'L' {
  const ends = LIMB_ENDS[area]
  if (!ends) return k === 1 ? 'R' : 'L'
  const a = s[ends[0]], b = s[ends[1]]
  // The limb's outer side faces (k * dy, -k * dx); the light is up and to the left.
  const lit = k * (b[1] - a[1]) * -0.6 + -k * (b[0] - a[0]) * -0.8
  return lit > 0 ? 'L' : 'R'
}

// How the hand on one side is seen (FG3): on its own length, whatever the pose's reach makes of the way to the fingertips (a hand comes toward the viewer by its
// `tip`, not by being drawn smaller), and as broad for its length as this body's hand is beside the base body's (a child's, a heavy one, a short-limbed one).
export function handViewOf(base: CreatorBody, F: Figure, s: Side, k: 1 | -1, hand?: CreatorPoseHand): HandView {
  const L = F.limbs.hand, B = base.limbs.hand
  const broad = (widthAt(L.widths, 0) / (L.length || 1)) / ((B.widths[0]?.half ?? 1) / (B.length || 1) || 1)
  return { wrist: s.wrist, toward: s.fingertips, k, scale: L.length / HAND_CM, wide: clamp(broad, 0.8, 1.4), turn: hand?.turn ?? handTurn(s.wrist, s.fingertips), tip: hand?.tip ?? 0 }
}
// How far cloth may hang and still be close enough to show the body's lines under it.
const CLOSE = 0.5
// A nail's colour: the skin's, paler.
export const nailOf = (skin: string) => mix(skin, '#f6e0d6', 0.5)

// (R2) How far each kind of face part moves down the head when it nods, as a share of the nod: the nose, which stands out, the most; the ears the other way.
// The head's own shape and the hair stay.
export const NOD: Partial<Record<CreatorCategory, number>> = { eyes: 1, brows: 1.04, nose: 1.3, mouth: 1.15, marks: 1, facialHair: 1.12, ears: -0.45 }
// (R2) A shape's outline kept inside a bound that has one top and one bottom at each place across (an eye's white), in the head's own upright: a point
// outside it is brought to its edge. No clip path: the outline itself is cut, as every shape of the figure is plain.
export function keptInside(poly: Pt[], bound: Pt[], tiltDeg: number): Pt[] {
  const a = (-tiltDeg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a)
  const rot = (p: Pt): Pt => [p[0] * c - p[1] * s, p[0] * s + p[1] * c], unrot = (p: Pt): Pt => [p[0] * c + p[1] * s, -p[0] * s + p[1] * c]
  const B = bound.map(rot), xs = B.map(p => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs)
  const span = (x: number): [number, number] => {
    let lo = Infinity, hi = -Infinity
    for (let i = 0; i < B.length; i += 1) {
      const p = B[i], q = B[(i + 1) % B.length]
      if ((p[0] - x) * (q[0] - x) > 0 || p[0] === q[0]) continue
      const y = p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0])
      lo = Math.min(lo, y); hi = Math.max(hi, y)
    }
    return [lo, hi]
  }
  // (Close points, so an edge of the bound is followed and not cut across.)
  const dense: Pt[] = [], P = poly.map(rot)
  for (let i = 0; i < P.length; i += 1) {
    const p = P[i], q = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.25))
    for (let j = 0; j < n; j += 1) dense.push([p[0] + ((q[0] - p[0]) * j) / n, p[1] + ((q[1] - p[1]) * j) / n])
  }
  return thin(dense.map((p): Pt => {
    const x = Math.max(x0 + 0.01, Math.min(x1 - 0.01, p[0])), [lo, hi] = span(x)
    return unrot([x, Number.isFinite(lo) ? Math.max(lo, Math.min(hi, p[1])) : p[1]])
  }), 0.05)
}

export function renderLook(lib: CharacterLibrary, look: CreatorLook): Drawing {
  const layout = layoutOf(lib, look)
  const F = layout.figure, sk = layout.skeleton
  const drawn: Array<DrawnShape & { order: number }> = []
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  let order = 0
  // (R2) The passing marks the emotion brings are drawn with the look's own parts.
  const chosen = partsOf(lib, look), brought = layout.marks.length > 0 ? lib.parts.filter(p => layout.marks.includes(p.id) && !chosen.includes(p)) : []
  const parts = brought.length > 0 ? [...chosen, ...brought] : chosen, hangs = overLegsOf(parts, layout.front)
  const grow = (pts: Pt[]) => { for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]) } }
  const lay = (at: number, area: CreatorArea, k: 1 | -1) => overLegs(layerOf(at, area, k, layout.front), at, area, hangs)

  // ---- (FG7) the limbs that end ----
  const skin = colourOf(lib, look, 'skin')
  const ends: Partial<Record<string, LimbEnd>> = {}
  for (const chain of ['arm', 'leg'] as LimbChain[]) for (const k of [1, -1] as const) { const end = limbOf(look.body, chain, k, skin); if (end) ends[`${chain}${k}`] = end }
  const endOf = (chain: LimbChain, k: 1 | -1): LimbEnd | undefined => ends[`${chain}${k}`]
  const jointsOf = (chain: LimbChain, s: Side): [Pt, Pt, Pt, Pt] => (chain === 'arm' ? [s.shoulder, s.elbow, s.wrist, s.fingertips] : [s.hip, s.knee, s.ankle, s.toe])
  // The line across a limb at a place along it: two points of it, a point on each side of it, and the place in its area's frame.
  const across = (chain: LimbChain, k: 1 | -1, w: number) => {
    const n = Math.max(0, Math.min(2, Math.floor(w))), area = LIMB_AREAS[chain][n], fr = layout.frame(area, k), v = w - n
    return { a: fr(-5, v), b: fr(5, v), near: fr(0, v - 0.12), far: fr(0, v + 0.12), area, v, fr }
  }
  // Where a limb's cloth ends when nothing is in its place: past its rounded end, then by what is done with the cloth.
  const clothEnd = (chain: LimbChain, k: 1 | -1, end: LimbEnd): number => {
    const ln = across(chain, k, end.at), p = ln.fr(-1, ln.v), q = ln.fr(1, ln.v), a = ln.fr(0, 0), b = ln.fr(0, 1)
    return end.at + ((Math.hypot(q[0] - p[0], q[1] - p[1]) / 2) * CAP) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1) + clothPast(end.cloth)
  }
  // (What is made of the cloth that is left is drawn after the shapes, at layers over the cloth's own.)
  const after: Array<() => void> = []
  const made = (pts: Pt[], fill: string, z: number, part: string, tone: 'base' | 'shadow') => { grow(pts); drawn.push({ d: pathOf(pts), fill, z, part, tone, order: order++ }) }

  for (const part of parts) {
    for (const k of (part.paired ? [1, -1] : [1]) as Array<1 | -1>) {
      const side = k === 1 ? sk.R : sk.L
      if (part.made === 'hand') {
        // (An arm that ends has no hand, unless what is in its place is shaped like the arm: then its hand is the device's, in its colour.)
        const S = k === 1 ? 'R' : 'L', given = layout.hands[S], end = endOf('arm', k)
        if (end && !shapedLike(end.device)) continue
        const hand = drawHand(handShapeOf(lib.hands, given), handViewOf(lib.body, F, k === 1 ? sk.R : sk.L, k, given))
        const colour = end ? end.colour : look.partColours?.[part.id] ?? colourOf(lib, look, part.slot)
        const z = given?.under && layout.front[`arm${S}`] ? TUCKED : overLegs(layerOf(part.z, 'hand', k, layout.front), part.z, 'hand', hangs)
        for (const p of hand.pieces) drawn.push({ d: p.d, fill: p.nail ? (end ? shade(colour) : nailOf(colour)) : p.tone === 'shadow' ? shade(colour) : colour, z, part: part.id, tone: p.tone, order: order++ })
        x0 = Math.min(x0, hand.box[0]); y0 = Math.min(y0, hand.box[1]); x1 = Math.max(x1, hand.box[2]); y1 = Math.max(y1, hand.box[3])
      }
      for (const shape of part.shapes) {
        const area = shape.area ?? part.area
        if (shape.points.length < 3 || (shape.side && shape.side !== shadowSide(area, k, side))) continue
        if (shape.when && !turned(shape.when, side, k)) continue
        const dv = area === 'head' && layout.nod !== 0 ? layout.nod * (NOD[part.category] ?? 0) : 0
        let traced = layout.trace(shape, area, k, dv)
        if (!traced) continue
        // (R2) A shape kept inside another of its part (an iris inside its eye's white), while the eyes look aside.
        if (shape.clip != null && layout.gazed && part.shapes[shape.clip] && !traced.samples) {
          const bound = layout.trace(part.shapes[shape.clip], area, k, dv)
          if (bound) { const pts = keptInside(closeOf(traced), closeOf(bound), layout.trunk.headTilt); traced = { d: pathOf(pts), points: pts } }
        }
        // A shape in the part's own slot takes the part's own colour when the look gives it one (a garment's); a shape in another slot (a buckle's metal) keeps that slot's.
        const own = !shape.slot || shape.slot === part.slot ? look.partColours?.[part.id] : undefined
        const slotColour = own ?? colourOf(lib, look, shape.slot ?? part.slot)
        // (R2) A shape's own colour, laid over its slot's (a blush is the skin with some red).
        const colour = shape.tint ? mix(slotColour, shape.tint.color, shape.tint.mix ?? 1) : slotColour
        const z = shape.z ?? part.z
        // One drawn shape: its path at its layer, and (on the upper arm) the shoulder's part of it again over the end of the chest.
        const draw = (d: string, close: () => Pt[], points: Pt[], tone: 'base' | 'shadow', at: number, tint = colour) => {
          grow(points)
          const fill = tone === 'shadow' ? shade(tint) : tint
          drawn.push({ d, fill, z: lay(at, area, k), part: part.id, tone, order: order++ })
          if (area === 'upperArm' && !layout.front[k === 1 ? 'armR' : 'armL']) {
            // (What is higher on the arm is cut a little further in, so its edge covers the edge of what is under it and no hairline of the skin shows at the cut.)
            const arm = layout.frame('upperArm', k), a = arm(SHOULDER.inU, 0), b = arm(1, SHOULDER.toV), keep = arm(2, 0)
            const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len
            const off = Math.max(0, Math.min(4, (at - SHOULDER.z) * 1.5)) * (nx * (keep[0] - a[0]) + ny * (keep[1] - a[1]) > 0 ? -1 : 1)
            const cap = cutBy(close(), [a[0] + nx * off, a[1] + ny * off], [b[0] + nx * off, b[1] + ny * off], keep)
            if (cap) drawn.push({ d: cap, fill, z: overLegs(at, at, 'torso', hangs), part: part.id, tone, shoulder: true, order: order++ })
          }
        }

        if (traced.samples) {
          // ---- a shape that hugs. (FG7) Its outline is ended where a limb it is on ends with nothing in its place; over a device it is drawn as on the limb. ----
          let samples = traced.samples, ended = false
          for (const chain of ['arm', 'leg'] as LimbChain[]) {
            const end = endOf(chain, k)
            if (!end || end.device !== 'none') continue
            const cutW = clothEnd(chain, k, end), res = endSamples(samples, chain, cutW)
            if (res.reach <= cutW) continue
            samples = res.samples
            ended = true
            if (!res.edge || shape.tone !== 'base' || shape.drape || shape.when) continue
            // What is done with the cloth that is left: nothing more (shortened), or it is pinned up, knotted or left hanging.
            const ln = across(chain, k, cutW), back = across(chain, k, cutW - PIN_FOLD), pinAt = across(chain, k, cutW - PIN_FOLD * 0.55), joints = jointsOf(chain, side)
            let rest = 0
            for (let n = 0; n < 3; n += 1) rest += Math.hypot(joints[n + 1][0] - joints[n][0], joints[n + 1][1] - joints[n][1]) * Math.max(0, Math.min(res.reach, n + 1) - Math.max(cutW, n))
            const ol = Math.hypot(ln.far[0] - ln.near[0], ln.far[1] - ln.near[1]) || 1
            const edge = res.edge, kept = samples, partId = part.id
            after.push(() => {
              const fold = end.cloth === 'pinned' ? cutPoints(thin(kept.map(x => x.at)), back.a, back.b, ln.far) : null
              for (const p of clothPieces(end.cloth, { edge, out: [(ln.far[0] - ln.near[0]) / ol, (ln.far[1] - ln.near[1]) / ol], rest, colour, fold, pin: pinAt.fr(-0.35, pinAt.v) })) made(p.pts, p.fill, lay(z + p.dz, ln.area, k), partId, p.tone)
            })
          }
          if (samples.length < 3) continue
          const points = ended ? thin(samples.map(x => x.at)) : traced.points
          draw(ended ? pathOf(points) : traced.d, () => points, points, shape.tone, z)
          if (shape.tone !== 'base') continue
          // (FG4) What is made of a hugging shape: its band of shadow down the side away from the light, and under close cloth the body's lines.
          const hug = layout.hug(k)
          if (shape.shaded) {
            const band = bandOf(samples, shadowSide(area, k, side) === 'R' ? 1 : -1, hug, shape)
            if (band) { const pts = thin(band); draw(pathOf(pts), () => pts, pts, 'shadow', z + 0.05) }
          }
          const hips = shape.hangFrom === 'hips'
          if (area === 'torso' && part.cloth && part.cloth !== 'heavy' && (hips || (shape.hang ?? 0) <= CLOSE)) {
            const ws = samples.filter(x => x.on?.chain === 'torso').map(x => x.on!.w)
            const lines = ws.length > 0 ? bodyLines(F, layout.frame('torso', k), Math.min(...ws), Math.max(...ws), hips && (shape.hang ?? 0) > CLOSE) : []
            for (const line of lines) draw(outline(line), () => line, line, 'shadow', z + 0.06)
          }
          continue
        }

        // ---- a plain shape ----
        const on = LIMB_CHAIN[area], end = on ? endOf(on[0], k) : undefined
        if (!on || !end) { draw(traced.d, () => closeOf(traced), traced.points, shape.tone, z); continue }
        // (FG7) On a limb that ends. How far along the limb the shape reaches (a limb's shadow runs through its joints; a point may be pinned further along).
        const [chain, n] = on
        const reach = shape.points.map((p, a) => { const pin = shape.pins?.[String(a)], to = pin && 'area' in pin ? LIMB_CHAIN[pin.area] : undefined; return pin && 'area' in pin && to && to[0] === chain ? to[1] + pin.v : n + p[1] })
        const lo = Math.min(...reach), hi = Math.max(...reach)
        if (part.category !== 'body') {
          // What is worn: with nothing in the limb's place it ends with the limb; a blade and a peg take no shoe; else it is drawn as on the limb.
          if (end.device === 'none') {
            // (What is worn on a part of the limb that is not there is not worn: no shoe on a leg that ends at the ankle.)
            const cutW = clothEnd(chain, k, end)
            if (n >= end.at || lo >= cutW) continue
            if (hi <= cutW) { draw(traced.d, () => closeOf(traced), traced.points, shape.tone, z); continue }
            const ln = across(chain, k, cutW), pts = cutPoints(closeOf(traced), ln.a, ln.b, ln.near)
            if (pts) draw(pathOf(pts), () => pts, pts, shape.tone, z)
            continue
          }
          if ((end.device === 'blade' || end.device === 'peg') && area === 'foot') continue
          if (end.device === 'hook' && area === 'hand') continue
          draw(traced.d, () => closeOf(traced), traced.points, shape.tone, z)
          continue
        }
        // The body's own shape: its skin to the end, and past it what the device makes of the limb's shape.
        if (end.at >= hi) { draw(traced.d, () => closeOf(traced), traced.points, shape.tone, z); continue }
        for (const [w0, w1, fill] of spansOf(chain, end)) {
          if (fill === null || w1 <= lo || w0 >= hi) continue
          let pts: Pt[] | null = closeOf(traced)
          if (w0 > lo) { const ln = across(chain, k, w0); pts = cutPoints(pts, ln.a, ln.b, ln.far) }
          if (pts && w1 < hi) { const ln = across(chain, k, w1); pts = cutPoints(pts, ln.a, ln.b, ln.near) }
          if (pts) { const piece = pts; draw(pathOf(piece), () => piece, piece, shape.tone, z, fill || colour) }
        }
      }
    }
  }

  // ---- (FG7) what is made where a limb ends: its rounded end, a socket's rim, joints, and each device; then what is made of the cloth that is left ----
  const bodyZ = (area: CreatorArea) => lib.parts.find(p => p.category === 'body' && p.area === area)?.z ?? 12
  for (const chain of ['arm', 'leg'] as LimbChain[]) for (const k of [1, -1] as const) {
    const end = endOf(chain, k)
    if (!end) continue
    const side = k === 1 ? sk.R : sk.L, joints = jointsOf(chain, side), endArea = LIMB_AREAS[chain][Math.max(0, Math.min(2, Math.floor(end.at)))]
    const pieces = limbPieces({ chain, k, end, joints, frame: area => layout.frame(area, k), dark: shadowSide(endArea, k, side) === 'R' ? 1 : -1, skin })
    for (const p of pieces) made(p.pts, p.fill, lay(bodyZ(p.area) + p.dz, p.area, k), 'limb', p.tone)
    // (The figure keeps the room of its whole limb, so a picture of it is the size it was.)
    grow(joints)
  }
  for (const add of after) add()

  drawn.sort((a, b) => a.z - b.z || a.order - b.order)
  const H = F.head.chin - F.head.top
  const side = H * 2.2
  return {
    shapes: drawn.map(({ order: _o, ...s }) => s),
    box: Number.isFinite(x0) ? { x: x0 - 4, y: y0 - 4, w: x1 - x0 + 8, h: y1 - y0 + 8 } : { x: 0, y: 0, w: 200, h: 200 },
    // (The portrait stays on the head when a pose moves it.)
    portrait: (() => { const c = layout.trunk.head([100, F.head.top + H * 0.5]); return { x: c[0] - side / 2, y: c[1] - H * 0.68, w: side, h: side } })(),
    figure: F, skeleton: sk,
  }
}

// The box of a picture `cm` centimetres tall with the figure standing on its floor (a little room over the head for the hair): pictures of one `cm` side by side
// show their figures at their true heights, a child beside an adult too, since each is drawn by the centimetres of its own unit. Five wide to eight tall, as a
// tall tile is. (A figure taller than `cm` gets the room it needs.)
export function standingBox(drawing: Drawing, cm: number): Box {
  const h = (Math.max(cm, drawing.figure.cm) * 1.07) / drawing.figure.unit, w = h * (5 / 8)
  return { x: 100 - w / 2, y: drawing.box.y + drawing.box.h - h, w, h }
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
