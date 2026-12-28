import type { CreatorArea, CreatorJoint, CreatorShape } from '../../../../../api/types'
import { torsoWidth, widthAt, type Figure, type Side } from './figure'
import { clamp, lerp, type Pt } from './geometry'

// Cloth (FG4): how a shape that hugs is drawn. A line between two points of a shape used to curve straight across the picture, so a garment needed a point
// wherever the body's width changed. A shape that hugs is drawn in its body's own terms instead: along a chain (the torso; an arm or a leg through its joints)
// and across it, where a point outside the body's edge keeps its room in units and a point inside it its share of the width. So the line between two points
// follows the body, whatever body it is on, and a garment is a few points.
//
// On the torso cloth can hang: from the widest place above it (the bust, or for a skirt the hips) it falls straight instead of following the body in. Below
// the hips the body's side is the legs' where they are wider, so a skirt rests on the thighs. The band of shadow down a shape's dark side is made from its
// outline; a fold of hanging cloth starts where the cloth comes off the body; and close cloth shows the body's lines under it (the curve under a chest, a belly).

export type Mapper = (u: number, v: number) => Pt

export type Chain = 'head' | 'neck' | 'torso' | 'arm' | 'leg'
const CHAIN_OF: Record<CreatorArea, [Chain, number]> = {
  head: ['head', 0], neck: ['neck', 0], torso: ['torso', 0], upperArm: ['arm', 0], foreArm: ['arm', 1], hand: ['arm', 2], thigh: ['leg', 0], shin: ['leg', 1], foot: ['leg', 2],
}
const AREAS_OF: Record<Chain, CreatorArea[]> = { head: ['head'], neck: ['neck'], torso: ['torso'], arm: ['upperArm', 'foreArm', 'hand'], leg: ['thigh', 'shin', 'foot'] }

// Across a chain (`q`): 0 its middle, 1 the body's edge, and each tenth beyond the edge a unit of room.
export const ROOM = 10
// How far off the body cloth stands before it hangs free of it (units).
const FREE = 2.5
// How close the points of a hugging outline are (units), and how far a point may be from the line that leaves it out.
const STEP = 3.2, FLAT = 0.07

// What a shape says of how it hangs.
export type Cloth = Pick<CreatorShape, 'hang' | 'hangFrom' | 'flare'>
// A place on a chain: along it (`w`: a whole number at each joint) and across it.
export interface On { chain: Chain; w: number; q: number }

export interface Hugger {
  // Where a point of an area's frame is on its chain.
  on: (area: CreatorArea, u: number, v: number) => On
  // How far from the chain's middle a place is (units), and where it is drawn.
  across: (chain: Chain, q: number, w: number, cloth: Cloth) => number
  at: (chain: Chain, q: number, w: number, cloth: Cloth) => Pt
  put: (chain: Chain, across: number, w: number) => Pt
  // The other way (the admin's editor): a place given in an area's plain frame, as the point a hugging shape keeps for it.
  back: (area: CreatorArea, u: number, v: number, cloth: Cloth) => [number, number]
  // Down the torso, where hanging cloth comes off the body (past the end: nowhere).
  free: (cloth: Cloth) => number
  // The length of the chain's segment at a place, as it is drawn.
  length: (chain: Chain, w: number) => number
}

