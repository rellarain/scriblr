import type { CreatorBody, CreatorPart, CreatorPoint, CreatorShape } from '../../../../../api/types'
import { BASE_RIG } from './baseRig'
import { lerp } from './geometry'
import { asP, bandXY, CLOTHES_Z, dress, EASE, foldXY, inArea, outer, part, rect, sampleXY, skirt, top, trousers, type DressSpec, type OuterSpec, type SkirtSpec, type TopSpec, type TrouserSpec, type XY } from './garment'
import { clipU, limbHalf, pt, shape, torsoGeo, type TorsoGeo } from './starterGeo'

// The clothes and accessories of the character creator's starter set (C2c). A garment is one part whose shapes lie in several areas: a top on the torso and
// both arms, trousers on the hips and both legs. Garments are paired: a torso shape is the garment's right half (just past the middle, so the two halves
// overlap), drawn mirrored on the left; a sleeve or a trouser leg is drawn on each limb. Since FG4 a top, trousers, a skirt, a dress and a jacket are made from
// what they cover (garment.ts): a few points of shapes that hug, so they fit every body. Here: which of them the starter set has, and the shoes and the
// accessories that are not the same on both sides (a belt's buckle, a bag across the body, a scarf's tail, glasses), single parts. (FG5) The shoes, the belt,
// the scarf and the bag are a few points too: a shoe is the foot's own outline made larger and cut across, and what lies close on the body (a boot's shaft,
// the belt, the scarf round the neck) hugs it.
// Each garment is a fixed cut; its colour is the writer's, from its slot.

export { CLOTHES_Z } from './garment'

type P = CreatorPoint

// ---- shoes ----
// The bare foot's outline (u in the foot's half widths, v along it).
const FOOT: XY[] = [[-0.95, -0.1], [0.95, -0.1], [1.15, 0.42], [1.5, 0.74], [1.45, 0.97], [-1.05, 1], [-1.22, 0.74], [-1.1, 0.34]]
// An outline's part at or beyond `cut` along the foot, closed straight across there: where it crosses the cut it gets a corner, and its other points stay.
function cutAcross(pts: XY[], cut: number): P[] {
  const out: P[] = [], n = pts.length
  for (let i = 0; i < n; i += 1) {
    const a = pts[i], b = pts[(i + 1) % n]
    if (a[1] >= cut) out.push(pt(a[0], a[1], a[1] === cut))
    if ((a[1] > cut) !== (b[1] > cut) && a[1] !== cut && b[1] !== cut) out.push(pt(a[0] + ((b[0] - a[0]) * (cut - a[1])) / (b[1] - a[1]), cut, true))
  }
  return out
}
interface ShoeSpec { id: string; name: string; style: 'sneaker' | 'boot' | 'flat' | 'heel' }
function shoes(body: CreatorBody, s: ShoeSpec): CreatorPart {
  const aw = body.limbs.foot.widths[0].half, len = body.limbs.foot.length
  const e = s.style === 'flat' ? EASE.tight : 2.6
  // The foot made larger by the shoe, cut across above the toes (a low shoe) or not at all (a boot).
  const big: XY[] = FOOT.map(([u, v]) => [u * (1 + e / aw), v + (v > 0.5 ? e * 0.6 : -e * 0.3) / len])
  const cut = s.style === 'flat' || s.style === 'heel' ? 0.42 : s.style === 'sneaker' ? 0.18 : -0.2
  const shoe = cut < big[0][1] ? big.map(([u, v]) => pt(u, v)) : cutAcross(big, cut)
  const shapes: CreatorShape[] = [shape(shoe), shape(clipU(shoe, 0.45, 1), 'shadow', { side: 'R' }), shape(clipU(shoe, -0.45, -1), 'shadow', { side: 'L' })]
  // The sole: the end of the shoe at the toes (a sneaker's in white).
  if (s.style !== 'heel') shapes.push(shape(cutAcross(big, 26 / len), s.style === 'sneaker' ? 'base' : 'shadow', s.style === 'sneaker' ? { slot: 'white' } : {}))
  if (s.style === 'boot') {
    // The shaft up the shin: four points that hug it, its shadow made.
    const half = limbHalf(body, 'shin'), u = (v: number) => (half(v) + 3.5) / half(v)
    shapes.push(inArea(shape([pt(-u(0.5), 0.5, true), pt(u(0.5), 0.5, true), pt(u(1), 1.02, true), pt(-u(1), 1.02, true)], 'base', { z: CLOTHES_Z.boots, hug: true, shaded: true }), 'shin'))
  }
  return part({ id: `shoes.${s.id}`, name: s.name, category: 'shoes', area: 'foot', z: CLOTHES_Z.shoes, slot: 'cloth3', shapes })
}

