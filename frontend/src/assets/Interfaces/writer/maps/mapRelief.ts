import type { XY } from './mapOutline'

// Elevation by contours and spot heights (Setting and Timeline ST8): the land is the ground (the base and biome areas, or the land of the map above)
// changed so that it is at each contour's height along its outline and at each spot height's height at its middle, and smooth between them ("the
// land between the steps is smoothed"). Over a grid of samples, the heights solve Laplace's equation inside the contours (the land rises evenly
// from one contour to the next, and is level inside the innermost, whatever the ground under it does) and the change `u` a screened one outside them (it fades back to the ground beyond the outermost
// contour and round a spot height on its own), with the outlines and spots held. It is worked out on a coarse grid over where the contours and spots
// are (at most RELIEF_SIDE samples a side, so a small hill on a large map keeps its detail), then laid over the map's samples.

export interface ContourLine { rings: XY[][]; height: number }
export interface SpotHeight { x: number; y: number; height: number }
export interface Samples { w: number; h: number; s: number; data: Float32Array }

export const RELIEF_SIDE = 160
const MAX_ITERATIONS = 600
const OMEGA = 1.85

interface Box { x0: number; y0: number; x1: number; y1: number }

function boxOf(contours: ContourLine[], spots: SpotHeight[]): Box | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const c of contours) for (const r of c.rings) for (const p of r) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y) }
  for (const p of spots) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y) }
  return x0 === Infinity ? null : { x0, y0, x1, y1 }
}

const ringArea = (r: XY[]) => { let a = 0; for (let i = 0; i < r.length; i += 1) { const p = r[i], q = r[(i + 1) % r.length]; a += p.x * q.y - q.x * p.y } return Math.abs(a / 2) }

