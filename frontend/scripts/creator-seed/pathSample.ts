// Turning an SVG path into points: how the starter set takes the portrait builder's drawings (paths) into the library's shapes (points that the creator's outline curves
// through). Reads the commands of a path (M, L, H, V, C, S, Q, A, Z, absolute or relative), each subpath a closed outline; `toOutline` keeps the points that matter to
// within a tolerance and marks the sharp turns as corners.

export type Pt = [number, number]
// A point of an outline; a third value 1 makes it a corner (as the creator's shapes have it).
export type OutlinePt = [number, number] | [number, number, 1]

function tokens(d: string): Array<string | number> {
  const out: Array<string | number> = []
  for (const m of d.matchAll(/([MLCSQAZHV])|(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/gi)) out.push(m[1] ?? Number(m[2]))
  return out
}

// An arc (SVG endpoint parameters) as points, after the SVG spec's conversion to a centre.
function arc(p0: Pt, rx: number, ry: number, rot: number, large: number, sweep: number, p1: Pt, step: number): Pt[] {
  if (rx === 0 || ry === 0) return [p1]
  const phi = (rot * Math.PI) / 180, cos = Math.cos(phi), sin = Math.sin(phi)
  const dx = (p0[0] - p1[0]) / 2, dy = (p0[1] - p1[1]) / 2
  const x1 = cos * dx + sin * dy, y1 = -sin * dx + cos * dy
  let rx2 = rx * rx, ry2 = ry * ry
  const lambda = (x1 * x1) / rx2 + (y1 * y1) / ry2
  if (lambda > 1) { const s = Math.sqrt(lambda); rx *= s; ry *= s; rx2 = rx * rx; ry2 = ry * ry }
  const num = Math.max(0, rx2 * ry2 - rx2 * y1 * y1 - ry2 * x1 * x1), den = rx2 * y1 * y1 + ry2 * x1 * x1
  const k = (large === sweep ? -1 : 1) * Math.sqrt(den === 0 ? 0 : num / den)
  const cx1 = (k * rx * y1) / ry, cy1 = (-k * ry * x1) / rx
  const cx = cos * cx1 - sin * cy1 + (p0[0] + p1[0]) / 2, cy = sin * cx1 + cos * cy1 + (p0[1] + p1[1]) / 2
  const ang = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  const t1 = ang(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry)
  let dt = ang((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry)
  if (!sweep && dt > 0) dt -= 2 * Math.PI
  if (sweep && dt < 0) dt += 2 * Math.PI
  const n = Math.max(4, Math.ceil((Math.abs(dt) * Math.max(rx, ry)) / step))
  const out: Pt[] = []
  for (let i = 1; i <= n; i += 1) {
    const t = t1 + (dt * i) / n, ex = rx * Math.cos(t), ey = ry * Math.sin(t)
    out.push([cos * ex - sin * ey + cx, sin * ex + cos * ey + cy])
  }
  out[out.length - 1] = p1
  return out
}

// The outlines of a path, as points about `step` apart along each curve (an outline with fewer than three points is left out). Commands may be absolute or relative
// (lower case); a smooth curve (S) mirrors the control point before it. With `open`, each subpath is the line it draws, not closed (a stroke), kept from two points.
export function samplePath(d: string, step = 1, open = false): Pt[][] {
  const t = tokens(d)
  const outlines: Pt[][] = []
  let cur: Pt[] = []
  let at: Pt = [0, 0], start: Pt = [0, 0]
  let cmd = '', rel = false
  // The second control point of the cubic just drawn (an S mirrors it), or null.
  let lastCtrl: Pt | null = null
  let i = 0
  const num = () => Number(t[i++])
  const P = (): Pt => { const x = num(), y = num(); return rel ? [at[0] + x, at[1] + y] : [x, y] }
  const push = (p: Pt) => { const last = cur[cur.length - 1]; if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-6) cur.push(p) }
  const close = () => {
    if (!open && cur.length > 1 && Math.hypot(cur[0][0] - cur[cur.length - 1][0], cur[0][1] - cur[cur.length - 1][1]) < 1e-6) cur.pop()
    if (cur.length >= (open ? 2 : 3)) outlines.push(cur)
    cur = []
  }
  const curve = (c1: Pt, c2: Pt, end: Pt, cubic: boolean) => {
    const len = Math.hypot(c1[0] - at[0], c1[1] - at[1]) + Math.hypot(c2[0] - c1[0], c2[1] - c1[1]) + Math.hypot(end[0] - c2[0], end[1] - c2[1])
    const n = Math.max(2, Math.ceil(len / step))
    for (let k = 1; k <= n; k += 1) {
      const s = k / n, r = 1 - s
      push(cubic
        ? [r * r * r * at[0] + 3 * r * r * s * c1[0] + 3 * r * s * s * c2[0] + s * s * s * end[0], r * r * r * at[1] + 3 * r * r * s * c1[1] + 3 * r * s * s * c2[1] + s * s * s * end[1]]
        : [r * r * at[0] + 2 * r * s * c1[0] + s * s * end[0], r * r * at[1] + 2 * r * s * c1[1] + s * s * end[1]])
    }
    at = end
  }
  while (i < t.length) {
    if (typeof t[i] === 'string') { const c = String(t[i++]); cmd = c.toUpperCase(); rel = c !== cmd }
    else if (cmd === '') { i += 1; continue }
    const ctrl = lastCtrl
    lastCtrl = null
    if (cmd === 'Z') { close(); at = start; cmd = ''; continue }
    if (cmd === 'M') { close(); at = P(); start = at; push(at); cmd = 'L'; continue }
    if (cmd === 'L') { at = P(); push(at); continue }
    if (cmd === 'H') { const x = num(); at = [rel ? at[0] + x : x, at[1]]; push(at); continue }
    if (cmd === 'V') { const y = num(); at = [at[0], rel ? at[1] + y : y]; push(at); continue }
    if (cmd === 'C') { const c1 = P(), c2 = P(), end = P(); curve(c1, c2, end, true); lastCtrl = c2; continue }
    if (cmd === 'S') { const c1: Pt = ctrl ? [2 * at[0] - ctrl[0], 2 * at[1] - ctrl[1]] : at, c2 = P(), end = P(); curve(c1, c2, end, true); lastCtrl = c2; continue }
    if (cmd === 'Q') { const c1 = P(), end = P(); curve(c1, c1, end, false); continue }
    if (cmd === 'A') {
      const rx = num(), ry = num(), rot = num(), large = num(), sweep = num(), end = P()
      for (const p of arc(at, Math.abs(rx), Math.abs(ry), rot, large, sweep, end, step)) push(p)
      at = end
      continue
    }
    i += 1
  }
  close()
  return outlines
}

// The distance of p from the line through a and b.
function off(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy)
  return len === 0 ? Math.hypot(p[0] - a[0], p[1] - a[1]) : Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / len
}

