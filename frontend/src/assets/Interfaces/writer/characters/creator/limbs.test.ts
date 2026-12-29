import { describe, expect, it } from 'vitest'
import type { CharacterLibrary, CreatorBody, CreatorLook, CreatorPart, CreatorPose } from '../../../../../api/types'
import { AVERAGE_BODY, figureOf, skeletonOf, trunkOf, widthAt, type Width } from './figure'
import type { Pt } from './geometry'
import { layerOf, layoutOf, limbFrames, renderLook, shadowSide } from './render'
import { SEED_VERSION, baseBody, starterLibrary } from './starterSet'

// FG1: a limb is one frame that bends, an arm lies beside the body, and a pose moves the trunk.

const even: Width[] = [{ v: 0, half: 10 }, { v: 1, half: 10 }]
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])
// A limb of two segments 100 long, hanging from (0, 0), its second segment bent by `deg` to the picture's right.
const bent = (deg: number, widths: Width[][] = [even, even]) => {
  const a = (deg * Math.PI) / 180
  const joints: Pt[] = [[0, 0], [0, 100], [Math.sin(a) * 100, 100 + Math.cos(a) * 100]]
  return { joints, frames: limbFrames(joints, widths, 1) }
}

describe('a limb as one frame that bends', () => {
  it('is its segments\' own straight frames when it does not bend, and away from a joint when it does', () => {
    const straight = bent(0).frames
    expect(dist(straight[0](1, 0.5), [10, 50])).toBeLessThan(1e-9)
    expect(straight[1](-1, 0.5)[0]).toBeCloseTo(-10)
    expect(straight[1](-1, 0.5)[1]).toBeCloseTo(150)
    const { frames } = bent(90)
    // The upper segment's middle has not moved; the lower one's middle is along its own line (it points to the right, so "across" is up and down).
    expect(dist(frames[0](1, 0.5), [10, 50])).toBeLessThan(1e-9)
    expect(frames[1](1, 0.5)[0]).toBeCloseTo(50)
    expect(frames[1](1, 0.5)[1]).toBeCloseTo(90)
  })

  it('has no gap and no ball at a joint, at any bend from 0 to 150 degrees', () => {
    for (let deg = 0; deg <= 150; deg += 15) {
      const { joints, frames } = bent(deg)
      for (const u of [-1, -0.5, 0, 0.5, 1]) {
        // Where the upper segment ends is where the lower one begins: one piece.
        const end = frames[0](u, 1), start = frames[1](u, 0)
        expect(dist(end, start)).toBeLessThan(1e-9)
        // And that place is the limb's width from the joint, no further: the joint is not a ball wider than the limb.
        expect(dist(end, joints[1])).toBeCloseTo(Math.abs(u) * 10, 6)
      }
      // Along the outside of the bend the frame goes round the joint without a jump.
      let last = frames[0](1, 0.8)
      for (let i = 1; i <= 40; i += 1) {
        const v = 0.8 + (i / 40) * 0.4
        const p = v <= 1 ? frames[0](1, v) : frames[1](1, v - 1)
        expect(dist(p, last)).toBeLessThan(6)
        last = p
      }
    }
  })

  it('carries a shape past the end of its segment on along the next one', () => {
    const { frames } = bent(60)
    const past = frames[0](0.5, 1.5), same = frames[1](0.5, 0.5)
    expect(dist(past, same)).toBeLessThan(1e-9)
    // And before the start of a segment, back along the one before it.
    expect(dist(frames[1](-0.5, -0.5), frames[0](-0.5, 0.5))).toBeLessThan(1e-9)
  })

  it('gives each side of a limb its own width where they differ', () => {
    const two: Width[] = [{ v: 0, half: 10, outer: 12, inner: 6 }, { v: 1, half: 10, outer: 12, inner: 6 }]
    expect(widthAt(two, 0.5)).toBe(10)
    expect(widthAt(two, 0.5, 1)).toBe(12)
    expect(widthAt(two, 0.5, -1)).toBe(6)
    const { frames } = bent(0, [two, even])
    expect(frames[0](1, 0.5)[0]).toBeCloseTo(12)
    expect(frames[0](-1, 0.5)[0]).toBeCloseTo(-6)
    // A side with no width of its own has the limb's.
    expect(widthAt(even, 0.5, 1)).toBe(10)
  })
})

