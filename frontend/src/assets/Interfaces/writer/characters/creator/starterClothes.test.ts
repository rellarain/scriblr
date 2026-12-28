import { describe, expect, it } from 'vitest'
import type { CreatorCategory, CreatorLook } from '../../../../../api/types'
import { AVERAGE_BODY } from './figure'
import { renderLook } from './render'
import { CLOTHES_Z, DRESSES, OUTERS, SHOES, SKIRTS, TOPS, TROUSERS, clothesParts } from './starterClothes'
import { baseBody, starterLibrary } from './starterSet'

const parts = clothesParts(baseBody())
const byId = (id: string) => parts.find(p => p.id === id)!
const areas = (id: string) => new Set(byId(id).shapes.map(s => s.area ?? byId(id).area))

describe('the starter clothes', () => {
  it('are a part for each garment, in its category, with unique ids', () => {
    const count = (cat: CreatorCategory) => parts.filter(p => p.category === cat).length
    expect(count('top')).toBe(TOPS.length)
    expect(count('bottom')).toBe(TROUSERS.length + SKIRTS.length)
    expect(count('dress')).toBe(DRESSES.length)
    expect(count('outer')).toBe(OUTERS.length)
    expect(count('shoes')).toBe(SHOES.length)
    expect(parts.filter(p => p.category === 'accessory').map(p => p.id)).toEqual(['accessory.belt', 'accessory.scarf', 'accessory.bag', 'accessory.roundglasses', 'accessory.squareglasses'])
    expect(new Set(parts.map(p => p.id)).size).toBe(parts.length)
    expect(parts.every(p => p.shapes.length > 0 && p.shapes.every(s => s.points.length >= 3 && s.points.every(q => Number.isFinite(q[0]) && Number.isFinite(q[1]))))).toBe(true)
  })

  it('lie on every area they cover: a top on the torso and the arms, trousers on the hips and the legs, a boot up the shin', () => {
    // (FG4) A sleeve and a trouser leg are one piece through the joint: drawn on the upper arm or the thigh, their far ends pinned to the forearm or the shin.
    expect(areas('top.longsleeve')).toEqual(new Set(['torso', 'upperArm']))
    expect(Object.values(byId('top.longsleeve').shapes.find(s => s.area === 'upperArm')!.pins ?? {}).map(p => 'area' in p && p.area)).toEqual(['foreArm', 'foreArm'])
    expect(Object.values(byId('bottom.trousers').shapes.find(s => s.area === 'thigh' && s.hug)!.pins ?? {}).map(p => 'area' in p && p.area)).toEqual(['shin', 'shin'])
    expect(areas('top.tee')).toEqual(new Set(['torso', 'upperArm']))
    expect(areas('top.tank')).toEqual(new Set(['torso']))
    expect(areas('top.turtleneck')).toEqual(new Set(['torso', 'neck', 'upperArm']))
    expect(areas('bottom.trousers')).toEqual(new Set(['torso', 'thigh', 'shin']))
    expect(areas('bottom.shorts')).toEqual(new Set(['torso', 'thigh']))
    expect(areas('bottom.midiskirt')).toEqual(new Set(['torso']))
    expect(areas('shoes.boots')).toEqual(new Set(['foot', 'shin']))
    expect(areas('accessory.scarf')).toEqual(new Set(['neck', 'torso']))
  })

  it('draw a paired garment\'s torso as its right half, just past the middle, and its shadows on the right of the picture', () => {
    for (const p of parts.filter(q => q.paired && q.category !== 'shoes')) {
      for (const s of p.shapes.filter(sh => (sh.area ?? p.area) === 'torso' && !sh.side)) expect(Math.min(...s.points.map(q => q[0]))).toBeGreaterThan(-0.02)
      // (A fold of hanging cloth is on the side it falls on.)
      for (const s of p.shapes.filter(sh => (sh.area ?? p.area) === 'torso' && sh.tone === 'shadow' && sh.side && !sh.drape)) expect(s.side).toBe('R')
    }
    // The neckline's opening follows the neck, not the shoulders.
    expect(byId('top.tee').shapes.find(s => s.pins)?.pins?.[0]).toMatchObject({ area: 'neck' })
  })

  it('layer over the bare body: sleeves over the arms\' shadows and under the hands, trouser legs over the legs\' shadows, a jacket over a top', () => {
    const z = (id: string, area: string) => byId(id).shapes.filter(s => (s.area ?? byId(id).area) === area).map(s => s.z ?? byId(id).z)
    expect(Math.min(...z('top.longsleeve', 'upperArm'))).toBeGreaterThan(12.5)
    expect(Math.max(...z('outer.blazer', 'upperArm'))).toBeLessThan(14)
    expect(Math.min(...z('outer.blazer', 'upperArm'))).toBeGreaterThan(Math.max(...z('top.longsleeve', 'upperArm')))
    expect(Math.min(...z('bottom.trousers', 'thigh'))).toBeGreaterThan(2.5)
    expect(Math.min(...z('shoes.boots', 'shin'))).toBeGreaterThan(Math.max(...z('bottom.trousers', 'shin')))
    expect(CLOTHES_Z.outer).toBeGreaterThan(CLOTHES_Z.top)
    expect(CLOTHES_Z.glasses).toBeLessThan(30)
  })

  it('follow the body: a heavier figure\'s trousers are wider, and a pose carries the sleeves with the arm', () => {
    const lib = starterLibrary()
    const look = (extra: Partial<CreatorLook>): CreatorLook => ({ body: AVERAGE_BODY, parts: { top: ['top.longsleeve'], bottom: ['bottom.trousers'] }, colours: {}, pose: 'standing', expression: 'neutral', ...extra })
    const width = (l: CreatorLook, id: string) => { const d = renderLook(lib, l); const nums = d.shapes.filter(s => s.part === id).flatMap(s => (s.d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number).filter((_, i) => i % 2 === 0)); return Math.max(...nums) - Math.min(...nums) }
    expect(width(look({ body: { ...AVERAGE_BODY, build: 1, hips: 1.3 } }), 'bottom.trousers')).toBeGreaterThan(width(look({}), 'bottom.trousers'))
    expect(width(look({ pose: 'pointing' }), 'top.longsleeve')).toBeGreaterThan(width(look({}), 'top.longsleeve') + 50)
  })
})