// ---- accessories ----
// A belt: a band round the hips that hugs them (so it is as much wider than any body as it is than this one), its end away from the light in shadow; the
// buckle and its hole.
function belt(T: TorsoGeo): CreatorPart {
  const y = lerp(T.waist, T.hipY, 0.28), w = T.halfAt(y) + EASE.regular * 0.4 + 1
  return part({
    id: 'accessory.belt', name: 'Belt', category: 'accessory', paired: false, z: CLOTHES_Z.belt, slot: 'cloth3',
    shapes: [
      shape(asP(T, rect(-w, y - 1, w, y + 7)), 'base', { hug: true }), shape(asP(T, rect(w * 0.7, y - 1, w, y + 7)), 'shadow', { hug: true }),
      shape(asP(T, rect(-4, y - 2.5, 6, y + 8.5)), 'base', { slot: 'metal' }), shape(asP(T, rect(-1.5, y + 0.5, 3.5, y + 5.5))),
    ],
  })
}

// A bag across the body: its strap from the far shoulder to the hip (a taut band: four points, straight across the picture) and the bag at the hip.
function bag(T: TorsoGeo): CreatorPart {
  const a: [number, number] = [-T.S + 34, T.sy - 1], z: [number, number] = [T.hipW - 2, T.hipY - 8]
  const bx = T.hipW + 2, by = T.hipY + 6
  const dx = z[0] - a[0], dy = z[1] - a[1], len = Math.hypot(dx, dy), nx = (-dy / len) * 3, ny = (dx / len) * 3
  return part({
    id: 'accessory.bag', name: 'Shoulder bag', category: 'accessory', paired: false, z: CLOTHES_Z.bag, slot: 'cloth3',
    shapes: [
      shape(asP(T, [[a[0] + nx, a[1] + ny, true], [z[0] + nx, z[1] + ny, true], [z[0] - nx, z[1] - ny, true], [a[0] - nx, a[1] - ny, true]]), 'base', { name: 'Strap' }),
      shape(asP(T, [[bx - 22, by - 16, true], [bx + 22, by - 16, true], [bx + 24, by + 18], [bx, by + 21], [bx - 24, by + 18]])),
      shape(asP(T, [[bx + 8, by - 16, true], [bx + 22, by - 16, true], [bx + 24, by + 18], [bx + 12, by + 20]]), 'shadow'),
      shape(asP(T, [[bx - 23, by - 17, true], [bx + 23, by - 17, true], [bx + 22, by + 2], [bx, by + 5], [bx - 22, by + 2]]), 'shadow'),
      shape(asP(T, [[bx - 22, by - 18, true], [bx + 22, by - 18, true], [bx + 21, by - 1], [bx, by + 2], [bx - 21, by - 1]])),
      shape(asP(T, rect(bx - 3, by - 4, bx + 3, by + 4)), 'base', { slot: 'metal' }),
    ],
  })
}

// A scarf: wound round the neck (it hugs the neck, its shadow made, a fold across it), one tail down the chest with its shadow.
function scarf(T: TorsoGeo): CreatorPart {
  const { N, nb } = T, under = T.ribs - 8
  const neck = (list: XY[]) => list.map(([x, y, c]) => T.np(x, y, !!c))
  return part({
    id: 'accessory.scarf', name: 'Scarf', category: 'accessory', paired: false, area: 'neck', z: CLOTHES_Z.scarf, slot: 'accent',
    shapes: [
      shape(neck([[-N - 7, nb - 10, true], [N + 7, nb - 10, true], [N + 10, nb + 5], [0, nb + 9], [-N - 10, nb + 5]]), 'base', { hug: true, shaded: true }),
      inArea(shape(asP(T, [[-4, nb + 2], [-18, nb + 4], [-22, under + 10, true], [-6, under + 12, true]])), 'torso'),
      inArea(shape(asP(T, [[-10, nb + 6], [-4, nb + 2], [-6, under + 12], [-11, under + 11.5]]), 'shadow'), 'torso'),
      shape(neck(foldXY([-N - 8, nb - 1], [0, nb + 4], [N + 8, nb - 1], 0.9)), 'shadow', { name: 'Fold' }),
    ],
  })
}

