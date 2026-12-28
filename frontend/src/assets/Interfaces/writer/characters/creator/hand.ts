import type { CreatorFinger, CreatorFingerId, CreatorHandShape, CreatorPoseHand, CreatorThumb } from '../../../../../api/types'
import { clamp, lerp, type Pt } from './geometry'

// The hand (FG3): a palm and five fingers. It is not drawn point by point like the rest of the body: the renderer makes it from a small skeleton in three
// dimensions (for each finger a knuckle that bends and spreads and two hinges after it; a thumb that swings out of the palm and turns to face the fingers), bent as
// a hand shape says, turned to the viewer as its pose says, and laid flat. So one hand shape is drawn from the back, from the thumb's side and from the palm, and a
// curled finger is curled, not drawn shorter. Measures are centimetres of an adult hand 18.5 cm long.
//
// What comes out is flat shapes like every other part's (a path and whether it is the base tone or the shadow), with no clip paths: a digit or the palm is some
// round-ended pieces drawn as one form, its shadow the rim away from the light.

type V3 = [number, number, number]
const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mul3 = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len3 = (a: V3) => Math.hypot(a[0], a[1], a[2])
const unit3 = (a: V3): V3 => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const rad = (d: number) => (d * Math.PI) / 180

// ---- the skeleton ----
// The hand's own space: x across the palm toward the little finger, y from the wrist to the fingertips, z out of the palm.
const FINGERS: CreatorFingerId[] = ['index', 'middle', 'ring', 'little']
interface FingerDef { mcp: V3; lens: [number, number, number]; r: [number, number, number, number]; fan: number; lean: number }
// Where each knuckle is (they lie on an arc), the three bones, how thick the finger is at each joint and at its tip, the way it points when the hand is flat (the
// fingers fan a little), and how its curl leans: bent fingers do not stay parallel, they turn toward the base of the thumb.
// (Bone lengths: Buryanov and Kotiuk 2010, X-rays of 66 adults, the last with the soft tip; breadths: the FAA's hand survey.)
const DEF: Record<CreatorFingerId, FingerDef> = {
  index: { mcp: [-2.85, 9.1, 0], lens: [3.98, 2.24, 1.96], r: [1.02, 0.95, 0.86, 0.72], fan: -5, lean: 0.2 },
  middle: { mcp: [-0.9, 9.5, 0], lens: [4.46, 2.63, 2.14], r: [1.04, 0.97, 0.88, 0.74], fan: -1, lean: 0.06 },
  ring: { mcp: [1.0, 9.1, 0], lens: [4.14, 2.57, 2.13], r: [0.98, 0.91, 0.83, 0.7], fan: 3, lean: -0.08 },
  little: { mcp: [2.75, 8.2, 0], lens: [3.27, 1.81, 1.97], r: [0.86, 0.79, 0.72, 0.62], fan: 8, lean: -0.22 },
}
const THUMB = { cmc: [-2.6, 1.8, 0.8] as V3, lens: [4.62, 3.16, 2.74], r: [1.5, 1.2, 1.12, 0.94] }
// From the wrist to the end of the longest finger, flat.
export const HAND_CM = 19.5

