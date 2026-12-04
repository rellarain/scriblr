// The face and hair of the character creator's starter set, taken from the portrait builder's drawings (C2b). Each option the portrait builder draws (a head shape,
// ears, eyes, brows, a nose, a mouth, facial hair, a hairstyle, a mark) is drawn by the portrait's own code, its paths are turned into points in the head's frame, and
// each colour is put in a slot of the creator's palettes with the flat style's two tones: the colour itself (base) or its one shadow (anything darker that follows it).
// What a colour follows is found by drawing again with one input colour changed at a time; one that follows no input (or barely: the white of an eye, the dark of a
// lash) is the white or the dark slot. A faint wash over the skin (stubble) is the skin's shadow; a highlight (lighter than its colour) is left out, as the flat style
// has none. `npm run creator-portrait` writes the parts to creator/starterFace.json, which the starter set reads; the portrait builder goes in C3, this with it.

import type { CharacterPortrait, CreatorCategory, CreatorPart, CreatorPoint, CreatorShape, CreatorSlot } from '../../src/api/types'
import { defaultPortrait } from '../../src/assets/Interfaces/writer/characters/portrait/defaults'
import { drawnOf } from '../../src/assets/Interfaces/writer/characters/portrait/scene'
import { rigOf, type Rig } from '../../src/assets/Interfaces/writer/characters/portrait/rig'
import { Shapes, band, ell, lerp, PI, rnd, sample } from '../../src/assets/Interfaces/writer/characters/portrait/paths'
import { fromHsl, hexRgb, lightOf, shade, toHsl } from '../../src/assets/Interfaces/writer/characters/portrait/colour'
import { BROWS, EARS, EXPRESSIONS, EYES, FACIAL, HEADS, MOUTHS, NOSES, pick } from '../../src/assets/Interfaces/writer/characters/portrait/library'
import { drawEars, drawHead } from '../../src/assets/Interfaces/writer/characters/portrait/draw/head'
import { drawBrows, drawEyes, drawMouth, drawNose, eyeCurves, mouthGeom } from '../../src/assets/Interfaces/writer/characters/portrait/draw/features'
import { drawBeard, drawMoustache } from '../../src/assets/Interfaces/writer/characters/portrait/draw/facial'
import { drawHair } from '../../src/assets/Interfaces/writer/characters/portrait/draw/hair'
import type { Drawn } from '../../src/assets/Interfaces/writer/characters/portrait/types'
import { samplePath, toOutline, type OutlinePt, type Pt } from './pathSample'

// ---- colours ----
// The portrait's input colours and the slot (and tone) each one is in the creator.
const INPUTS = {
  skin: { slot: 'skin', tone: 'base' },
  hairColor: { slot: 'hair', tone: 'base' },
  browColor: { slot: 'hair', tone: 'shadow' },
  facialHairColor: { slot: 'hair', tone: 'base' },
  lipColor: { slot: 'lips', tone: 'base' },
  eyeColor: { slot: 'eyes', tone: 'base' },
} as const
export type Input = keyof typeof INPUTS
export const KEYS = Object.keys(INPUTS) as Input[]
type Tone = 'base' | 'shadow'
export interface Classified { slot: CreatorSlot; tone: Tone }

// The colour an input changes to when finding what follows it: the opposite hue, as light as before.
export function other(hex: string): string {
  const [h, s, l] = toHsl(hex)
  return fromHsl((h + 0.5) % 1, Math.max(s, 0.5), l)
}
const dist = (a: string, b: string) => { const x = hexRgb(a), y = hexRgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) }