// The points of an open run that keep its shape to within `eps` (Ramer-Douglas-Peucker), its ends always kept.
export function rdp(list: Pt[], eps: number): Pt[] {
  if (list.length <= 2) return list
  let best = 0, at = 0
  for (let i = 1; i < list.length - 1; i += 1) { const d = off(list[i], list[0], list[list.length - 1]); if (d > best) { best = d; at = i } }
  if (best <= eps) return [list[0], list[list.length - 1]]
  return [...rdp(list.slice(0, at + 1), eps).slice(0, -1), ...rdp(list.slice(at), eps)]
}

// The sharp turns of a closed outline: the points where it turns by more than `deg` degrees within `reach` units either side.
export function corners(pts: Pt[], deg = 45, reach = 0.8): number[] {
  const n = pts.length
  const out: number[] = []
  const away = (i: number, dir: 1 | -1): Pt => {
    let j = i, walked = 0
    for (let s = 0; s < n - 1 && walked < reach; s += 1) { const k = (j + dir + n) % n; walked += Math.hypot(pts[k][0] - pts[j][0], pts[k][1] - pts[j][1]); j = k }
    return pts[j]
  }
  const turn = pts.map((p, i) => {
    const a = away(i, -1), b = away(i, 1)
    const ax = p[0] - a[0], ay = p[1] - a[1], bx = b[0] - p[0], by = b[1] - p[1]
    return Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by)) * (180 / Math.PI)
  })
  // Neighbours over the angle are one turn: the point that turns most stands for them (a run is started where the point before it is under the angle).
  const over = (i: number) => turn[(i + n) % n] > deg
  if (pts.every((_, i) => over(i))) return []
  for (let i = 0; i < n; i += 1) {
    if (!over(i) || over(i - 1)) continue
    let best = i
    for (let j = i; over(j); j = (j + 1) % n) if (turn[j] > turn[best]) best = j
    out.push(best)
  }
  return out.sort((a, b) => a - b)
}