// A bone of a digit: from `a` to `b`, as thick as `ra` and `rb` there, and the way its back faces (a nail is on the back of the last one).
export interface HandBone { a: V3; b: V3; ra: number; rb: number; digit: 'thumb' | CreatorFingerId; i: number; back: V3 }
function fingerBones(id: CreatorFingerId, p: CreatorFinger, cup: number): HandBone[] {
  const d = DEF[id]
  // The ring and little knuckles come forward when the palm cups.
  const fold = id === 'little' ? 1 : id === 'ring' ? 0.45 : 0
  const base: V3 = [d.mcp[0] - fold * cup * 0.25, d.mcp[1] - fold * cup * 0.15, d.mcp[2] + fold * cup * 0.75]
  const a = rad(d.fan + (p.spread ?? 0))
  const d0: V3 = [Math.sin(a), Math.cos(a), 0]
  // The way it curls: out of the palm, leaning across it.
  let c: V3 = unit3([d.lean + fold * cup * -0.12, 0, 1])
  c = unit3(sub3(c, mul3(d0, dot3(c, d0))))
  const dirAt = (t: number): V3 => add3(mul3(d0, Math.cos(rad(t))), mul3(c, Math.sin(rad(t))))
  const backAt = (t: number): V3 => sub3(mul3(d0, Math.sin(rad(t))), mul3(c, Math.cos(rad(t))))
  const out: HandBone[] = []
  let at = base, bend = 0
  const angles = [p.mcp, p.pip, p.dip]
  for (let i = 0; i < 3; i += 1) {
    bend += angles[i]
    const to = add3(at, mul3(dirAt(bend), d.lens[i]))
    out.push({ a: at, b: to, ra: d.r[i], rb: d.r[i + 1], digit: id, i, back: backAt(bend) })
    at = to
  }
  return out
}
function thumbBones(p: CreatorThumb): HandBone[] {
  const o = rad(p.out), f = rad(p.fwd)
  // Its first bone: away from the first finger (out), and out of the palm (forward).
  const m: V3 = unit3([-Math.sin(o) * Math.cos(f), Math.cos(o) * Math.cos(f), Math.sin(f)])
  // It bends toward the fingers: across the palm, the more so the farther forward it has swung (it turns to face them); `twist` turns that further about the
  // first bone (a fist's thumb lies across the fingers).
  const turn = clamp(p.fwd / 70, 0, 1)
  let c: V3 = unit3([1, 0.15, 0.55 - 0.75 * turn])
  c = unit3(sub3(c, mul3(m, dot3(c, m))))
  if (p.twist) { const side = cross3(m, c), t = rad(p.twist); c = add3(mul3(c, Math.cos(t)), mul3(side, Math.sin(t))) }
  const dirAt = (t: number): V3 => add3(mul3(m, Math.cos(rad(t))), mul3(c, Math.sin(rad(t))))
  const backAt = (t: number): V3 => sub3(mul3(m, Math.sin(rad(t))), mul3(c, Math.cos(rad(t))))
  const p1 = add3(THUMB.cmc, mul3(m, THUMB.lens[0]))
  const p2 = add3(p1, mul3(dirAt(p.mcp), THUMB.lens[1]))
  const p3 = add3(p2, mul3(dirAt(p.mcp + p.ip), THUMB.lens[2]))
  return [
    { a: THUMB.cmc, b: p1, ra: THUMB.r[0], rb: THUMB.r[1], digit: 'thumb', i: 0, back: backAt(0) },
    { a: p1, b: p2, ra: THUMB.r[1], rb: THUMB.r[2], digit: 'thumb', i: 1, back: backAt(p.mcp) },
    { a: p2, b: p3, ra: THUMB.r[2], rb: THUMB.r[3], digit: 'thumb', i: 2, back: backAt(p.mcp + p.ip) },
  ]
}
// The bones of a hand shape, the thumb's first: three to a digit.
export function handBones(shape: CreatorHandShape): HandBone[] {
  const cup = clamp(shape.cup ?? 0, 0, 1)
  return [...thumbBones(shape.thumb), ...FINGERS.flatMap(id => fingerBones(id, shape[id], cup))]
}
// The palm: the wrist, under each knuckle, and the heel under the little finger.
interface Ball { c: V3; r: number }
function palmBalls(shape: CreatorHandShape, bones: HandBone[]): Ball[] {
  const cup = clamp(shape.cup ?? 0, 0, 1)
  const k = (i: number) => bones[3 + i * 3].a
  return [
    { c: [-2.5, 0.5, 0.15], r: 1.3 }, { c: [0, 0.3, 0.1], r: 1.4 }, { c: [2.4, 0.6, 0.2 + cup * 0.3], r: 1.3 },
    { c: add3(k(0), [0, -0.4, 0.3]), r: 1.3 }, { c: add3(k(1), [0, -0.4, 0.3]), r: 1.34 }, { c: add3(k(2), [0, -0.4, 0.3]), r: 1.26 }, { c: add3(k(3), [0, -0.35, 0.3]), r: 1.12 },
    { c: [2.8, 3.8, 0.6 + cup * 0.5], r: 1.45 },
  ]
}

