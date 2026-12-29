import { describe, expect, it } from 'vitest'
import { CREATOR_LIMBS, CREATOR_LIMB_PLACES, type CreatorLimbId, type CreatorLook, type CreatorLookLimb } from '../../../../../api/types'
import type { Pt } from './geometry'
import {
  CARBON, CLOTH_NAMES, DEVICE_NAMES, END_NAMES, LIMB_AT, LIMB_DEVICES, LIMB_NAMES, PLACE_NAMES, STEEL, WOOD, chainOf, deviceColour, hasLimbs, limbIn, limbOf, limbText, limbsText, withLimb,
} from './limbEnds'
import { BODY_PRESETS, bodyOf, defaultLook, withPreset } from './look'
import { layoutOf, renderLook, type Drawing } from './render'
import { starterLibrary } from './starterSet'

// FG7: a limb that ends, and what is in its place. On the starter set.

const lib = starterLibrary()
const CLOSE = { top: ['top.tank'], bottom: ['bottom.shorts'], shoes: [] as string[] }
const LONG = { top: ['top.longsleeve'], bottom: ['bottom.trousers'], shoes: ['shoes.sneakers'] }
const lookOf = (limbs: Partial<Record<CreatorLimbId, CreatorLookLimb>>, o: { parts?: Record<string, string[]>; pose?: string; look?: CreatorLook } = {}): CreatorLook => {
  const base = o.look ?? defaultLook()
  return { ...base, pose: o.pose ?? 'standing', parts: { ...base.parts, ...(o.parts ?? CLOSE) }, body: { ...bodyOf(base), limbs } }
}
const draw = (limbs: Partial<Record<CreatorLimbId, CreatorLookLimb>>, o: Parameters<typeof lookOf>[1] = {}) => renderLook(lib, lookOf(limbs, o))
// The points a path goes through (its curves' control points with them: near enough for where a shape is).
const pointsOf = (d: string): Pt[] => { const n = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number); const out: Pt[] = []; for (let i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1]]); return out }
const of = (d: Drawing, part: (id: string) => boolean) => d.shapes.filter(s => part(s.part))
const count = (d: Drawing, id: string) => d.shapes.filter(s => s.part === id).length
const lowest = (d: Drawing, part: (id: string) => boolean, where: (p: Pt) => boolean) => Math.max(...of(d, part).flatMap(s => pointsOf(s.d)).filter(where).map(p => p[1]))
const body = (id: string) => id.startsWith('body.') || id === 'limb'
const skin = '#d9a07a'