// The indexes an open run of an outline keeps (Ramer-Douglas-Peucker on indexes, the ends always kept).
function rdpIdx(pts: Pt[], idx: number[], eps: number): number[] {
  if (idx.length <= 2) return idx
  let best = 0, at = 0
  const a = pts[idx[0]], b = pts[idx[idx.length - 1]]
  for (let i = 1; i < idx.length - 1; i += 1) { const d = off(pts[idx[i]], a, b); if (d > best) { best = d; at = i } }
  if (best <= eps) return [idx[0], idx[idx.length - 1]]
  return [...rdpIdx(pts, idx.slice(0, at + 1), eps).slice(0, -1), ...rdpIdx(pts, idx.slice(at), eps)]
}

// The distance of p from the segment a-b.
function toSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2))
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t)
}

// The curve the creator draws from kept point i to the next (Catmull-Rom as a cubic Bezier, a corner keeping its sharp turn: geometry.outline), as points along it.
function drawnSegment(K: OutlinePt[], i: number): Pt[] {
  const n = K.length, p0 = K[(i - 1 + n) % n], p1 = K[i], p2 = K[(i + 1) % n], p3 = K[(i + 2) % n]
  const c1 = p1[2] ? p1 : [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
  const c2 = p2[2] ? p2 : [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
  const out: Pt[] = []
  for (let k = 0; k <= 12; k += 1) {
    const s = k / 12, r = 1 - s
    out.push([r * r * r * p1[0] + 3 * r * r * s * c1[0] + 3 * r * s * s * c2[0] + s * s * s * p2[0], r * r * r * p1[1] + 3 * r * r * s * c1[1] + 3 * r * s * s * c2[1] + s * s * s * p2[1]])
  }
  return out
}

// A closed outline as the points the creator's smooth outline needs: its sharp turns kept as corners, simplified, then a point put back wherever the curve the creator
// draws through the kept points strays more than `eps` from the outline (a round curl stays round, not a spike between its ends).
export function toOutline(pts: Pt[], eps: number, cornerDeg = 45): OutlinePt[] {
  const n = pts.length
  if (n <= 4) return pts
  const cs = corners(pts, cornerDeg)
  const isCorner = new Set(cs)
  // The first pass: the runs between corners simplified (with no corner, the outline cut at its farthest pair).
  let cuts = cs
  if (cuts.length === 0) {
    let far = 0, dist = 0
    for (let i = 0; i < n; i += 1) { const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > dist) { dist = d; far = i } }
    cuts = far === 0 ? [0] : [0, far]
  }
  const run = (from: number, to: number) => { const idx: number[] = []; for (let i = from; ; i = (i + 1) % n) { idx.push(i); if (i === to && idx.length > 1) break } return idx }
  let keep = cuts.flatMap((from, k) => rdpIdx(pts, run(from, cuts[(k + 1) % cuts.length]), eps).slice(0, -1))
  keep = [...new Set(keep)].sort((a, b) => a - b)
  const outlineOf = (ks: number[]): OutlinePt[] => ks.map(i => (isCorner.has(i) ? [pts[i][0], pts[i][1], 1] : pts[i]))
  // Put back the point that strays most on each segment that strays, until none does.
  for (let pass = 0; pass < 40; pass += 1) {
    const K = outlineOf(keep)
    const add: number[] = []
    for (let i = 0; i < keep.length; i += 1) {
      const between = run(keep[i], keep[(i + 1) % keep.length]).slice(1, -1)
      if (between.length === 0) continue
      const seg = drawnSegment(K, i)
      let worst = 0, at = -1
      for (const j of between) {
        let d = Infinity
        for (let s = 0; s < seg.length - 1; s += 1) d = Math.min(d, toSegment(pts[j], seg[s], seg[s + 1]))
        if (d > worst) { worst = d; at = j }
      }
      if (worst > eps) add.push(at)
    }
    if (add.length === 0) break
    keep = [...new Set([...keep, ...add])].sort((a, b) => a - b)
  }
  return outlineOf(keep)
}
