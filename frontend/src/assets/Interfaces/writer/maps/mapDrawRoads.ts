import { RIVER_COLOUR } from './mapDrawWater'
import { SURFACE_LOOK, roadOf, type Crossing } from './mapRoads'
import type { MapThemeDef } from './mapThemes'
import type { MapView } from './mapView'

// Drawing where roads cross rivers (Setting and Timeline ST7), over the water and the roads: a bridge is a deck across the river with a rail on each
// side and its wings at the banks; a ford, the road going through the water, its edge stony; a ferry, the road stopping at each bank with a boat between
// and its way across dashed; nothing, the road stopping at the water.

const STONE = '#b9b0a2'
const TIMBER = '#7a5634'

export function drawCrossings(ctx: CanvasRenderingContext2D, crossings: Crossing[], view: MapView, theme: MapThemeDef) {
  if (crossings.length === 0) return
  ctx.save()
  ctx.setLineDash([])
  for (const c of crossings) {
    const roadW = Math.max(1, c.road.width * view.zoom)
    const outer = roadW * 2.4
    // How far the road runs over the water: across the river, longer the more slanting the crossing.
    const sin = Math.abs(c.ux * c.ry - c.uy * c.rx)
    const water = Math.max(2, c.width * view.zoom)
    const half = Math.min(water * 3, water / 2 / Math.max(0.25, sin)) + Math.max(1, roadW * 0.6)
    const x = view.x + c.x * view.zoom, y = view.y + c.y * view.zoom
    if (half * 2 < 3) continue
    const nx = -c.uy, ny = c.ux
    // The rectangle along the road at the crossing, `len` from the middle each way and `wide` across.
    const rect = (len: number, wide: number) => {
      ctx.beginPath()
      ctx.moveTo(x - c.ux * len + nx * wide, y - c.uy * len + ny * wide)
      ctx.lineTo(x + c.ux * len + nx * wide, y + c.uy * len + ny * wide)
      ctx.lineTo(x + c.ux * len - nx * wide, y + c.uy * len - ny * wide)
      ctx.lineTo(x - c.ux * len - nx * wide, y - c.uy * len - ny * wide)
      ctx.closePath()
    }
    const riverColour = c.river.color ?? RIVER_COLOUR
    if (c.kind === 'bridge') {
      const deckHalf = Math.max(2, outer / 2)
      rect(half, deckHalf)
      ctx.fillStyle = STONE
      ctx.fill()
      ctx.strokeStyle = theme.ink
      ctx.lineWidth = Math.max(1, Math.min(2, roadW * 0.25))
      ctx.lineJoin = 'miter'
      // The two rails, along the deck's sides.
      for (const side of [1, -1]) {
        ctx.beginPath()
        ctx.moveTo(x - c.ux * half + nx * deckHalf * side, y - c.uy * half + ny * deckHalf * side)
        ctx.lineTo(x + c.ux * half + nx * deckHalf * side, y + c.uy * half + ny * deckHalf * side)
        ctx.stroke()
        // Its wings at each bank, splayed outward.
        const wing = Math.max(2, deckHalf * 0.7)
        for (const end of [1, -1]) {
          const ex = x + c.ux * half * end + nx * deckHalf * side, ey = y + c.uy * half * end + ny * deckHalf * side
          ctx.beginPath()
          ctx.moveTo(ex, ey)
          ctx.lineTo(ex + (c.ux * end + nx * side) * wing * 0.7, ey + (c.uy * end + ny * side) * wing * 0.7)
          ctx.stroke()
        }
      }
      continue
    }
    // The water over the road where it crosses.
    rect(half - Math.max(1, roadW * 0.6), outer / 2 + 1)
    ctx.fillStyle = riverColour
    ctx.fill()
    if (c.kind === 'ford') {
      const look = SURFACE_LOOK[roadOf(c.road).surface === 'trail' ? 'dirt' : roadOf(c.road).surface as 'paved' | 'cobbled' | 'gravel' | 'dirt']
      rect(half, outer / 2)
      ctx.globalAlpha = 0.5
      ctx.fillStyle = look.fill ?? theme.plate
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.strokeStyle = theme.ink
      ctx.lineWidth = 1
      ctx.setLineDash([2, 2])
      ctx.stroke()
      ctx.setLineDash([])
    } else if (c.kind === 'ferry') {
      ctx.strokeStyle = theme.ink
      ctx.lineWidth = 1
      ctx.setLineDash([3, 3])
      ctx.beginPath()
      ctx.moveTo(x - c.ux * half, y - c.uy * half)
      ctx.lineTo(x + c.ux * half, y + c.uy * half)
      ctx.stroke()
      ctx.setLineDash([])
      const boat = Math.max(2.5, roadW * 0.9)
      rect(boat * 1.6, boat * 0.8)
      ctx.fillStyle = TIMBER
      ctx.fill()
      ctx.strokeStyle = theme.ink
      ctx.stroke()
    }
  }
  ctx.restore()
}