// A small body, as the renderer's own tests have.
const limb = (length = 100) => ({ length, widths: [{ id: 'arm', v: 0, half: 10 }, { id: 'arm', v: 1, half: 10 }] })
const BODY: CreatorBody = {
  head: { top: 0, chin: 100, half: 40 }, below: 650,
  neck: { f: 0.05, half: 15 },
  torso: [{ id: 'shoulders', f: 0.1, half: 80 }, { id: 'chest', f: 0.16, half: 70 }, { id: 'waist', f: 0.3, half: 50 }, { id: 'hips', f: 0.45, half: 60 }],
  shoulder: { u: 0.8, f: 0.12 }, hip: { u: 0.5, f: 0.42 },
  limbs: { upperArm: limb(), foreArm: limb(), hand: limb(50), thigh: limb(), shin: limb(), foot: limb(30) },
  landmarks: {},
}
const part = (id: string, extra: Partial<CreatorPart>): CreatorPart => ({ id, name: id, category: 'body', area: 'torso', paired: false, z: 0, slot: 'skin', shapes: [], ...extra })
const square: CreatorPart['shapes'][number]['points'] = [[-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1]]
const lib = (parts: CreatorPart[], poses: CreatorPose[] = []): CharacterLibrary => ({ schemaVersion: 1, seedVersion: 1, body: BODY, parts, palettes: [], poses, hands: [], expressions: [], emotions: [], items: [] })
const look = (pose = 'standing'): CreatorLook => ({ body: AVERAGE_BODY, parts: {}, colours: {}, pose, expression: 'neutral' })
const pose = (extra: Partial<CreatorPose>): CreatorPose => ({ id: 'p', name: 'P', angles: {}, ...extra })

describe('an arm beside the body', () => {
  const parts = [
    part('torso', { z: 10, shapes: [{ points: square, tone: 'base' }] }),
    part('arm', { area: 'upperArm', paired: true, z: 12, shapes: [{ points: square, tone: 'base' }, { points: square, tone: 'shadow', z: 12.5 }] }),
    part('sleeve', { area: 'upperArm', paired: true, z: 13, shapes: [{ points: square, tone: 'base' }] }),
    part('hand', { area: 'hand', paired: true, z: 14, shapes: [{ points: square, tone: 'base' }] }),
  ]
  it('is drawn behind the torso, whatever is on it in its own order, the hand where the library puts it', () => {
    const d = renderLook(lib(parts), look())
    const behind = d.shapes.filter(s => s.z < 10)
    expect(behind.map(s => s.part)).toEqual(['arm', 'arm', 'arm', 'arm', 'sleeve', 'sleeve'])
    expect(behind.slice(0, 4).map(s => s.tone)).toEqual(['base', 'base', 'shadow', 'shadow'])
    expect(d.shapes.filter(s => s.part === 'hand').map(s => s.z)).toEqual([14, 14])
  })

  it('has only the shoulder\'s muscle over the end of the chest: the outer top of the upper arm, drawn again at its own layer', () => {
    const d = renderLook(lib(parts), look())
    const sk = skeletonOf(figureOf(BODY))
    const over = d.shapes.filter(s => s.shoulder)
    expect(d.shapes.filter(s => s.z >= 12 && s.part !== 'hand')).toEqual(over)
    // The arm, its shadow and its sleeve, each side.
    expect(over.map(s => `${s.part}${s.z}`)).toEqual(['arm12', 'arm12', 'arm12.5', 'arm12.5', 'sleeve13', 'sleeve13'])
    // Each is the part of its shape above the line from inside the top of the arm to halfway down its outer edge: none of it is below the middle of the arm.
    const pts = (path: string) => { const n = path.match(/-?\d+(\.\d+)?/g)!.map(Number); return Array.from({ length: n.length / 2 }, (_, i) => [n[2 * i], n[2 * i + 1]]) }
    const right = pts(over[0].d)
    const half = (sk.R.shoulder[1] + sk.R.elbow[1]) / 2
    expect(Math.max(...right.map(p => p[1]))).toBeLessThan(half + 4)
    expect(Math.max(...right.map(p => p[0]))).toBeGreaterThan(sk.R.shoulder[0] + 8)
  })

  it('comes in front of everything when its pose says so, that arm alone and its hand with it', () => {
    const d = renderLook(lib(parts, [pose({ front: { armR: true } })]), look('p'))
    // The left arm and its sleeve behind the torso, the left shoulder over it and the left hand; then all of the right arm, its sleeve and its hand.
    expect(d.shapes.map(s => s.part)).toEqual(['arm', 'arm', 'sleeve', 'torso', 'arm', 'arm', 'sleeve', 'hand', 'arm', 'arm', 'sleeve', 'hand'])
    expect(d.shapes.slice(8).every(s => s.z > 100)).toBe(true)
    expect(layerOf(12, 'upperArm', 1, {})).toBeLessThan(10)
    expect(layerOf(12, 'upperArm', 1, { armR: true })).toBeGreaterThan(100)
    expect(layerOf(12, 'upperArm', -1, { armR: true })).toBeLessThan(10)
    // (FG5) A leg in front is over the body, under an arm in front.
    expect(layerOf(2, 'shin', -1, { legL: true })).toBeGreaterThan(50)
    expect(layerOf(2, 'shin', -1, { legL: true })).toBeLessThan(100)
    expect(layerOf(10, 'torso', 1, { armR: true, legR: true })).toBe(10)
  })
})

