import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { ModelContent } from '../../../../../api/types'
import { blankContent, normalizeContent, objectById, repairGarment, shapeById } from '../modelContent'
import { GARMENT_KINDS, drapeFor, easeFor, fitOf, garmentKindById, thicknessCm } from './garmentKinds'
import { NOT_A_BODY, addGarment, garmentsOf, readBody, refitGarment, setGarmentEase, setGarmentFabric, setGarmentFit, setGarmentLayer } from './garments'
import { joinOf } from './joins'
import { LIMITS } from './limits'
import { skinFaults } from './skin'
import { solve } from './rig'
import { measure } from './measure'

// These tests turn garments: the angles are switched on here (designerFeatures.ts FIGURE_ANGLES is off in the app; FrontOnly.test.tsx covers that).
vi.mock('../designerFeatures', async importOriginal => ({ ...(await importOriginal<typeof import('../designerFeatures')>()), FIGURE_ANGLES: true }))

// Garments (slice 9f-5): each template drafted on the body templates, layered by depth, skinned to the bones, turned with the figure, and refitted when its settings change.
vi.setConfig({ testTimeout: 120000 })

const seed = JSON.parse(readFileSync(new URL('../../../../../../../backend/app/seed/body_templates.json', import.meta.url), 'utf-8')) as { templates: Array<{ id: string; content: ModelContent }> }
const tpl = (id: string) => normalizeContent(seed.templates.find(t => t.id === id)!.content)
let n = 0
const make = (p: string) => `${p}_t${++n}`
const must = (r: ReturnType<typeof addGarment>) => { if ('refused' in r) throw new Error(r.refused); return r }
const shapesOf = (c: ModelContent, oid: string) => objectById(c, oid)!.shapes.map(id => shapeById(c, id)!)
const box = (c: ModelContent, oid: string, role?: string) => {
  const s = solve(c, {}, 'front'), g = objectById(c, oid)!.garment!
  const ids = g.parts.filter(p => !role || p.role === role).map(p => p.shape)
  const pts = ids.flatMap(id => s.shapes[id]?.poly ?? [])
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1])
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}

describe('the garment templates', () => {
  it('give each kind an ease for every fit, and know the fit from the numbers', () => {
    for (const k of GARMENT_KINDS) for (const f of ['tight', 'fitted', 'regular', 'loose', 'oversized'] as const) expect(fitOf(k, easeFor(k, f))).toBe(f)
    expect(easeFor(garmentKindById('jacket')!, 'regular')).toEqual({ chest: 16, waist: 14, hip: 12, arm: 8, sleeve: 2 })
    expect(fitOf(garmentKindById('jacket')!, { chest: 17, waist: 14, hip: 12, arm: 8, sleeve: 2 })).toBe('custom')
  })
  it('make a shirt 0.6 cm thick, and let supple heavy cloth hang most', () => {
    expect(thicknessCm(150)).toBeCloseTo(0.6, 6)
    expect(drapeFor(20, 250)).toBeGreaterThan(drapeFor(80, 420))
  })
})

describe('repairing a garment as the server does', () => {
  it('keeps the known values and holds the rest to their ranges', () => {
    const g = repairGarment({ kind: 'tshirt', layer: 'cape', part: 'top', fit: 'baggy', fabric: '', stiffness: 400, weight: 5, depth: -3, causes: ['bend', 'wind', 'bend'], ease: { chest: 200, hip: -50, arm: 3.14159, sleeve: 99 }, parts: [{ shape: 's1', role: 'body' }, { shape: 's1', role: 'x' }], edits: [{ id: 'a', dx: 9999 }, { id: 'a', deleted: true }] })!
    expect(g).toMatchObject({ kind: 'tshirt', layer: 'base', fit: 'regular', fabric: 'cotton', stiffness: 100, weight: 30, depth: 0, causes: ['bend'] })
    expect(g.ease).toMatchObject({ chest: 80, hip: -10, arm: 3.1, sleeve: 30 })
    expect(g.parts).toEqual([{ shape: 's1', role: 'body' }])
    expect(g.edits).toEqual([expect.objectContaining({ id: 'a', dx: 500 })])
    expect(repairGarment(null)).toBeNull()
  })
})