// ---- seeing it ----
// How a hand is seen: laid on the picture from its wrist toward where it points (`k`: 1 the right side, -1 the left, mirrored), `scale` the figure's units to a
// centimetre and `wide` how much broader the hand is than an average adult's of its length (a child's, a heavy one). `turn`: about its own length (0 the back
// of the hand to the viewer, 90 its thumb's side, 180 the palm, -90 its little finger's side). `tip`: the fingertips toward the viewer (away: under zero).
export interface HandView { wrist: Pt; toward: Pt; k: 1 | -1; scale: number; wide?: number; turn: number; tip?: number }
type Project = (p: V3) => { at: Pt; depth: number }
function projector(v: HandView): Project {
  const dl = Math.hypot(v.toward[0] - v.wrist[0], v.toward[1] - v.wrist[1]) || 1
  const d: Pt = [(v.toward[0] - v.wrist[0]) / dl, (v.toward[1] - v.wrist[1]) / dl], n: Pt = [v.k * d[1], -v.k * d[0]]
  const cr = Math.cos(rad(v.turn)), sr = Math.sin(rad(v.turn)), cp = Math.cos(rad(v.tip ?? 0)), sp = Math.sin(rad(v.tip ?? 0)), w = v.wide ?? 1
  // Seen from the back of the hand at no turn: what is on the palm's side (z) is farther away.
  return p => {
    const x = p[0] * w, z = p[2] * w
    const x1 = x * cr - z * sr, z1 = x * sr + z * cr
    const y2 = p[1] * cp - z1 * sp, z2 = p[1] * sp + z1 * cp
    return { at: [v.wrist[0] + (d[0] * y2 + n[0] * x1) * v.scale, v.wrist[1] + (d[1] * y2 + n[1] * x1) * v.scale], depth: z2 }
  }
}
// How a hand turns when its pose does not say: hanging at the side it is seen from the thumb's side with some of its back; raised or held out, from the back.
export function handTurn(wrist: Pt, fingertips: Pt): number {
  const l = Math.hypot(fingertips[0] - wrist[0], fingertips[1] - wrist[1]) || 1
  return lerp(18, 62, clamp((fingertips[1] - wrist[1]) / l, 0, 1))
}

// Where each digit's joints are drawn in a view, from where it starts to its tip (the admin's editor puts a handle on each fingertip).
export type Digit = 'thumb' | CreatorFingerId
export function handJoints(shape: CreatorHandShape, v: HandView): Record<Digit, Pt[]> {
  const P = projector(v), bones = handBones(shape)
  const out = {} as Record<Digit, Pt[]>
  for (let d = 0; d < 5; d += 1) { const digit = bones.slice(d * 3, d * 3 + 3); out[digit[0].digit] = [P(digit[0].a).at, ...digit.map(b => P(b.b).at)] }
  return out
}

// ---- flat shapes ----
const SIDES = 12
const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
// The shape round some points (they all turn the same way, which the cutting below and the one path of several shapes rely on).
function hull(pts: Pt[]): Pt[] {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const lo: Pt[] = [], up: Pt[] = []
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q) }
  for (const q of p.slice().reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q) }
  return [...lo.slice(0, -1), ...up.slice(0, -1)]
}
// The outline of some balls seen flat: the shape round all of them.
function blob(P: Project, balls: Ball[], scale: number): Pt[] {
  const pts: Pt[] = []
  for (const b of balls) {
    const c = P(b.c).at
    for (let i = 0; i < SIDES; i += 1) { const t = (i / SIDES) * Math.PI * 2; pts.push([c[0] + Math.cos(t) * b.r * scale, c[1] + Math.sin(t) * b.r * scale]) }
  }
  return hull(pts)
}
// What of one shape is inside another (both from `hull`).
function inside(subject: Pt[], by: Pt[]): Pt[] {
  let out = subject
  for (let i = 0; i < by.length && out.length > 0; i += 1) {
    const a = by[i], b = by[(i + 1) % by.length], from = out
    out = []
    for (let j = 0; j < from.length; j += 1) {
      const p = from[j], q = from[(j + 1) % from.length], sp = cross(a, b, p), sq = cross(a, b, q)
      if (sp >= 0) out.push(p)
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]) }
    }
  }
  return out
}
const area = (p: Pt[]) => { let a = 0; for (let i = 0; i < p.length; i += 1) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1] } return Math.abs(a) / 2 }
const boxOf = (p: Pt[]): [number, number, number, number] => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const q of p) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]) }
  return [x0, y0, x1, y1]
}
const r1 = (n: number) => Math.round(n * 10) / 10
// Several shapes as one path: they turn the same way, so where they overlap they fill as one.
const pathOf = (shapes: Pt[][]) => shapes.map(s => `M${s.map(q => `${r1(q[0])} ${r1(q[1])}`).join('L')}Z`).join('')
// Whether a shape is all inside another.
const within = (a: Pt[], b: Pt[]) => a.every(p => b.every((q, i) => cross(q, b[(i + 1) % b.length], p) >= -1e-6))

