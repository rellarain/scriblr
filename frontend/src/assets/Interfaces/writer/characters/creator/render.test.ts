import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { CharacterLibrary, CreatorBody, CreatorLook, CreatorPart } from '../../../../../api/types'
import { AVERAGE_BODY, figureOf, skeletonOf, torsoWidth, widthAt } from './figure'
import { naturalLips, outline, shade } from './geometry'
import { colourOf, cropOf, partsOf, renderLook } from './render'
import { starterLibrary } from './starterSet'

// A small body: the head 0 to 100 tall and 40 half wide, 650 below the chin, a torso 80 wide at the shoulders and 60 at the hips, limbs 100 long and 10 half wide.
const limb = (length = 100) => ({ length, widths: [{ id: 'arm', v: 0, half: 10 }, { id: 'arm', v: 1, half: 10 }] })
const BODY: CreatorBody = {
  head: { top: 0, chin: 100, half: 40 }, below: 650,
  neck: { f: 0.05, half: 15 },
  torso: [{ id: 'shoulders', f: 0.1, half: 80 }, { id: 'waist', f: 0.3, half: 50 }, { id: 'hips', f: 0.45, half: 60 }],
  shoulder: { u: 0.8, f: 0.12 }, hip: { u: 0.5, f: 0.42 },
  limbs: { upperArm: limb(), foreArm: limb(), hand: limb(50), thigh: limb(), shin: limb(), foot: limb(30) },
  landmarks: { mouthCorner: [0.3, 0.8], eye: [0.4, 0.5] },
}
const part = (id: string, extra: Partial<CreatorPart>): CreatorPart => ({ id, name: id, category: 'body', area: 'torso', paired: false, z: 0, slot: 'skin', shapes: [], ...extra })
const square = (u = 1, v0 = 0, v1 = 1): CreatorPart['shapes'][number]['points'] => [[-u, v0, 1], [u, v0, 1], [u, v1, 1], [-u, v1, 1]]
const lib = (parts: CreatorPart[], extra: Partial<CharacterLibrary> = {}): CharacterLibrary => ({
  schemaVersion: 1, seedVersion: 1, body: BODY, parts, palettes: [{ slot: 'skin', swatches: [{ id: 's1', name: 'Sand', color: '#d9a07a' }] }], poses: [], hands: [], expressions: [], emotions: [], items: [], ...extra,
})
const look = (extra: Partial<CreatorLook> = {}): CreatorLook => ({ body: AVERAGE_BODY, parts: {}, colours: {}, pose: 'standing', expression: 'neutral', ...extra })
// The numbers of a path, as [x, y] pairs.
const nums = (d: string) => { const n = d.match(/-?\d+(\.\d+)?/g)!.map(Number); return Array.from({ length: n.length / 2 }, (_, i) => [n[2 * i], n[2 * i + 1]]) }
const near = (p: number[], x: number, y: number) => { expect(p[0]).toBeCloseTo(x, 1); expect(p[1]).toBeCloseTo(y, 1) }