describe('the light from the upper left, whichever way a limb points', () => {
  it('shades a hanging limb on the right of the picture, and a raised one underneath', () => {
    const F = figureOf(BODY)
    const still = skeletonOf(F)
    // Hanging: the right arm's outer side, the left arm's inner side (the R shapes on the right, the L shapes on the left, as before).
    expect(shadowSide('upperArm', 1, still.R)).toBe('R')
    expect(shadowSide('upperArm', -1, still.L)).toBe('L')
    expect(shadowSide('thigh', 1, still.R)).toBe('R')
    expect(shadowSide('shin', -1, still.L)).toBe('L')
    // Held out to the side: underneath, which is the inner side of either arm.
    const out = skeletonOf(F, pose({ angles: { shoulderR: 90, elbowR: 90, shoulderL: 90, elbowL: 90 } }))
    expect(shadowSide('upperArm', 1, out.R)).toBe('L')
    expect(shadowSide('foreArm', 1, out.R)).toBe('L')
    expect(shadowSide('upperArm', -1, out.L)).toBe('L')
    // The torso and the head keep the right of the picture.
    expect(shadowSide('torso', 1, out.R)).toBe('R')
    expect(shadowSide('head', -1, out.L)).toBe('L')
    const parts = [part('arm', { area: 'upperArm', paired: true, z: 12, shapes: [{ points: square, tone: 'shadow', side: 'R', name: 'outer' }, { points: [[-1, 0, 1], [0, 0, 1], [0, 1, 1], [-1, 1, 1]], tone: 'shadow', side: 'L', name: 'inner' }] })]
    const d = renderLook(lib(parts, [pose({ angles: { shoulderR: 90, elbowR: 90 } })]), look('p'))
    // One shape for each arm (and its shoulder drawn again): the inner one on both.
    expect(d.shapes.filter(s => !s.shoulder)).toHaveLength(2)
  })
})

