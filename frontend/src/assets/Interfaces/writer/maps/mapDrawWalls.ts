import type { MapOpening, MapOpeningState, MapShape } from '../../../../api/types'
import { isWall } from './mapOpenings'
import { bezierAt, isClosed, segmentsOf, type Segment } from './mapShapes'
import { allRings } from './mapOutline'
import type { MapThemeDef } from './mapThemes'
import type { MapView } from './mapView'
import { isGap, isRoom, isThickWall, placedOpenings, wallColour, wallGaps, wallThickness, type Gap, type PlacedOpening } from './mapWalls'

// Drawing a building's walls (ST6): thick wall shapes filled with their material, then every wall (rooms' edges and, on a building's plan, wall lines) in
// two passes, an edge in the ink and then the material inside it, so shared walls and walls meeting read as one; then the doors, windows, arches, gates
// and secret doors in their gaps, each as it is at the point of the story shown.

export interface WallScene {
  placed: PlacedOpening[]
  stateOf: (o: MapOpening) => MapOpeningState
}
export const sceneOf = (shapes: MapShape[], stateOf: (o: MapOpening) => MapOpeningState = o => o.state ?? 'closed'): WallScene => ({ placed: placedOpenings(shapes), stateOf })

// Whether a shape is drawn by the walls pass rather than with the other shapes: a room's walls, a thick wall shape, and on a building's plan a wall line.
export const inWallsPass = (s: MapShape, theme: MapThemeDef): boolean => isRoom(s) || isThickWall(s) || (!!theme.plainWalls && isWall(s))

const sx = (view: MapView, x: number) => view.x + x * view.zoom
const sy = (view: MapView, y: number) => view.y + y * view.zoom

// The open stretches of a wall, each a run of pieces drawn as one path (so its corners join); a closed wall without a gap is one ring.
function traceWall(ctx: CanvasRenderingContext2D, shape: MapShape, view: MapView, gaps: Map<number, Gap[]>) {
  const segs = segmentsOf(shape)
  const closed = isClosed(shape)
  type Piece = [Segment, number, number]
  const runs: Piece[][] = []
  let cur: Piece[] = []
  let anyGap = false
  segs.forEach((s, i) => {
    let from = 0
    for (const g of gaps.get(i) ?? []) {
      if (g.to - g.from < 1e-4) continue
      anyGap = true
      if (g.from > from + 1e-4) cur.push([s, from, g.from])
      if (cur.length) runs.push(cur)
      cur = []
      from = Math.max(from, g.to)
    }
    if (from < 1 - 1e-4) cur.push([s, from, 1])
    else { if (cur.length) runs.push(cur); cur = [] }
  })
  if (cur.length) runs.push(cur)
  // On a closed wall the last run goes on into the first when no gap is at the corner where it closes.
  if (closed && anyGap && runs.length > 1) {
    const first = runs[0], last = runs[runs.length - 1]
    if (first[0][0] === segs[0] && first[0][1] === 0 && last[last.length - 1][0] === segs[segs.length - 1] && last[last.length - 1][2] === 1) {
      runs.pop()
      runs[0] = [...last, ...first]
    }
  }
  ctx.beginPath()
  for (const run of runs) {
    run.forEach(([s, a, b], k) => {
      const steps = s.straight ? 1 : 16
      for (let j = 0; j <= steps; j += 1) {
        if (k > 0 && j === 0) continue
        const [x, y] = bezierAt(s, a + ((b - a) * j) / steps)
        if (k === 0 && j === 0) ctx.moveTo(sx(view, x), sy(view, y)); else ctx.lineTo(sx(view, x), sy(view, y))
      }
    })
    if (closed && !anyGap) ctx.closePath()
  }
}