// The map's samples changed by the contours and spot heights (in place). `width` and `height` are the map's size in cells.
export function applyRelief(grid: Samples, contours: ContourLine[], spots: SpotHeight[], width: number, height: number): void {
  const shown = contours.filter(c => c.rings.some(r => r.length >= 3))
  const box = boxOf(shown, spots)
  if (!box) return
  // Where it is worked out: round the contours and spots, with room for the land to fade back to the ground.
  const span = Math.max(box.x1 - box.x0, box.y1 - box.y0, 6, Math.max(width, height) * 0.1)
  const fade = Math.max(1.5, span * 0.08)
  const margin = fade * 3
  const d = { x0: Math.max(0, box.x0 - margin), y0: Math.max(0, box.y0 - margin), x1: Math.min(width, box.x1 + margin), y1: Math.min(height, box.y1 + margin) }
  const dw = Math.max(1e-6, d.x1 - d.x0), dh = Math.max(1e-6, d.y1 - d.y0)
  const cs = Math.min(grid.s, RELIEF_SIDE / Math.max(dw, dh))
  const cw = Math.max(3, Math.round(dw * cs)), ch = Math.max(3, Math.round(dh * cs))
  const sx = cw / dw, sy = ch / dh
  const n = cw * ch
  // The ground at each coarse sample (the nearest of the map's samples).
  const ground = new Float32Array(n)
  for (let j = 0; j < ch; j += 1) {
    for (let i = 0; i < cw; i += 1) {
      const x = d.x0 + (i + 0.5) / sx, y = d.y0 + (j + 0.5) / sy
      const gi = Math.min(grid.w - 1, Math.max(0, Math.floor(x * grid.s))), gj = Math.min(grid.h - 1, Math.max(0, Math.floor(y * grid.s)))
      ground[j * cw + i] = grid.data[gj * grid.w + gi]
    }
  }
  const fixed = new Uint8Array(n)
  const u = new Float32Array(n)
  const inside = new Uint8Array(n)
  // Inside any contour: the land rises evenly between them (no fading there). Each row is filled between the crossings of its middle with a contour's
  // rings (even-odd).
  const xs: number[] = []
  for (const c of shown) {
    for (let j = 0; j < ch; j += 1) {
      const y = d.y0 + (j + 0.5) / sy
      xs.length = 0
      for (const poly of c.rings) {
        for (let e = 0, m = poly.length; e < m; e += 1) {
          const a = poly[e], b = poly[(e + 1) % m]
          if ((a.y <= y) !== (b.y <= y)) xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x))
        }
      }
      xs.sort((a, b) => a - b)
      for (let q = 0; q + 1 < xs.length; q += 2) {
        const from = Math.max(0, Math.ceil((xs[q] - d.x0) * sx - 0.5)), to = Math.min(cw - 1, Math.floor((xs[q + 1] - d.x0) * sx - 0.5))
        for (let i = from; i <= to; i += 1) inside[j * cw + i] = 1
      }
    }
  }
  const hold = (k: number, h: number) => { fixed[k] = 1; u[k] = h - ground[k] }
  // The outlines, larger contours first (a smaller one on the same samples wins).
  const order = [...shown].sort((a, b) => Math.max(...b.rings.map(ringArea)) - Math.max(...a.rings.map(ringArea)))
  for (const c of order) {
    for (const ring of c.rings) {
      for (let e = 0; e < ring.length; e += 1) {
        const a = ring[e], b = ring[(e + 1) % ring.length]
        const steps = Math.max(1, Math.ceil(Math.hypot((b.x - a.x) * sx, (b.y - a.y) * sy) * 2))
        for (let q = 0; q <= steps; q += 1) {
          const x = a.x + ((b.x - a.x) * q) / steps, y = a.y + ((b.y - a.y) * q) / steps
          const i = Math.floor((x - d.x0) * sx), j = Math.floor((y - d.y0) * sy)
          if (i >= 0 && j >= 0 && i < cw && j < ch) hold(j * cw + i, c.height)
        }
      }
    }
  }
  // Spot heights: a little disc each, so a summit is a hill and not a needle.
  const radius = Math.max(0.6, Math.max(cw, ch) * 0.012)
  for (const p of spots) {
    const ci = (p.x - d.x0) * sx - 0.5, cj = (p.y - d.y0) * sy - 0.5
    for (let j = Math.floor(cj - radius); j <= Math.ceil(cj + radius); j += 1) {
      for (let i = Math.floor(ci - radius); i <= Math.ceil(ci + radius); i += 1) {
        if (i < 0 || j < 0 || i >= cw || j >= ch || Math.hypot(i - ci, j - cj) > radius + 0.5) continue
        hold(j * cw + i, p.height)
      }
    }
  }
  // Where the domain stops short of the map's edge, the land is the ground there (no change).
  const openLeft = d.x0 > 0, openTop = d.y0 > 0, openRight = d.x1 < width, openBottom = d.y1 < height
  for (let j = 0; j < ch; j += 1) {
    for (let i = 0; i < cw; i += 1) {
      const k = j * cw + i
      if (fixed[k]) continue
      if ((openLeft && i === 0) || (openTop && j === 0) || (openRight && i === cw - 1) || (openBottom && j === ch - 1)) { fixed[k] = 1; u[k] = 0 }
    }
  }
  // How fast the land fades back to the ground outside the contours (per sample, squared).
  const fadeSamples = Math.max(1.5, fade * Math.min(sx, sy))
  const screen = 1 / (fadeSamples * fadeSamples)
  let scale = 1
  for (let k = 0; k < n; k += 1) if (fixed[k]) scale = Math.max(scale, Math.abs(u[k]))
  const tolerance = scale * 1e-4
  for (let it = 0; it < MAX_ITERATIONS; it += 1) {
    let most = 0
    for (let j = 0; j < ch; j += 1) {
      for (let i = 0; i < cw; i += 1) {
        const k = j * cw + i
        if (fixed[k]) continue
        let sum = 0, count = 0
        // Inside a contour the heights themselves are smoothed (so the land inside the innermost is level at its height, whatever the ground under it
        // does); outside, the change fades back to the ground.
        const into = inside[k] === 1
        const g = into ? ground[k] : 0
        if (i > 0) { sum += u[k - 1] + (into ? ground[k - 1] - g : 0); count += 1 }
        if (i < cw - 1) { sum += u[k + 1] + (into ? ground[k + 1] - g : 0); count += 1 }
        if (j > 0) { sum += u[k - cw] + (into ? ground[k - cw] - g : 0); count += 1 }
        if (j < ch - 1) { sum += u[k + cw] + (into ? ground[k + cw] - g : 0); count += 1 }
        const next = sum / (count + (into ? 0 : screen))
        const change = OMEGA * (next - u[k])
        u[k] += change
        if (Math.abs(change) > most) most = Math.abs(change)
      }
    }
    if (most < tolerance) break
  }
  // Laid over the map's samples in the domain (each its coarse neighbours' change, between them).
  const gi0 = Math.max(0, Math.floor(d.x0 * grid.s)), gi1 = Math.min(grid.w - 1, Math.ceil(d.x1 * grid.s))
  const gj0 = Math.max(0, Math.floor(d.y0 * grid.s)), gj1 = Math.min(grid.h - 1, Math.ceil(d.y1 * grid.s))
  for (let gj = gj0; gj <= gj1; gj += 1) {
    const y = (gj + 0.5) / grid.s
    if (y < d.y0 || y > d.y1) continue
    const fy = Math.min(ch - 1, Math.max(0, (y - d.y0) * sy - 0.5))
    const j0 = Math.floor(fy), j1 = Math.min(ch - 1, j0 + 1), ty = fy - j0
    for (let gi = gi0; gi <= gi1; gi += 1) {
      const x = (gi + 0.5) / grid.s
      if (x < d.x0 || x > d.x1) continue
      const fx = Math.min(cw - 1, Math.max(0, (x - d.x0) * sx - 0.5))
      const i0 = Math.floor(fx), i1 = Math.min(cw - 1, i0 + 1), tx = fx - i0
      const top = u[j0 * cw + i0] * (1 - tx) + u[j0 * cw + i1] * tx
      const bottom = u[j1 * cw + i0] * (1 - tx) + u[j1 * cw + i1] * tx
      grid.data[gj * grid.w + gi] += top * (1 - ty) + bottom * ty
    }
  }
}