describe('drafting a garment', () => {
  it('refuses a model with no body', () => {
    expect(addGarment(blankContent('x'), 'tshirt', make)).toEqual({ refused: NOT_A_BODY })
  })
  it('reads the body at rest: its levels in order and its joints', () => {
    const B = readBody(tpl('man'))!
    const L = B.levels
    expect(L.neck).toBeLessThan(L.bust)
    expect([L.bust, L.underbust, L.waist, L.highHip, L.hip, L.lowHip, L.crotch, L.midThigh, L.knee, L.calf, L.ankle, L.floor].every((v, i, a) => i === 0 || v > a[i - 1])).toBe(true)
    expect(B.joints.shoulder[0]).toBeGreaterThan(B.axis)
    expect(B.cm).toBeGreaterThan(0.2)
  })
  it.each(['man', 'woman'])('drafts every template on the %s', id => {
    const c0 = tpl(id)
    for (const kind of GARMENT_KINDS) {
      const r = must(addGarment(c0, kind.id, make))
      const shapes = shapesOf(r.content, r.objectId)
      const o = objectById(r.content, r.objectId)!
      expect(o.layer).toBe('clothing')
      expect(o.garment!.kind).toBe(kind.id)
      expect(shapes.length, kind.id).toBeGreaterThan(0)
      for (const s of shapes) {
        if (!s.mirrorOf) expect(s.pts.length, `${kind.id} ${s.name}`).toBeGreaterThanOrEqual(3)
        expect(s.pts.length, `${kind.id} ${s.name}`).toBeLessThanOrEqual(LIMITS.pointsMax)
        for (const a of s.turn?.angles ?? []) expect(a.pts.length).toBe(s.pts.length)
      }
      expect(skinFaults(r.content), kind.id).toEqual([])
      // every part is a shape of the object
      expect(o.garment!.parts.every(p => o.shapes.includes(p.shape))).toBe(true)
    }
  })
})

describe('a T-shirt on the man', () => {
  const c0 = tpl('man')
  const r = must(addGarment(c0, 'tshirt', make))
  it('is in a Clothes group of its own, with a body and two sleeves in one join set', () => {
    const g = r.content.groups.find(x => x.objects.includes(r.objectId))!
    expect(g.name).toBe('Clothes')
    const roles = objectById(r.content, r.objectId)!.garment!.parts.map(p => p.role)
    expect(roles.filter(x => x === 'body')).toHaveLength(1)
    expect(roles.filter(x => x === 'sleeve')).toHaveLength(2)
    expect(new Set(shapesOf(r.content, r.objectId).map(s => joinOf(r.content, s)))).toEqual(new Set(['T-shirt']))
  })
  it('covers the torso from the neck to the hip, a little wider than the body', () => {
    const B = readBody(c0)!
    const b = box(r.content, r.objectId, 'body')
    expect(b.y1).toBeGreaterThan(B.levels.hip - 2)
    expect(b.y1).toBeLessThan(B.levels.crotch)
    const s = solve(c0, {}, 'front')
    const chest = ['chest', 'ribcageL', 'sR45', 'chestsideL', 'sR46'].flatMap(id => s.shapes[id]?.poly ?? [])
    const bx = Math.max(...chest.map(p => p[0])) - Math.min(...chest.map(p => p[0]))
    expect(b.x1 - b.x0).toBeGreaterThan(bx)
  })
  it('is drawn over the bare body and under the hands, and its sleeves over its body', () => {
    const shapes = shapesOf(r.content, r.objectId)
    const body = shapes.find(s => s.name === 'T-shirt body')!, sleeve = shapes.find(s => s.name === 'T-shirt sleeve (left)')!
    expect(body.z).toBeGreaterThan(34.76)
    expect(body.z).toBeLessThan(36.15)
    expect(sleeve.z).toBeGreaterThan(body.z)
  })
  it('follows the arm at its sleeves', () => {
    const sleeve = shapesOf(r.content, r.objectId).find(s => s.name === 'T-shirt sleeve (left)')!
    expect((sleeve.skin ?? []).some(k => k.g === 'upperarmL' && k.w.some(w => w > 0.5))).toBe(true)
    // a twin is skinned as its original is
    const twin = shapesOf(r.content, r.objectId).find(s => s.mirrorOf === sleeve.id)!
    expect(twin.skin ?? []).toEqual([])
  })
  it('turns: its outline at the side comes from the side of the body', () => {
    const body = shapesOf(r.content, r.objectId).find(s => s.name === 'T-shirt body')!
    expect(body.turn!.angles.map(a => a.at)).toEqual([90, 270])
  })
})

