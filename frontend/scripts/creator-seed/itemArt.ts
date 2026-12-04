// The starter item pictures of the character creator's library (C2d), in its flat look: flat fills, no lines, the item's colour and its one shadow tone (the light from the
// upper left, so the shadow lies on the right), and a few fixed colours (a brass clasp, a red seal). The first 22 are the pictures of the Items mockup (I0); the rest are
// common things of any story. Each is drawn in SVG path data on a 64 x 64 square, then turned into the library's points (0 to 1 across and down) by `itemPictures`: a
// stroke becomes a band with round ends, a ring with a hole (even-odd) one outline round and back inside, a faint fill the shadow. `npm run creator-items` writes them to
// creator/starterItems.json, which the starter set reads.

import type { CreatorItemPicture, CreatorItemShape } from '../../src/api/types'
import { samplePath, toOutline, type OutlinePt, type Pt } from './pathSample'

// A shape of a drawing: its path, whose colour (`c` the item's, `d` the item's shadow, or a fixed colour with its tone) and how it is drawn.
type Role = 'c' | 'd' | { color: string; tone?: 'base' | 'shadow' }
interface Draw { d: string; role: Role; stroke?: number; evenodd?: boolean; dx?: number; dy?: number }
const S = (d: string, role: Role, extra: Partial<Draw> = {}): Draw => ({ d, role, ...extra })
const fixed = (color: string, tone: 'base' | 'shadow' = 'base'): Role => ({ color, tone })
const GOLD = '#c9a54a', SEAL = '#a8322a', PAPER = '#efe6d2'

// Swatches a picture offers (its own colour first).
const SW = {
  paper: ['#efe6d2', '#f6f3ee', '#e9dcb8', '#d8e0e8', '#e8d0c8', '#c9b48e'],
  leather: ['#8a5530', '#6b3a2a', '#7a5a3a', '#4a3121', '#a5492f', '#2f2c2b'],
  steel: ['#c9ced6', '#a8a8b0', '#8a8f98', '#5f5a55', '#d4af37'],
  metal: ['#d4af37', '#c9a14a', '#b38a3a', '#b0813a', '#b8bcc2', '#b87333'],
  wood: ['#7a5a3a', '#6b4a2e', '#8d5a3b', '#4a3121', '#a5492f'],
  cloth: ['#3b4a5e', '#2f4a5a', '#6a3b55', '#7b8440', '#a5492f', '#2f2c2b', '#e9dfc8'],
  glass: ['#4f7a5a', '#2f5f8a', '#6a3b55', '#a5492f', '#b38a3a'],
  gems: ['#2f6db5', '#a8322a', '#3f7a4a', '#6a3b55', '#e3b23c', '#e9eef2'],
  rope: ['#b89a6a', '#c9b38c', '#8d5a3b'],
  paint: ['#a5492f', '#2f4a5a', '#7b8440', '#8d5a3b', '#6a3b55', '#c9a227'],
  device: ['#2f2c2b', '#e9eef2', '#2f4a5a', '#a5492f', '#c9a227'],
}
const own = (first: string, list: string[]) => [first, ...list.filter(c => c !== first)]

interface Art { id: string; name: string; kind: string; colors: string[]; shapes: Draw[] }
const ring = (cx: number, cy: number, r: number) => `M${cx} ${cy - r}a${r} ${r} 0 1 1 0 ${2 * r}a${r} ${r} 0 0 1 0-${2 * r}z`
const half = (cx: number, cy: number, r: number) => `M${cx} ${cy - r}a${r} ${r} 0 0 1 0 ${2 * r}z`