// Some shapes drawn as one form: all of it in the shadow tone, and over that what of it is still inside itself when moved toward the light (up and to the left)
// in the base tone. So the shadow is one rim down the side away from the light, with no line where the pieces join.
// (The shadow tone is drawn a hair toward the dark side, so its edge on the lit side is under the base tone's and no line of it shows there.)
function form(shapes: Pt[][], by: number, hair: number): { shadow: string; base: string } {
  let lit: Pt[][] = []
  const boxes = shapes.map(boxOf)
  const dx = -by, dy = -by * 0.45
  shapes.forEach((a, i) => shapes.forEach((b, j) => {
    const A = boxes[i], B = boxes[j]
    if (A[2] < B[0] + dx || B[2] + dx < A[0] || A[3] < B[1] + dy || B[3] + dy < A[1]) return
    const cut = inside(a, b.map(q => [q[0] + dx, q[1] + dy] as Pt))
    if (cut.length >= 3 && area(cut) > 0.05) lit.push(cut)
  }))
  // (A lit piece all inside another adds nothing.)
  lit = lit.filter((a, i) => !lit.some((b, j) => j !== i && within(a, b) && (!within(b, a) || j < i)))
  return { shadow: pathOf(shapes.map(s => s.map(q => [q[0] + hair * 0.91, q[1] + hair * 0.41] as Pt))), base: pathOf(lit) }
}

// A piece of a drawn hand, in the order they are drawn (what is farther first).
export interface HandPiece { d: string; tone: 'base' | 'shadow'; nail?: true }
export interface DrawnHand { pieces: HandPiece[]; box: [number, number, number, number] }

// The hand as flat pieces: the palm (with the ball of the thumb and the web to the first finger), each digit (a digit that folds back over itself is two), and
// a nail on each fingertip whose back faces the viewer.
export function drawHand(shape: CreatorHandShape, v: HandView): DrawnHand {
  const P = projector(v), s = v.scale * (v.wide ?? 1), bones = handBones(shape)
  const depthOf = (pts: V3[]) => pts.reduce((t, p) => t + P(p).depth, 0) / pts.length
  const parts: Array<{ depth: number; pieces: HandPiece[] }> = []
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  const piece = (shapes: Pt[][], by: number): HandPiece[] => {
    for (const sh of shapes) { const b = boxOf(sh); x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]) }
    const f = form(shapes, by, 0.1 * s)
    return f.base ? [{ d: f.shadow, tone: 'shadow' }, { d: f.base, tone: 'base' }] : [{ d: f.shadow, tone: 'shadow' }]
  }

  // The palm: from the wrist to the knuckles with the heel; the ball of the thumb (the thumb's first bone is inside the hand, not a finger that starts at the
  // wrist) and the web from it to the first finger.
  const balls = palmBalls(shape, bones), tb = bones[0]
  const web = (t: number, r: number): Ball => ({ c: lerp3(balls[0].c, balls[3].c, t), r })
  parts.push({
    depth: depthOf(balls.map(b => b.c)),
    pieces: piece([
      blob(P, balls, s),
      blob(P, [{ c: tb.a, r: tb.ra }, { c: tb.b, r: tb.rb * 0.98 }, balls[0], web(0.62, 1.2)], s),
      blob(P, [{ c: tb.b, r: tb.rb * 0.9 }, web(0.62, 1.1), web(0.94, 1.0)], s),
    ], 1.5 * s),
  })

  for (let d = 0; d < 5; d += 1) {
    const digit = bones.slice(d * 3, d * 3 + 3)
    // Bones that do not fold back over the first of them are one form.
    const folded = (a: HandBone, b: HandBone) => dot3(unit3(sub3(a.b, a.a)), unit3(sub3(b.b, b.a))) < 0.05
    let i = 0
    while (i < digit.length) {
      let j = i
      while (j + 1 < digit.length && !folded(digit[i], digit[j + 1])) j += 1
      const run = digit.slice(i, j + 1)
      const pieces = piece(run.map(bn => blob(P, [{ c: bn.a, r: bn.ra }, { c: bn.b, r: bn.rb }], s)), run[0].ra * 0.5 * s)
      const last = run[run.length - 1]
      if (last.i === 2) {
        // A nail, when the back of the last bone faces the viewer.
        const facing = P(last.b).depth - P(add3(last.b, last.back)).depth
        if (facing > 0.35) {
          const dir = unit3(sub3(last.b, last.a)), L = len3(sub3(last.b, last.a)), across = unit3(cross3(dir, last.back))
          const c0 = add3(add3(last.b, mul3(dir, -L * 0.3)), mul3(last.back, last.rb * 0.62))
          const nail: Pt[] = []
          for (let q = 0; q < 10; q += 1) { const t = (q / 10) * Math.PI * 2; nail.push(P(add3(add3(c0, mul3(dir, Math.sin(t) * L * 0.3)), mul3(across, Math.cos(t) * last.rb * 0.7))).at) }
          pieces.push({ d: pathOf([nail]), tone: 'base', nail: true })
        }
      }
      parts.push({ depth: depthOf(run.flatMap(bn => [bn.a, bn.b])), pieces })
      i = j + 1
    }
  }
  parts.sort((a, b) => b.depth - a.depth)
  return { pieces: parts.flatMap(p => p.pieces), box: [x0, y0, x1, y1] }
}

