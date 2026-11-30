import type { FoldCause, GarmentFit, GarmentLayer, GarmentPart, ModelGarmentEase } from '../../../../../api/types'

// The garment templates (slice 9f-5): what each kind of garment is drafted as, in four groups (Tops and bottoms, Dresses and skirts, Outerwear, Shoes and accessories),
// with its layer, the part of the body it is for, its fabric, and the ease each fit gives it. Pure data and small helpers; the drafting itself is in garments.ts.

export type GarmentGroupId = 'tops' | 'dresses' | 'outer' | 'accessories'
export const GARMENT_GROUPS: Array<{ id: GarmentGroupId; name: string }> = [
  { id: 'tops', name: 'Tops and bottoms' },
  { id: 'dresses', name: 'Dresses and skirts' },
  { id: 'outer', name: 'Outerwear' },
  { id: 'accessories', name: 'Shoes and accessories' },
]

export const LAYER_NAMES: Record<GarmentLayer, string> = { underwear: 'Underwear', base: 'Base', mid: 'Mid', outer: 'Outer', accessory: 'Accessories' }
export const GARMENT_LAYER_ORDER: GarmentLayer[] = ['underwear', 'base', 'mid', 'outer', 'accessory']
export const FIT_NAMES: Record<GarmentFit, string> = { tight: 'Tight', fitted: 'Fitted', regular: 'Regular', loose: 'Loose', oversized: 'Oversized', custom: 'Custom' }
export const FITS: Array<Exclude<GarmentFit, 'custom'>> = ['tight', 'fitted', 'regular', 'loose', 'oversized']
export const CAUSE_NAMES: Record<FoldCause, string> = { bend: 'Bends at joints', hang: 'Hanging', pull: 'Pulled tight', gather: 'Gathered' }
export const CAUSES: FoldCause[] = ['bend', 'hang', 'pull', 'gather']

// ---- fabrics: a stiffness 0..100 and a weight in g/m² ----

export interface Fabric { id: string; name: string; stiffness: number; weight: number }
export const FABRICS: Fabric[] = [
  { id: 'cotton', name: 'Cotton', stiffness: 35, weight: 150 },
  { id: 'denim', name: 'Denim', stiffness: 80, weight: 420 },
  { id: 'silk', name: 'Silk', stiffness: 10, weight: 90 },
  { id: 'wool', name: 'Wool', stiffness: 55, weight: 320 },
  { id: 'leather', name: 'Leather', stiffness: 85, weight: 600 },
  { id: 'knit', name: 'Knit', stiffness: 20, weight: 250 },
]
export const fabricById = (id: string): Fabric | undefined => FABRICS.find(f => f.id === id)
// The preset a stiffness and a weight match, or 'custom'.
export const fabricOf = (stiffness: number, weight: number): string => FABRICS.find(f => f.stiffness === stiffness && f.weight === weight)?.id ?? 'custom'

// How thick the cloth is, in cm: a light shirt about 0.6, a coat about 2 (what the garment over it keeps clear by).
export const thicknessCm = (weight: number): number => 0.1 + weight / 300
// How freely the garment's loose parts hang back when the body moves (the object's drape, 0..100): supple and heavy cloth hangs most.
export const drapeFor = (stiffness: number, weight: number): number =>
  Math.round(Math.min(100, Math.max(0, 100 * (1 - stiffness / 100) * Math.min(1, weight / 400) * 0.8 + 10)))

// ---- ease: how much bigger than the body the garment is, in cm of girth (and the sleeve's or the leg's length) ----

type EaseKind = 'knit' | 'base' | 'outer' | 'bottom' | 'fitted' | 'snug'
const E = (chest: number, waist: number, hip: number, arm: number, sleeve: number): ModelGarmentEase => ({ chest, waist, hip, arm, sleeve })
const EASE: Record<EaseKind, Record<Exclude<GarmentFit, 'custom'>, ModelGarmentEase>> = {
  // stretch knits sit at or under the body when tight
  knit: { tight: E(-2, -2, -2, -1, 0), fitted: E(4, 4, 4, 2, 0), regular: E(10, 10, 8, 5, 0), loose: E(16, 16, 14, 8, 1), oversized: E(26, 26, 22, 12, 3) },
  base: { tight: E(2, 2, 2, 1, 0), fitted: E(6, 6, 6, 3, 0), regular: E(10, 10, 9, 5, 0), loose: E(16, 16, 14, 8, 1), oversized: E(26, 26, 22, 12, 3) },
  outer: { tight: E(6, 6, 6, 4, 0), fitted: E(10, 9, 8, 6, 1), regular: E(16, 14, 12, 8, 2), loose: E(22, 20, 18, 10, 3), oversized: E(32, 30, 26, 14, 5) },
  // a bottom: the waist and the hip, the thigh (in `arm`) and the leg's length (in `sleeve`)
  bottom: { tight: E(0, 0, 0, 0, 0), fitted: E(0, 1, 4, 3, 0), regular: E(0, 2, 8, 6, 0), loose: E(0, 4, 14, 10, 1), oversized: E(0, 6, 22, 16, 2) },
  fitted: { tight: E(0, 0, 0, 0, 0), fitted: E(2, 2, 2, 1, 0), regular: E(5, 5, 5, 3, 0), loose: E(10, 10, 10, 6, 0), oversized: E(16, 16, 16, 10, 0) },
  // shoes, a hat, a belt: one ease (in `chest`)
  snug: { tight: E(0, 0, 0, 0, 0), fitted: E(1, 1, 1, 0, 0), regular: E(2, 2, 2, 0, 0), loose: E(4, 4, 4, 0, 0), oversized: E(7, 7, 7, 0, 0) },
}