function cutlass(broken: boolean): Draw[] {
  const blade = broken ? 'M14 50C20 42 28 33 35 26L39 30L36 33L40 35C34 42 27 48 20 54z' : 'M14 50C24 36 40 18 56 8C52 20 38 38 20 54z'
  const out = [S(blade, 'c'), S(broken ? 'M17 52C24 45 31 38 38 32L40 35C34 42 27 48 20 54z' : 'M17 52C28 41 42 26 54 12C50 22 38 38 20 54z', 'd')]
  if (broken) out.push(S('M44 18L48 15L56 8C53 16 50 20 46 23z', 'c', { dx: 4, dy: 2 }))
  return [...out, S('M8 46c4-2 8 2 10 6c2 4-2 6-6 4z', fixed(GOLD)), S('M6 58l8-8l3 3l-8 8z', fixed('#5a3a22')), S('M10 60l5-5l2 1l-6 6z', fixed('#5a3a22', 'shadow'))]
}
function letter(open: boolean): Draw[] {
  const out = [S('M8 18h48v30H8z', 'c'), S('M48 18h8v30h-8z', 'd')]
  if (open) return [...out, S('M8 18L32 4l24 14z', 'd'), S('M8 18l24 16 24-16v2L32 36 8 20z', 'd'), S('M27 2h4l2 4-3 2-4-2z', fixed(SEAL))]
  return [...out, S('M8 18l24 18 24-18z', 'd'), S(ring(32, 36, 6), fixed(SEAL)), S(half(32, 36, 6), fixed(SEAL, 'shadow'))]
}
function coins(): Draw[] {
  return [[22, 44], [42, 44], [32, 36], [32, 28]].flatMap(([x, y]) => [
    S(`M${x - 13} ${y}a13 6 0 1 0 26 0v5a13 6 0 1 1-26 0z`, 'd'), S(`M${x - 13} ${y}a13 6 0 1 1 26 0a13 6 0 1 1-26 0z`, 'c'), S(`M${x - 7} ${y}a7 3 0 1 1 14 0a7 3 0 1 1-14 0z`, 'd'),
  ])
}
function rope(): Draw[] {
  const out = [24, 18, 12, 6].map(r => S(`M${32 - r} 36a${r} ${r * 0.62} 0 1 1 ${2 * r} 0a${r} ${r * 0.62} 0 1 1 ${-2 * r} 0zm4 0a${r - 4} ${(r - 4) * 0.62} 0 1 0 ${2 * (r - 4)} 0a${r - 4} ${(r - 4) * 0.62} 0 1 0 ${-2 * (r - 4)} 0z`, r % 12 ? 'c' : 'd', { evenodd: true }))
  return [...out, S('M52 40C58 46 56 54 48 56', 'c', { stroke: 5 })]
}
function tokens(): Draw[] {
  return [[20, 40], [38, 44], [28, 26], [46, 28]].flatMap(([x, y]) => [S(ring(x, y, 10), 'c'), S(half(x, y, 10), 'd'), S(ring(x, y, 4), 'd')])
}

