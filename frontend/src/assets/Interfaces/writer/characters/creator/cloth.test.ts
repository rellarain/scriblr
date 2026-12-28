import { describe, expect, it } from 'vitest'
import type { CharacterLibrary, CreatorBodySliders, CreatorLook, CreatorPart, CreatorShape } from '../../../../../api/types'
import { bandOf, thin, turnOf } from './cloth'
import { AVERAGE_BODY, torsoWidth } from './figure'
import type { Pt } from './geometry'
import { pointsOf } from './garment'
import { BODY_PRESETS, presetBody } from './look'
import { layoutOf, renderLook } from './render'
import { starterLibrary } from './starterSet'

// FG4: cloth. A shape that hugs is drawn along the body between its points, so a garment is a few points on any body; its shadow is made; loose cloth hangs from
// the bust or the hips and rests on the legs; folds are drawn where drapery has them; close cloth shows the body's lines.

const starter = starterLibrary()
const bodies = BODY_PRESETS.map(p => ({ name: p.name, body: { ...AVERAGE_BODY, ...presetBody(p, AVERAGE_BODY) } as CreatorBodySliders }))
const body = (name: string) => bodies.find(b => b.name === name)!.body
const look = (extra: Partial<CreatorLook> = {}): CreatorLook => ({ body: AVERAGE_BODY, parts: {}, colours: {}, pose: 'standing', expression: 'neutral', ...extra })
// The starter set's body and poses with only the parts given (no face: the figure is drawn faster).
const lib = (parts: CreatorPart[]): CharacterLibrary => ({ ...starter, parts: [...starter.parts.filter(p => p.category === 'body'), ...parts] })
const part = (id: string, shapes: CreatorShape[], extra: Partial<CreatorPart> = {}): CreatorPart => ({ id, name: id, category: 'top', area: 'torso', paired: true, z: 10.6, slot: 'cloth1', shapes, ...extra })
const garment = (id: string) => starter.parts.find(p => p.id === id)!
const wearing = (ids: string[], extra: Partial<CreatorLook> = {}) => look({ parts: { top: ids.filter(i => i.startsWith('top.')), bottom: ids.filter(i => i.startsWith('bottom.')), dress: ids.filter(i => i.startsWith('dress.')), outer: ids.filter(i => i.startsWith('outer.')) }, ...extra })
// Whether a place is inside an outline, as a filled path is (a sleeve folded over itself at a bent elbow still covers what is under both layers).
const inside = (p: Pt, poly: Pt[]) => {
  let turns = 0
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[j], b = poly[i], left = (b[0] - a[0]) * (p[1] - a[1]) - (p[0] - a[0]) * (b[1] - a[1])
    if (a[1] <= p[1] && b[1] > p[1] && left > 0) turns += 1
    else if (a[1] > p[1] && b[1] <= p[1] && left < 0) turns -= 1
  }
  return turns !== 0
}