// Glasses: a frame round each eye (an outline round and back inside, so the eye shows through), the arms to the ears and the bridge, on the portrait builder's adult face.
function glasses(body: CreatorBody, id: string, name: string, square: boolean): CreatorPart {
  const g = BASE_RIG
  const hp = (x: number, y: number, corner = false) => pt((x - 100) / body.head.half, (y - body.head.top) / (body.head.chin - body.head.top), corner)
  const ew = g.eyeHW * 1.45, eh = g.eyeHW * 1.02, t = 1.5, n = square ? 4 : 2
  const ring = (cx: number, cy: number) => {
    const at = (a: number, rx: number, ry: number): [number, number] => { const c = Math.cos(a), s = Math.sin(a); return [cx + Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * rx, cy + Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * ry] }
    const out: P[] = []
    for (let j = 0; j <= 28; j += 1) { const [x, y] = at((2 * Math.PI * j) / 28, ew, eh); out.push(hp(x, y, j === 0 || j === 28)) }
    for (let j = 0; j <= 28; j += 1) { const [x, y] = at((-2 * Math.PI * j) / 28, ew - t, eh - t); out.push(hp(x, y, j === 0 || j === 28)) }
    return out
  }
  const shapes: CreatorShape[] = []
  for (const k of [1, -1]) {
    shapes.push(shape(ring(100 + k * g.eyeCX, g.eyeY + 0.5)))
    shapes.push(shape(bandXY([[100 + k * (g.eyeCX + ew - 0.5), g.eyeY - 1.5], [100 + k * (g.cheek + 1), g.eyeY - 0.5]], 1.4, 1.2).map(([x, y]) => hp(x, y))))
  }
  shapes.push(shape(bandXY(sampleXY(u => [lerp(100 - g.eyeCX + ew - 1, 100 + g.eyeCX - ew + 1, u), g.eyeY - 1 - Math.sin(u * Math.PI) * 2.2], 6), 1.5).map(([x, y]) => hp(x, y))))
  return part({ id: `accessory.${id}`, name, category: 'accessory', paired: false, area: 'head', z: CLOTHES_Z.glasses, slot: 'metal', shapes })
}