// `legSide`: the outer side of this side's leg at a height of the torso's frame (units from the trunk's middle; 0 where there is no leg).
export function huggerOf(F: Figure, frames: Record<CreatorArea, Mapper>, s: Side, legSide: (v: number) => number): Hugger {
  const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const lens: Record<Chain, number[]> = {
    head: [F.head.chin - F.head.top], neck: [F.neck.base - F.neck.top], torso: [F.crotch - F.neck.base],
    arm: [dist(s.shoulder, s.elbow), dist(s.elbow, s.wrist), dist(s.wrist, s.fingertips)], leg: [dist(s.hip, s.knee), dist(s.knee, s.ankle), dist(s.ankle, s.toe)],
  }
  const seg = (chain: Chain, w: number) => { const all = AREAS_OF[chain], i = clamp(Math.floor(w), 0, all.length - 1); return { i, area: all[i], v: w - i } }
  const ty = (v: number) => lerp(F.neck.base, F.crotch, v)
  const tv = (y: number) => (y - F.neck.base) / ((F.crotch - F.neck.base) || 1)
  const station = (id: string, or: number) => { const t = F.torso.find(x => x.id === id); return t ? tv(t.y) : or }
  const vChest = station('chest', 0.2), vBust = station('bust', 0.25), vWaist = station('waist', 0.6), vHips = station('hips', 0.9)
  // The body's own half width at a place of an area (a limb's two sides have their own).
  const edge = (area: CreatorArea, v: number, side: number): number =>
    area === 'torso' ? torsoWidth(F, ty(v)) : area === 'neck' ? F.neck.half : area === 'head' ? F.head.half : widthAt(F.limbs[area].widths, v, side >= 0 ? 1 : -1)
  // The body's side down the torso's frame: the torso's, and below the hips the leg's where it is wider.
  const own = (v: number) => Math.max(edge('torso', v, 1), v > vHips ? legSide(v) : 0)

  // How much further out than the body's side hanging cloth is at each height: a table down the torso's frame (and on below it, for a skirt or a coat).
  const TABLE = 0.02, N = 140
  const tables = new Map<string, { more: number[]; free: number }>()
  const tableOf = (cloth: Cloth) => {
    const hips = cloth.hangFrom === 'hips', hang = clamp(cloth.hang ?? 0, 0, 1), from = hips ? vWaist : vChest
    // (It flares from the widest place it hangs from: so many units out for each unit down.)
    const flare = clamp(cloth.flare ?? 0, 0, 1) * lens.torso[0], wide = hips ? vHips : vBust
    const key = `${hang}|${from}|${flare}`
    let t = tables.get(key)
    if (!t) {
      const more: number[] = []
      let widest = 0, free = Infinity
      for (let i = 0; i <= N; i += 1) {
        const v = i * TABLE
        if ((hang === 0 && flare === 0) || v < from) { more.push(0); continue }
        const o = own(v)
        widest = Math.max(widest, o)
        const x = (widest - o) * hang + flare * Math.max(0, v - wide)
        if (free === Infinity && x > FREE) free = v
        more.push(x)
      }
      t = { more, free }
      tables.set(key, t)
    }
    return t
  }
  const line = (cloth: Cloth, v: number) => {
    if (!cloth.hang && !cloth.flare) return own(v)
    const { more } = tableOf(cloth), f = clamp(v / TABLE, 0, N), i = Math.min(N - 1, Math.floor(f))
    return own(v) + lerp(more[i], more[i + 1], f - i)
  }

  const on = (area: CreatorArea, u: number, v: number): On => {
    const [chain, i] = CHAIN_OF[area], L = lens[chain]
    // (A point past the end of its segment is on the next one, as far along as the frame carries it.)
    let w = i + v
    if (v > 1 && i + 1 < L.length) w = i + 1 + ((v - 1) * L[i]) / L[i + 1]
    else if (v < 0 && i > 0) w = i + (v * L[i]) / L[i - 1]
    const at = seg(chain, w), side = u >= 0 ? 1 : -1, a = Math.abs(u)
    return { chain, w, q: a <= 1 ? u : side * (1 + ((a - 1) * edge(at.area, at.v, side)) / ROOM) }
  }
  const across = (chain: Chain, q: number, w: number, cloth: Cloth): number => {
    const at = seg(chain, w), side = q >= 0 ? 1 : -1, a = Math.abs(q)
    const E = chain === 'torso' ? line(cloth, at.v) : edge(at.area, at.v, side)
    return a <= 1 ? q * E : side * (E + (a - 1) * ROOM)
  }
  const put = (chain: Chain, x: number, w: number): Pt => { const at = seg(chain, w), e = edge(at.area, at.v, x); return frames[at.area](e ? x / e : 0, at.v) }
  return {
    on, across, put,
    at: (chain, q, w, cloth) => put(chain, across(chain, q, w, cloth), w),
    back: (area, u, v, cloth) => {
      const side = u >= 0 ? 1 : -1, x = Math.abs(u) * edge(area, v, side)
      const o = on(area, side, v), at = seg(o.chain, o.w), e = edge(at.area, at.v, side)
      const E = o.chain === 'torso' ? line(cloth, at.v) : e
      return [side * (x <= E ? x / (E || 1) : 1 + (x - E) / (e || 1)), v]
    },
    free: cloth => tableOf(cloth).free,
    length: (chain, w) => lens[chain][seg(chain, w).i],
  }
}