describe('a shape that hugs', () => {
  // The right half of a plain front, from the armpit to above the hips: four points, its side an edge of the body with room.
  const front: CreatorShape = { points: [[0, 0.22, 1], [1.1, 0.22, 1], [1.1, 0.8, 1], [0, 0.8, 1]], tone: 'base', hug: true }

  it('runs along the body between two points, with their room, on every starting body', () => {
    for (const b of bodies) {
      const layout = layoutOf(lib([part('t', [front])]), look({ body: b.body })), F = layout.figure
      const y = (v: number) => F.neck.base + (F.crotch - F.neck.base) * v
      const room = [0.1 * torsoWidth(F, y(0.22)), 0.1 * torsoWidth(F, y(0.8))]
      const side = layout.trace(front, 'torso', 1)!.samples!.filter(s => s.on && s.on.q > 1 && s.on.w > 0.221 && s.on.w < 0.799)
      expect(side.length).toBeGreaterThan(20)
      for (const s of side) {
        const off = s.at[0] - 100 - torsoWidth(F, s.at[1])
        expect(off, b.name).toBeGreaterThan(Math.min(...room) - 0.05)
        expect(off, b.name).toBeLessThan(Math.max(...room) + 0.05)
      }
    }
  })

  it('where a plain shape of the same points cuts straight across the picture', () => {
    const plain: CreatorShape = { ...front, hug: false }
    const layout = layoutOf(lib([part('t', [plain])]), look({ body: body('Curvy') })), F = layout.figure
    const pts = layout.trace(plain, 'torso', 1)!.points
    // Its side is a straight line from the armpit to the hips, so the waist stands clear of it.
    const waist = F.torso.find(t => t.id === 'waist')!
    const at = pts[1], to = pts[2], x = at[0] + ((to[0] - at[0]) * (waist.y - at[1])) / (to[1] - at[1])
    expect(x - 100 - waist.half).toBeGreaterThan(6)
  })

  it('keeps a point where a plain shape would put it (so the admin\'s editor shows it there), and finds its way back', () => {
    const layout = layoutOf(lib([part('t', [front])]), look({ body: body('Heavy'), pose: 'hips' }))
    for (const k of [1, -1] as const) {
      expect(layout.place([1.1, 0.5], undefined, 'torso', k, front)[0]).toBeCloseTo(layout.place([1.1, 0.5], undefined, 'torso', k)[0], 6)
      const sleeve: CreatorShape = { points: [], tone: 'base', hug: true }
      for (const [area, u, v] of [['torso', 1.2, 0.6], ['torso', 0.4, 1.3], ['upperArm', -1.3, 0.5], ['foreArm', 1.4, 0.8], ['thigh', 1.2, 0.3], ['shin', -1.1, 0.6]] as const) {
        const shape = area === 'torso' ? { ...front, hang: 0.8, flare: 0.1 } : sleeve
        const at = layout.place([u, v], undefined, area, k, shape)
        const [bu, bv] = layout.unframe(area, k, shape)(at[0], at[1])
        expect(bu, area).toBeCloseTo(u, 3)
        expect(bv, area).toBeCloseTo(v, 3)
      }
    }
  })

  it('follows a limb through its joint: a long sleeve covers the arm in every pose', () => {
    const top = garment('top.longsleeve'), sleeve = top.shapes.find(s => s.area === 'upperArm')!
    expect(sleeve.points.length).toBe(6)
    for (const pose of starter.poses) {
      const layout = layoutOf(lib([top]), look({ pose: pose.id }))
      for (const k of [1, -1] as const) {
        const poly = layout.trace(sleeve, 'upperArm', k)!.points
        for (const area of ['upperArm', 'foreArm'] as const) for (const v of [0.15, 0.4, 0.7, 0.9]) for (const u of [-0.9, 0, 0.9]) {
          expect(inside(layout.frame(area, k)(u, v), poly), `${pose.id} ${area} ${u} ${v}`).toBe(true)
        }
      }
    }
  })

  it('is drawn as a path of straight lines that leaves out the points a line can stand for', () => {
    expect(thin([[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [0, 3]])).toEqual([[0, 0], [3, 0], [3, 3], [0, 3]])
    const d = renderLook(lib([part('t', [front])]), look({ parts: { top: ['t'] } })).shapes.find(s => s.part === 't')!.d
    expect(d).toMatch(/^M[-\d. ]+(L[-\d. ]+)+Z$/)
  })
})

describe('cloth that hangs', () => {
  const half = (hang: number, extra: Partial<CreatorShape> = {}): CreatorShape => ({ points: [[0, 0.22, 1], [1.08, 0.22, 1], [1.08, 1.5, 1], [0, 1.5, 1]], tone: 'base', hug: true, hang, ...extra })
  const sideOf = (shape: CreatorShape, b: CreatorBodySliders, pose = 'standing') => {
    const layout = layoutOf(lib([part('t', [shape])]), look({ body: b, pose }))
    return { layout, side: layout.trace(shape, 'torso', 1)!.samples!.filter(s => s.on && s.on.q > 1 && s.on.w > 0.221 && s.on.w < 1.499).map(s => ({ x: s.at[0] - 100, y: s.at[1], w: s.on!.w })) }
  }

  it('falls straight from the widest place above it, where close cloth follows the body in', () => {
    const b = body('Curvy')
    const close = sideOf(half(0), b), loose = sideOf(half(1), b)
    const waist = close.layout.figure.torso.find(t => t.id === 'waist')!.y
    const at = (side: Array<{ x: number; y: number }>, y: number) => side.reduce((best, s) => (Math.abs(s.y - y) < Math.abs(best.y - y) ? s : best)).x
    expect(at(loose.side, waist)).toBeGreaterThan(at(close.side, waist) + 5)
    // Hanging, it is never narrower lower down.
    for (let i = 1; i < loose.side.length; i += 1) expect(loose.side[i].x).toBeGreaterThanOrEqual(loose.side[i - 1].x - 0.4)
  })

  it('rests on the legs below the hips, and flares', () => {
    for (const b of bodies) {
      const { layout, side } = sideOf(half(1, { hangFrom: 'hips' }), b.body)
      // The thigh's outer side, halfway down it: inside the cloth.
      const thigh = layout.frame('thigh', 1)(1, 0.5)
      const near = side.reduce((best, s) => (Math.abs(s.y - thigh[1]) < Math.abs(best.y - thigh[1]) ? s : best))
      expect(near.x + 100, b.name).toBeGreaterThan(thigh[0])
    }
    const straight = sideOf(half(1, { hangFrom: 'hips' }), AVERAGE_BODY).side, flared = sideOf(half(1, { hangFrom: 'hips', flare: 0.15 }), AVERAGE_BODY).side
    expect(flared[flared.length - 1].x).toBeGreaterThan(straight[straight.length - 1].x + 10)
  })

  it('has its long folds where it comes off the body, and none on a body it lies against', () => {
    // A fold from the bust down to a hem at the belly: on a slight body the cloth hangs free of the waist; on a body that is widest at the belly it never does.
    const fold: CreatorShape = { points: [[0.5, 0.3], [0.55, 0.6, 1], [0.6, 0.6, 1]], tone: 'shadow', hug: true, hang: 1, drape: true }
    const heavy = { ...AVERAGE_BODY, weight: 1.6, sits: 'middle' as const }
    expect(layoutOf(lib([part('t', [fold])]), look({ body: body('Slight') })).trace(fold, 'torso', 1)).not.toBeNull()
    expect(layoutOf(lib([part('t', [fold])]), look({ body: heavy })).trace(fold, 'torso', 1)).toBeNull()
    // It starts no higher than where the cloth comes off the body.
    const layout = layoutOf(lib([part('t', [fold])]), look({ body: body('Slight') }))
    const free = layout.hug(1).free(fold)
    expect(free).toBeGreaterThan(0.3)
    expect(Math.min(...layout.trace(fold, 'torso', 1)!.samples!.map(s => s.on!.w))).toBeCloseTo(free, 6)
  })
})

describe('a made shadow', () => {
  it('is a band down the side away from the light: on the right half of a torso, and on the side of a limb that is away from it', () => {
    const front: CreatorShape = { points: [[0, 0.22, 1], [1.1, 0.22, 1], [1.1, 0.8, 1], [0, 0.8, 1]], tone: 'base', hug: true, shaded: true }
    const d = renderLook(lib([part('t', [front])]), look({ parts: { top: ['t'] } }))
    const mine = d.shapes.filter(s => s.part === 't')
    // (Both halves, then the one band over them: none on the half toward the light.)
    expect(mine.map(s => s.tone)).toEqual(['base', 'base', 'shadow'])
    const xs = (s: { d: string }) => (s.d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number).filter((_, i) => i % 2 === 0)
    // The band is on the picture's right: a third of the half deep at each height (the half is narrower at the waist than where it is widest).
    expect(Math.min(...xs(mine[2]))).toBeGreaterThan(100 + 0.5 * (Math.max(...xs(mine[0])) - 100))
    expect(Math.max(...xs(mine[2]))).toBeCloseTo(Math.max(...xs(mine[0])), 0)
    expect(mine[2].fill).not.toBe(mine[0].fill)
  })

  it('runs down a sleeve and a trouser leg through the joint, on both sides', () => {
    const d = renderLook(lib([garment('top.longsleeve'), garment('bottom.trousers')]), wearing(['top.longsleeve', 'bottom.trousers']))
    // Each sleeve and each leg: its base and its band.
    const layout = layoutOf(lib([garment('top.longsleeve')]), wearing(['top.longsleeve']))
    const sleeve = garment('top.longsleeve').shapes.find(s => s.area === 'upperArm')!
    for (const k of [1, -1] as const) {
      const band = bandOf(layout.trace(sleeve, 'upperArm', k)!.samples!, k === 1 ? 1 : -1, layout.hug(k), sleeve)!
      const ys = band.map(p => p[1])
      expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(layout.figure.limbs.upperArm.length + layout.figure.limbs.foreArm.length * 0.8)
    }
    expect(d.shapes.filter(s => s.part === 'bottom.trousers' && s.tone === 'shadow').length).toBeGreaterThanOrEqual(5)
  })
})

describe('folds and the body\'s lines', () => {
  it('pull from the armpit: a short fold while the arm hangs, long ones under a lifted arm', () => {
    const top = garment('top.longsleeve')
    const names = (pose: string, k: 1 | -1) => {
      const layout = layoutOf(lib([top]), look({ pose }))
      const side = k === 1 ? layout.skeleton.R : layout.skeleton.L
      return top.shapes.filter(s => s.when).filter(s => { const by = Math.abs(turnOf(side, s.when!.joint, k)); return (s.when!.from == null || by >= s.when!.from) && (s.when!.to == null || by < s.when!.to) }).map(s => s.name)
    }
    expect(names('standing', 1)).toEqual(['Pull from the armpit'])
    expect(names('pointing', 1)).toEqual(['Pull under a lifted arm', 'Pull under a lifted arm'])
    expect(names('pointing', -1)).toEqual(['Pull from the armpit'])
    const count = (pose: string) => renderLook(lib([top]), wearing(['top.longsleeve'], { pose })).shapes.filter(s => s.part === top.id && !s.shoulder).length
    expect(count('pointing')).toBe(count('standing') + 1)
  })

  it('are few: pulls at the crotch, one break on the shoe, long folds only in cloth that hangs', () => {
    const named = (id: string, name: string) => garment(id).shapes.filter(s => s.name === name).length
    expect(named('bottom.trousers', 'Pull from the crotch')).toBe(2)
    expect(named('bottom.trousers', 'Break on the shoe')).toBe(1)
    expect(named('bottom.shorts', 'Break on the shoe')).toBe(0)
    expect(named('top.tee', 'Hanging fold')).toBe(0)
    // Thin cloth has more and heavy cloth fewer.
    expect(named('top.tunic', 'Hanging fold')).toBe(7)
    expect(named('dress.vneck', 'Hanging fold')).toBe(4)
    expect(named('outer.longcoat', 'Hanging fold')).toBe(2)
    expect(garment('top.tunic').cloth).toBe('thin')
    expect(garment('outer.longcoat').cloth).toBe('heavy')
  })

  it('show under close cloth: the curve under a chest, a belly\'s; not under loose or heavy cloth', () => {
    const lines = (id: string, b: CreatorBodySliders) => {
      const g = garment(id), library = lib([g])
      const all = renderLook(library, wearing([id], { body: b })).shapes.filter(s => s.part === id).length
      const none = renderLook({ ...library, parts: library.parts.map(p => (p.id === id ? { ...p, cloth: null } : p)) }, wearing([id], { body: b })).shapes.filter(s => s.part === id).length
      return all - none
    }
    expect(lines('top.tee', AVERAGE_BODY)).toBe(0)
    expect(lines('top.tee', { ...AVERAGE_BODY, chest: 0.6 })).toBe(2)
    // (A T-shirt ends above nearly all of a heavy belly's curve, which is on the trousers under it; of a pregnant belly's, higher, it has the sides.)
    expect(lines('top.tee', { ...AVERAGE_BODY, chest: 0.6, weight: 1.5 })).toBe(2)
    expect(lines('bottom.trousers', { ...AVERAGE_BODY, weight: 1.5 })).toBe(2)
    expect(lines('bottom.trousers', AVERAGE_BODY)).toBe(0)
    expect(lines('top.tee', { ...AVERAGE_BODY, pregnant: 1 })).toBe(2)
    expect(lines('top.tunic', { ...AVERAGE_BODY, chest: 0.6, weight: 1.5 })).toBe(0)
    expect(lines('outer.blazer', { ...AVERAGE_BODY, chest: 0.6 })).toBe(0)
    // A dress is close over the chest and hangs from the hips: the chest only.
    expect(lines('dress.vneck', { ...AVERAGE_BODY, chest: 0.6, weight: 1.5 })).toBe(2)
  })
})

describe('the starter clothes, made from what they cover', () => {
  const clothes = starter.parts.filter(p => ['top', 'bottom', 'dress', 'outer'].includes(p.category))

  it('are a few points each', () => {
    expect(clothes.length).toBe(34)
    expect(pointsOf(garment('top.tee'))).toBeLessThanOrEqual(30)
    expect(pointsOf(garment('bottom.trousers'))).toBeLessThanOrEqual(36)
    expect(Math.max(...clothes.map(pointsOf))).toBeLessThan(90)
    expect(clothes.reduce((n, p) => n + pointsOf(p), 0)).toBeLessThan(1500)
    // The body of each, and each sleeve and leg, hugs and makes its own shadow.
    for (const p of clothes) expect(p.shapes.filter(s => s.hug && s.shaded && s.tone === 'base').length, p.id).toBeGreaterThanOrEqual(1)
  })

  it('are drawn whole on every starting body and in every pose', () => {
    const library = lib(clothes)
    const draw = (id: string, b: CreatorBodySliders, pose: string) => {
      const d = renderLook(library, wearing([id], { body: b, pose }))
      const mine = d.shapes.filter(s => s.part === id)
      expect(mine.length, id).toBeGreaterThan(1)
      expect(mine.every(s => s.d.length > 10 && !/NaN|Infinity/.test(s.d)), `${id} ${pose}`).toBe(true)
    }
    for (const p of clothes) {
      for (const b of bodies) draw(p.id, b.body, 'standing')
      for (const pose of starter.poses) draw(p.id, AVERAGE_BODY, pose.id)
    }
  })

  it('cover the body they are on: a T-shirt on every starting body', () => {
    const tee = garment('top.tee'), half = tee.shapes[0]
    for (const b of bodies) {
      const layout = layoutOf(lib([tee]), look({ body: b.body })), F = layout.figure
      const poly = layout.trace(half, 'torso', 1)!.points
      for (const id of ['bust', 'ribs', 'waist']) {
        const t = F.torso.find(s => s.id === id)!
        expect(inside([100 + t.half - 0.2, t.y], poly), `${b.name} ${id}`).toBe(true)
        expect(inside([100 + t.half + 30, t.y], poly), `${b.name} ${id}`).toBe(false)
      }
    }
  })
})