// The slot and tone of a drawn colour: `fill` with the base inputs, `moved[k]` the same shape's colour with input k changed; null leaves the shape out. A blend of two
// inputs (the scalp under buzzed hair: hair and skin) is the shadow of the one it is darker than, the one it follows most first.
export function classify(fill: string, opacity: number, base: Record<Input, string>, moved: Record<Input, string>): Classified | null {
  const follows = KEYS.map(k => {
    const d = dist(base[k], other(base[k]))
    return { k, f: d === 0 ? 0 : dist(fill, moved[k]) / d }
  }).sort((a, b) => b.f - a.f)
  const [top, second] = follows
  if (top.f < 0.5) return { slot: lightOf(fill) > 0.5 ? 'white' : 'dark', tone: 'base' }
  if (opacity < 0.35) return { slot: 'skin', tone: 'shadow' }
  if (dist(fill, base[top.k]) < 4) return { ...INPUTS[top.k] }
  for (const c of second.f >= 0.25 ? [top, second] : [top]) if (lightOf(fill) <= lightOf(base[c.k]) + 0.01) return { slot: INPUTS[c.k].slot, tone: 'shadow' }
  return null
}

// ---- points ----
// The head's frame: the portrait builder's average adult, as the base body has it (backend's head: top, chin and half width).
const r3 = (n: number) => Math.round(n * 1000) / 1000 || 0
const r4 = (n: number) => Math.round(n * 10000) / 10000 || 0
export function headFrame(): { top: number; H: number; W: number } {
  const g = rigOf(drawnOf(defaultPortrait()))
  const top = r3(g.top)
  return { top, H: r3(g.chin) - top, W: r3(g.W) }
}

const MAX_POINTS = 600
// A path's outlines as the creator's points in the head's frame (mirrored into the right half when `mirror`), simplified to within `eps` figure units.
export function framePoints(d: string, frame: { top: number; H: number; W: number }, mirror = false, eps = 0.16): CreatorPoint[][] {
  const out: CreatorPoint[][] = []
  for (const outline of samplePath(d, 1)) {
    const pts: Pt[] = mirror ? outline.map(([x, y]) => [200 - x, y]) : outline
    let e = eps, kept: OutlinePt[] = toOutline(pts, e)
    while (kept.length > MAX_POINTS) { e *= 1.6; kept = toOutline(pts, e) }
    if (kept.length < 3) continue
    out.push(kept.map(p => {
      const u = r4((p[0] - 100) / frame.W), v = r4((p[1] - frame.top) / frame.H)
      return p[2] ? [u, v, 1] : [u, v]
    }))
  }
  return out
}

// ---- the options ----
type Draw = (out: Shapes, p: Drawn, g: Rig) => void
interface Layer { z: number; draw: Draw }
// An option: one part, its category, whether it is drawn on both sides, the slot whose colour the writer picks for it, its drawings and the portrait it is drawn on.
export interface Option { id: string; name: string; category: CreatorCategory; paired: boolean; slot: CreatorSlot; layers: Layer[]; portrait?: Partial<CharacterPortrait> }

const NEUTRAL = pick(EXPRESSIONS, 'neutral')
// The layers of the face, as the portrait paints them (hair behind the body, ears, head, marks, brows, eyes, nose, beard, mouth, moustache, hair in front).
const Z = { hairBack: 1, ears: 19, head: 20, marks: 21, brows: 22, eyes: 23, nose: 24, beard: 25, mouth: 26, moustache: 27, hairFront: 30 }

const one = (z: number, draw: Draw): Layer[] => [{ z, draw }]

