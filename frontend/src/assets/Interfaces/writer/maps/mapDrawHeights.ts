import type { MapShape, MapUnits } from '../../../../api/types'
import { spotAt } from './mapContours'
import { flatten } from './mapShapes'
import type { MapThemeDef } from './mapThemes'
import { formatHeight } from './mapUnits'
import type { MapView } from './mapView'

// Drawing the heights (Setting and Timeline ST8), in the Heights view (and while a contour or a spot height is drawn or chosen): each contour as a brown
// line with its height written on it (at its top, or wherever no other label is), each spot height as a dot and a cross with its height (and its name). Those taken from the map above are
// drawn fainter. The colour is the map's, like the rivers' blue: maps are drawn in their own colours, whatever the page's theme.

export const CONTOUR_COLOUR = '#7a5232'
const FAINT = 0.45

// The boxes the labels already drawn take on the canvas, so the next one is put where it is free (or left out).
type Box = { x0: number; y0: number; x1: number; y1: number }
const free = (taken: Box[], b: Box) => !taken.some(o => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0)

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, theme: MapThemeDef, align: CanvasTextAlign, baseline: CanvasTextBaseline) {
  ctx.font = `600 10px ${theme.font}`
  ctx.textAlign = align
  ctx.textBaseline = baseline
  ctx.lineJoin = 'round'
  ctx.lineWidth = 3
  ctx.strokeStyle = theme.halo
  ctx.strokeText(text, x, y)
  ctx.fillStyle = CONTOUR_COLOUR
  ctx.fillText(text, x, y)
}

const ringOf = (s: MapShape, view: MapView) => flatten(s).map(p => ({ x: view.x + p.x * view.zoom, y: view.y + p.y * view.zoom }))

function drawContourLine(ctx: CanvasRenderingContext2D, ring: Array<{ x: number; y: number }>) {
  if (ring.length < 3) return
  ctx.beginPath()
  ring.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
  ctx.closePath()
  ctx.strokeStyle = CONTOUR_COLOUR
  ctx.lineWidth = 1.4
  ctx.stroke()
}

// A contour's height on its line, when it is big enough on the canvas to carry it: at its top, else its bottom, left or right, wherever no label is.
function labelContour(ctx: CanvasRenderingContext2D, s: MapShape, ring: Array<{ x: number; y: number }>, theme: MapThemeDef, units: MapUnits | undefined, taken: Box[]) {
  if (ring.length < 3) return
  const xs = ring.map(p => p.x)
  if (Math.max(...xs) - Math.min(...xs) < 24) return
  const text = formatHeight(s.contour!.height, units)
  ctx.font = `600 10px ${theme.font}`
  const w = ctx.measureText(text).width
  const pick = (better: (a: { x: number; y: number }, b: { x: number; y: number }) => boolean) => ring.reduce((a, b) => (better(b, a) ? b : a))
  const spots = [pick((a, b) => a.y < b.y), pick((a, b) => a.y > b.y), pick((a, b) => a.x < b.x), pick((a, b) => a.x > b.x)]
  for (const at of spots) {
    const box = { x0: at.x - w / 2 - 2, y0: at.y - 7, x1: at.x + w / 2 + 2, y1: at.y + 7 }
    if (!free(taken, box)) continue
    taken.push(box)
    label(ctx, text, at.x, at.y, theme, 'center', 'middle')
    return
  }
}

function drawSpot(ctx: CanvasRenderingContext2D, s: MapShape, view: MapView, theme: MapThemeDef, units: MapUnits | undefined, taken: Box[]) {
  const m = spotAt(s)
  const x = view.x + m.x * view.zoom, y = view.y + m.y * view.zoom
  ctx.strokeStyle = CONTOUR_COLOUR
  ctx.fillStyle = CONTOUR_COLOUR
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(x - 4, y - 4); ctx.lineTo(x + 4, y + 4)
  ctx.moveTo(x + 4, y - 4); ctx.lineTo(x - 4, y + 4)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x, y, 1.8, 0, Math.PI * 2)
  ctx.fill()
  const height = formatHeight(s.contour!.height, units)
  const text = s.name ? `${s.name} · ${height}` : height
  ctx.font = `600 10px ${theme.font}`
  taken.push({ x0: x - 5, y0: y - 7, x1: x + 9 + ctx.measureText(text).width, y1: y + 7 })
  label(ctx, text, x + 7, y, theme, 'left', 'middle')
}

// The contours and spot heights of a map (`own`) and those taken from the map above (`above`, fainter).
export function drawHeights(ctx: CanvasRenderingContext2D, own: MapShape[], above: MapShape[], view: MapView, theme: MapThemeDef, units: MapUnits | undefined) {
  if (own.length === 0 && above.length === 0) return
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  // The map's own labels first (its spot heights, then its contours), then those from above where there is room.
  const taken: Box[] = []
  const rings = new Map<MapShape, Array<{ x: number; y: number }>>()
  for (const [list, alpha] of [[above, FAINT], [own, 1]] as const) {
    ctx.globalAlpha = alpha
    for (const s of list) if (s.contour && !s.contour.spot) { const r = ringOf(s, view); rings.set(s, r); drawContourLine(ctx, r) }
  }
  for (const [list, alpha] of [[own, 1], [above, FAINT]] as const) {
    ctx.globalAlpha = alpha
    for (const s of list) if (s.contour?.spot) drawSpot(ctx, s, view, theme, units, taken)
    for (const s of list) if (s.contour && !s.contour.spot) labelContour(ctx, s, rings.get(s) ?? [], theme, units, taken)
  }
  ctx.restore()
}