describe('turning a dressed figure', () => {
  const c0 = tpl('man')
  let c = c0
  const ids: Record<string, string> = {}
  for (const k of ['shirt', 'trousers', 'jacket', 'shoes']) { const r = must(addGarment(c, k, make)); c = r.content; ids[k] = r.objectId }
  const jacket = (c1: ModelContent, name: string) => shapesOf(c1, ids.jacket).find(s => s.name === `Jacket ${name}`)!
  it.each([45, 90, 135])('keeps the garments over the body they cover at %i°', angle => {
    const s = solve(c, {}, angle)
    const body = jacket(c, 'body'), near = jacket(c, 'sleeve (right)'), far = jacket(c, 'sleeve (left)')
    // the jacket's body over every torso shape of the bare body, its near sleeve over the near arm, its far sleeve behind the jacket's body
    const torso = ['chest', 'pecL', 'sR48', 'chestsideL', 'sR46', 'ribcageL', 'sR45', 'abdomen'].filter(id => s.shapes[id]?.visible)
    for (const id of torso) expect(s.shapes[body.id].z, id).toBeGreaterThan(s.shapes[id].z)
    for (const id of ['sR3', 'sR4', 'sR5']) if (s.shapes[id]?.visible) expect(s.shapes[near.id].z, id).toBeGreaterThan(s.shapes[id].z)
    expect(s.shapes[far.id].z).toBeLessThan(s.shapes[body.id].z)
    // the jacket over the shirt, the trousers over the shoes
    const shirtBody = shapesOf(c, ids.shirt).find(x => x.name === 'Shirt body')!
    expect(s.shapes[body.id].z).toBeGreaterThan(s.shapes[shirtBody.id].z)
    const leg = shapesOf(c, ids.trousers).find(x => x.name === 'Trousers leg (left)')!, shoe = shapesOf(c, ids.shoes).find(x => x.name === 'Shoes (left)')!
    expect(s.shapes[leg.id].z).toBeGreaterThan(s.shapes[shoe.id].z)
  })
  it('gives the solver each garment point where it is drawn', () => {
    const s = solve(c, {}, 45), body = jacket(c, 'body')
    expect(s.shapes[body.id].at).toHaveLength(body.pts.length)
    expect(s.shapes.chest.at).toBeUndefined()
  })
})

describe('the measurements the garments are drafted with', () => {
  it.each(['man', 'woman'])('reads a waist length, a bust point and the width across the back of the %s', id => {
    const m = measure(tpl(id), {})!
    expect(m.waistBack).toBeGreaterThan(30); expect(m.waistBack).toBeLessThan(55)
    expect(m.waistFront).toBeGreaterThan(28); expect(m.waistFront).toBeLessThan(55)
    expect(m.bustDown).toBeGreaterThan(15); expect(m.bustDown).toBeLessThan(35)
    expect(m.bustApart).toBeGreaterThan(12); expect(m.bustApart).toBeLessThan(28)
    expect(m.acrossBack).toBeGreaterThan(25); expect(m.acrossBack).toBeLessThan(50)
  })
})

