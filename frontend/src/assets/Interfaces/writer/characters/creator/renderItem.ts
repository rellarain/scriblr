import type { CreatorItemPicture } from '../../../../../api/types'
import { outline, shade, type OutlinePoint } from './geometry'

// An item's picture drawn (C2d): its shapes on a 64-unit square, each the item's colour (the writer's, else the picture's own first) or the shape's fixed colour, as its
// base or its one shadow tone. Pure, so the Items library, an inventory and a list all draw the same.

export const ITEM_BOX = 64
export interface DrawnItem { shapes: Array<{ d: string; fill: string }> }

const HEX = /^#[0-9a-f]{6}$/i
// The colour an item is drawn in: its own when it has one, else the picture's first.
export function itemColour(picture: Pick<CreatorItemPicture, 'colors'>, colour?: string | null): string {
  return colour && HEX.test(colour) ? colour : picture.colors[0] ?? '#8a8a8a'
}

export function renderItem(picture: CreatorItemPicture, colour?: string | null): DrawnItem {
  const own = itemColour(picture, colour)
  return {
    shapes: picture.shapes.filter(s => s.points.length >= 3).map(s => {
      const base = s.color && HEX.test(s.color) ? s.color : own
      const pts: OutlinePoint[] = s.points.map(p => (p[2] ? [p[0] * ITEM_BOX, p[1] * ITEM_BOX, 1] : [p[0] * ITEM_BOX, p[1] * ITEM_BOX]))
      return { d: outline(pts), fill: s.tone === 'shadow' ? shade(base) : base }
    }),
  }
}
