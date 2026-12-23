import type { MapRiverPace, MapShape } from '../../../../api/types'
import { inflowsOf, paceAt, riverOf, riverPath, stretchesOf, widthAt, type Inflow } from './mapRivers'
import { hexToRgb } from './mapThemes'
import type { MapThemeDef } from './mapThemes'
import type { MapView } from './mapView'

// Drawing water (Setting and Timeline ST7): a river as a band that widens from its source to its mouth and below each river that joins it, with banks
// when it is a ribbon; strokes across its rapids and a bar across each waterfall; in the Water view, arrows along it the way it flows (closer where it is
// faster). And the name of a line written along it, following its bends.

export const RIVER_COLOUR = '#3b6ea5'
const WHITE = '#ffffff'

// A colour mixed toward another (0: the first, 1: the second).
function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a), y = hexToRgb(b)
  if (!x || !y) return a
  const c = x.map((v, i) => Math.round(v + (y[i] - v) * t))
  return `#${c.map(v => v.toString(16).padStart(2, '0')).join('')}`
}

interface Drawn { shape: MapShape; px: Array<{ x: number; y: number; w: number; f: number }>; colour: string; ribbon: boolean; length: number }

// A river in pixels: each point of its line with how wide it is there (at least a pixel and a bit, so a thin stream still shows).
function inPixels(shape: MapShape, view: MapView, inflows: Inflow[]): Drawn {
  const path = riverPath(shape)
  const r = riverOf(shape)
  const L = path.length || 1
  const px = path.pts.map(p => ({ x: view.x + p.x * view.zoom, y: view.y + p.y * view.zoom, w: Math.max(1.2, widthAt(r, p.d / L, inflows, L) * view.zoom), f: p.d / L }))
  return { shape, px, colour: shape.color ?? RIVER_COLOUR, ribbon: !!r.ribbon, length: L }
}

// The band along the points, stroked piece by piece (as wide as the river there; pieces of nearly one width stroked together), round where they meet.
function strokeBand(ctx: CanvasRenderingContext2D, px: Drawn['px'], colour: string, extra: number) {
  if (px.length < 2) return
  ctx.strokeStyle = colour
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const q = (w: number) => Math.round(w * 2) / 2
  let width = q((px[0].w + px[1].w) / 2)
  ctx.beginPath()
  ctx.moveTo(px[0].x, px[0].y)
  for (let i = 1; i < px.length; i += 1) {
    const w = q((px[i - 1].w + px[i].w) / 2)
    if (w !== width) {
      ctx.lineWidth = width + extra
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(px[i - 1].x, px[i - 1].y)
      width = w
    }
    ctx.lineTo(px[i].x, px[i].y)
  }
  ctx.lineWidth = width + extra
  ctx.stroke()
}

// Where along the river (in pixels) each fraction of its length is, and the way it runs there.
function atFraction(px: Drawn['px'], f: number): { x: number; y: number; ux: number; uy: number; w: number } | null {
  if (px.length < 2) return null
  let i = 1
  while (i < px.length - 1 && px[i].f < f) i += 1
  const a = px[i - 1], b = px[i]
  const t = b.f > a.f ? Math.max(0, Math.min(1, (f - a.f) / (b.f - a.f))) : 0
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, ux: (b.x - a.x) / len, uy: (b.y - a.y) / len, w: a.w + (b.w - a.w) * t }
}

// The river's length in pixels, from its points.
const pixelLength = (px: Drawn['px']): number => { let s = 0; for (let i = 1; i < px.length; i += 1) s += Math.hypot(px[i].x - px[i - 1].x, px[i].y - px[i - 1].y); return s }