describe('layers', () => {
  it('keeps a jacket clear of the shirt under it, and draws it over', () => {
    const c0 = tpl('man')
    const shirt = must(addGarment(c0, 'shirt', make))
    const jacket = must(addGarment(shirt.content, 'jacket', make))
    const s = box(jacket.content, shirt.objectId, 'body'), j = box(jacket.content, jacket.objectId, 'body')
    expect(j.x1 - j.x0).toBeGreaterThan(s.x1 - s.x0)
    const sz = Math.max(...shapesOf(jacket.content, shirt.objectId).map(x => x.z)), jz = Math.min(...shapesOf(jacket.content, jacket.objectId).filter(x => !x.name.includes('button')).map(x => x.z))
    expect(jz).toBeGreaterThan(sz - 0.1)
  })
  it('refits what is worn over a garment when the garment changes', () => {
    const c0 = tpl('man')
    const shirt = must(addGarment(c0, 'shirt', make))
    const jacket = must(addGarment(shirt.content, 'jacket', make))
    const before = box(jacket.content, jacket.objectId, 'body')
    const e = setGarmentFit(jacket.content, shirt.objectId, 'oversized', make)
    if (!e.ok) throw new Error(e.reason)
    const after = box(e.content, jacket.objectId, 'body')
    expect(after.x1 - after.x0).toBeGreaterThan(before.x1 - before.x0)
  })
})

describe('changing a garment', () => {
  const c0 = tpl('woman')
  const r = must(addGarment(c0, 'alineSkirt', make))
  it('lets it out with a looser fit, and reads Custom for numbers of its own', () => {
    const loose = setGarmentFit(r.content, r.objectId, 'loose', make)
    if (!loose.ok) throw new Error(loose.reason)
    expect(objectById(loose.content, r.objectId)!.garment!.fit).toBe('loose')
    const own = setGarmentEase(loose.content, r.objectId, 'hip', 33, make)
    if (!own.ok) throw new Error(own.reason)
    expect(objectById(own.content, r.objectId)!.garment!.fit).toBe('custom')
  })
  it('keeps its shapes when refitted, and moves them with the layer', () => {
    const ids = objectById(r.content, r.objectId)!.shapes
    const e = refitGarment(r.content, r.objectId, make)
    if (!e.ok) throw new Error(e.reason)
    expect(objectById(e.content, r.objectId)!.shapes).toEqual(ids)
    const outer = setGarmentLayer(r.content, r.objectId, 'outer', make)
    if (!outer.ok) throw new Error(outer.reason)
    expect(shapeById(outer.content, ids[0])!.z).toBeGreaterThan(shapeById(r.content, ids[0])!.z)
  })
  it('takes a fabric preset and its drape', () => {
    const e = setGarmentFabric(r.content, r.objectId, 'silk', make)
    if (!e.ok) throw new Error(e.reason)
    const o = objectById(e.content, r.objectId)!
    expect(o.garment!.stiffness).toBe(10)
    expect(o.garment!.weight).toBe(90)
    expect(o.drape).toBe(drapeFor(10, 90))
  })
  it('hangs the skirt: its hem points have weights', () => {
    const skirt = shapesOf(r.content, r.objectId).find(s => !s.mirrorOf && objectById(r.content, r.objectId)!.garment!.parts.find(p => p.shape === s.id)?.role === 'skirt')!
    expect(skirt.pts.some(p => (p.w ?? 0) === 1)).toBe(true)
    expect(skirt.pts.some(p => !p.w)).toBe(true)
  })
  it('lists the garments in the order of the layers', () => {
    const bra = must(addGarment(r.content, 'bra', make))
    expect(garmentsOf(bra.content).map(o => o.garment!.layer)).toEqual(['underwear', 'base'])
  })
})
