import type { CreatorBody, CreatorPoint, CreatorShape } from '../../../../../api/types'
import { widthAt } from './figure'
import { lerp } from './geometry'

// The base body's measurements the starter set draws against (the bare body in starterSet.ts, the clothes in starterClothes.ts): heights down the torso, its half width at
// each height (eased between its stations, as the renderer has it), and a point in the torso's, the neck's or a limb's frame. A garment drawn here follows the body as
// the bare body does: its points are shares of the body's width at their height, so the sliders and the poses carry it.

// Rounded, and never -0 (which the seed file, being JSON, writes as 0).
export const round = (n: number) => Math.round(n * 1000) / 1000 || 0
export const pt = (u: number, v: number, corner = false): CreatorPoint => (corner ? [round(u), round(v), 1] : [round(u), round(v)])
export const shape = (points: CreatorPoint[], tone: 'base' | 'shadow' = 'base', extra: Partial<CreatorShape> = {}): CreatorShape => ({ points, tone, ...extra })

export type TorsoGeo = ReturnType<typeof torsoGeo>

export function torsoGeo(body: CreatorBody) {
  const B = body.below, chin = body.head.chin, H = chin - body.head.top
  const nb = chin + B * body.neck.f
  const crotch = chin + B * body.torso[body.torso.length - 1].f
  const neckTop = chin - H * 0.24
  const y = (f: number) => chin + B * f
  const tv = (yy: number) => (yy - nb) / (crotch - nb)
  const nv = (yy: number) => (yy - neckTop) / (nb - neckTop)
  const st = (id: string) => body.torso.find(t => t.id === id)!
  const widths = [{ y: nb, half: body.torso[0].half }, ...body.torso.map(t => ({ y: y(t.f), half: t.half }))]
  // The torso's half width at a height (the shoulders' above the neck's base, the crotch's below the crotch).
  const halfAt = (yy: number) => {
    if (yy <= widths[0].y) return widths[0].half
    for (let i = 1; i < widths.length; i += 1) if (yy <= widths[i].y) { const u = (yy - widths[i - 1].y) / (widths[i].y - widths[i - 1].y); return lerp(widths[i - 1].half, widths[i].half, (1 - Math.cos(u * Math.PI)) / 2) }
    return widths[widths.length - 1].half
  }
  // A point x units right of the middle at a height, in the torso's frame and in the neck's.
  const tp = (x: number, yy: number, corner = false) => pt(x / halfAt(yy), tv(yy), corner)
  const np = (x: number, yy: number, corner = false) => pt(x / body.neck.half, nv(yy), corner)
  const hipJy = y(body.hip.f)
  const L = body.limbs
  // Where the knee and the ankle are when standing (the legs a little apart).
  const knee = hipJy + L.thigh.length * Math.cos((3.2 * Math.PI) / 180)
  const ankle = knee + L.shin.length * Math.cos((0.6 * Math.PI) / 180)
  return {
    B, chin, H, nb, crotch, neckTop, y, tv, nv, st, halfAt, tp, np,
    S: st('shoulders').half + 6, N: body.neck.half,
    sy: y(st('shoulders').f) - 10, armpit: y(st('chest').f), bust: y(st('bust').f), ribs: y(st('ribs').f), waist: y(st('waist').f), belly: y(st('belly').f), hipY: y(st('hips').f),
    hipW: st('hips').half, hipJx: body.hip.u * st('hips').half, hipJy, knee, ankle,
  }
}

export type LimbId = keyof CreatorBody['limbs']
export const limbHalf = (body: CreatorBody, limb: LimbId) => (v: number) => widthAt(body.limbs[limb].widths, v)

// A limb segment's outline in its frame, `ease(v)` units wider than the limb each side, from v0 to v1, with a round cap at either end or a square end.
export function limbOutline(body: CreatorBody, limb: LimbId, ease: (v: number) => number, v0 = 0, v1 = 1, capA = true, capB = true, steps = 10): CreatorPoint[] {
  const half = limbHalf(body, limb), length = body.limbs[limb].length
  const w = (v: number) => half(v) + ease(v)
  const u = (v: number) => w(v) / half(v)
  const out: CreatorPoint[] = []
  for (let i = 0; i <= steps; i += 1) { const v = lerp(v0, v1, i / steps); out.push(pt(u(v), v, !capB && i === steps)) }
  if (capB) for (let i = 1; i < 10; i += 1) { const a = (Math.PI * i) / 10; out.push(pt(Math.cos(a) * u(v1), v1 + (Math.sin(a) * w(v1)) / length)) }
  for (let i = steps; i >= 0; i -= 1) { const v = lerp(v0, v1, i / steps); out.push(pt(-u(v), v, (!capB && i === steps) || (!capA && i === 0))) }
  if (capA) for (let i = 1; i < 10; i += 1) { const a = Math.PI + (Math.PI * i) / 10; out.push(pt(Math.cos(a) * u(v0), v0 + (Math.sin(a) * w(v0)) / length)) }
  else out[0] = pt(u(v0), v0, true)
  return out
}