// A point of a shape as it is placed: where it is drawn, and (a point of a hugging shape that is in an area's frame) its place on its chain.
export interface Node { at: Pt; corner: boolean; on?: On }
// A point of a hugging outline (`corner`: one of the shape's own points, a corner).
export interface Sample { at: Pt; on?: On; corner?: boolean }

// The outline of a shape that hugs, as close points: between two points on one chain the line runs along the chain (smoothly through a point that is not a
// corner); to or from a point that is somewhere else (pinned to the neck, to the face) it runs across the picture as any shape's does.
export function hugOutline(nodes: Node[], hug: Hugger, cloth: Cloth): Sample[] {
  const n = nodes.length, out: Sample[] = []
  const same = (a: Node, b: Node) => !!a.on && !!b.on && a.on.chain === b.on.chain
  // How far apart two places of a chain are, about, as drawn.
  const far = (a: On, b: On) => Math.hypot((b.w - a.w) * hug.length(a.chain, (a.w + b.w) / 2), hug.across(a.chain, b.q, b.w, cloth) - hug.across(a.chain, a.q, a.w, cloth)) || 1e-6
  for (let i = 0; i < n; i += 1) {
    const p0 = nodes[(i - 1 + n) % n], p1 = nodes[i], p2 = nodes[(i + 1) % n], p3 = nodes[(i + 2) % n]
    out.push({ at: p1.at, on: p1.on, ...(p1.corner ? { corner: true } : {}) })
    if (same(p1, p2)) {
      const A = p1.on!, B = p2.on!, chain = A.chain, d = far(A, B)
      // The curve's handles. Through a point the curve heads the way from the point before it to the point after it, so beside a long stretch it runs on
      // straight (a sleeve's side into its cap); each handle is a third of its own stretch long, so a short stretch beside a long one never overshoots.
      const handle = (at: On, before: On | null, after: On | null, to: 1 | -1): [number, number] => {
        if (!before || !after) return [at.q, at.w]
        const k = Math.min(0.5, (to === 1 ? far(at, after) : far(before, at)) / (3 * far(before, after))) * to
        return [at.q + (after.q - before.q) * k, at.w + (after.w - before.w) * k]
      }
      const c1 = handle(A, p1.corner ? null : same(p0, p1) ? p0.on! : null, B, 1)
      const c2 = handle(B, A, p2.corner ? null : same(p2, p3) ? p3.on! : null, -1)
      const steps = clamp(Math.ceil(d / STEP), 1, 120)
      for (let j = 1; j < steps; j += 1) {
        const t = j / steps, s = 1 - t
        const q = s * s * s * A.q + 3 * s * s * t * c1[0] + 3 * s * t * t * c2[0] + t * t * t * B.q
        const w = s * s * s * A.w + 3 * s * s * t * c1[1] + 3 * s * t * t * c2[1] + t * t * t * B.w
        out.push({ at: hug.at(chain, q, w, cloth), on: { chain, q, w } })
      }
    } else {
      const a = p1.at, b = p2.at, d = Math.hypot(b[0] - a[0], b[1] - a[1])
      const by = (from: Pt, to: Pt) => Math.min(0.5, d / (3 * (Math.hypot(to[0] - from[0], to[1] - from[1]) || 1e-6)))
      const c1: Pt = p1.corner ? a : [a[0] + (b[0] - p0.at[0]) * by(p0.at, b), a[1] + (b[1] - p0.at[1]) * by(p0.at, b)]
      const c2: Pt = p2.corner ? b : [b[0] - (p3.at[0] - a[0]) * by(a, p3.at), b[1] - (p3.at[1] - a[1]) * by(a, p3.at)]
      const steps = clamp(Math.ceil(d / STEP), 1, 60)
      for (let j = 1; j < steps; j += 1) {
        const t = j / steps, s = 1 - t
        out.push({ at: [s * s * s * a[0] + 3 * s * s * t * c1[0] + 3 * s * t * t * c2[0] + t * t * t * b[0], s * s * s * a[1] + 3 * s * s * t * c1[1] + 3 * s * t * t * c2[1] + t * t * t * b[1]] })
      }
    }
  }
  return out
}

