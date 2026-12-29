import { describe, expect, it } from 'vitest'
import type { CreatorLook } from '../../../../../api/types'
import { choose, defaultLook } from '../creator/look'
import { renderLook, type Box } from '../creator/render'
import { starterLibrary } from '../creator/starterSet'
import { viewOf, zoomBoxes, type AreaBox } from './zoomBoxes'

// The boxes behind the zoomed figure (R3): where each general area and each specific area is on a rendered look, and the part of the figure shown for one.

const lib = starterLibrary()
// A woman in a t-shirt, trousers, sneakers and a long coat, with shoulder-length hair; no beard, no marks, no accessories.
const base: CreatorLook = { ...defaultLook(), parts: { ...defaultLook().parts, hair: ['hair.shoulderwavy'], outer: ['outer.longcoat'] }, colours: { skin: '#e3b792', hair: '#8a3b1e', eyes: '#4f7a4a' }, partColours: { 'outer.longcoat': '#2f4a5a' } }
const boxesOf = (look: CreatorLook) => zoomBoxes(lib, renderLook(lib, look))
const ids = (list: AreaBox[]) => list.map(b => b.id)
const without = (look: CreatorLook, ...cats: Array<keyof CreatorLook['parts']>): CreatorLook => ({ ...look, parts: { ...look.parts, ...Object.fromEntries(cats.map(c => [c, []])) } })
const inside = (inner: Box, outer: Box) => inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h
const sized = (b: Box) => b.w > 0 && b.h > 0 && [b.x, b.y, b.w, b.h].every(Number.isFinite)

describe('the general areas on the figure', () => {
  it('are the body, the hair, the face and the clothes, each by its name', () => {
    const { general } = boxesOf(base)
    expect(general.map(b => [b.id, b.name])).toEqual([['body', 'Body'], ['hair', 'Hair'], ['face', 'Face'], ['clothes', 'Clothes']])
    for (const b of general) expect(sized(b.box)).toBe(true)
  })

  it('box the whole figure for the body, with a little room around it', () => {
    const d = renderLook(lib, base)
    const body = zoomBoxes(lib, d).general.find(b => b.id === 'body')!
    expect(body.box).toEqual({ x: d.box.x - 4, y: d.box.y - 4, w: d.box.w + 8, h: d.box.h + 8 })
  })

  it('box the face on the head, above the clothes', () => {
    const { general } = boxesOf(base)
    const of = (id: string) => general.find(b => b.id === id)!.box
    expect(inside(of('face'), of('body'))).toBe(true)
    expect(of('face').y + of('face').h).toBeLessThan(of('clothes').y + of('clothes').h)
    expect(of('face').h).toBeLessThan(of('clothes').h)
    expect(of('hair').y).toBeLessThan(of('face').y)
  })

  it('have no Hair box for a bald, clean-shaven look', () => {
    expect(ids(boxesOf(without(base, 'hair')).general)).toEqual(['body', 'face', 'clothes'])
  })

  it('keep the Hair box for a bald look with a beard', () => {
    expect(ids(boxesOf(choose(without(base, 'hair'), 'facialHair', 'facial.full')).general)).toEqual(['body', 'hair', 'face', 'clothes'])
  })

  it('have no Clothes box only when no garment is drawn', () => {
    const bare = without(base, 'top', 'bottom', 'dress', 'outer', 'shoes')
    expect(ids(boxesOf(bare).general)).toEqual(['body', 'hair', 'face'])
    // One garment is enough.
    expect(ids(boxesOf({ ...bare, parts: { ...bare.parts, shoes: ['shoes.sneakers'] } }).general)).toEqual(['body', 'hair', 'face', 'clothes'])
    // An accessory is not a garment of the Clothes box.
    expect(ids(boxesOf(choose(bare, 'accessory', 'accessory.belt')).general)).toEqual(['body', 'hair', 'face'])
  })

  it('say which side each label stands at and how far down its box the line leaves', () => {
    for (const b of boxesOf(base).general) {
      expect(['L', 'R']).toContain(b.side)
      expect(b.at).toBeGreaterThanOrEqual(0)
      expect(b.at).toBeLessThanOrEqual(1)
    }
  })
})