export const ART: Art[] = [
  // The Items mockup's (I0).
  { id: 'satchel', name: 'Satchel', kind: 'clothing', colors: own('#8a5530', SW.leather), shapes: [
    S('M14 26C14 8 50 8 50 26', 'd', { stroke: 4 }), S('M14 26C14 10 48 9 49 24', 'c', { stroke: 3 }), S('M10 26h44v26a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4z', 'c'), S('M44 26h10v26a4 4 0 0 1-4 4h-6z', 'd'),
    S('M9 24h46v14c0 4-6 7-23 7S9 42 9 38z', 'd'), S('M9 23h46v13c0 4-6 7-23 7S9 40 9 36z', 'c'), S('M29 36h6v8h-6z', fixed(GOLD)), S('M33 36h2v8h-2z', fixed(GOLD, 'shadow')),
  ] },
  { id: 'letter', name: 'Letter', kind: 'document', colors: SW.paper, shapes: letter(false) },
  { id: 'openletter', name: 'Open letter', kind: 'document', colors: SW.paper, shapes: letter(true) },
  { id: 'key', name: 'Key', kind: 'tool', colors: own('#c9a14a', SW.metal), shapes: [
    S('M20 12a11 11 0 1 1 0 22a11 11 0 0 1 0-22zm0 6a5 5 0 1 0 0 10a5 5 0 0 0 0-10z', 'c', { evenodd: true }), S('M28 31a11 11 0 0 1-17-3l5-2a5 5 0 0 0 8 1z', 'd'),
    S('M30 20h28v6H30z', 'c'), S('M30 24h28v2H30z', 'd'), S('M46 26h5v9h-5zM53 26h5v6h-5z', 'c'), S('M49 26h2v9h-2zM56 26h2v6h-2z', 'd'),
  ] },
  { id: 'coins', name: 'Coins', kind: 'treasure', colors: own('#c8ccd2', SW.metal), shapes: coins() },
  { id: 'cutlass', name: 'Cutlass', kind: 'weapon', colors: SW.steel, shapes: cutlass(false) },
  { id: 'brokencutlass', name: 'Broken cutlass', kind: 'weapon', colors: SW.steel, shapes: cutlass(true) },
  { id: 'lantern', name: 'Lantern', kind: 'tool', colors: own('#b38a3a', SW.metal), shapes: [
    S('M24 12C24 2 40 2 40 12', 'd', { stroke: 3 }), S('M20 12h24l-3 7H23z', 'c'), S('M36 12h8l-3 7h-5z', 'd'), S('M22 19h20v26H22z', fixed('#f3d27a')), S('M35 19h7v26h-7z', fixed('#f3d27a', 'shadow')),
    S('M22 19h3v26h-3zM39 19h3v26h-3zM30.5 19h3v26h-3z', 'c'), S('M18 45h28v8a2 2 0 0 1-2 2H20a2 2 0 0 1-2-2z', 'c'), S('M38 45h8v8a2 2 0 0 1-2 2h-6z', 'd'), S('M28 28a4 7 0 1 0 8 0a4 7 0 0 0-8 0z', fixed('#fff6d8')),
  ] },
  { id: 'ledger', name: 'Ledger', kind: 'document', colors: own('#6b3a2a', SW.leather), shapes: [
    S('M14 10h36v44H14z', fixed(PAPER)), S('M44 10h6v44h-6z', fixed(PAPER, 'shadow')), S('M10 8h34v44H10z', 'c'), S('M34 8h10v44H34z', 'd'), S('M10 18h34v4H10zM10 38h34v4H10z', 'd'), S('M18 26h14v6H18z', fixed(GOLD)),
  ] },
  { id: 'ring', name: 'Ring', kind: 'jewel', colors: SW.metal, shapes: [
    S('M32 22a16 14 0 1 1 0 28a16 14 0 0 1 0-28zm0 5a11 9 0 1 0 0 18a11 9 0 0 0 0-18z', 'c', { evenodd: true }), S('M45 42a16 14 0 0 1-26 2l4-3a11 9 0 0 0 18-1z', 'd'),
    S('M24 18l8-10 8 10-8 8z', fixed('#2f6db5')), S('M32 8l8 10-8 8z', fixed('#2f6db5', 'shadow')),
  ] },
  { id: 'rope', name: 'Rope', kind: 'tool', colors: SW.rope, shapes: rope() },
  { id: 'pipe', name: 'Pipe', kind: 'other', colors: own('#6b4a2e', SW.wood), shapes: [
    S('M8 30h30l6 4H8z', 'c'), S('M8 33h36v1H8z', 'd'), S('M40 22h16v18a8 8 0 0 1-16 0z', 'c'), S('M50 22h6v18a8 8 0 0 1-6 7.7z', 'd'), S('M41 22h14v3H41z', 'd'),
  ] },
  { id: 'pass', name: 'Pass', kind: 'document', colors: own('#e7dcc2', SW.paper), shapes: [
    S('M8 14h48v36H8z', 'c'), S('M48 14h8v36h-8z', 'd'), S('M14 22h22v3H14zM14 30h26v3H14zM14 38h18v3H14z', 'd'), S(ring(44, 34, 7), fixed('#2f5f8a')), S(half(44, 34, 7), fixed('#2f5f8a', 'shadow')),
  ] },
  { id: 'scroll', name: 'Scroll', kind: 'document', colors: own('#e9dcb8', SW.paper), shapes: [
    S('M14 14h36v36H14z', 'c'), S('M42 14h8v36h-8z', 'd'), S('M10 10h44a4 4 0 0 1 0 8H10a4 4 0 0 1 0-8z', 'c'), S('M10 46h44a4 4 0 0 1 0 8H10a4 4 0 0 1 0-8z', 'c'),
    S('M48 10h6a4 4 0 0 1 0 8h-6zM48 46h6a4 4 0 0 1 0 8h-6z', 'd'), S('M20 26l8 6 6-4 8 6', fixed(SEAL), { stroke: 2 }),
  ] },
  { id: 'compass', name: 'Compass', kind: 'tool', colors: own('#b38a3a', SW.metal), shapes: [
    S(ring(32, 32, 24), 'c'), S(half(32, 32, 24), 'd'), S(ring(32, 32, 18), fixed(PAPER)), S(half(32, 32, 18), fixed(PAPER, 'shadow')), S('M32 18l5 14h-10z', fixed(SEAL)), S('M27 32h10l-5 14z', fixed('#4a4a52')),
  ] },
  { id: 'boat', name: 'Boat', kind: 'vehicle', colors: own('#7a5a3a', SW.wood), shapes: [
    S('M31 6h3v34h-3z', 'd'), S('M34 8l18 26H34z', fixed(PAPER)), S('M44 22l8 12h-8z', fixed(PAPER, 'shadow')), S('M14 12l17 22H14z', fixed(PAPER)),
    S('M4 40h56l-8 14H12z', 'c'), S('M44 40h16l-8 14h-8z', 'd'), S('M4 40h56v3H4z', 'd'),
  ] },
  { id: 'bell', name: 'Bell', kind: 'other', colors: own('#b0813a', SW.metal), shapes: [
    S('M28 6h8v6h-8z', 'd'), S('M32 10c-12 0-14 10-14 22c0 8-4 12-8 14h44c-4-2-8-6-8-14c0-12-2-22-14-22z', 'c'), S('M36 11c8 3 10 11 10 21c0 8 4 12 8 14H40c2-6 2-20-4-35z', 'd'),
    S('M10 46h44v4H10z', 'd'), S('M28 50a4 4 0 0 0 8 0z', 'd'),
  ] },
  { id: 'pouch', name: 'Pouch', kind: 'clothing', colors: own('#7a5a3a', SW.leather), shapes: [
    S('M22 18c-10 8-14 18-12 28c2 8 10 12 22 12s20-4 22-12c2-10-2-20-12-28z', 'c'), S('M38 18c8 8 12 18 10 28c-1 6-6 10-14 12c8-8 10-24 4-40z', 'd'),
    S('M20 12h24l-4 8H24z', 'c'), S('M22 20c6 3 14 3 20 0', 'd', { stroke: 2.5 }), S('M41 21l8 6l-2 3l-8-6z', fixed(GOLD)),
  ] },
  { id: 'bottle', name: 'Bottle', kind: 'other', colors: SW.glass, shapes: [
    S('M27 4h10v6h-10z', fixed('#8a6a4a')), S('M28 10h8v10c8 4 10 10 10 16v20a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4V36c0-6 2-12 10-16z', 'c'),
    S('M36 20c8 4 10 10 10 16v20a4 4 0 0 1-4 4h-4c4-6 4-30-2-40z', 'd'), S('M22 38h20v12H22z', fixed(PAPER)), S('M36 38h6v12h-6z', fixed(PAPER, 'shadow')),
  ] },
  { id: 'tokens', name: 'Tokens', kind: 'treasure', colors: own('#9a7a4a', SW.wood), shapes: tokens() },
  { id: 'knife', name: 'Knife', kind: 'weapon', colors: SW.steel, shapes: [
    S('M10 50L44 16c6-2 8 2 6 8L18 56z', 'c'), S('M14 54L46 22c3 0 4 2 4 2L18 56z', 'd'), S('M6 54l8-8 6 6-8 8z', fixed('#3a2a22')),
  ] },
  { id: 'cloak', name: 'Cloak', kind: 'clothing', colors: SW.cloth, shapes: [
    S('M24 6h16l4 6c8 8 12 24 14 46H6C8 34 12 18 20 12z', 'c'), S('M40 6l4 6c8 8 12 24 14 46H44c0-20-2-36-4-52z', 'd'), S('M26 6c0 6 12 6 12 0z', 'd'), S('M30 12h4v4h-4z', fixed(GOLD)),
  ] },
  // Common things of any story.
  { id: 'sword', name: 'Sword', kind: 'weapon', colors: SW.steel, shapes: [
    S('M29 6L32 1L35 6V40H29z', 'c'), S('M32 1L35 6V40H32z', 'd'), S('M18 40h28v4H18z', fixed(GOLD)), S('M38 40h8v4h-8z', fixed(GOLD, 'shadow')),
    S('M29.5 44h5v12h-5z', fixed('#5a3a22')), S('M32 44h2.5v12H32z', fixed('#5a3a22', 'shadow')), S(ring(32, 59, 3.5), fixed(GOLD)), S(half(32, 59, 3.5), fixed(GOLD, 'shadow')),
  ] },
  { id: 'axe', name: 'Axe', kind: 'weapon', colors: SW.steel, shapes: [
    S('M29 10h5v50h-5z', fixed('#7a5a3a')), S('M31.5 10h2.5v50h-2.5z', fixed('#7a5a3a', 'shadow')),
    S('M34 8h4c12 0 18 9 18 20c-6-5-13-6-18-3h-4z', 'c'), S('M38 21c8-2 14 0 18 7c-6-5-13-6-18-3z', 'd'), S('M28 8h6v17h-6z', 'c'),
  ] },
  { id: 'bow', name: 'Bow', kind: 'weapon', colors: own('#7a5a3a', SW.wood), shapes: [
    S('M20 6L20 58', fixed('#e9dfc8'), { stroke: 1.2 }), S('M20 6C44 18 44 46 20 58', 'c', { stroke: 4.5 }), S('M24 10C42 22 42 42 24 54', 'd', { stroke: 1.6 }),
    S('M18 4h5v6h-5zM18 54h5v6h-5z', fixed('#4a3121')),
  ] },
  { id: 'shield', name: 'Shield', kind: 'weapon', colors: SW.paint, shapes: [
    S(ring(32, 32, 26), 'c'), S(half(32, 32, 26), 'd'), S('M30 6h4v52h-4zM6 30h52v4H6z', 'd'), S(ring(32, 32, 7), fixed(GOLD)), S(half(32, 32, 7), fixed(GOLD, 'shadow')),
  ] },
  { id: 'book', name: 'Book', kind: 'document', colors: own('#6b3a2a', SW.cloth.concat(SW.leather)), shapes: [
    S('M46 9h6v48h-6z', fixed(PAPER)), S('M12 6h36v52H12z', 'c'), S('M40 6h8v52h-8z', 'd'), S('M10 6h6v52h-6z', 'd'), S('M22 16h18v4H22zM22 24h12v2H22z', fixed(GOLD)),
  ] },
  { id: 'map', name: 'Map', kind: 'document', colors: own('#e9dcb8', SW.paper), shapes: [
    S('M6 12l16-4 20 4 16-4v44l-16 4-20-4-16 4z', 'c'), S('M22 8l20 4v44l-20-4z', 'd'), S('M12 42C20 32 30 46 38 32S50 22 52 18', fixed(SEAL), { stroke: 1.6 }),
    S('M48 20l6 6M54 20l-6 6', fixed(SEAL), { stroke: 1.8 }),
  ] },
  { id: 'crown', name: 'Crown', kind: 'jewel', colors: SW.metal, shapes: [
    S('M10 20l11 11 11-17 11 17 11-11-4 32H14z', 'c'), S('M43 31l11-11-4 32H40z', 'd'), S('M14 44h36v8H14z', 'd'),
    S(ring(32, 38, 3.5), fixed(SEAL)), S(ring(20, 40, 2.5), fixed('#2f6db5')), S(ring(44, 40, 2.5), fixed('#2f6db5')),
  ] },
  { id: 'gem', name: 'Gem', kind: 'jewel', colors: SW.gems, shapes: [
    S('M20 10h24l12 14-24 32L8 24z', 'c'), S('M32 24h24L32 56z', 'd'), S('M38 10h6l12 14H44z', 'd'), S('M14 24h10l8 32z', 'd'),
  ] },
  { id: 'goblet', name: 'Goblet', kind: 'treasure', colors: SW.metal, shapes: [
    S('M18 8h28c0 14-6 22-14 22S18 22 18 8z', 'c'), S('M36 8h10c0 14-6 22-14 22c4-4 4-14 4-22z', 'd'), S('M30 29h4v17h-4z', 'c'), S('M32 29h2v17h-2z', 'd'),
    S('M21 46h22l3 8H18z', 'c'), S('M36 46h7l3 8h-10z', 'd'),
  ] },
  { id: 'potion', name: 'Potion', kind: 'other', colors: SW.glass, shapes: [
    S('M28 8h8v12h-8z', fixed('#d8e0e8')), S('M27 3h10v6H27z', fixed('#8a6a4a')), S(ring(32, 38, 19), 'c'), S(half(32, 38, 19), 'd'), S('M18 36h28v3H18z', 'd'),
  ] },
  { id: 'staff', name: 'Staff', kind: 'other', colors: own('#7a5a3a', SW.wood), shapes: [
    S('M14 60L44 12l4 2L18 62z', 'c'), S('M46 13l2 1L18 62l-2-1z', 'd'), S(ring(48, 9, 6), fixed('#7fa7c9')), S(half(48, 9, 6), fixed('#7fa7c9', 'shadow')),
  ] },
  { id: 'phone', name: 'Phone', kind: 'tool', colors: SW.device, shapes: [
    S('M20 4h24a4 4 0 0 1 4 4v48a4 4 0 0 1-4 4H20a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z', 'c'), S('M40 4h4a4 4 0 0 1 4 4v48a4 4 0 0 1-4 4h-4z', 'd'), S('M20 10h24v40H20z', fixed('#2a2326')),
    S('M29 53h6v3h-6z', 'd'),
  ] },
  { id: 'hat', name: 'Hat', kind: 'clothing', colors: SW.cloth, shapes: [
    S('M18 42c0-14 4-26 14-26s14 12 14 26z', 'c'), S('M36 16c6 4 10 14 10 26h-8c0-12-1-20-2-26z', 'd'), S('M18 35h28v6H18z', 'd'), S('M6 44c8-5 44-5 52 0c-4 7-48 7-52 0z', 'c'), S('M40 41c8 0 14 1 18 3c-2 3-9 5-18 6z', 'd'),
  ] },
]