describe('the figure', () => {
  it('keeps the head, and draws the average adult as the base body is (the bodies: bodies.test.ts)', () => {
    const adult = figureOf(BODY)
    expect(adult.head).toEqual(BODY.head)
    expect(adult.below).toBeCloseTo(650)
    expect(adult.crotch).toBeCloseTo(100 + 650 * 0.45)
    expect(adult.torso.map(t => t.half)).toEqual([80, 50, 60])
    // A look from before FG2: its height slider is half a head either way.
    expect(figureOf(BODY, { height: 1 }).below).toBeCloseTo(650 * 7 / 6.5)
    const child = figureOf(BODY, { age: 'child' })
    expect(child.below).toBeLessThan(adult.below)
    expect(child.torso[0].half).toBeLessThan(adult.torso[0].half)
  })

  it('widens the shoulders and the hips by their sliders (the frame), and a width by its own', () => {
    const wide = figureOf(BODY, { shoulders: 1.2, waist: 0.8 })
    expect(wide.torso.find(t => t.id === 'shoulders')!.half).toBeCloseTo(80 * 1.2)
    // (The waist takes a little of the frame, and its own slider.)
    expect(wide.torso.find(t => t.id === 'waist')!.half).toBeCloseTo(50 * 1.06 * 0.8)
    expect(wide.shoulder[0]).toBeCloseTo(100 + 80 * 1.2 * 0.8)
  })

  it('eases between widths', () => {
    const w = [{ v: 0, half: 10 }, { v: 1, half: 20 }]
    expect([widthAt(w, -1), widthAt(w, 0.5), widthAt(w, 2)]).toEqual([10, 15, 20])
    const F = figureOf(BODY)
    expect(torsoWidth(F, F.torso[1].y)).toBeCloseTo(50)
  })

  it('puts the joints where the pose swings them, the left side mirrored', () => {
    const F = figureOf(BODY)
    const standing = skeletonOf(F)
    expect(standing.R.shoulder[0] - 100).toBeCloseTo(100 - standing.L.shoulder[0])
    expect(standing.R.elbow[0]).toBeGreaterThan(standing.R.shoulder[0])
    const raised = skeletonOf(F, { id: 'p', name: 'P', angles: { shoulderR: 90, elbowR: 90 }, reach: { shoulderR: 0.5 } })
    expect(raised.R.elbow[0]).toBeCloseTo(raised.R.shoulder[0] + 50)
    expect(raised.R.elbow[1]).toBeCloseTo(raised.R.shoulder[1])
    expect(raised.L.elbow).toEqual(standing.L.elbow)
  })
})