// The walls of the map (rooms, thick wall shapes and, on a building's plan, wall lines), in three passes.
export function drawWalls(ctx: CanvasRenderingContext2D, walls: MapShape[], view: MapView, theme: MapThemeDef, scene: WallScene) {
  if (walls.length === 0) return
  ctx.save()
  ctx.setLineDash([])
  // Thick wall shapes: their material, edged in the ink.
  for (const s of walls) {
    if (!isThickWall(s) || s.points.length < 3) continue
    ctx.beginPath()
    for (const ring of allRings(s)) {
      if (ring.length === 0) continue
      ctx.moveTo(sx(view, ring[0].x), sy(view, ring[0].y))
      for (let i = 1; i < ring.length; i += 1) ctx.lineTo(sx(view, ring[i].x), sy(view, ring[i].y))
      ctx.closePath()
    }
    ctx.fillStyle = wallColour(s.wall)
    ctx.fill('evenodd')
    ctx.strokeStyle = theme.ink
    ctx.lineWidth = 1
    ctx.stroke()
  }
  const bars = walls.filter(s => !isThickWall(s) && s.points.length >= 2)
  const gaps = new Map(bars.map(s => [s.id, wallGaps(s, scene.placed, scene.stateOf)]))
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'
  for (const pass of ['edge', 'material'] as const) {
    for (const s of bars) {
      const w = Math.max(1, wallThickness(s) * view.zoom)
      traceWall(ctx, s, view, gaps.get(s.id)!)
      ctx.strokeStyle = pass === 'edge' ? theme.ink : s.wall ? wallColour(s.wall) : theme.ink
      ctx.lineWidth = pass === 'edge' ? w + 2 : w
      ctx.stroke()
    }
  }
  // The openings each wall holds, as they are.
  for (const s of bars) {
    const w = Math.max(1, wallThickness(s) * view.zoom)
    for (const [seg, list] of gaps.get(s.id)!) {
      const piece = segmentsOf(s)[seg]
      if (!piece) continue
      for (const g of list) if (g.own) drawOpening(ctx, piece, g, view, theme, w, scene.stateOf(g.opening))
    }
  }
  ctx.restore()
}

