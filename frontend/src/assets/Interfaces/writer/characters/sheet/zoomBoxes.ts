import type { CharacterLibrary, CreatorCategory } from '../../../../../api/types'
import type { Box, Drawing } from '../creator/render'

// The boxes behind the zoomed figure (R3; the board's section 2): where each area is on the figure, worked out from what is drawn. First the general areas (the
// body, the face, the hair, the clothes); then, in one of them, its specific areas (the eyes, the nose, a top). An area with nothing drawn has no box. Pure.

export interface AreaBox { id: string; name: string; box: Box; side: 'L' | 'R'; at: number }

// The box around the shapes of some parts (every number pair of their outlines).
function around(d: Drawing, of: (part: string) => boolean): Box | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const s of d.shapes) {
    if (!of(s.part)) continue
    const n = s.d.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? []
    for (let i = 0; i + 1 < n.length; i += 2) { if (n[i] < x0) x0 = n[i]; if (n[i] > x1) x1 = n[i]; if (n[i + 1] < y0) y0 = n[i + 1]; if (n[i + 1] > y1) y1 = n[i + 1] }
  }
  return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}
const pad = (b: Box, p: number): Box => ({ x: b.x - p, y: b.y - p, w: b.w + 2 * p, h: b.h + 2 * p })

export function zoomBoxes(lib: Pick<CharacterLibrary, 'parts'>, d: Drawing): { general: AreaBox[]; specific: Record<string, AreaBox[]> } {
  const catOf = new Map(lib.parts.map(p => [p.id, p.category]))
  const of = (...cats: CreatorCategory[]) => (part: string) => cats.includes(catOf.get(part) as CreatorCategory)
  const box = (id: string, name: string, b: Box | null, side: 'L' | 'R', at: number, by = 2): AreaBox[] => (b ? [{ id, name, box: pad(b, by), side, at }] : [])
  const face = around(d, of('eyes', 'brows', 'nose', 'mouth'))
  const general = [
    ...box('body', 'Body', d.box, 'L', 0.42, 4), ...box('hair', 'Hair', around(d, of('hair', 'facialHair')), 'R', 0.2, 3), ...box('face', 'Face', face, 'L', 0.5, 9),
    ...box('clothes', 'Clothes', around(d, of('top', 'bottom', 'dress', 'outer', 'shoes')), 'R', 0.3, 5),
  ]
  const specific: Record<string, AreaBox[]> = {
    face: [
      ...box('face-shape', 'Face shape', around(d, of('head')), 'L', 0.9), ...box('brows', 'Brows', around(d, of('brows')), 'L', 0.5, 1.2), ...box('eyes', 'Eyes', around(d, of('eyes')), 'R', 0.5, 1.5),
      ...box('nose', 'Nose', around(d, of('nose')), 'L', 0.5, 1.5), ...box('mouth', 'Mouth', around(d, of('mouth')), 'R', 0.5, 1.5), ...box('ears', 'Ears', around(d, of('ears')), 'R', 0.85, 1),
      ...box('marks', 'Marks', around(d, of('marks')), 'R', 0.3, 1.5),
    ],
    hair: [...box('hairstyle', 'Hairstyle', around(d, of('hair')), 'R', 0.2, 3), ...box('facial-hair', 'Facial hair', around(d, of('facialHair')), 'L', 0.6, 2)],
    clothes: [
      ...box('outerwear', 'Outerwear', around(d, of('outer')), 'L', 0.18, 4), ...box('top', 'Top', around(d, of('top')), 'R', 0.3, 2), ...box('dress', 'Dress', around(d, of('dress')), 'R', 0.4, 2),
      ...box('bottoms', 'Bottoms', around(d, of('bottom')), 'L', 0.5, 2), ...box('shoes', 'Shoes', around(d, of('shoes')), 'R', 0.6, 2),
    ],
    accessories: box('accessories', 'Accessories', around(d, of('accessory')), 'R', 0.3, 2),
    body: [],
  }
  return { general, specific }
}
// The part of the figure to show for a general area: the head for the face and the hair (with room around it), the whole figure otherwise.
export function viewOf(d: Drawing, set: string | null, boxes: AreaBox[]): Box {
  const whole = pad(d.box, 10)
  if (set !== 'face' && set !== 'hair') return whole
  const all = boxes.map(b => b.box)
  if (all.length === 0) return whole
  const x0 = Math.min(...all.map(b => b.x)), y0 = Math.min(...all.map(b => b.y)), x1 = Math.max(...all.map(b => b.x + b.w)), y1 = Math.max(...all.map(b => b.y + b.h))
  const b = pad({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, 6)
  // (Never taller than the figure, and at least as tall as it is wide, so the labels have room.)
  const h = Math.min(whole.h, Math.max(b.h, b.w * 0.9))
  return { x: b.x, y: b.y, w: b.w, h }
}