// Close points as a path: the points a straight line can stand for are left out.
export function thin(pts: Pt[], flat = FLAT): Pt[] {
  if (pts.length < 4) return pts
  const out: Pt[] = [pts[0]]
  let from = 0
  for (let i = 2; i <= pts.length; i += 1) {
    // Can the line from `from` to `i` stand for every point between them?
    const a = pts[from], b = pts[i % pts.length], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy)
    let ok = len > 0
    for (let j = from + 1; ok && j < i; j += 1) ok = Math.abs((pts[j][0] - a[0]) * dy - (pts[j][1] - a[1]) * dx) / len <= flat
    if (!ok) { out.push(pts[i - 1]); from = i - 1 }
  }
  return out
}
const r1 = (n: number) => Math.round(n * 10) / 10
export const pathOf = (pts: Pt[]): string => (pts.length < 3 ? '' : `M${pts.map(p => `${r1(p[0])} ${r1(p[1])}`).join('L')}Z`)

// The band of shadow down a hugging shape's side away from the light (`dark`: 1 the chain's outer side, -1 its inner): the stretch of its outline that runs
// along the chain on that side, and in from it by a share of the width. An end that is a corner of the shape (a hem, a cuff) is cut there, the band as deep
// as anywhere and following the hem in; any other end tapers off. None for a shape with no such side.
export function bandOf(samples: Sample[], dark: 1 | -1, hug: Hugger, cloth: Cloth): Pt[] | null {
  const n = samples.length
  let most = 0
  for (const s of samples) if (s.on) most = Math.max(most, s.on.q * dark)
  if (most < 0.6) return null
  const x = (s: Sample) => hug.across(s.on!.chain, s.on!.q, s.on!.w, cloth)
  const edge = samples.map((s, i) => {
    if (!s.on || s.on.q * dark < 0.6) return false
    // (The top of a leg is inside the seat of what is worn on it: its shadow starts a little way down. A sleeve's starts at the shoulder, not over its cap.)
    if (s.on.w < (s.on.chain === 'leg' ? 0.2 : s.on.chain === 'arm' ? 0 : -1)) return false
    const on = s.on
    const runs = (o: Sample) => o.on?.chain === on.chain && Math.abs(o.on.w - on.w) * hug.length(on.chain, on.w) >= Math.abs(x(o) - x(s)) * 0.7
    return runs(samples[(i + 1) % n]) || runs(samples[(i - 1 + n) % n])
  })
  // The longest run of them (the outline is a ring).
  let best = -1, bestLen = 0
  for (let i = 0; i < n; i += 1) {
    if (!edge[i] || edge[(i - 1 + n) % n]) continue
    let len = 0
    while (len < n && edge[(i + len) % n]) len += 1
    if (len > bestLen) { best = i; bestLen = len }
  }
  if (best < 0 && edge[0]) { best = 0; bestLen = n }
  if (bestLen < 4) return null
  const run = Array.from({ length: bestLen }, (_, j) => samples[(best + j) % n])
  const along: number[] = [0]
  for (let j = 1; j < run.length; j += 1) along.push(along[j - 1] + Math.hypot(run[j].at[0] - run[j - 1].at[0], run[j].at[1] - run[j - 1].at[1]))
  const total = along[along.length - 1]
  if (total < 14) return null
  const chain = run[0].on!.chain, share = chain === 'torso' ? 0.32 : 0.68
  const cutA = !!run[0].corner, cutB = !!run[run.length - 1].corner
  const inner: Pt[] = []
  for (let j = cutA ? 0 : 1; j < run.length - (cutB ? 0 : 1); j += 1) {
    const t = along[j] / total, depth = Math.min(1, cutA ? 1 : t / 0.15, cutB ? 1 : (1 - t) / 0.12), o = run[j].on!
    inner.push(hug.put(o.chain, x(run[j]) * (1 - share * depth), o.w))
  }
  // Past an end that is cut: on along the outline (the hem) as far in as the band is deep.
  const past = (from: number, step: 1 | -1, limit: number): Pt[] => {
    const out: Pt[] = []
    for (let j = 1; j < n; j += 1) {
      const s = samples[(from + step * j + n * n) % n]
      if (!s.on || s.on.chain !== chain || x(s) * dark < limit) break
      out.push(s.at)
    }
    return out
  }
  const before = cutA ? past(best, -1, x(run[0]) * dark * (1 - share)).reverse() : []
  const after = cutB ? past(best + bestLen - 1, 1, x(run[run.length - 1]) * dark * (1 - share)) : []
  return [...before, ...run.map(s => s.at), ...after, ...inner.reverse()]
}

