import { describe, expect, it } from 'vitest'
import type { CreatorPart } from '../../../../api/types'
import { AVERAGE_BODY } from '../../writer/characters/creator/figure'
import { starterLibrary } from '../../writer/characters/creator/starterSet'
import {
  EMPTY_LAYER, applyLayer, baseIds, categoryName, changeCount, copyOf, followsText, layerName, newPart, partsByCategory, stageLook, statusOf, withPart, withoutPart,
  writerTab,
} from './editorModel'

const lib = starterLibrary()
const part = (id: string) => lib.parts.find(p => p.id === id) as CreatorPart

describe("the Designer's model", () => {
  it('lays the draft over the library as the server does: a change in place, a new part after the rest, a part taken out left out', () => {
    const cape = newPart(lib, 'outer')
    const view = applyLayer(lib, { ...EMPTY_LAYER, parts: [{ ...part('outer.blazer'), name: 'Long blazer' }, cape], removedParts: ['hair.buzz'] })
    const ids = view.parts.map(p => p.id)
    expect(ids.indexOf('outer.blazer')).toBe(lib.parts.filter(p => p.id !== 'hair.buzz').findIndex(p => p.id === 'outer.blazer'))
    expect(view.parts.find(p => p.id === 'outer.blazer')?.name).toBe('Long blazer')
    expect(ids.at(-1)).toBe(cape.id)
    expect(ids).not.toContain('hair.buzz')
  })

  it('keeps a change in the draft, and none when a part is made as it is published again', () => {
    const blazer = part('outer.blazer')
    let d = withPart(EMPTY_LAYER, lib, { ...blazer, name: 'Long blazer' })
    expect(statusOf(d, lib, 'outer.blazer')).toBe('changed')
    d = withPart(d, lib, { ...blazer, name: 'Longer blazer' })
    expect(d.parts).toHaveLength(1)
    expect(withPart(d, lib, blazer).parts).toEqual([])
    const fresh = newPart(lib, 'top')
    d = withPart(d, lib, fresh)
    expect(statusOf(d, lib, fresh.id)).toBe('new')
    expect(changeCount(d)).toBe(2)
    // Taken out: a new part is gone; a published one waits to be taken out for writers, and drawing it again brings it back.
    expect(withoutPart(d, lib, fresh.id).parts.map(p => p.id)).toEqual(['outer.blazer'])
    const gone = withoutPart(EMPTY_LAYER, lib, 'hair.buzz')
    expect(gone.removedParts).toEqual(['hair.buzz'])
    expect(statusOf(gone, lib, 'hair.buzz')).toBe('removed')
    expect(withPart(gone, lib, { ...part('hair.buzz'), name: 'Buzz' }).removedParts).toEqual([])
    expect(statusOf(EMPTY_LAYER, lib, 'hair.buzz')).toBe('published')
  })

  it('makes a new part in a category with its usual area, slot and layer, and a copy under a new id', () => {
    const top = newPart(lib, 'top')
    expect(top).toMatchObject({ id: 'top.new', name: 'New part', category: 'top', area: 'torso', slot: 'cloth1', z: 10.6, paired: true, shapes: [] })
    expect(newPart({ ...lib, parts: [...lib.parts, top] }, 'top').id).toBe('top.new2')
    expect(newPart(lib, 'eyes')).toMatchObject({ area: 'head', slot: 'eyes', paired: true })
    const copy = copyOf(lib, part('outer.blazer'))
    expect(copy).toMatchObject({ id: 'outer.blazer.copy', name: 'Blazer copy' })
    expect(copy.shapes).toEqual(part('outer.blazer').shapes)
    expect(copy.shapes).not.toBe(part('outer.blazer').shapes)
  })

  it('names categories, layers, the tabs writers find a part on and what a part follows', () => {
    expect(categoryName('outer')).toBe('Clothes › Outer')
    expect(categoryName('eyes')).toBe('Face › Eyes')
    expect(categoryName('accessory')).toBe('Accessories')
    expect(writerTab('hair')).toBe('Hair and colours')
    expect(writerTab('accessory')).toBe('Clothes and accessories')
    expect(layerName(11)).toBe('Outer (over tops)')
    expect(layerName(12.6)).toBe('Layer 12.6')
    expect(followsText(part('top.shirt'))).toBe('Torso, both arms')
    expect(followsText({ ...part('top.shirt'), paired: false })).toBe('Torso, the arm')
    expect(followsText(part('eyes.almond'))).toBe('Head')
  })

  it('finds parts by name or id, by category', () => {
    const found = partsByCategory(lib, 'blaz')
    expect([...found.keys()]).toEqual(['outer'])
    expect(found.get('outer')?.map(p => p.id)).toEqual(['outer.blazer'])
    expect(partsByCategory(lib).get('body')?.length).toBe(lib.parts.filter(p => p.category === 'body').length)
  })

  it('draws the part on the bare base body (the first head shape, no face, no hair), or on the starter character with the other parts', () => {
    const body = stageLook(lib, part('outer.blazer'), AVERAGE_BODY, false)
    expect(body.parts.outer).toEqual(['outer.blazer'])
    expect(body.parts.eyes).toEqual([])
    expect(body.parts.hair).toEqual([])
    expect(body.parts.head).toBeUndefined()
    expect(stageLook(lib, part('eyes.almond'), body.body, false).parts.eyes).toEqual(['eyes.almond'])
    expect(stageLook(lib, part('head.round'), body.body, false).parts.head).toEqual(['head.round'])
    const dressed = stageLook(lib, part('outer.blazer'), body.body, true)
    expect(dressed.parts.outer).toEqual(['outer.blazer'])
    expect(dressed.parts.top).toEqual(['top.tee'])
    // The grey base body: the body's parts and the head shape, but never the part being drawn.
    const grey = baseIds(lib, body, part('body.torso'))
    expect(grey.has('body.torso')).toBe(false)
    expect(grey.has('body.neck')).toBe(true)
    expect(grey.has(lib.parts.find(p => p.category === 'head')?.id ?? '')).toBe(true)
  })
})