describe('a look\'s limbs', () => {
  it('reads a limb that ends as a place along its chain, with its device and that device\'s usual colour', () => {
    const b = { limbs: { armR: { at: 'below' }, legL: { at: 'above', device: 'peg' }, legR: { at: 'end', device: 'mechanical', colour: '#a8322d', cloth: 'knotted', end: 'scar' } } } as const
    expect(limbOf(b, 'arm', 1, skin)).toEqual({ at: 1.45, device: 'none', colour: deviceColour('none', skin), cloth: 'short', end: 'plain' })
    expect(limbOf(b, 'leg', -1, skin)).toMatchObject({ at: 0.6, device: 'peg', colour: WOOD })
    expect(limbOf(b, 'leg', 1, skin)).toEqual({ at: 2, device: 'mechanical', colour: '#a8322d', cloth: 'knotted', end: 'scar' })
    expect(limbOf(b, 'arm', -1, skin)).toBeUndefined()
    expect(limbOf(undefined, 'arm', 1, skin)).toBeUndefined()
    // a place that is none of the five is a whole limb; a device that is not this kind of limb's is none
    expect(limbOf({ limbs: { armR: { at: 'elsewhere' as 'end' } } }, 'arm', 1, skin)).toBeUndefined()
    expect(limbOf({ limbs: { armR: { at: 'end', device: 'peg' } } }, 'arm', 1, skin)?.device).toBe('none')
    expect([deviceColour('shaped', skin) === skin, deviceColour('mechanical', skin), deviceColour('hook', skin), deviceColour('pylon', skin), deviceColour('blade', skin)]).toEqual([false, STEEL, CARBON, CARBON, CARBON])
    // every place is somewhere along the limb, from its end back to its root
    for (const chain of ['arm', 'leg'] as const) expect(CREATOR_LIMB_PLACES.map(p => LIMB_AT[chain][p])).toEqual([...CREATOR_LIMB_PLACES.map(p => LIMB_AT[chain][p])].sort((x, y) => y - x))
  })

  it('changes a limb of a body, and says whether any ends', () => {
    const b = bodyOf(defaultLook())
    expect(hasLimbs(b)).toBe(false)
    const one = withLimb(b, 'armR', { at: 'below', device: 'hook' })
    expect(one.limbs).toEqual({ armR: { at: 'below', device: 'hook' } })
    expect(hasLimbs(one)).toBe(true)
    expect(limbIn(one, 'armR')).toEqual({ at: 'below', device: 'hook' })
    expect(limbIn(one, 'armL')).toBeNull()
    // a leg takes no hook; the other limbs stay; whole again takes it out
    const two = withLimb(one, 'legL', { at: 'joint', device: 'hook', cloth: 'pinned' })
    expect(two.limbs).toEqual({ armR: { at: 'below', device: 'hook' }, legL: { at: 'joint', device: 'none', cloth: 'pinned' } })
    expect(withLimb(two, 'armR', null).limbs).toEqual({ legL: { at: 'joint', device: 'none', cloth: 'pinned' } })
    expect(hasLimbs(withLimb(one, 'armR', null))).toBe(false)
    expect(b.limbs).toBeUndefined()
  })

  it('says a limb in words, by the character\'s own left and right', () => {
    expect(LIMB_NAMES).toEqual({ armR: 'Left arm', armL: 'Right arm', legR: 'Left leg', legL: 'Right leg' })
    expect(CREATOR_LIMB_PLACES.map(p => PLACE_NAMES.arm[p])).toEqual(['At the wrist', 'Below the elbow', 'At the elbow', 'Above the elbow', 'At the shoulder'])
    expect(CREATOR_LIMB_PLACES.map(p => PLACE_NAMES.leg[p])).toEqual(['At the ankle', 'Below the knee', 'At the knee', 'Above the knee', 'At the hip'])
    expect(LIMB_DEVICES.arm.map(d => DEVICE_NAMES.arm[d])).toEqual(['Nothing', 'Shaped like the arm', 'Mechanical arm', 'Split hook'])
    expect(LIMB_DEVICES.leg.map(d => DEVICE_NAMES.leg[d])).toEqual(['Nothing', 'Shaped like the leg', 'Mechanical leg', 'Socket and pylon', 'Running blade', 'Peg'])
    expect(Object.values(CLOTH_NAMES)).toEqual(['Shortened', 'Pinned up', 'Knotted', 'Left hanging'])
    expect(Object.values(END_NAMES)).toEqual(['Plain', 'A scar line', 'Small nubs'])
    expect(limbText('armR', null)).toBe('whole')
    expect(limbText('armR', { at: 'below' })).toBe('ends below the elbow')
    expect(limbText('armR', { at: 'above', device: 'hook' })).toBe('ends above the elbow, a split hook in its place')
    expect(limbText('legL', { at: 'joint', device: 'blade' })).toBe('ends at the knee, a running blade in its place')
    expect(limbsText({})).toBe('')
    expect(limbsText({ limbs: { armR: { at: 'below', device: 'hook' }, legL: { at: 'above' } } })).toBe('The left arm ends below the elbow, a split hook in its place; the right leg ends above the knee')
    expect(chainOf('armL')).toBe('arm')
    expect(chainOf('legR')).toBe('leg')
  })
})