// The band of shadow down the side of a limb segment away from the light (the light comes from the upper left: the right of the picture is in shadow): on a right limb
// its outer side, on a left limb its inner side; tapering off at both ends, never cut. At layer `z` (a half layer over the segment's base, so the next segment's round end
// never covers it).
export function limbShadow(body: CreatorBody, limb: LimbId, ease: (v: number) => number, from: number, to: number, z: number, frac = 0.34): CreatorShape[] {
  const half = limbHalf(body, limb)
  const u = (v: number) => (half(v) + ease(v)) / half(v)
  const band = (s: 1 | -1) => {
    const edge: CreatorPoint[] = [], inner: CreatorPoint[] = []
    for (let i = 0; i <= 10; i += 1) {
      const t = i / 10, v = lerp(from, to, t), depth = Math.min(1, t / 0.18, (1 - t) / 0.12)
      edge.push(pt(s * u(v), v))
      if (i > 0 && i < 10) inner.push(pt(s * u(v) * (1 - 2 * frac * depth), v))
    }
    return [...edge, ...inner.reverse()]
  }
  return [shape(band(1), 'shadow', { side: 'R', z }), shape(band(-1), 'shadow', { side: 'L', z })]
}

// One band of shadow down two segments of a limb, through the joint between them (FG1: a limb bends in one piece, so its shadow is not cut at the joint): down
// `a` from `a.from` to its end, and on down `b` to `b.to`, tapering off only at the band's two ends. Its points on `b` are pinned to `b`'s frame, so they keep to
// that segment whatever the body's sliders and the pose's reach make of it. On the side away from the light, as `limbShadow`.
export function chainShadow(
  body: CreatorBody, a: { limb: LimbId; ease: (v: number) => number; from: number }, b: { limb: LimbId; ease: (v: number) => number; to: number }, z: number, frac = 0.34,
): CreatorShape[] {
  const lenA = body.limbs[a.limb].length, lenB = body.limbs[b.limb].length
  const la = lenA * (1 - a.from), lb = lenB * b.to, total = la + lb
  const uOf = (limb: LimbId, ease: (v: number) => number, v: number) => { const h = limbHalf(body, limb)(v); return (h + ease(v)) / h }
  const depth = (t: number) => Math.min(1, t / 0.12, (1 - t) / 0.08)
  const n = 9
  const band = (s: 1 | -1) => {
    type At = { p: CreatorPoint; pin?: { area: LimbId; u: number; v: number } }
    const edge: At[] = [], inner: At[] = []
    for (let i = 0; i <= n; i += 1) {
      const v = lerp(a.from, 1, i / n), u = s * uOf(a.limb, a.ease, v), t = (la * i) / n / total
      edge.push({ p: pt(u, v) })
      if (i > 0) inner.push({ p: pt(u * (1 - 2 * frac * depth(t)), v) })
    }
    for (let i = 1; i <= n; i += 1) {
      const v = lerp(0, b.to, i / n), u = s * uOf(b.limb, b.ease, v), t = (la + (lb * i) / n) / total
      // (Where the point would be on `a`, carried on past its end; the pin is where it is drawn.)
      const on = (uu: number): At => ({ p: pt(uu, 1 + (v * lenB) / lenA), pin: { area: b.limb, u: round(uu), v: round(v) } })
      edge.push(on(u))
      if (i < n) inner.push(on(u * (1 - 2 * frac * depth(t))))
    }
    const all = [...edge, ...inner.reverse()]
    const pins: Record<string, { area: LimbId; u: number; v: number }> = {}
    all.forEach((x, i) => { if (x.pin) pins[String(i)] = x.pin })
    return { points: all.map(x => x.p), pins }
  }
  const R = band(1), L = band(-1)
  return [shape(R.points, 'shadow', { side: 'R', z, pins: R.pins }), shape(L.points, 'shadow', { side: 'L', z, pins: L.pins })]
}

// The band of shadow down the right edge of the torso (or of a garment `ease` units wider), from `top` to `bottom`, tapering off at both ends.
export function torsoShadow(T: TorsoGeo, top: number, bottom: number, ease: (y: number) => number = () => 0, frac = 0.32): CreatorPoint[] {
  const ys = Array.from({ length: 13 }, (_, i) => lerp(top, bottom, i / 12))
  const edge = (yy: number) => T.halfAt(yy) + ease(yy)
  return [
    ...ys.map(yy => T.tp(edge(yy), yy)),
    ...ys.slice(1, -1).reverse().map((yy, i, all) => { const t = 1 - (i + 1) / (all.length + 1); return T.tp(edge(yy) * (1 - frac * Math.min(1, t / 0.2, (1 - t) / 0.25)), yy) }),
  ]
}

// A shape clipped to one side of a line across it (u at or beyond `c` on the side `keep`).
export function clipU(pts: CreatorPoint[], c: number, keep: 1 | -1): CreatorPoint[] {
  const inside = (p: CreatorPoint) => (keep > 0 ? p[0] >= c : p[0] <= c)
  const out: CreatorPoint[] = []
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i], b = pts[(i + 1) % pts.length]
    if (inside(a)) out.push(a)
    if (inside(a) !== inside(b)) { const t = (c - a[0]) / (b[0] - a[0]); out.push(pt(c, lerp(a[1], b[1], t))) }
  }
  return out
}