// Marks of the face (freckles, a mole, a scar, the lines of age), drawn as the C1 prototype drew them, on the average adult.
function markOptions(): Option[] {
  const mark = (id: string, name: string, draw: Draw): Option => ({ id, name, category: 'marks', paired: false, slot: 'skin', layers: one(Z.marks, draw) })
  const age = 1.2
  return [
    mark('freckles', 'Freckles', (out, p, g) => {
      for (let i = 0; i < 34; i += 1) {
        const side = i % 2 ? 1 : -1, a = rnd(i * 3 + 1), c = rnd(i * 7 + 2)
        const x = 100 + side * lerp(g.W * 0.08, g.W * 0.66, a), y = g.noseY - g.H * 0.075 + (c - 0.5) * g.H * 0.11 + a * a * g.H * 0.03
        out.add(ell(x, y, 0.55 + rnd(i + 9) * 0.5, 0.5 + rnd(i + 5) * 0.45), shade(p.skin, 0.24), 0.75)
      }
    }),
    mark('mole', 'Mole', (out, p, g) => out.add(ell(100 + g.W * 0.36, g.mouthY - 4, 1.3, 1.2), shade(p.skin, 0.38))),
    mark('scar', 'Scar', (out, p, g) => {
      const pts = sample(t => [lerp(100 - g.W * 0.7, 100 - g.W * 0.28, t), lerp(g.eyeY + g.H * 0.05, g.noseY + g.H * 0.08, t) + Math.sin(t * PI) * 1.5], 8)
      out.add(band(pts, 1.1, 0.8, 2), shade(p.skin, 0.2))
    }),
    mark('forehead', 'Forehead lines', (out, p, g) => {
      ;[0, 1].forEach(i => {
        const y = g.browY - g.H * (0.075 + i * 0.05)
        out.add(band(sample(t => [lerp(100 - g.fore * 0.45, 100 + g.fore * 0.45, t), y - Math.sin(t * PI) * 1.2], 8), 0.3, 0.3, 0.8), shade(p.skin, 0.12))
      })
    }),
    mark('crowsfeet', 'Crow’s feet', (out, p, g) => {
      ;[1, -1].forEach(side => {
        const c = eyeCurves(g, p, NEUTRAL, side)
        for (let k = 0; k < 3; k += 1) {
          const fy = c.yo + (k - 1) * 1.9, fx = c.xo + side * 1.4
          out.add(band([[fx, fy], [fx + side * 3, fy + (k - 1) * 0.8]], 0.5, 0.2), shade(p.skin, 0.16))
        }
      })
    }),
    mark('undereye', 'Lines under the eyes', (out, p, g) => {
      ;[1, -1].forEach(side => {
        const c = eyeCurves(g, p, NEUTRAL, side)
        const bag = sample(t => { const u = lerp(0.18, 0.9, t); return [c.X(u), c.lo(u) + 1.4 + age * 0.5] }, 10)
        out.add(band(bag, 0.2, 0.3, 0.6 + age * 0.12), shade(p.skin, 0.16))
      })
    }),
    mark('smilelines', 'Smile lines', (out, p, g) => {
      const M = mouthGeom(g, p, NEUTRAL)
      ;[1, -1].forEach(k => {
        const wing = g.W * 0.25 * pick(NOSES, p.nose).wing * g.age.noseS
        const a = [100 + k * (wing + 1.5), g.noseY - 2.5], b = [100 + k * (M.hw + 2.4), M.y + 1.5 + age * 0.8]
        out.add(band(sample(t => [lerp(a[0], b[0], t) + k * Math.sin(t * PI) * 1.6, lerp(a[1], b[1], t)], 8), 0.25, 0.35, 0.6 + age * 0.15, k > 0 ? -0.3 : 0.3), shade(p.skin, 0.15))
      })
    }),
  ]
}