describe('a figure with a limb that ends', () => {
  const whole = draw({})

  it('is the whole figure when no limb ends', () => {
    expect(JSON.stringify(renderLook(lib, { ...lookOf({}), body: { ...bodyOf(defaultLook()) } }))).toBe(JSON.stringify(whole))
    expect(JSON.stringify(draw({ armR: { at: 'nowhere' as 'end' } }))).toBe(JSON.stringify(whole))
    expect(whole.shapes.some(s => s.part === 'limb')).toBe(false)
  })

  it('draws an arm to its end and no further: its own skin, a rounded end, and no hand', () => {
    const F = whole.figure, edge = 100 + Math.max(...F.torso.map(t => t.half)) + 0.5
    // (The right of the picture, outside the body: only the arm is there.)
    const arm = (p: Pt) => p[0] > edge
    const wholeLow = lowest(whole, body, arm)
    expect(count(whole, 'body.hand')).toBeGreaterThan(4)
    let last = wholeLow
    for (const place of CREATOR_LIMB_PLACES) {
      const look = lookOf({ armR: { at: place } }), d = renderLook(lib, look), at = LIMB_AT.arm[place]
      const n = Math.min(2, Math.floor(at)), end = layoutOf(lib, look).frame((['upperArm', 'foreArm', 'hand'] as const)[n], 1)(0, at - n)
      const low = lowest(d, body, arm)
      // its lowest point is its rounded end, a little past the place it ends at; each place is higher up the arm than the one before
      expect(low, place).toBeGreaterThan(end[1] + 1)
      expect(low, place).toBeLessThan(end[1] + 22)
      expect(low, place).toBeLessThan(last - 8)
      last = low
      // one hand is left (the other arm's), and the end is made in the skin's colour with its band of shadow
      expect(count(d, 'body.hand'), place).toBe(count(whole, 'body.hand') / 2)
      expect(of(d, id => id === 'limb').map(s => s.tone), place).toEqual(['base', 'shadow'])
      expect(of(d, id => id === 'limb')[0].fill, place).toBe(skin)
      // the other arm is whole
      expect(lowest(d, body, p => p[0] < 200 - edge), place).toBeCloseTo(lowest(whole, body, p => p[0] < 200 - edge))
    }
    expect(count(draw({ armR: { at: 'below' }, armL: { at: 'end' } }), 'body.hand')).toBe(0)
  })

  it('draws a leg to its end, with no foot and no shoe on it', () => {
    const shod = draw({}, { parts: { ...CLOSE, shoes: ['shoes.sneakers'] } })
    const leg = (p: Pt) => p[0] > 101 && p[1] > whole.figure.crotch + 6
    let last = lowest(whole, body, leg)
    for (const place of CREATOR_LIMB_PLACES) {
      const look = lookOf({ legR: { at: place } }, { parts: { ...CLOSE, shoes: ['shoes.sneakers'] } }), d = renderLook(lib, look), at = LIMB_AT.leg[place]
      const n = Math.min(2, Math.floor(at)), end = layoutOf(lib, look).frame((['thigh', 'shin', 'foot'] as const)[n], 1)(0, at - n)
      // (the hip's own place is over the line the legs begin at, so the leg's lowest point is looked for from the end itself)
      const low = lowest(d, id => id === 'limb', () => true)
      expect(low, place).toBeGreaterThan(end[1] + 1)
      expect(low, place).toBeLessThan(end[1] + 40)
      expect(low, place).toBeLessThan(last - 8)
      last = low
      // (the foot's own shape begins a little over the ankle, and that much of it is the ankle's)
      if (place !== 'end') expect(count(d, 'body.foot'), place).toBe(count(shod, 'body.foot') / 2)
      expect(count(d, 'shoes.sneakers'), place).toBe(count(shod, 'shoes.sneakers') / 2)
    }
  })

  it('draws a device in a limb\'s place: shaped like the limb in its colour, a split hook, a pylon with a foot, a blade and a peg', () => {
    const fills = (d: Drawing) => new Set(d.shapes.map(s => s.fill))
    // Shaped like the arm: every shape of the whole arm is there, the hand too, part of them in the device's colour; a mechanical arm shows its joints.
    const shaped = draw({ armR: { at: 'below', device: 'shaped', colour: '#a8322d' } })
    expect(count(shaped, 'body.hand')).toBe(count(whole, 'body.hand'))
    expect(fills(shaped).has('#a8322d')).toBe(true)
    expect(count(shaped, 'limb')).toBe(1)
    const mechanical = draw({ armR: { at: 'above', device: 'mechanical' } })
    expect(fills(mechanical).has(STEEL)).toBe(true)
    // (its rim, and a joint of two shapes at the elbow and at the wrist)
    expect(count(mechanical, 'limb')).toBe(5)
    expect(count(draw({ armR: { at: 'below', device: 'mechanical' } }), 'limb')).toBe(3)
    // A split hook: no hand, a forearm in the device's colour, and the hook's own shapes.
    const hook = draw({ armR: { at: 'below', device: 'hook' } })
    expect(count(hook, 'body.hand')).toBe(count(whole, 'body.hand') / 2)
    expect(fills(hook).has(CARBON)).toBe(true)
    expect(count(hook, 'limb')).toBe(1 + 2 + 3)
    // A leg: a pylon has a foot, which takes a shoe; a blade and a peg have none and reach the ground.
    const shoes = { parts: { ...CLOSE, shoes: ['shoes.sneakers'] } }
    const shod = draw({}, shoes), ground = whole.skeleton.R.toe[1]
    const pylon = draw({ legR: { at: 'below', device: 'pylon' } }, shoes)
    expect(count(pylon, 'body.foot')).toBe(count(shod, 'body.foot'))
    expect(count(pylon, 'shoes.sneakers')).toBe(count(shod, 'shoes.sneakers'))
    expect(count(draw({ legR: { at: 'above', device: 'pylon' } }), 'limb')).toBeGreaterThan(count(draw({ legR: { at: 'below', device: 'pylon' } }), 'limb'))
    for (const device of ['blade', 'peg'] as const) {
      const d = draw({ legR: { at: 'below', device } }, shoes)
      expect(count(d, 'body.foot'), device).toBe(count(shod, 'body.foot') / 2)
      expect(count(d, 'shoes.sneakers'), device).toBe(count(shod, 'shoes.sneakers') / 2)
      const low = lowest(d, id => id === 'limb', () => true)
      expect(Math.abs(low - ground), device).toBeLessThan(8)
    }
    expect(fills(draw({ legR: { at: 'below', device: 'peg' } })).has(WOOD)).toBe(true)
    // A shaped arm's hand follows the pose's hand shape: it is the pose's hand, in the device's colour.
    const pointing = draw({ armR: { at: 'below', device: 'mechanical' } }, { pose: 'pointing' }), plain = draw({}, { pose: 'pointing' })
    expect(of(pointing, id => id === 'body.hand').map(s => s.d)).toEqual(of(plain, id => id === 'body.hand').map(s => s.d))
    expect(of(pointing, id => id === 'body.hand').some(s => s.fill === STEEL)).toBe(true)
  })

  it('ends a sleeve and a trouser leg with the limb: shortened, pinned up, knotted or left hanging; over a device they are as on the limb', () => {
    const dressed = draw({}, { parts: LONG })
    // (The sleeve on the right of the picture, and what is made of it: what of the top is drawn at an arm's layers, behind the body.)
    const sleeve = (d: Drawing) => Math.max(...d.shapes.filter(s => s.part === 'top.longsleeve' && s.z < 5).map(s => pointsOf(s.d)).filter(pts => Math.min(...pts.map(p => p[0])) > 100).flat().map(p => p[1]))
    const n0 = count(dressed, 'top.longsleeve')
    const short = draw({ armR: { at: 'below' } }, { parts: LONG })
    // the sleeve ends well above where it did, and past the limb's own end (which it covers)
    expect(sleeve(short)).toBeLessThan(sleeve(dressed) - 30)
    expect(sleeve(short)).toBeGreaterThan(lowest(short, id => id === 'limb', () => true) + 1)
    expect(count(short, 'top.longsleeve')).toBe(n0)
    // pinned up: longer by the fold, with the doubled band and its pin; knotted: a knot and its two ends; left hanging: the empty cloth, about as long as the sleeve was
    const pinned = draw({ armR: { at: 'below', cloth: 'pinned' } }, { parts: LONG })
    expect(sleeve(pinned)).toBeGreaterThan(sleeve(short) + 4)
    expect(count(pinned, 'top.longsleeve')).toBe(n0 + 2)
    expect(count(draw({ armR: { at: 'below', cloth: 'knotted' } }, { parts: LONG }), 'top.longsleeve')).toBe(n0 + 4)
    const hanging = draw({ armR: { at: 'below', cloth: 'hanging' } }, { parts: LONG })
    expect(count(hanging, 'top.longsleeve')).toBe(n0 + 2)
    expect(Math.abs(sleeve(hanging) - sleeve(dressed))).toBeLessThan(18)
    // a trouser leg the same, and no shoe under it
    // (the trouser leg on the right of the picture: the shapes of the trousers that lie on that side, since the other leg's hem reaches over the middle)
    const leg = (d: Drawing) => Math.max(...d.shapes.filter(s => s.part === 'bottom.trousers').map(s => pointsOf(s.d)).filter(pts => pts.reduce((a, p) => a + p[0], 0) / pts.length > 112).flat().map(p => p[1]))
    const cut = draw({ legR: { at: 'above' } }, { parts: LONG })
    expect(leg(cut)).toBeLessThan(leg(dressed) - 100)
    expect(count(cut, 'shoes.sneakers')).toBe(count(dressed, 'shoes.sneakers') / 2)
    expect(Math.abs(leg(draw({ legR: { at: 'above', cloth: 'hanging' } }, { parts: LONG })) - leg(dressed))).toBeLessThan(30)
    // a short sleeve that ends above the limb's end is as it was
    const tee = { parts: { top: ['top.tee'], bottom: ['bottom.shorts'], shoes: [] } }
    expect(of(draw({ armR: { at: 'below' } }, tee), id => id === 'top.tee').map(s => s.d)).toEqual(of(draw({}, tee), id => id === 'top.tee').map(s => s.d))
    // over a device the clothes are drawn as on the limb
    for (const limbs of [{ armR: { at: 'below', device: 'hook' } }, { legR: { at: 'above', device: 'pylon' } }, { legR: { at: 'below', device: 'shaped' } }] as const) {
      const d = draw(limbs, { parts: LONG })
      for (const id of ['top.longsleeve', 'bottom.trousers', 'shoes.sneakers']) expect(of(d, x => x === id).map(s => s.d), id).toEqual(of(dressed, x => x === id).map(s => s.d))
    }
  })

  it('draws the end plain, with a scar line, or with small nubs, when nothing is in the limb\'s place', () => {
    const plain = count(draw({ armR: { at: 'below' } }), 'limb')
    expect(count(draw({ armR: { at: 'below', end: 'scar' } }), 'limb')).toBe(plain + 1)
    expect(count(draw({ armR: { at: 'below', end: 'nubs' } }), 'limb')).toBe(plain + 8)
    expect(count(draw({ legL: { at: 'above', end: 'scar' } }), 'limb')).toBe(plain + 1)
    // under a device the end is not seen
    expect(count(draw({ armR: { at: 'below', device: 'hook', end: 'nubs' } }), 'limb')).toBe(count(draw({ armR: { at: 'below', device: 'hook' } }), 'limb'))
  })

  it('draws every limb, place and device in every pose and on every body, whole, and keeps the figure\'s room', () => {
    const sound = (d: Drawing, what: string) => {
      expect(d.shapes.length, what).toBeGreaterThan(20)
      for (const s of d.shapes) { expect(s.d, what).not.toMatch(/NaN|Infinity|undefined/); expect(s.fill, what).toMatch(/^#[0-9a-f]{6}$/i) }
    }
    for (const pose of lib.poses.filter(p => !p.emotion)) {
      const full = draw({}, { pose: pose.id, parts: LONG })
      for (const id of CREATOR_LIMBS) for (const place of CREATOR_LIMB_PLACES) for (const device of LIMB_DEVICES[chainOf(id)]) {
        const what = `${pose.id} ${id} ${place} ${device}`
        const d = draw({ [id]: { at: place, device, cloth: device === 'none' ? (['short', 'pinned', 'knotted', 'hanging'] as const)[CREATOR_LIMB_PLACES.indexOf(place) % 4] : undefined, end: 'scar' } }, { pose: pose.id, parts: LONG })
        sound(d, what)
        // (a picture of the figure is the size it was: the room of the whole limb is kept)
        expect(d.box.h, what).toBeGreaterThan(full.box.h - 26)
        expect(d.box.w, what).toBeGreaterThan(full.box.w - 30)
      }
    }
    const all = { armR: { at: 'above', device: 'mechanical' }, armL: { at: 'below', end: 'nubs' }, legR: { at: 'below', device: 'blade' }, legL: { at: 'above', cloth: 'knotted' } } as const
    for (const p of BODY_PRESETS) sound(draw(all, { look: withPreset(defaultLook(), p.id), parts: LONG }), p.id)
    for (const patch of [{ age: 'infant' }, { age: 'child' }, { age: 'elderly' }, { stature: 'shortLimbed' as const }, { pregnant: 1 }]) {
      sound(renderLook(lib, { ...lookOf(all, { parts: LONG }), body: { ...lookOf(all).body, ...patch } }), JSON.stringify(patch))
    }
  })
})