// ---- turning a drawing into points ----
// A stroke as a band: the curve offset half its width each side, with round ends.
export function strokeBand(curve: Pt[], width: number): Pt[] {
  const n = curve.length, r = width / 2, left: Pt[] = [], right: Pt[] = []
  const normal = (i: number): Pt => { const a = curve[Math.max(0, i - 1)], b = curve[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l] }
  for (let i = 0; i < n; i += 1) { const [nx, ny] = normal(i); left.push([curve[i][0] + nx * r, curve[i][1] + ny * r]); right.push([curve[i][0] - nx * r, curve[i][1] - ny * r]) }
  const cap = (i: number, from: number): Pt[] => {
    const [nx, ny] = normal(i), base = Math.atan2(ny, nx), out: Pt[] = []
    for (let k = 1; k < 8; k += 1) { const a = base + from + (Math.PI * k) / 8; out.push([curve[i][0] + Math.cos(a) * r, curve[i][1] + Math.sin(a) * r]) }
    return out
  }
  return [...left, ...cap(n - 1, Math.PI), ...right.reverse(), ...cap(0, 0)]
}

// The area of an outline, signed by its direction.
const area = (pts: Pt[]) => pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0) / 2

// A ring (an outline and a hole in it) as one outline: round the outside, along a slit to the hole, round it the other way and back along the slit.
export function keyhole(outer: Pt[], hole: Pt[]): OutlinePt[] {
  const inner = Math.sign(area(outer)) === Math.sign(area(hole)) ? hole.slice().reverse() : hole
  let bi = 0, bj = 0, best = Infinity
  outer.forEach((p, i) => inner.forEach((q, j) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < best) { best = d; bi = i; bj = j } }))
  const o = [...outer.slice(bi), ...outer.slice(0, bi)], h = [...inner.slice(bj), ...inner.slice(0, bj)]
  return [[o[0][0], o[0][1], 1], ...o.slice(1), [o[0][0], o[0][1], 1], [h[0][0], h[0][1], 1], ...h.slice(1), [h[0][0], h[0][1], 1]]
}