function drawMarks(ctx: CanvasRenderingContext2D, d: Drawn) {
  const r = riverOf(d.shape)
  const stretches = stretchesOf(r).filter(s => s.pace === 'rapids' || s.pace === 'falls')
  if (stretches.length === 0) return
  const total = pixelLength(d.px)
  if (total <= 0) return
  ctx.save()
  ctx.lineCap = 'round'
  for (const s of stretches) {
    if (s.pace === 'rapids') {
      // Short strokes across the water, bowed downstream.
      const from = s.start * total, to = s.end * total
      for (let at = from; at <= to; ) {
        const p = atFraction(d.px, at / total)
        if (!p) break
        const step = Math.max(5, p.w * 0.9)
        if (p.w >= 3) {
          const nx = -p.uy, ny = p.ux, half = p.w * 0.34
          ctx.strokeStyle = WHITE
          ctx.globalAlpha = 0.9
          ctx.lineWidth = Math.max(1, Math.min(2.5, p.w * 0.09))
          ctx.beginPath()
          ctx.moveTo(p.x + nx * half, p.y + ny * half)
          ctx.quadraticCurveTo(p.x + p.ux * p.w * 0.3, p.y + p.uy * p.w * 0.3, p.x - nx * half, p.y - ny * half)
          ctx.stroke()
        }
        at += step
      }
    } else {
      // A bar across the river at each end of a waterfall (one in its middle when it is short).
      const span = (s.end - s.start) * total
      const ats = span > 12 ? [s.start, s.end] : [(s.start + s.end) / 2]
      for (const f of ats) {
        const p = atFraction(d.px, f)
        if (!p) continue
        const nx = -p.uy, ny = p.ux, half = p.w / 2 + Math.max(2, p.w * 0.15)
        ctx.globalAlpha = 1
        ctx.strokeStyle = mix(d.colour, '#000000', 0.55)
        ctx.lineWidth = Math.max(1, p.w * 0.12)
        ctx.beginPath()
        ctx.moveTo(p.x + nx * half + p.ux * Math.max(2, p.w * 0.2), p.y + ny * half + p.uy * Math.max(2, p.w * 0.2))
        ctx.lineTo(p.x - nx * half + p.ux * Math.max(2, p.w * 0.2), p.y - ny * half + p.uy * Math.max(2, p.w * 0.2))
        ctx.stroke()
        ctx.strokeStyle = WHITE
        ctx.lineWidth = Math.max(2, p.w * 0.28)
        ctx.beginPath()
        ctx.moveTo(p.x + nx * half, p.y + ny * half)
        ctx.lineTo(p.x - nx * half, p.y - ny * half)
        ctx.stroke()
      }
    }
  }
  ctx.restore()
}

// How far apart the flow arrows are, in pixels, by the pace of the river there (none on still water).
const ARROW_GAP: Record<MapRiverPace | 'none', number> = { still: 0, slow: 96, steady: 68, fast: 46, rapids: 36, falls: 36, none: 68 }

function drawArrows(ctx: CanvasRenderingContext2D, d: Drawn) {
  const r = riverOf(d.shape)
  const total = pixelLength(d.px)
  if (total < 30) return
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  let at = 24
  while (at < total - 10) {
    const f = at / total
    const pace = paceAt(r, f)?.pace ?? 'none'
    const gap = ARROW_GAP[pace]
    if (gap === 0) { at += 24; continue }
    const p = atFraction(d.px, f)
    if (!p) break
    const s = Math.max(4, Math.min(9, p.w * 0.45))
    const nx = -p.uy, ny = p.ux
    const tip = { x: p.x + p.ux * s * 0.5, y: p.y + p.uy * s * 0.5 }
    const path = () => {
      ctx.beginPath()
      ctx.moveTo(tip.x - p.ux * s + nx * s * 0.65, tip.y - p.uy * s + ny * s * 0.65)
      ctx.lineTo(tip.x, tip.y)
      ctx.lineTo(tip.x - p.ux * s - nx * s * 0.65, tip.y - p.uy * s - ny * s * 0.65)
    }
    path()
    ctx.globalAlpha = 0.55
    ctx.strokeStyle = mix(d.colour, '#000000', 0.6)
    ctx.lineWidth = 3.4
    ctx.stroke()
    path()
    ctx.globalAlpha = 1
    ctx.strokeStyle = WHITE
    ctx.lineWidth = 1.7
    ctx.stroke()
    at += gap
  }
  ctx.restore()
}