// How far a joint of one side is turned from hanging straight down (degrees, positive away from the body's middle).
const ENDS: Record<CreatorJoint, [keyof Side, keyof Side]> = {
  shoulder: ['shoulder', 'elbow'], elbow: ['elbow', 'wrist'], wrist: ['wrist', 'fingertips'], hip: ['hip', 'knee'], knee: ['knee', 'ankle'], ankle: ['ankle', 'toe'],
}
export function turnOf(s: Side, joint: CreatorJoint, k: 1 | -1): number {
  const [a, b] = ENDS[joint]
  return (Math.atan2(k * (s[b][0] - s[a][0]), s[b][1] - s[a][1]) * 180) / Math.PI
}
// Whether a shape that is drawn only while a joint is turned so far is drawn now (either way from hanging counts).
export function turned(when: NonNullable<CreatorShape['when']>, s: Side, k: 1 | -1): boolean {
  const by = Math.abs(turnOf(s, when.joint, k))
  return (when.from == null || by >= when.from) && (when.to == null || by < when.to)
}

// The body's lines that show under close cloth, on one side of the torso: the curve under a chest, a belly's (a pregnant one's rounder and lower). Each a thin
// crescent, as points of the picture; `torso` is that side's frame, and only a line the cloth covers from `top` to `bottom` (along the torso's frame) is given.
// (`chestOnly`: cloth that is close over the chest and hangs from the hips shows no belly.)
export function bodyLines(F: Figure, torso: Mapper, top: number, bottom: number, chestOnly = false): Pt[][] {
  const st = (id: string) => F.torso.find(t => t.id === id)
  const bust = st('bust'), ribs = st('ribs'), waist = st('waist'), belly = st('belly'), hips = st('hips')
  if (!bust || !ribs || !waist || !belly || !hips) return []
  const span = (F.crotch - F.neck.base) || 1
  const at = (x: number, y: number): Pt => torso(x / (torsoWidth(F, y) || 1), (y - F.neck.base) / span)
  const out: Pt[][] = []
  // An arc of an ellipse from one angle to another (degrees, down from the picture's right), `thick` at its thickest (where `full` is 1). `part`: an arc
  // that runs down to its lowest point is drawn as far as the cloth covers it (a short top has the sides of a belly's curve, what is worn below it the rest).
  const arc = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, thick: number, full: (a: number) => number, part = false) => {
    const yTop = F.neck.base + top * span, yBottom = F.neck.base + bottom * span
    let from = a0, to = a1
    if (part) {
      const angle = (y: number) => (Math.asin(clamp((y - cy) / (ry || 1), -1, 1)) * 180) / Math.PI
      from = Math.max(a0, angle(yTop))
      if (yBottom < cy + ry) to = Math.min(a1, angle(yBottom))
      if (to - from < 15) return
    } else if (cy < yTop || cy + ry > yBottom) return
    const edge: Pt[] = [], inner: Pt[] = []
    for (let i = 0; i <= 12; i += 1) {
      const deg = lerp(from, to, i / 12), a = (deg * Math.PI) / 180, t = thick * Math.max(0, full(deg))
      edge.push(at(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry))
      inner.push(at(cx + Math.cos(a) * (rx - t), cy + Math.sin(a) * (ry - t)))
    }
    out.push([...edge, ...inner.reverse()])
  }
  const { chest, fat, pregnant } = F.forms
  if (chest > 0.15) {
    const r = bust.half * (0.36 + chest * 0.1)
    arc(bust.half * 0.47, bust.y + chest * 5 + fat * 3, r, r * (0.8 + chest * 0.2), 5, 160, 1.6 + chest * 2.4, a => Math.sin((Math.PI * (a - 5)) / 155))
  }
  // (A belly's line is one curve across the middle: each side draws its half, a little past the middle.)
  if (chestOnly) return out
  if (pregnant > 0) arc(0, belly.y - 14, belly.half * 0.86, (hips.y - waist.y) * 0.62, 12, 93, 5 * pregnant, a => Math.sin((Math.PI * (a - 12)) / 156), true)
  else if (fat > 0.55) arc(0, belly.y - 6 + fat * 5, belly.half * 0.78, (hips.y - ribs.y) * (0.3 + fat * 0.06), 18, 93, 1.4 + fat * 1.5, a => Math.sin((Math.PI * (a - 18)) / 144), true)
  return out
}