// One opening in its gap. A door or a secret door has one leaf, a gate two (from each side); closed, a leaf lies across the gap, open it is swung back
// through its arc, locked it has a lock at its middle. A window is a thin double line across, an arch its two jambs. Bricked up, the wall goes on over it
// and is cross-hatched there; a closed secret door is the wall, with a dotted line where it is.
function drawOpening(ctx: CanvasRenderingContext2D, piece: Segment, g: Gap, view: MapView, theme: MapThemeDef, w: number, state: MapOpeningState) {
  const o = g.opening
  const len0 = segmentLength(piece)
  const half = len0 > 0 ? o.width / 2 / len0 : 0
  const mid = (g.from + g.to) / 2
  const [ax, ay] = bezierAt(piece, Math.max(0, mid - half)), [bx, by] = bezierAt(piece, Math.min(1, mid + half))
  const A: [number, number] = [sx(view, ax), sy(view, ay)], B: [number, number] = [sx(view, bx), sy(view, by)]
  const len = Math.hypot(B[0] - A[0], B[1] - A[1])
  if (len < 2) return
  const ux = (B[0] - A[0]) / len, uy = (B[1] - A[1]) / len
  const side = o.flip ? -1 : 1
  const nx = -uy * side, ny = ux * side
  ctx.save()
  ctx.strokeStyle = theme.ink
  ctx.fillStyle = theme.ink
  if (!isGap(o, state)) {
    // The wall goes on: bricked up is cross-hatched across its thickness; a secret door is marked with a dotted line along the wall.
    const hw = w / 2
    ctx.beginPath()
    if (state === 'bricked') {
      ctx.lineWidth = 1
      const steps = Math.max(2, Math.round(len / 5))
      for (let k = 0; k <= steps; k += 1) {
        const px = A[0] + ux * (len * k) / steps, py = A[1] + uy * (len * k) / steps
        ctx.moveTo(px - nx * hw, py - ny * hw); ctx.lineTo(px + ux * hw * 0.8 + nx * hw, py + uy * hw * 0.8 + ny * hw)
      }
      ctx.moveTo(A[0] - nx * hw, A[1] - ny * hw); ctx.lineTo(A[0] + nx * hw, A[1] + ny * hw)
      ctx.moveTo(B[0] - nx * hw, B[1] - ny * hw); ctx.lineTo(B[0] + nx * hw, B[1] + ny * hw)
      ctx.stroke()
    } else {
      ctx.lineWidth = 1
      ctx.setLineDash([2, 3])
      ctx.moveTo(A[0] + nx * (hw + 3), A[1] + ny * (hw + 3)); ctx.lineTo(B[0] + nx * (hw + 3), B[1] + ny * (hw + 3))
      ctx.stroke()
    }
    ctx.restore()
    return
  }
  if (o.kind === 'door' || o.kind === 'secret' || o.kind === 'gate') {
    const leaves: Array<[[number, number], number, number]> = o.kind === 'gate'
      ? [[A, ux, uy], [B, -ux, -uy]]
      : [[A, ux, uy]]
    const leafLen = o.kind === 'gate' ? len / 2 : len
    for (const [[hx, hy], dx, dy] of leaves) {
      const open = state === 'open'
      // Closed: the leaf along the gap; open: swung back across the wall's side, with the arc it swings through.
      const ex = open ? hx + nx * leafLen : hx + dx * leafLen, ey = open ? hy + ny * leafLen : hy + dy * leafLen
      ctx.beginPath()
      ctx.lineWidth = Math.max(1, w * 0.3)
      ctx.moveTo(hx, hy); ctx.lineTo(ex, ey)
      ctx.stroke()
      ctx.beginPath()
      ctx.lineWidth = 1
      ctx.setLineDash([3, 2])
      const a0 = Math.atan2(dy, dx), a1 = Math.atan2(ny, nx)
      const cross = dx * ny - dy * nx
      ctx.arc(hx, hy, leafLen, a0, a1, cross < 0)
      ctx.stroke()
      ctx.setLineDash([])
    }
    if (state === 'locked') {
      // A lock: a small solid square at the middle of the closed leaf.
      const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, r = Math.max(2, Math.min(5, w * 0.45))
      ctx.fillRect(mx - r, my - r, r * 2, r * 2)
    }
  } else if (o.kind === 'window') {
    const off = Math.max(1, w * 0.28)
    ctx.beginPath()
    ctx.lineWidth = 1
    for (const k of [-1, 1]) { ctx.moveTo(A[0] + -uy * off * k, A[1] + ux * off * k); ctx.lineTo(B[0] + -uy * off * k, B[1] + ux * off * k) }
    ctx.moveTo(A[0] - -uy * off, A[1] - ux * off); ctx.lineTo(A[0] + -uy * off, A[1] + ux * off)
    ctx.moveTo(B[0] - -uy * off, B[1] - ux * off); ctx.lineTo(B[0] + -uy * off, B[1] + ux * off)
    ctx.stroke()
  } else {
    const off = Math.max(2, w * 0.8)
    ctx.beginPath()
    ctx.lineWidth = Math.max(1, w * 0.5)
    ctx.moveTo(A[0] - -uy * off, A[1] - ux * off); ctx.lineTo(A[0] + -uy * off, A[1] + ux * off)
    ctx.moveTo(B[0] - -uy * off, B[1] - ux * off); ctx.lineTo(B[0] + -uy * off, B[1] + ux * off)
    ctx.stroke()
  }
  ctx.restore()
}

function segmentLength(s: Segment): number {
  if (s.straight) return Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1])
  let len = 0, [px, py] = s.a
  for (let k = 1; k <= 16; k += 1) { const [x, y] = bezierAt(s, k / 16); len += Math.hypot(x - px, y - py); px = x; py = y }
  return len
}