// Rivers, together so that one joining another meets it without a bank across the water: the banks of every ribbon first, then the water, then the
// marks of rapids and falls, then (in the Water view) the arrows. `shapes` are the map's shapes, for the rivers that join each one.
export function drawRivers(ctx: CanvasRenderingContext2D, rivers: MapShape[], shapes: MapShape[], view: MapView, opts: { water?: boolean } = {}) {
  const drawn = rivers.filter(s => s.points.length >= 2).map(s => inPixels(s, view, inflowsOf(shapes, s)))
  if (drawn.length === 0) return
  ctx.save()
  ctx.setLineDash([])
  for (const d of drawn) if (d.ribbon) strokeBand(ctx, d.px, mix(d.colour, '#000000', 0.45), Math.max(2, Math.min(5, d.px[0].w * 0.2)))
  for (const d of drawn) strokeBand(ctx, d.px, d.colour, 0)
  for (const d of drawn) drawMarks(ctx, d)
  if (opts.water) for (const d of drawn) drawArrows(ctx, d)
  ctx.restore()
}

// ---- names along lines ----

// A line's name written along it, beside it (a river's in italic, in a deeper shade of its water), at the middle of the part of it on the canvas, so it
// reads left to right whichever way the line was drawn. Left out where the line on the canvas is too short for it.
export function drawLineName(ctx: CanvasRenderingContext2D, name: string, shape: MapShape, view: MapView, theme: MapThemeDef, opts: { river?: boolean; width?: number } = {}) {
  if (!name || shape.points.length < 2 || typeof ctx.measureText !== 'function') return
  const cw = ctx.canvas?.width ?? Infinity, ch = ctx.canvas?.height ?? Infinity
  const pad = 40
  let pts = riverPath(shape).pts.map(p => ({ x: view.x + p.x * view.zoom, y: view.y + p.y * view.zoom }))
  // The part on the canvas (the longest run of points on it).
  const on = (p: { x: number; y: number }) => p.x >= -pad && p.y >= -pad && p.x <= cw + pad && p.y <= ch + pad
  let best: typeof pts = [], run: typeof pts = []
  for (const p of pts) { if (on(p)) run.push(p); else { if (run.length > best.length) best = run; run = [] } }
  if (run.length > best.length) best = run
  pts = best
  if (pts.length < 2) return
  const size = Math.min(15, Math.max(10, 9 + view.zoom * 0.2))
  ctx.save()
  ctx.font = `${opts.river ? 'italic 500' : '600'} ${size}px ${theme.font}`
  const tw = ctx.measureText(name).width
  const lens = [0]
  for (let i = 1; i < pts.length; i += 1) lens.push(lens[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y))
  const total = lens[lens.length - 1]
  if (total < tw + 16) { ctx.restore(); return }
  const at = (s: number) => {
    let i = 1
    while (i < pts.length - 1 && lens[i] < s) i += 1
    const a = pts[i - 1], b = pts[i]
    const t = lens[i] > lens[i - 1] ? Math.max(0, Math.min(1, (s - lens[i - 1]) / (lens[i] - lens[i - 1]))) : 0
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
  }
  const s0 = (total - tw) / 2
  // Reading left to right: the other way along the line when it runs leftward there.
  if (at(s0 + tw).x < at(s0).x) {
    pts = [...pts].reverse()
    for (let i = 0; i < pts.length; i += 1) lens[i] = i === 0 ? 0 : lens[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  }
  const off = (opts.width ?? 0) / 2 + size * 0.75
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 3
  ctx.strokeStyle = theme.halo
  ctx.fillStyle = opts.river ? mix(shape.color ?? RIVER_COLOUR, '#000000', 0.35) : theme.ink
  let acc = 0
  for (const c of name) {
    const w = ctx.measureText(c).width
    const mid = s0 + acc + w / 2
    const a = at(mid - w / 2 - 1), b = at(mid + w / 2 + 1), p = at(mid)
    const angle = Math.atan2(b.y - a.y, b.x - a.x)
    ctx.save()
    ctx.translate(p.x + Math.sin(angle) * off, p.y - Math.cos(angle) * off)
    ctx.rotate(angle)
    ctx.strokeText(c, -w / 2, 0)
    ctx.fillText(c, -w / 2, 0)
    ctx.restore()
    acc += w
  }
  ctx.restore()
}