// The hairstyles: a length, a texture, a style and a front each, as the portrait builder draws them (long hair drawn whole, not cut at the tile's foot).
type HairFields = Pick<CharacterPortrait, 'hairLength' | 'hairTexture'> & Partial<Pick<CharacterPortrait, 'hairStyle' | 'hairFront' | 'hairline' | 'hairEnds' | 'hairPlacement'>>
export const HAIRSTYLES: Array<[string, string, HairFields]> = [
  ['buzz', 'Buzzed', { hairLength: 'buzzed', hairTexture: '1B' }],
  ['crop', 'Short crop', { hairLength: 'short', hairTexture: '1B', hairFront: 'none' }],
  ['sidepart', 'Side part', { hairLength: 'short', hairTexture: '1B', hairFront: 'side' }],
  ['sweptback', 'Swept back', { hairLength: 'short', hairTexture: '1C', hairFront: 'back' }],
  ['receding', 'Receding', { hairLength: 'short', hairTexture: '1B', hairFront: 'back', hairline: 'receding' }],
  ['thinning', 'Thinning on top', { hairLength: 'short', hairTexture: '1A', hairFront: 'side', hairline: 'thinning' }],
  ['shortwavy', 'Short waves', { hairLength: 'short', hairTexture: '2B', hairFront: 'centre' }],
  ['shortcurly', 'Short curls', { hairLength: 'short', hairTexture: '3B' }],
  ['shortcoily', 'Short coils', { hairLength: 'short', hairTexture: '4C' }],
  ['fade', 'Fade', { hairLength: 'short', hairTexture: '4B', hairStyle: 'fade' }],
  ['undercut', 'Undercut', { hairLength: 'short', hairTexture: '1B', hairStyle: 'undercut', hairFront: 'side' }],
  ['quiff', 'Quiff', { hairLength: 'short', hairTexture: '1C', hairStyle: 'quiff', hairFront: 'back' }],
  ['mohawk', 'Mohawk', { hairLength: 'short', hairTexture: '1C', hairStyle: 'mohawk' }],
  ['slicked', 'Slicked back', { hairLength: 'chin', hairTexture: '1B', hairStyle: 'slicked', hairFront: 'back' }],
  ['cornrows', 'Cornrows', { hairLength: 'shoulder', hairTexture: '4B', hairStyle: 'cornrows', hairFront: 'back' }],
  ['bantu', 'Bantu knots', { hairLength: 'short', hairTexture: '4B', hairStyle: 'bantu', hairFront: 'centre' }],
  ['bob', 'Bob with bangs', { hairLength: 'chin', hairTexture: '1A', hairFront: 'bangs' }],
  ['wavybob', 'Wavy bob', { hairLength: 'chin', hairTexture: '2A', hairFront: 'side', hairEnds: 'in' }],
  ['curlybob', 'Curly bob', { hairLength: 'chin', hairTexture: '3A', hairFront: 'centre' }],
  ['afro', 'Afro', { hairLength: 'shoulder', hairTexture: '4C' }],
  ['longcoils', 'Long coils', { hairLength: 'chest', hairTexture: '4A' }],
  ['shoulder', 'Shoulder length', { hairLength: 'shoulder', hairTexture: '1B', hairFront: 'centre' }],
  ['shoulderwavy', 'Shoulder waves', { hairLength: 'shoulder', hairTexture: '2B', hairFront: 'sidebangs', hairEnds: 'out' }],
  ['shouldercurly', 'Shoulder curls', { hairLength: 'shoulder', hairTexture: '3B', hairFront: 'side' }],
  ['long', 'Long and straight', { hairLength: 'chest', hairTexture: '1B', hairFront: 'centre' }],
  ['longwavy', 'Long waves', { hairLength: 'chest', hairTexture: '2B', hairFront: 'curtain' }],
  ['longcurly', 'Long curls', { hairLength: 'chest', hairTexture: '3A', hairFront: 'centre' }],
  ['oneside', 'Over one shoulder', { hairLength: 'chest', hairTexture: '2A', hairFront: 'side', hairPlacement: 'allright' }],
  ['verylong', 'Very long', { hairLength: 'hip', hairTexture: '1A', hairFront: 'centre' }],
  ['verylongwavy', 'Very long waves', { hairLength: 'stomach', hairTexture: '2A', hairFront: 'side' }],
  ['halfup', 'Half up', { hairLength: 'chest', hairTexture: '1B', hairStyle: 'halfup', hairFront: 'centre' }],
  ['puff', 'Puff', { hairLength: 'shoulder', hairTexture: '4A', hairStyle: 'puff', hairFront: 'back' }],
  ['topbun', 'Top bun', { hairLength: 'shoulder', hairTexture: '1B', hairStyle: 'topbun', hairFront: 'back' }],
  ['lowbun', 'Low bun', { hairLength: 'shoulder', hairTexture: '1B', hairStyle: 'lowbun', hairFront: 'centre' }],
  ['spacebuns', 'Space buns', { hairLength: 'shoulder', hairTexture: '2B', hairStyle: 'spacebuns', hairFront: 'centre' }],
  ['topknot', 'Top knot', { hairLength: 'chin', hairTexture: '1B', hairStyle: 'topknot', hairFront: 'back' }],
  ['highpony', 'High ponytail', { hairLength: 'chest', hairTexture: '1B', hairStyle: 'highpony', hairFront: 'back' }],
  ['lowpony', 'Low ponytail', { hairLength: 'chest', hairTexture: '2A', hairStyle: 'lowpony', hairFront: 'curtain' }],
  ['pigtails', 'Pigtails', { hairLength: 'shoulder', hairTexture: '1B', hairStyle: 'pigtails', hairFront: 'centre' }],
  ['onebraid', 'One braid', { hairLength: 'chest', hairTexture: '1B', hairStyle: 'onebraid', hairFront: 'side' }],
  ['twobraids', 'Two braids', { hairLength: 'chest', hairTexture: '1B', hairStyle: 'twobraids', hairFront: 'centre' }],
  ['boxbraids', 'Box braids', { hairLength: 'chest', hairTexture: '4B', hairStyle: 'boxbraids', hairFront: 'centre' }],
  ['locs', 'Locs', { hairLength: 'chest', hairTexture: '4B', hairStyle: 'locs', hairFront: 'centre' }],
  ['twists', 'Twists', { hairLength: 'shoulder', hairTexture: '4B', hairStyle: 'twists', hairFront: 'side' }],
  ['shavedside', 'Shaved side', { hairLength: 'shoulder', hairTexture: '1B', hairStyle: 'shavedside', hairFront: 'side' }],
]