describe('the specific areas of a general area', () => {
  it('are, for the face, its shape and each feature that is drawn', () => {
    const { specific } = boxesOf(base)
    expect(specific.face.map(b => [b.id, b.name])).toEqual([['face-shape', 'Face shape'], ['brows', 'Brows'], ['eyes', 'Eyes'], ['nose', 'Nose'], ['mouth', 'Mouth'], ['ears', 'Ears']])
    for (const b of specific.face) expect(sized(b.box)).toBe(true)
  })

  it('have no Marks box until a mark is chosen', () => {
    expect(ids(boxesOf(base).specific.face)).not.toContain('marks')
    expect(ids(boxesOf(choose(base, 'marks', 'marks.scar')).specific.face)).toContain('marks')
  })

  it('have no Brows box for a face with none', () => {
    expect(ids(boxesOf(without(base, 'brows')).specific.face)).toEqual(['face-shape', 'eyes', 'nose', 'mouth', 'ears'])
  })

  it('put the eyes above the nose and the nose above the mouth, all on the face', () => {
    const { general, specific } = boxesOf(base)
    const of = (id: string) => specific.face.find(b => b.id === id)!.box
    const mid = (b: Box) => b.y + b.h / 2
    expect(mid(of('brows'))).toBeLessThan(mid(of('eyes')))
    expect(mid(of('eyes'))).toBeLessThan(mid(of('nose')))
    expect(mid(of('nose'))).toBeLessThan(mid(of('mouth')))
    const face = general.find(b => b.id === 'face')!.box
    for (const id of ['brows', 'eyes', 'nose', 'mouth']) expect(inside(of(id), face)).toBe(true)
  })

  it('are, for the hair, the hairstyle, and the facial hair only where there is some', () => {
    expect(ids(boxesOf(base).specific.hair)).toEqual(['hairstyle'])
    expect(boxesOf(choose(base, 'facialHair', 'facial.full')).specific.hair.map(b => [b.id, b.name])).toEqual([['hairstyle', 'Hairstyle'], ['facial-hair', 'Facial hair']])
    expect(ids(boxesOf(choose(without(base, 'hair'), 'facialHair', 'facial.full')).specific.hair)).toEqual(['facial-hair'])
    expect(boxesOf(without(base, 'hair')).specific.hair).toEqual([])
  })

  it('are, for the clothes, the garments that are worn', () => {
    expect(boxesOf(base).specific.clothes.map(b => [b.id, b.name])).toEqual([['outerwear', 'Outerwear'], ['top', 'Top'], ['bottoms', 'Bottoms'], ['shoes', 'Shoes']])
    expect(ids(boxesOf(without(base, 'outer')).specific.clothes)).toEqual(['top', 'bottoms', 'shoes'])
    // A dress is instead of a top and bottoms.
    expect(ids(boxesOf(choose(without(base, 'outer'), 'dress', 'dress.shift')).specific.clothes)).toEqual(['dress', 'shoes'])
    expect(boxesOf(without(base, 'top', 'bottom', 'dress', 'outer', 'shoes')).specific.clothes).toEqual([])
  })

  it('put the top above the bottoms and the bottoms above the shoes', () => {
    const of = (id: string) => boxesOf(base).specific.clothes.find(b => b.id === id)!.box
    expect(of('top').y).toBeLessThan(of('bottoms').y)
    expect(of('bottoms').y).toBeLessThan(of('shoes').y)
  })

  it('have an Accessories box only with an accessory on', () => {
    expect(boxesOf(base).specific.accessories).toEqual([])
    expect(boxesOf(choose(base, 'accessory', 'accessory.belt')).specific.accessories.map(b => [b.id, b.name])).toEqual([['accessories', 'Accessories']])
  })

  it('are none for the body', () => {
    expect(boxesOf(base).specific.body).toEqual([])
  })
})

describe('the part of the figure shown', () => {
  const d = renderLook(lib, base)
  const all = zoomBoxes(lib, d)
  const whole: Box = { x: d.box.x - 10, y: d.box.y - 10, w: d.box.w + 20, h: d.box.h + 20 }

  it('is the whole figure, with room around it, when no general area is chosen', () => {
    expect(viewOf(d, null, all.general)).toEqual(whole)
  })

  it('is the whole figure for the body, the clothes and any area that is not the face or the hair', () => {
    expect(viewOf(d, 'body', all.specific.body)).toEqual(whole)
    expect(viewOf(d, 'clothes', all.specific.clothes)).toEqual(whole)
    expect(viewOf(d, 'accessories', all.specific.accessories)).toEqual(whole)
    expect(viewOf(d, 'identity', [])).toEqual(whole)
  })

  it('is the head for the face: around its boxes, much smaller than the figure', () => {
    const view = viewOf(d, 'face', all.specific.face)
    for (const b of all.specific.face) expect(inside(b.box, view)).toBe(true)
    expect(inside(view, whole)).toBe(true)
    expect(view.h).toBeLessThan(whole.h / 3)
  })

  it('is the head for the hair, with its boxes in view', () => {
    const view = viewOf(d, 'hair', all.specific.hair)
    for (const b of all.specific.hair) expect(inside(b.box, view)).toBe(true)
    expect(view.h).toBeLessThan(whole.h / 2)
  })

  it('is at least nine tenths as tall as it is wide, so the labels have room', () => {
    const wide: AreaBox = { id: 'eyes', name: 'Eyes', box: { x: 70, y: 80, w: 60, h: 10 }, side: 'R', at: 0.5 }
    const view = viewOf(d, 'face', [wide])
    expect(view).toEqual({ x: 64, y: 74, w: 72, h: 72 * 0.9 })
  })

  it('is never taller than the figure', () => {
    const tall: AreaBox = { id: 'hairstyle', name: 'Hairstyle', box: { x: 40, y: 0, w: 120, h: 5000 }, side: 'R', at: 0.2 }
    expect(viewOf(d, 'hair', [tall]).h).toBe(whole.h)
  })

  it('is the whole figure for the face or the hair with nothing to show', () => {
    expect(viewOf(d, 'face', [])).toEqual(whole)
    expect(viewOf(d, 'hair', [])).toEqual(whole)
  })
})