// ---- hand shapes ----
const fp = (mcp: number, pip: number, dip: number, spread = 0): CreatorFinger => (spread ? { mcp, pip, dip, spread } : { mcp, pip, dip })
// A hand at rest by the side: the fingers curl a little more each from the first to the little one, straighter than at rest on a table (their own weight opens
// them), and the thumb lies beside the first finger. The hand of a pose that names none, and of a library with no hand shapes.
export const RESTING: CreatorHandShape = {
  id: 'relaxed', name: 'Relaxed', cup: 0.25, thumb: { out: 9, fwd: 16, mcp: 10, ip: 12 }, index: fp(12, 20, 9), middle: fp(16, 26, 11), ring: fp(20, 30, 13), little: fp(24, 32, 13),
}
// The starter set's hand shapes: the five a pose needs most, and three for a hand that rests on something.
export function starterHands(): CreatorHandShape[] {
  return [
    RESTING,
    { id: 'open', name: 'Open', thumb: { out: 48, fwd: 10, mcp: 4, ip: 4 }, index: fp(2, 4, 3, -7), middle: fp(1, 3, 3, -1), ring: fp(2, 4, 3, 4), little: fp(3, 6, 4, 10) },
    { id: 'fist', name: 'Fist', cup: 0.8, thumb: { out: 10, fwd: 36, mcp: 30, ip: 42, twist: 9.7 }, index: fp(80, 100, 56), middle: fp(82, 102, 58), ring: fp(84, 102, 58), little: fp(84, 100, 56) },
    { id: 'pointing', name: 'Pointing', cup: 0.7, thumb: { out: 10, fwd: 38, mcp: 30, ip: 42, twist: 10.6 }, index: fp(4, 4, 3), middle: fp(82, 102, 58), ring: fp(84, 102, 58), little: fp(84, 100, 56) },
    // Closed round a handle about three centimetres thick lying slantwise across the palm (how a hilt or a tool is held): each finger bent until it would touch.
    { id: 'gripping', name: 'Gripping', cup: 0.6, thumb: { out: 34, fwd: 76, mcp: 50, ip: 60, twist: 44.8 }, index: fp(54, 98, 14, -3), middle: fp(86, 82, 14), ring: fp(86, 82, 14, 2), little: fp(86, 70, 14, 5) },
    // Flat, the fingers together: a hand laid on a table, a hip or someone's shoulder.
    { id: 'flat', name: 'Flat', cup: 0.1, thumb: { out: 26, fwd: 14, mcp: 6, ip: 6 }, index: fp(4, 5, 3, 3), middle: fp(4, 5, 3), ring: fp(4, 6, 4, -2), little: fp(5, 8, 5, -5) },
    // Curled loosely, as a hand lies on a knee or in a lap.
    { id: 'curled', name: 'Curled', cup: 0.3, thumb: { out: 28, fwd: 34, mcp: 16, ip: 14 }, index: fp(30, 38, 18), middle: fp(36, 42, 22), ring: fp(42, 46, 24), little: fp(46, 48, 24) },
    { id: 'spread', name: 'Fingers spread', thumb: { out: 62, fwd: 6, mcp: 0, ip: 2 }, index: fp(-4, 3, 2, -15), middle: fp(-4, 2, 2, -3), ring: fp(-4, 3, 2, 9), little: fp(-3, 4, 3, 22) },
  ]
}
// The hand shape a pose's hand names, else a hand at rest.
export function handShapeOf(hands: CreatorHandShape[] | undefined, hand: CreatorPoseHand | undefined): CreatorHandShape {
  return (hand && hands?.find(h => h.id === hand.shape)) || hands?.find(h => h.id === RESTING.id) || RESTING
}