export function portraitOptions(): Option[] {
  const list = <T extends { id: string; name: string }>(items: readonly T[], category: CreatorCategory, paired: boolean, slot: CreatorSlot, key: keyof CharacterPortrait, layers: Layer[]): Option[] =>
    items.map(o => ({ id: o.id, name: o.name, category, paired, slot, layers, portrait: { [key]: o.id } as Partial<CharacterPortrait> }))
  return [
    ...list(HEADS, 'head', false, 'skin', 'headShape', one(Z.head, (out, p, g) => drawHead(out, g, p))),
    ...list(EARS, 'ears', true, 'skin', 'ears', one(Z.ears, (out, p, g) => drawEars(out, g, p))),
    ...list(EYES, 'eyes', true, 'eyes', 'eyes', one(Z.eyes, (out, p, g) => drawEyes(out, g, p, NEUTRAL))),
    ...list(BROWS.filter(b => !b.none), 'brows', true, 'hair', 'brows', one(Z.brows, (out, p, g) => drawBrows(out, g, p, NEUTRAL))),
    ...list(NOSES, 'nose', false, 'skin', 'nose', one(Z.nose, (out, p, g) => drawNose(out, g, p))),
    ...list(MOUTHS, 'mouth', false, 'lips', 'mouth', one(Z.mouth, (out, p, g) => drawMouth(out, g, p, NEUTRAL))),
    ...list(FACIAL.filter(f => f.id !== 'none'), 'facialHair', false, 'hair', 'facialHair', [
      { z: Z.beard, draw: (out, p, g) => drawBeard(out, g, p, NEUTRAL) },
      { z: Z.moustache, draw: (out, p, g) => drawMoustache(out, g, p, NEUTRAL) },
    ]),
    ...markOptions(),
    ...HAIRSTYLES.map(([id, name, fields]): Option => ({
      id, name, category: 'hair', paired: false, slot: 'hair', portrait: { hairStyle: 'plain', hairFront: 'none', ...fields },
      layers: [{ z: Z.hairBack, draw: (out, p, g) => drawHair(out, g, p, 'back') }, { z: Z.hairFront, draw: (out, p, g) => drawHair(out, g, p, 'front') }],
    })),
  ]
}

// ---- converting ----
const PREFIX: Record<string, string> = { facialHair: 'facial' }
interface Converted { shape: CreatorShape; slot: CreatorSlot; z: number; side?: 'R' | 'L' }