// The ease fields a part shows, and their names.
export function easeFields(part: GarmentPart): Array<{ key: keyof ModelGarmentEase; name: string }> {
  if (part === 'top' || part === 'full') return [{ key: 'chest', name: 'Chest' }, { key: 'waist', name: 'Waist' }, { key: 'hip', name: 'Hip' }, { key: 'arm', name: 'Upper arm' }, { key: 'sleeve', name: part === 'top' ? 'Sleeve' : 'Length' }]
  if (part === 'bottom') return [{ key: 'waist', name: 'Waist' }, { key: 'hip', name: 'Hip' }, { key: 'arm', name: 'Thigh' }, { key: 'sleeve', name: 'Length' }]
  return [{ key: 'chest', name: 'Ease' }]
}

// ---- the kinds ----

// The levels a cut is made at (from the guide and the joints, see garments.ts levelsOf).
export type Level = 'neck' | 'bust' | 'underbust' | 'waist' | 'highHip' | 'hip' | 'lowHip' | 'crotch' | 'midThigh' | 'knee' | 'calf' | 'ankle' | 'floor'
export type Neckline = 'crew' | 'v' | 'scoop' | 'deepV' | 'collar' | 'none'
export type SleeveLength = 'cap' | 'short' | 'elbow' | 'long'
export type LegLength = 'brief' | 'short' | 'knee' | 'long'
// The details a template adds on top of its pieces (painted from the Accent where they are trims).
export type DetailKind = 'buttons' | 'placket' | 'collar' | 'lapels' | 'pockets' | 'backPockets' | 'vent' | 'buckle' | 'hood' | 'kangaroo' | 'cuffs' | 'hemBand' | 'brim' | 'scarfEnd' | 'straps' | 'loops' | 'sole'

export interface GarmentKind {
  id: string
  name: string
  group: GarmentGroupId
  layer: GarmentLayer
  part: GarmentPart
  fabric: string
  ease: EaseKind
  hint: string
  // the body piece of a top, a dress or a coat: from the neck down to a level, its neckline
  torso?: { to: Level; neck: Neckline }
  sleeve?: SleeveLength
  // a bottom's seat (from a level to below the crotch) and its legs
  seat?: { from: Level }
  legs?: LegLength
  // a skirt or the skirt of a dress or a coat: from a level to a level, as wide at the hem as the hip times `flare`
  skirt?: { from: Level; to: Level; flare: number }
  // a cloak: hung from the shoulders behind the body down to a level, with a cape over the shoulders
  cloak?: { to: Level }
  shoe?: 'shoe' | 'boot'
  belt?: boolean
  hat?: boolean
  scarf?: boolean
  bra?: boolean
  details: DetailKind[]
  // a picture for the menu, a path in a 24 by 24 box
  icon: string
}