const r4 = (n: number) => Math.round(n * 10000) / 10000 || 0
const toFrame = (pts: OutlinePt[]) => pts.map(p => (p[2] ? [r4(p[0] / 64), r4(p[1] / 64), 1] : [r4(p[0] / 64), r4(p[1] / 64)]) as CreatorItemShape['points'][number])

export function itemShapes(draws: Draw[], eps = 0.12): CreatorItemShape[] {
  const out: CreatorItemShape[] = []
  for (const dr of draws) {
    const role = dr.role
    const tone = role === 'd' ? 'shadow' : role === 'c' ? 'base' : role.tone ?? 'base'
    const extra = typeof role === 'object' ? { color: role.color } : {}
    const shift = (pts: Pt[]): Pt[] => (dr.dx || dr.dy ? pts.map(([x, y]) => [x + (dr.dx ?? 0), y + (dr.dy ?? 0)]) : pts)
    if (dr.stroke) {
      // A stroke is drawn along the path as it is written (not closed).
      for (const curve of samplePath(dr.d, 0.5, true).map(shift)) out.push({ points: toFrame(toOutline(strokeBand(curve, dr.stroke), eps)), tone, ...extra })
      continue
    }
    const outlines = samplePath(dr.d, 0.5).map(shift)
    if (dr.evenodd && outlines.length === 2) {
      out.push({ points: toFrame(keyhole(toOutline(outlines[0], eps).map(p => [p[0], p[1]] as Pt), toOutline(outlines[1], eps).map(p => [p[0], p[1]] as Pt))), tone, ...extra })
      continue
    }
    for (const o of outlines) out.push({ points: toFrame(toOutline(o, eps)), tone, ...extra })
  }
  return out
}

export function itemPictures(): CreatorItemPicture[] {
  return ART.map(a => ({ id: `item.${a.id}`, name: a.name, kind: a.kind, colors: a.colors, shapes: itemShapes(a.shapes) }))
}