function drawOption(o: Option, colours: Record<Input, string>): Array<{ d: string; fill: string; opacity: number; z: number }> {
  const p: Drawn = { ...drawnOf({ ...defaultPortrait(), ...o.portrait }), ...colours }
  const g: Rig = { ...rigOf(p), floor: 2000 }
  return o.layers.flatMap(l => { const out = new Shapes(); l.draw(out, p, g); return out.list.map(s => ({ ...s, z: l.z })) })
}

const near = (a: CreatorPoint[], b: CreatorPoint[], tol = 0.005) =>
  a.length === b.length && a.every(p => b.some(q => Math.abs(p[0] - q[0]) <= tol && Math.abs(p[1] - q[1]) <= tol && !p[2] === !q[2]))

export function convertOption(o: Option, frame = headFrame()): CreatorPart {
  const drawn = drawOnce(o)
  const base = drawn.base
  const converted: Converted[] = []
  base.forEach((s, i) => {
    const moved = Object.fromEntries(KEYS.map(k => [k, drawn.moved[k][i].fill])) as Record<Input, string>
    const c = classify(s.fill, s.opacity, drawn.colours, moved)
    if (!c) return
    let side: 'R' | 'L' | undefined
    if (o.paired) {
      const xs = samplePath(s.d, 2).flat().map(q => q[0])
      const mid = xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length)
      if (Math.abs(mid - 100) < 1) throw new Error(`${o.category}.${o.id}: a shape on the middle line of a paired part`)
      side = mid > 100 ? 'R' : 'L'
    }
    for (const points of framePoints(s.d, frame, side === 'L')) converted.push({ shape: { points, tone: c.tone }, slot: c.slot, z: s.z, side })
  })
  // A paired part: the right side's shapes, each the left's too when the left one is its mirror; else each kept to its side.
  let list: Converted[] = converted
  if (o.paired) {
    const R = converted.filter(c => c.side === 'R'), L = converted.filter(c => c.side === 'L')
    if (R.length !== L.length) throw new Error(`${o.category}.${o.id}: ${R.length} shapes on the right, ${L.length} on the left`)
    list = R.flatMap((rc, i) => {
      const lc = L[i]
      if (rc.slot === lc.slot && rc.shape.tone === lc.shape.tone && rc.z === lc.z && near(rc.shape.points, lc.shape.points)) return [{ ...rc, side: undefined }]
      return [rc, lc]
    })
  }
  const slot = o.slot
  const z = Math.min(...o.layers.map(l => l.z))
  return {
    id: `${PREFIX[o.category] ?? o.category}.${o.id}`, name: o.name, category: o.category, area: 'head', paired: o.paired, z, slot,
    shapes: list.map(c => ({ ...c.shape, ...(c.slot !== slot ? { slot: c.slot } : {}), ...(c.z !== z ? { z: c.z } : {}), ...(c.side ? { side: c.side } : {}) })),
  }
}

// The option drawn with the base colours, and again with each input colour changed.
function drawOnce(o: Option) {
  const d = drawnOf(defaultPortrait())
  const colours: Record<Input, string> = { skin: d.skin, hairColor: d.hairColor, browColor: d.browColor, facialHairColor: d.facialHairColor, lipColor: d.lipColor, eyeColor: d.eyeColor }
  const base = drawOption(o, colours)
  const moved = Object.fromEntries(KEYS.map(k => {
    const list = drawOption(o, { ...colours, [k]: other(colours[k]) })
    if (list.length !== base.length || list.some((s, i) => s.d !== base[i].d)) throw new Error(`${o.category}.${o.id}: the shapes change with the colour ${k}`)
    return [k, list]
  })) as Record<Input, ReturnType<typeof drawOption>>
  return { base, moved, colours }
}

export function portraitParts(): CreatorPart[] {
  const frame = headFrame()
  return portraitOptions().map(o => convertOption(o, frame))
}