describe('the renderer', () => {
  it('draws a part in its area\'s frame: the torso\'s width at each height, a limb along its segment', () => {
    const F = figureOf(BODY)
    const d = renderLook(lib([part('t', { shapes: [{ points: square(1, 0, 1), tone: 'base' }] })]), look())
    const [top] = nums(d.shapes[0].d)
    expect(top[0]).toBeCloseTo(100 - torsoWidth(F, F.neck.base))
    expect(top[1]).toBeCloseTo(F.neck.base)
    const arm = renderLook(lib([part('a', { area: 'upperArm', paired: true, shapes: [{ points: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], tone: 'base' }] })]), look())
    const sk = skeletonOf(F)
    // (Each is drawn once beside the body; the shoulder's muscle is drawn again over the chest: see limbs.test.ts.)
    const whole = arm.shapes.filter(s => !s.shoulder)
    expect(whole).toHaveLength(2)
    near(nums(whole[0].d)[0], sk.R.shoulder[0], sk.R.shoulder[1])
    // The left one is mirrored: its first point is the left shoulder.
    expect(nums(whole[1].d)[0][0]).toBeCloseTo(sk.L.shoulder[0], 1)
  })

  it('draws a shape in its own area when it names one (a garment\'s sleeve on the arm, its body on the torso)', () => {
    const F = figureOf(BODY)
    const sk = skeletonOf(F)
    const garment = part('g', { paired: true, z: 11, shapes: [{ points: square(0.5, 0, 0.5), tone: 'base' }, { points: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], tone: 'base', area: 'upperArm' }] })
    const d = { shapes: renderLook(lib([garment]), look()).shapes.filter(s => !s.shoulder) }
    expect(d.shapes).toHaveLength(4)
    // (The sleeves are drawn first: an arm lies beside the body, behind the torso.)
    near(nums(d.shapes[0].d)[0], sk.R.shoulder[0], sk.R.shoulder[1])
    expect(nums(d.shapes[1].d)[0][0]).toBeCloseTo(sk.L.shoulder[0], 1)
    expect(nums(d.shapes[2].d)[0][1]).toBeCloseTo(F.neck.base)
  })

  it('draws a base or its one shadow tone, in the slot\'s colour from the look, the palette or a plain one', () => {
    const d = renderLook(lib([part('t', { shapes: [{ points: square(), tone: 'base' }, { points: square(0.5), tone: 'shadow' }, { points: square(0.2), tone: 'base', slot: 'cloth1' }] })]), look())
    expect(d.shapes.map(s => s.fill)).toEqual(['#d9a07a', shade('#d9a07a'), colourOf(lib([]), look(), 'cloth1')])
    expect(renderLook(lib([part('t', { shapes: [{ points: square(), tone: 'base' }] })]), look({ colours: { skin: '#123456' } })).shapes[0].fill).toBe('#123456')
  })

  it('layers by z, then in the order the parts and shapes come', () => {
    const d = renderLook(lib([
      part('a', { z: 5, shapes: [{ points: square(), tone: 'base' }, { points: square(), tone: 'base', z: 1 }] }),
      part('b', { z: 3, shapes: [{ points: square(), tone: 'base' }] }),
    ]), look())
    expect(d.shapes.map(s => `${s.part}${s.z}`)).toEqual(['a1', 'b3', 'a5'])
  })

  it('draws a side-only shape on that side alone (the shadow keeps to the right of the picture)', () => {
    const d = renderLook(lib([part('a', { area: 'thigh', paired: true, shapes: [{ points: square(), tone: 'base' }, { points: square(), tone: 'shadow', side: 'R' }, { points: square(), tone: 'shadow', side: 'L' }] })]), look())
    expect(d.shapes.map(s => s.fill)).toEqual(['#d9a07a', shade('#d9a07a'), '#d9a07a', shade('#d9a07a')])
  })

  it('follows a pin to another area, and a landmark the expression moves', () => {
    const F = figureOf(BODY)
    const pinned = renderLook(lib([part('n', { shapes: [{ points: square(), tone: 'base', pins: { 0: { area: 'neck', u: -1, v: 1 } } }] })]), look())
    near(nums(pinned.shapes[0].d)[0], 100 - F.neck.half, F.neck.base)
    const mouth = part('m', { category: 'mouth', area: 'head', paired: true, shapes: [{ points: square(0.1, 0.7, 0.75), tone: 'base', pins: { 0: { landmark: 'mouthCorner', du: 0, dv: 0 } } }] })
    const expressions = [{ id: 'smile', name: 'Smile', moves: { mouthCorner: [0.1, -0.05] as [number, number] } }]
    const still = renderLook(lib([mouth], { expressions }), look({ parts: { mouth: ['m'] } }))
    const smiling = renderLook(lib([mouth], { expressions }), look({ parts: { mouth: ['m'] }, expression: 'smile' }))
    near(nums(still.shapes[0].d)[0], 100 + 0.3 * 40, 80)
    near(nums(smiling.shapes[0].d)[0], 100 + 0.4 * 40, 75)
    expect(nums(smiling.shapes[1].d)[0][0]).toBeCloseTo(100 - 0.4 * 40)
  })

  it('draws the chosen part of each category, the bare body and a whole face when none is chosen, and nothing of a category not chosen', () => {
    const parts = [
      part('b1', {}), part('b2', {}), part('h1', { category: 'head', area: 'head' }), part('h2', { category: 'head', area: 'head' }), part('e1', { category: 'eyes', area: 'head' }),
      part('br1', { category: 'brows', area: 'head' }), part('hair1', { category: 'hair', area: 'head' }), part('m1', { category: 'marks', area: 'head' }),
    ]
    expect(partsOf(lib(parts), look()).map(p => p.id)).toEqual(['b1', 'b2', 'h1', 'e1', 'br1'])
    expect(partsOf(lib(parts), look({ parts: { head: ['h2'], hair: ['hair1', 'gone'], body: ['b2'], brows: [] } })).map(p => p.id)).toEqual(['b2', 'h2', 'e1', 'hair1'])
  })

  it('gives the box of the figure and a square portrait crop of the head and shoulders', () => {
    const d = renderLook(starterLibrary(), look())
    expect(d.box.h).toBeGreaterThan(600)
    expect(d.portrait.w).toBe(d.portrait.h)
    expect(d.portrait.y).toBeLessThan(starterLibrary().body.head.top)
  })
})