describe('a pose that moves the trunk', () => {
  const F = figureOf(BODY)
  it('leaves a pose with no such move exactly as it was', () => {
    const T = trunkOf(F, pose({ angles: { shoulderR: 20 } }))
    expect(T.moved).toBe(false)
    expect(T.at(30, 200)).toEqual([130, 200])
    expect(T.head([90, 50])).toEqual([90, 50])
  })

  it('tilts the hips\' line and the shoulders\' line, each its own way', () => {
    const still = skeletonOf(F)
    const sk = skeletonOf(F, pose({ torso: { hips: 6, shoulders: -5 } }))
    // Positive: the picture's right side lower.
    expect(sk.R.hip[1]).toBeGreaterThan(still.R.hip[1])
    expect(sk.L.hip[1]).toBeLessThan(still.L.hip[1])
    expect(sk.R.shoulder[1]).toBeLessThan(still.R.shoulder[1])
    expect(sk.L.shoulder[1]).toBeGreaterThan(still.L.shoulder[1])
  })

  it('leans above the waist and shifts over a foot, the head staying on the neck', () => {
    const still = skeletonOf(F)
    const lean = skeletonOf(F, pose({ torso: { lean: 12 } }))
    // (The hips hardly move: the lean is above them.)
    expect(dist(lean.R.hip, still.R.hip)).toBeLessThan(0.5)
    expect(lean.R.shoulder[0]).toBeGreaterThan(still.R.shoulder[0] + 5)
    expect(lean.L.shoulder[0]).toBeGreaterThan(still.L.shoulder[0] + 5)
    const shift = skeletonOf(F, pose({ torso: { shift: -8 } }))
    expect(shift.R.hip[0]).toBeCloseTo(still.R.hip[0] - 8)
    expect(shift.L.shoulder[0]).toBeCloseTo(still.L.shoulder[0] - 8)
    // The head moves with the neck's base, and tilts with the lean.
    const T = trunkOf(F, pose({ torso: { lean: 12 } }))
    const base = T.at(0, F.neck.base)
    expect(base[0]).toBeGreaterThan(105)
    expect(T.headTilt).toBeCloseTo(6)
    const layout = layoutOf(lib([], [pose({ torso: { lean: 12 } })]), look('p'))
    const chin = layout.frame('head', 1)(0, 1), neckTop = layout.frame('neck', 1)(0, 0), neckBase = layout.frame('neck', 1)(0, 1), chest = layout.frame('torso', 1)(0, 0)
    expect(Math.abs(chin[0] - base[0])).toBeLessThan(6)
    // The neck runs from the head to the shoulders: its top is on the head, its base on the trunk.
    expect(dist(neckTop, T.head([100, F.neck.top]))).toBeLessThan(1e-9)
    expect(dist(neckBase, chest)).toBeLessThan(1e-9)
  })

  it('raises a shoulder with its arm, after the first thirty degrees', () => {
    const still = skeletonOf(F)
    expect(skeletonOf(F, pose({ angles: { shoulderR: 30 } })).R.shoulder).toEqual(still.R.shoulder)
    const up = skeletonOf(F, pose({ angles: { shoulderR: 150 } }))
    expect(up.R.shoulder[1]).toBeLessThan(still.R.shoulder[1] - 10)
    expect(up.R.shoulder[0]).toBeLessThan(still.R.shoulder[0])
    expect(up.L.shoulder).toEqual(still.L.shoulder)
    // The torso's shoulder goes with it, so the arm stays on the body and a garment rides up; the middle of the chest stays.
    const T = trunkOf(F, pose({ angles: { shoulderR: 150 } }))
    const tip = T.at(80, F.torso[0].y)
    expect(tip[1]).toBeLessThan(F.torso[0].y - 10)
    expect(T.at(0, F.torso[0].y)).toEqual([100, F.torso[0].y])
    expect(T.at(-80, F.torso[0].y)).toEqual([20, F.torso[0].y])
  })
})