// ---- the starter clothes ----
// (A garment's cloth is medium unless it says: a jacket's and a coat's is heavy.)
export const TOPS: TopSpec[] = [
  { id: 'tee', name: 'T-shirt', neck: 'crew', sleeve: 'short', hem: 'hip', fit: 'regular' },
  { id: 'vtee', name: 'V-neck T-shirt', neck: 'v', sleeve: 'short', hem: 'hip', fit: 'regular' },
  { id: 'tank', name: 'Tank top', neck: 'tank', sleeve: 'none', hem: 'hip', fit: 'tight', cloth: 'thin' },
  { id: 'longsleeve', name: 'Long-sleeved top', neck: 'crew', sleeve: 'long', hem: 'hip', fit: 'regular' },
  { id: 'turtleneck', name: 'Turtleneck', neck: 'turtle', sleeve: 'long', hem: 'hip', fit: 'tight' },
  { id: 'shirt', name: 'Shirt', neck: 'collar', sleeve: 'long', hem: 'hip', fit: 'regular' },
  { id: 'shortshirt', name: 'Short-sleeved shirt', neck: 'collar', sleeve: 'short', hem: 'hip', fit: 'regular' },
  { id: 'crop', name: 'Crop top', neck: 'scoop', sleeve: 'cap', hem: 'crop', fit: 'tight' },
  { id: 'scoop', name: 'Scoop-neck top', neck: 'scoop', sleeve: 'short', hem: 'waist', fit: 'tight' },
  { id: 'boat', name: 'Boat-neck top', neck: 'boat', sleeve: 'elbow', hem: 'hip', fit: 'regular' },
  { id: 'tunic', name: 'Tunic', neck: 'boat', sleeve: 'elbow', hem: 'tunic', fit: 'loose', cloth: 'thin' },
  { id: 'hoodie', name: 'Hoodie', neck: 'crew', sleeve: 'long', hem: 'hip', fit: 'loose', hood: true, cloth: 'heavy' },
]
export const TROUSERS: TrouserSpec[] = [
  { id: 'trousers', name: 'Trousers', leg: 'full', fit: 'regular' },
  { id: 'slim', name: 'Slim trousers', leg: 'full', fit: 'tight' },
  { id: 'wide', name: 'Wide trousers', leg: 'full', fit: 'loose', flare: 0.6, cloth: 'thin' },
  { id: 'cargo', name: 'Cargo trousers', leg: 'full', fit: 'regular', cargo: true, cloth: 'heavy' },
  { id: 'cropped', name: 'Cropped trousers', leg: 'knee', fit: 'regular' },
  { id: 'shorts', name: 'Shorts', leg: 'shorts', fit: 'regular' },
]
export const SKIRTS: SkirtSpec[] = [
  { id: 'miniskirt', name: 'Mini skirt', len: 'mini', flare: 0.3 },
  { id: 'kneeskirt', name: 'Knee-length skirt', len: 'knee', flare: 0.4 },
  { id: 'midiskirt', name: 'Midi skirt', len: 'midi', flare: 0.5, cloth: 'thin' },
  { id: 'longskirt', name: 'Long skirt', len: 'long', flare: 0.45, cloth: 'heavy' },
]
export const DRESSES: DressSpec[] = [
  { id: 'sundress', name: 'Sundress', neck: 'tank', sleeve: 'none', len: 'knee', flare: 0.55, fit: 'tight', cloth: 'thin' },
  { id: 'shift', name: 'Shift dress', neck: 'crew', sleeve: 'short', len: 'knee', flare: 0.25, fit: 'regular' },
  { id: 'vneck', name: 'V-neck dress', neck: 'v', sleeve: 'elbow', len: 'midi', flare: 0.5, fit: 'tight' },
  { id: 'gown', name: 'Long gown', neck: 'boat', sleeve: 'none', len: 'long', flare: 0.6, fit: 'tight', cloth: 'thin' },
  { id: 'shirtdress', name: 'Shirt dress', neck: 'collar', sleeve: 'short', len: 'knee', flare: 0.4, fit: 'regular' },
  { id: 'mini', name: 'Mini dress', neck: 'scoop', sleeve: 'cap', len: 'mini', flare: 0.35, fit: 'tight' },
]
export const OUTERS: OuterSpec[] = [
  { id: 'cropped', name: 'Cropped jacket', len: 'crop', collar: 'stand', sleeve: 'long' },
  { id: 'blazer', name: 'Blazer', len: 'hip', collar: 'lapel', sleeve: 'long' },
  { id: 'jacket', name: 'Jacket', len: 'hip', collar: 'none', sleeve: 'long' },
  { id: 'summer', name: 'Short-sleeved jacket', len: 'hip', collar: 'lapel', sleeve: 'elbow', cloth: 'medium' },
  { id: 'coat', name: 'Thigh-length coat', len: 'thigh', collar: 'stand', sleeve: 'long' },
  { id: 'longcoat', name: 'Long coat', len: 'knee', collar: 'lapel', sleeve: 'long' },
]
export const SHOES: ShoeSpec[] = [
  { id: 'sneakers', name: 'Sneakers', style: 'sneaker' }, { id: 'boots', name: 'Boots', style: 'boot' }, { id: 'flats', name: 'Flats', style: 'flat' }, { id: 'heels', name: 'Heels', style: 'heel' },
]

export function clothesParts(body: CreatorBody): CreatorPart[] {
  const T = torsoGeo(body)
  return [
    ...TOPS.map(s => top(body, T, s)),
    ...TROUSERS.map(s => trousers(body, T, s)),
    ...SKIRTS.map(s => skirt(T, s)),
    ...DRESSES.map(s => dress(body, T, s)),
    ...OUTERS.map(s => outer(body, T, s)),
    ...SHOES.map(s => shoes(body, s)),
    belt(T), scarf(T), bag(T),
    glasses(body, 'roundglasses', 'Round glasses', false), glasses(body, 'squareglasses', 'Square glasses', true),
  ]
}