export const GARMENT_KINDS: GarmentKind[] = [
  // Tops and bottoms
  { id: 'tshirt', name: 'T-shirt', group: 'tops', layer: 'base', part: 'top', fabric: 'knit', ease: 'knit', hint: 'Crew neck, short sleeves', torso: { to: 'hip', neck: 'crew' }, sleeve: 'short', details: [], icon: 'M8 3l-5 3 2 4 3-1v12h8V9l3 1 2-4-5-3c-1 2-2 2.5-4 2.5S9 5 8 3z' },
  { id: 'shirt', name: 'Shirt', group: 'tops', layer: 'base', part: 'top', fabric: 'cotton', ease: 'base', hint: 'Collar, buttons, long sleeves', torso: { to: 'lowHip', neck: 'collar' }, sleeve: 'long', details: ['collar', 'placket', 'buttons', 'cuffs'], icon: 'M8 3l-6 4 1 13 3-1V9v12h12V9v10l3 1 1-13-6-4-4 4z' },
  { id: 'sweater', name: 'Sweater', group: 'tops', layer: 'mid', part: 'top', fabric: 'knit', ease: 'knit', hint: 'Knit, ribbed cuffs and hem', torso: { to: 'hip', neck: 'crew' }, sleeve: 'long', details: ['cuffs', 'hemBand'], icon: 'M8 3l-6 4 1 14h3V9v12h12V9v12h3l1-14-6-4c-1 2-2 2.5-4 2.5S9 5 8 3z' },
  { id: 'vest', name: 'Vest', group: 'tops', layer: 'mid', part: 'top', fabric: 'wool', ease: 'fitted', hint: 'Sleeveless, deep V, buttons', torso: { to: 'highHip', neck: 'deepV' }, details: ['buttons'], icon: 'M8 3L5 6v15h6l1-4 1 4h6V6l-3-3-4 9z' },
  { id: 'trousers', name: 'Trousers', group: 'tops', layer: 'base', part: 'bottom', fabric: 'wool', ease: 'bottom', hint: 'To the ankle', seat: { from: 'waist' }, legs: 'long', details: ['loops'], icon: 'M6 3h12l1 18h-5l-2-12-2 12H5z' },
  { id: 'jeans', name: 'Jeans', group: 'tops', layer: 'base', part: 'bottom', fabric: 'denim', ease: 'bottom', hint: 'Denim, low rise, pockets', seat: { from: 'highHip' }, legs: 'long', details: ['pockets', 'backPockets', 'loops'], icon: 'M6 3h12l1 18h-5l-2-12-2 12H5zM7 5h3M14 5h3' },
  { id: 'shorts', name: 'Shorts', group: 'tops', layer: 'base', part: 'bottom', fabric: 'cotton', ease: 'bottom', hint: 'To mid-thigh', seat: { from: 'waist' }, legs: 'short', details: [], icon: 'M5 5h14l1 11h-6l-2-6-2 6H4z' },
  { id: 'briefs', name: 'Briefs', group: 'tops', layer: 'underwear', part: 'bottom', fabric: 'knit', ease: 'fitted', hint: 'Underwear', seat: { from: 'highHip' }, legs: 'brief', details: [], icon: 'M4 8h16l-2 6-4 3h-4l-4-3z' },
  { id: 'bra', name: 'Bra', group: 'tops', layer: 'underwear', part: 'top', fabric: 'knit', ease: 'fitted', hint: 'Underwear', bra: true, details: ['straps'], icon: 'M3 12c2-4 6-4 9-1 3-3 7-3 9 1l-1 3H4zM6 9V4M18 9V4' },
  // Dresses and skirts
  { id: 'straightSkirt', name: 'Straight skirt', group: 'dresses', layer: 'base', part: 'bottom', fabric: 'wool', ease: 'fitted', hint: 'To the knee, close at the hem', skirt: { from: 'waist', to: 'knee', flare: 1.02 }, details: ['vent'], icon: 'M7 3h10l1 18H6z' },
  { id: 'alineSkirt', name: 'A-line skirt', group: 'dresses', layer: 'base', part: 'bottom', fabric: 'cotton', ease: 'fitted', hint: 'To the knee, flared', skirt: { from: 'waist', to: 'knee', flare: 1.35 }, details: [], icon: 'M8 3h8l4 18H4z' },
  { id: 'fullSkirt', name: 'Full skirt', group: 'dresses', layer: 'base', part: 'bottom', fabric: 'silk', ease: 'fitted', hint: 'To the calf, gathered', skirt: { from: 'waist', to: 'calf', flare: 1.85 }, details: [], icon: 'M9 3h6l7 17c-6 2-14 2-20 0z' },
  { id: 'sheathDress', name: 'Sheath dress', group: 'dresses', layer: 'base', part: 'full', fabric: 'cotton', ease: 'fitted', hint: 'Sleeveless, to the knee', torso: { to: 'waist', neck: 'scoop' }, skirt: { from: 'waist', to: 'knee', flare: 1.04 }, details: [], icon: 'M8 3c1 2 2 3 4 3s3-1 4-3l1 9-1 9H8l-1-9z' },
  { id: 'alineDress', name: 'A-line dress', group: 'dresses', layer: 'base', part: 'full', fabric: 'cotton', ease: 'fitted', hint: 'Short sleeves, flared', torso: { to: 'waist', neck: 'crew' }, sleeve: 'cap', skirt: { from: 'waist', to: 'knee', flare: 1.4 }, details: [], icon: 'M8 3L4 6l2 3 2-1v4l-4 9h16l-4-9V8l2 1 2-3-4-3c-1 2-2 2-4 2S9 5 8 3z' },
  // Outerwear
  { id: 'jacket', name: 'Jacket', group: 'outer', layer: 'outer', part: 'top', fabric: 'wool', ease: 'outer', hint: 'Lapels, one button, pockets', torso: { to: 'lowHip', neck: 'deepV' }, sleeve: 'long', details: ['lapels', 'buttons', 'pockets', 'vent'], icon: 'M8 3l-6 4 1 14h4l5-11 5 11h4l1-14-6-4-4 7z' },
  { id: 'coat', name: 'Coat', group: 'outer', layer: 'outer', part: 'top', fabric: 'wool', ease: 'outer', hint: 'To the knee', torso: { to: 'hip', neck: 'deepV' }, sleeve: 'long', skirt: { from: 'hip', to: 'knee', flare: 1.15 }, details: ['lapels', 'buttons', 'pockets', 'vent'], icon: 'M8 2L2 6l1 15h5l4-12 4 12h5l1-15-6-4-4 7z' },
  { id: 'hoodie', name: 'Hoodie', group: 'outer', layer: 'outer', part: 'top', fabric: 'knit', ease: 'knit', hint: 'Hood, front pocket', torso: { to: 'hip', neck: 'crew' }, sleeve: 'long', details: ['hood', 'kangaroo', 'cuffs', 'hemBand'], icon: 'M9 2c-2 1-2 3-1 4L3 8l1 13h16l1-13-5-2c1-1 1-3-1-4zM9 15h6' },
  { id: 'cloak', name: 'Cloak', group: 'outer', layer: 'outer', part: 'top', fabric: 'wool', ease: 'outer', hint: 'Hangs from the shoulders', cloak: { to: 'calf' }, details: [], icon: 'M12 2L6 5 2 21h20L18 5z' },
  // Shoes and accessories
  { id: 'shoes', name: 'Shoes', group: 'accessories', layer: 'accessory', part: 'feet', fabric: 'leather', ease: 'snug', hint: 'Over the feet', shoe: 'shoe', details: ['sole'], icon: 'M3 13l3-4 5 3 8 1c2 0 2 4 0 4H3z' },
  { id: 'boots', name: 'Boots', group: 'accessories', layer: 'accessory', part: 'feet', fabric: 'leather', ease: 'snug', hint: 'To the calf', shoe: 'boot', details: ['sole'], icon: 'M7 2h6v11l6 2c2 1 2 4 0 4H5V2z' },
  { id: 'belt', name: 'Belt', group: 'accessories', layer: 'accessory', part: 'waist', fabric: 'leather', ease: 'snug', hint: 'At the waist, a buckle', belt: true, details: ['buckle'], icon: 'M2 10h20v4H2zM10 9h4v6h-4z' },
  { id: 'hat', name: 'Hat', group: 'accessories', layer: 'accessory', part: 'head', fabric: 'wool', ease: 'snug', hint: 'A crown and a brim', hat: true, details: ['brim'], icon: 'M7 14V7c0-3 10-3 10 0v7h5v2H2v-2z' },
  { id: 'scarf', name: 'Scarf', group: 'accessories', layer: 'accessory', part: 'neck', fabric: 'knit', ease: 'snug', hint: 'Round the neck, one end hanging', scarf: true, details: ['scarfEnd'], icon: 'M5 6c4 3 10 3 14 0v4c-4 3-10 3-14 0zM14 10l1 11h3l-1-11' },
]
export const garmentKindById = (id: string): GarmentKind | undefined => GARMENT_KINDS.find(k => k.id === id)

// The ease a kind has at a fit.
export const easeFor = (kind: GarmentKind, fit: GarmentFit): ModelGarmentEase => ({ ...EASE[kind.ease][fit === 'custom' ? 'regular' : fit] })
// The fit a set of ease numbers matches for a kind, or 'custom'.
export function fitOf(kind: GarmentKind, ease: ModelGarmentEase): GarmentFit {
  const same = (a: ModelGarmentEase, b: ModelGarmentEase) => a.chest === b.chest && a.waist === b.waist && a.hip === b.hip && a.arm === b.arm && a.sleeve === b.sleeve
  return FITS.find(f => same(EASE[kind.ease][f], ease)) ?? 'custom'
}

// The colour slot each piece is painted from: the cloth from Clothes, the trims from the Accent, shoes, boots and a belt from Shoes.
export const CLOTH_SLOT = 'k_cloth', ACCENT_SLOT = 'k_accent', SHOE_SLOT = 'k_shoe'
export const TRIMS: ReadonlySet<DetailKind> = new Set<DetailKind>(['buttons', 'buckle', 'cuffs', 'hemBand', 'placket', 'loops', 'sole', 'straps'])