describe('the starter set, drawn again for the limbs (seed 6)', () => {
  const body = baseBody(), set = starterLibrary()
  it('gives each limb its masses: the two sides have their own widths, and their high points are not level', () => {
    expect(SEED_VERSION).toBeGreaterThanOrEqual(6)
    for (const limb of ['upperArm', 'foreArm', 'thigh', 'shin'] as const) expect(body.limbs[limb].widths.some(w => w.outer != null && w.inner != null && w.outer !== w.inner)).toBe(true)
    // Where each side is widest along the forearm and the calf: the outside high, the inside lower.
    const peak = (limb: 'foreArm' | 'shin', side: 'outer' | 'inner') => body.limbs[limb].widths.slice(1).reduce((a, w) => ((w[side] ?? w.half) > (a[side] ?? a.half) ? w : a)).v
    expect(peak('foreArm', 'outer')).toBeLessThan(peak('foreArm', 'inner'))
    expect(peak('shin', 'outer')).toBeLessThan(peak('shin', 'inner'))
    // A limb's own half width is unchanged at its joints, so the segments still meet.
    const end = (limb: 'upperArm' | 'thigh') => body.limbs[limb].widths[body.limbs[limb].widths.length - 1]
    expect(end('upperArm').id).toBe('elbow')
    expect(end('thigh').half).toBe(body.limbs.shin.widths[0].half)
  })

  it('shades an arm and a leg with one band through the joint, and marks the knee and the shoulder\'s end', () => {
    const arm = set.parts.find(p => p.id === 'body.upperArm')!, fore = set.parts.find(p => p.id === 'body.foreArm')!
    const bands = arm.shapes.filter(s => s.tone === 'shadow' && s.side)
    expect(bands.map(s => s.side)).toEqual(['R', 'L'])
    // Each band's points past the elbow are pinned to the forearm.
    for (const b of bands) expect(Object.values(b.pins ?? {}).every(p => 'area' in p && p.area === 'foreArm')).toBe(true)
    expect(Object.keys(bands[0].pins ?? {}).length).toBeGreaterThan(8)
    expect(fore.shapes.filter(s => s.tone === 'shadow')).toHaveLength(0)
    const thigh = set.parts.find(p => p.id === 'body.thigh')!
    expect(thigh.shapes.map(s => s.name).filter(Boolean)).toEqual(['Under the kneecap'])
    expect(arm.shapes.map(s => s.name).filter(Boolean)).toEqual(['The shoulder\'s end'])
    // A long sleeve and a full trouser leg the same.
    const sleeve = set.parts.find(p => p.id === 'outer.coat')!.shapes.filter(s => s.area === 'upperArm' && s.tone === 'shadow')
    expect(sleeve.every(s => Object.keys(s.pins ?? {}).length > 0)).toBe(true)
  })

  it('brings the arms in front where they cross the body, and draws every pose whole', () => {
    // (R2: the stances; the emotions' bodies have tests of their own.)
    const stances = set.poses.filter(p => !p.emotion)
    expect(stances.filter(p => p.front?.armR && p.front?.armL).map(p => p.id)).toEqual(['sitting', 'crossed'])
    for (const p of stances) {
      const d = renderLook(set, { body: AVERAGE_BODY, parts: {}, colours: {}, pose: p.id, expression: 'neutral' })
      expect(d.shapes.length).toBeGreaterThan(20)
      expect(d.shapes.every(s => !/NaN|Infinity/.test(s.d))).toBe(true)
    }
  })
})

describe('finding a place in a frame that bends', () => {
  it('finds the place a point of a bent arm was drawn from, and of a trunk that leans', () => {
    const layout = layoutOf(lib([], [pose({ angles: { shoulderR: 40, elbowR: 120, shoulderL: 40, elbowL: 120 }, torso: { lean: 10, hips: 4 } })]), look('p'))
    for (const area of ['upperArm', 'foreArm', 'torso', 'neck', 'head'] as const) for (const k of [1, -1] as const) for (const [u, v] of [[0.6, 0.3], [-0.7, 0.95], [0.4, 0.05], [-0.2, 0.6]]) {
      const at = layout.frame(area, k)(u, v)
      const [bu, bv] = layout.unframe(area, k)(at[0], at[1])
      expect(bu).toBeCloseTo(u, 4)
      expect(bv).toBeCloseTo(v, 4)
    }
  })
})