describe('outlines and shade', () => {
  it('curve through the points, and keep a corner sharp', () => {
    expect(outline([[0, 0], [10, 0], [10, 10]])).toMatch(/^M0 0C.+Z$/)
    expect(outline([[0, 0, 1], [10, 0, 1], [10, 10, 1]])).toBe('M0 0C0 0 10 0 10 0C10 0 10 10 10 10C10 10 0 0 0 0Z')
    expect(outline([[0, 0]])).toBe('')
  })

  it('darken a colour into its shadow tone', () => {
    expect(shade('#ffffff')).toBe('#d9d9d9')
    expect(shade('#d9a07a')).not.toBe('#d9a07a')
  })
})

describe('the starter set', () => {
  it('has a whole bare body, a head, palettes for every slot, and every shape with at least three points', () => {
    const s = starterLibrary()
    expect(s.parts.filter(p => p.category === 'body').map(p => p.area).sort()).toEqual(['foot', 'foreArm', 'hand', 'neck', 'shin', 'thigh', 'torso', 'upperArm'])
    expect(s.parts.some(p => p.category === 'head')).toBe(true)
    expect(s.palettes.map(p => p.slot)).toEqual(['skin', 'hair', 'eyes', 'lips', 'cloth1', 'cloth2', 'cloth3', 'accent', 'metal', 'white', 'dark'])
    expect(s.parts.every(p => p.shapes.every(sh => sh.points.length >= 3))).toBe(true)
    expect(new Set(s.parts.map(p => p.id)).size).toBe(s.parts.length)
  })

  it('has the face and hair from the portrait builder and the six poses, each pose moving the figure', () => {
    const s = starterLibrary()
    for (const cat of ['head', 'ears', 'eyes', 'brows', 'nose', 'mouth', 'facialHair', 'marks', 'hair', 'top', 'bottom', 'dress', 'outer'] as const) expect(s.parts.filter(p => p.category === cat).length).toBeGreaterThan(5)
    for (const cat of ['shoes', 'accessory'] as const) expect(s.parts.filter(p => p.category === cat).length).toBeGreaterThan(3)
    expect(s.poses.filter(p => !p.emotion).map(p => p.id)).toEqual(['standing', 'sitting', 'walking', 'crossed', 'hips', 'pointing'])
    const F = figureOf(s.body)
    const standing = skeletonOf(F, s.poses[0])
    for (const pose of s.poses.filter(p => !p.emotion).slice(1)) expect(skeletonOf(F, pose)).not.toEqual(standing)
    // Pointing: the right arm straight out to the side.
    const pointing = skeletonOf(F, s.poses.find(p => p.id === 'pointing'))
    expect(pointing.R.wrist[0]).toBeGreaterThan(pointing.R.shoulder[0] + F.limbs.upperArm.length)
    expect(Math.abs(pointing.R.wrist[1] - pointing.R.shoulder[1])).toBeLessThan(20)
    // A look that names no face part has a whole face; one that names a hairstyle has it.
    const ids = renderLook(s, look({ parts: { hair: ['hair.long'] } })).shapes.map(sh => sh.part)
    for (const id of ['head.oval', 'ears.average', 'eyes.almond', 'brows.soft', 'nose.straight', 'mouth.medium', 'hair.long']) expect(ids).toContain(id)
  })

  it('is the seed the backend ships (run `npm run creator-seed` after changing it)', () => {
    const here = path.dirname(fileURLToPath(import.meta.url))
    const seed = JSON.parse(readFileSync(path.resolve(here, '../../../../../../../backend/app/seed/character_library.json'), 'utf-8')) as CharacterLibrary
    expect(seed).toEqual(starterLibrary())
  })
})

