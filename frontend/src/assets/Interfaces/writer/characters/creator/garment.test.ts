import { describe, expect, it } from 'vitest'
import type { CreatorPart } from '../../../../../api/types'
import { BODY_PRESETS, defaultLook, presetBody } from './look'
import { FOLDS_TO_ADD, GARMENT_FIELDS, GARMENT_KINDS_OF, GARMENT_PART, PIECE_FIELDS, PIECE_START, PIECES, foldShapes, garmentOf, garmentShapes, madeGarment, pieceShapes, pointsOf } from './garment'
import { renderLook } from './render'
import { starterLibrary } from './starterSet'

// FG5: a garment keeps its kind and its choices, so the admin's editor starts one and makes it again when a choice changes; and a single piece or a set of
// folds can be added to any part.

const lib = starterLibrary(), body = lib.body
const blank = (category: CreatorPart['category'] = 'top'): CreatorPart => ({ id: `${category}.new`, name: 'New part', category, area: 'torso', paired: true, z: 10.6, slot: 'cloth1', shapes: [] })
const named = (p: CreatorPart, name: string) => p.shapes.filter(s => s.name === name)
const starter = (id: string) => lib.parts.find(p => p.id === id)!

describe('a garment made from what it covers (FG5)', () => {
  it('keeps its kind and its choices, each one of its list', () => {
    expect(garmentOf('top')).toEqual({ kind: 'top', neck: 'crew', sleeve: 'short', hem: 'hip', fit: 'regular' })
    // A choice that is not of its list starts where a new one does; a choice of another kind is not kept.
    expect(garmentOf('top', { neck: 'v', sleeve: 'wings', hood: true, flare: 0.5, cargo: true })).toEqual({ kind: 'top', neck: 'v', sleeve: 'short', hem: 'hip', fit: 'regular', hood: true })
    expect(garmentOf('skirt', { len: 'long', flare: 7 })).toEqual({ kind: 'skirt', len: 'long', flare: 1 })
    expect(garmentOf('trousers')).toEqual({ kind: 'trousers', leg: 'full', fit: 'regular', flare: 0 })
    expect(garmentOf('outer', { len: 'mini' })).toEqual({ kind: 'outer', len: 'hip', collar: 'lapel', sleeve: 'long' })
    for (const fields of [...Object.values(GARMENT_FIELDS), ...Object.values(PIECE_FIELDS)]) for (const f of fields) expect(!!f.options || !!f.amount || !!f.flag).toBe(true)
  })

  it('is kept with every starter garment, which is made again from its choices exactly as it is', () => {
    const garments = lib.parts.filter(p => p.garment)
    expect(garments).toHaveLength(34)
    for (const p of garments) {
      expect(GARMENT_KINDS_OF[p.category]).toContain(p.garment!.kind)
      expect(garmentShapes(body, p.garment!, p.cloth ?? 'medium')).toEqual(p.shapes)
    }
    expect(starter('top.hoodie').garment).toEqual({ kind: 'top', neck: 'crew', sleeve: 'long', hem: 'hip', fit: 'loose', hood: true })
    expect(starter('bottom.wide').garment).toEqual({ kind: 'trousers', leg: 'full', fit: 'loose', flare: 0.6 })
    // Shoes and accessories are not garments of a kind.
    expect(lib.parts.filter(p => p.category === 'shoes' || p.category === 'accessory').every(p => !p.garment)).toBe(true)
  })

  it('starts a part as a garment and makes it again when a choice changes, keeping what the part is', () => {
    const tee = madeGarment(body, blank(), garmentOf('top'))
    expect(tee).toMatchObject({ id: 'top.new', name: 'New part', cloth: 'medium', z: GARMENT_PART.top.z, paired: true, area: 'torso' })
    expect(tee.shapes).toEqual(starter('top.tee').shapes)
    const long = madeGarment(body, tee, { ...tee.garment!, sleeve: 'long' })
    expect(long.shapes).toEqual(starter('top.longsleeve').shapes)
    expect(long.garment).toMatchObject({ kind: 'top', sleeve: 'long' })
    // Its layer is its own once it is a garment of that kind; another kind takes that kind's.
    expect(madeGarment(body, { ...tee, z: 10.7 }, { ...tee.garment!, hem: 'crop' }).z).toBe(10.7)
    const trousers = madeGarment(body, blank('bottom'), garmentOf('trousers'))
    const skirt = madeGarment(body, trousers, garmentOf('skirt'))
    expect([trousers.z, skirt.z]).toEqual([GARMENT_PART.trousers.z, GARMENT_PART.skirt.z])
    expect(madeGarment(body, blank('outer'), garmentOf('outer')).cloth).toBe('heavy')
    // The cloth's weight is the folds': thin cloth has more of them.
    const thin = madeGarment(body, skirt, skirt.garment!, 'thin'), heavy = madeGarment(body, skirt, skirt.garment!, 'heavy')
    expect([named(thin, 'Hanging fold').length, named(skirt, 'Hanging fold').length, named(heavy, 'Hanging fold').length]).toEqual([7, 4, 2])
    expect(thin.cloth).toBe('thin')
  })

  it('draws every kind with every choice, on any body', () => {
    const bodies = [defaultLook().body, ...['Heavy', 'Slight'].map(n => ({ ...defaultLook().body, ...presetBody(BODY_PRESETS.find(b => b.name === n)!, defaultLook().body) }))]
    for (const kind of Object.keys(GARMENT_FIELDS) as Array<keyof typeof GARMENT_FIELDS>) {
      for (const f of GARMENT_FIELDS[kind]) {
        for (const value of f.options ? f.options.map(o => o.id) : f.amount ? [0, 1] : [true]) {
          const p = madeGarment(body, blank(GARMENT_PART[kind].category), { ...garmentOf(kind), [f.key]: value })
          expect(p.shapes.length).toBeGreaterThan(0)
          expect(pointsOf(p)).toBeLessThan(90)
          for (const b of bodies) {
            const look = { ...defaultLook(), body: b, parts: { ...defaultLook().parts, top: [], bottom: [], dress: [], outer: [], [p.category]: [p.id] } }
            const d = renderLook({ ...lib, parts: [...lib.parts, p] }, look)
            expect(d.shapes.some(s => s.part === p.id)).toBe(true)
            expect(d.shapes.every(s => !/NaN|Infinity/.test(s.d))).toBe(true)
          }
        }
      }
    }
  })

  it('adds a single piece: a sleeve, a trouser leg, the right half of a torso', () => {
    expect(PIECES.every(p => Object.keys(PIECE_START[p]).length > 0)).toBe(true)
    const [sleeve] = pieceShapes(body, blank(), 'sleeve', { sleeve: 'long', fit: 'regular' })
    expect(sleeve).toMatchObject({ area: 'upperArm', tone: 'base', hug: true, shaded: true })
    expect(Object.values(sleeve.pins ?? {}).every(p => 'area' in p && p.area === 'foreArm')).toBe(true)
    expect(sleeve).toEqual(starter('top.longsleeve').shapes.find(s => s.area === 'upperArm'))
    // A jacket's sleeve is over a top's.
    expect(pieceShapes(body, blank('outer'), 'sleeve', { sleeve: 'short' })[0].z).toBeGreaterThan(sleeve.z ?? 0)
    const [leg] = pieceShapes(body, blank('bottom'), 'leg', { leg: 'shorts', fit: 'tight' })
    expect(leg).toMatchObject({ area: 'thigh', hug: true, shaded: true })
    expect(leg.pins).toBeUndefined()
    const torso = pieceShapes(body, blank(), 'torso', { neck: 'v', hem: 'waist', fit: 'tight' })
    expect(torso).toHaveLength(1)
    expect(torso[0]).toMatchObject({ tone: 'base', hug: true, shaded: true })
    expect(torso[0].area).toBeUndefined()
    // A choice it does not know starts where a new piece does.
    expect(pieceShapes(body, blank(), 'sleeve', { sleeve: 'wings' })).toEqual(pieceShapes(body, blank(), 'sleeve', PIECE_START.sleeve))
  })

  it('adds folds fitted to the part as it is', () => {
    const coat = starter('outer.longcoat')
    const pulls = foldShapes(body, coat, 'armpit')
    expect(pulls.map(s => s.when)).toEqual([{ joint: 'shoulder', to: 45 }, { joint: 'shoulder', from: 45 }, { joint: 'shoulder', from: 45 }])
    expect(foldShapes(body, coat, 'crotch').map(s => s.name)).toEqual(['Pull from the crotch', 'Pull from the crotch'])
    // The break on the shoe is as wide as the part's own leg is there.
    const [brk] = foldShapes(body, starter('bottom.trousers'), 'break'), [made] = named(starter('bottom.trousers'), 'Break on the shoe')
    expect(brk).toMatchObject({ area: 'shin', tone: 'shadow', name: 'Break on the shoe' })
    brk.points.forEach((p, i) => { expect(p[0]).toBeCloseTo(made.points[i][0], 1); expect(p[1]).toBeCloseTo(made.points[i][1], 2) })
    // Hanging folds hang as the part's own shape on the torso does, and are as many as its cloth's weight says.
    const hanging = foldShapes(body, coat, 'hanging')
    expect(hanging).toHaveLength(2)
    expect(hanging.every(s => s.drape && s.hug && s.hang === 0.85 && s.tone === 'shadow')).toBe(true)
    expect(foldShapes(body, { ...coat, cloth: 'thin' }, 'hanging')).toHaveLength(7)
    // A skirt drawn by hand: its folds hang from the hips and end at its own hem.
    const drawn: CreatorPart = { ...blank('bottom'), cloth: 'medium', shapes: [{ points: [[-0.02, 0.55, 1], [1.05, 0.55, 1], [1.3, 1.6, 1], [-0.02, 1.6, 1]], tone: 'base', hug: true, hang: 1, hangFrom: 'hips', flare: 0.1 }] }
    const folds = foldShapes(body, drawn, 'hanging')
    expect(folds).toHaveLength(4)
    expect(folds.every(s => s.hangFrom === 'hips' && s.flare === 0.1)).toBe(true)
    expect(Math.max(...folds.flatMap(s => s.points.map(p => p[1])))).toBeLessThan(1.65)
    const look = { ...defaultLook(), parts: { ...defaultLook().parts, top: [], bottom: [drawn.id], dress: [], outer: [] } }
    const with_ = { ...drawn, shapes: [...drawn.shapes, ...folds] }
    expect(renderLook({ ...lib, parts: [...lib.parts, with_] }, look).shapes.filter(s => s.part === drawn.id).length).toBeGreaterThan(renderLook({ ...lib, parts: [...lib.parts, drawn] }, look).shapes.filter(s => s.part === drawn.id).length)
    // With no shape on the torso there is nothing for them to hang from; the pulls and the break are added all the same.
    expect(foldShapes(body, blank(), 'hanging')).toEqual([])
    for (const f of FOLDS_TO_ADD.filter(x => x !== 'hanging')) expect(foldShapes(body, blank(), f).length).toBeGreaterThan(0)
  })
})