describe('a part\'s own colour, the lips and the crops (C3)', () => {
  it('draws a part\'s shapes of its own slot in its own colour, and a shape of another slot in that slot\'s', () => {
    const coat = part('outer.coat', { category: 'outer', slot: 'cloth3', shapes: [{ points: square(), tone: 'base' }, { points: square(0.5), tone: 'shadow' }, { points: square(0.2), tone: 'base', slot: 'metal' }] })
    const l = look({ parts: { outer: ['outer.coat'] }, colours: { cloth3: '#223344', metal: '#a8a8b0' }, partColours: { 'outer.coat': '#a5492f' } })
    const fills = renderLook(lib([coat]), l).shapes.filter(s => s.part === 'outer.coat').map(s => s.fill)
    expect(fills).toEqual(['#a5492f', shade('#a5492f'), '#a8a8b0'])
    // without a colour of its own, it is its slot's
    expect(renderLook(lib([coat]), { ...l, partColours: {} }).shapes.filter(s => s.part === 'outer.coat')[0].fill).toBe('#223344')
  })

  it('draws lips the look leaves out in the skin\'s natural lip colour, and chosen lips as chosen', () => {
    expect(colourOf(lib([]), look({ colours: { skin: '#8d5524' } }), 'lips')).toBe(naturalLips('#8d5524'))
    expect(colourOf(lib([]), look({ colours: {} }), 'lips')).toBe(naturalLips('#d9a07a'))
    expect(colourOf(lib([]), look({ colours: { skin: '#8d5524', lips: '#a5525a' } }), 'lips')).toBe('#a5525a')
    expect(naturalLips('#f6ddc9')).not.toBe(naturalLips('#43291c'))
  })

  it('crops a square round each feature of the face, and round where a garment is', () => {
    const s = starterLibrary()
    const d = renderLook(s, look())
    const F = d.figure
    const inside = (b: { x: number; y: number; w: number; h: number }, x: number, y: number) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h
    const head = (id: string): [number, number] => { const [u, v] = F.landmarks[id]; return [100 + u * F.head.half, F.head.top + (F.head.chin - F.head.top) * v] }
    for (const crop of ['head', 'face', 'eyes', 'brows', 'nose', 'mouth', 'ears', 'torso', 'long', 'legs', 'feet', 'waist'] as const) {
      const b = cropOf(d, crop)
      expect(b.w, crop).toBeCloseTo(b.h, 5)
      expect(b.w, crop).toBeGreaterThan(10)
    }
    // the eyes and the brows are cropped round the eye on the left of the picture, with the right one running off the edge
    expect(inside(cropOf(d, 'eyes'), 200 - head('eye')[0], head('eye')[1])).toBe(true)
    expect(inside(cropOf(d, 'nose'), ...head('noseTip'))).toBe(true)
    expect(inside(cropOf(d, 'mouth'), 100, head('lipUp')[1])).toBe(true)
    expect(inside(cropOf(d, 'feet'), d.skeleton.R.ankle[0], d.skeleton.R.ankle[1])).toBe(true)
    expect(inside(cropOf(d, 'torso'), 100, F.neck.base)).toBe(true)
    expect(cropOf(d, 'figure')).toEqual(d.box)
    expect(cropOf(d, 'portrait')).toEqual(d.portrait)
  })
})

describe('a face part the library does not have', () => {
  it('draws the first of its category, and none stays none', () => {
    const s = starterLibrary()
    const firstEyes = s.parts.find(p => p.category === 'eyes')!.id
    expect(partsOf(s, look({ parts: { eyes: ['eyes.from-a-newer-library'] } })).filter(p => p.category === 'eyes').map(p => p.id)).toEqual([firstEyes])
    expect(partsOf(s, look({ parts: { brows: [] } })).some(p => p.category === 'brows')).toBe(false)
    expect(partsOf(s, look({ parts: { hair: ['hair.gone'] } })).some(p => p.category === 'hair')).toBe(false)
  })
})
