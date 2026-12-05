import { describe, expect, it } from 'vitest'
import type { CreatorItemPicture } from '../../../../api/types'
import { starterLibrary } from '../../writer/characters/creator/starterSet'
import { DEFAULT_KINDS } from '../../writer/items/itemModel'
import {
  addColour, addItemShape, addKind, copyOfItemPicture, editItemShape, insertItemPoint, kindIdFrom, kindName, mirrorItemShape, moveItemPoint, moveItemShape, moveKind,
  moveShapeInOrder, newItemPicture, ownColour, removeColour, removeItemPoint, removeKind, renameKind, sameKinds, searchPictures, shapeColourText, shapeName, snapped,
  strayPictures, toggleItemCorner,
} from './itemPictureModel'

const square = (): CreatorItemPicture => ({
  id: 'item.box', name: 'Box', kind: 'tool', colors: ['#8a5530', '#2f2c2b'],
  shapes: [{ tone: 'base', points: [[0.2, 0.2, 1], [0.6, 0.2, 1], [0.6, 0.6], [0.2, 0.6]] }],
})

describe('the item editor’s pictures (C4d)', () => {
  it('keeps places on the square, in tenths with Snap', () => {
    expect(snapped(0.234, true)).toBe(0.2)
    expect(snapped(0.23456, false)).toBe(0.2346)
    expect(snapped(1.3, false)).toBe(1)
    expect(snapped(-0.04, true)).toBe(0)
  })

  it('draws a new shape (three points at least) on top, snapped', () => {
    const pic = square()
    expect(addItemShape(pic, [{ at: [0.1, 0.1], corner: false }, { at: [0.2, 0.2], corner: false }], 'base', true)).toBe(pic)
    const next = addItemShape(pic, [{ at: [0.12, 0.13], corner: true }, { at: [0.52, 0.1], corner: false }, { at: [0.3, 0.42], corner: false }], 'shadow', true)
    expect(next.shapes[1]).toEqual({ tone: 'shadow', points: [[0.1, 0.1, 1], [0.5, 0.1], [0.3, 0.4]] })
  })

  it('moves a shape whole without a point leaving the square, and a point keeping its corner', () => {
    const moved = moveItemShape(square(), 0, 0.7, -0.5, false)
    expect(moved.shapes[0].points).toEqual([[0.6, 0, 1], [1, 0, 1], [1, 0.4], [0.6, 0.4]])
    expect(moveItemShape(square(), 0, 0.13, 0, true).shapes[0].points[0]).toEqual([0.3, 0.2, 1])
    expect(moveItemPoint(square(), 0, 0, [0.33, 0.27], true).shapes[0].points[0]).toEqual([0.3, 0.3, 1])
  })

  it('puts a point in, takes one out (a shape keeps three) and makes a corner', () => {
    const more = insertItemPoint(square(), 0, 0)
    expect(more.shapes[0].points[1]).toEqual([0.4, 0.2])
    expect(removeItemPoint(more, 0, 1).shapes[0].points).toHaveLength(4)
    const three = removeItemPoint(square(), 0, 3)
    expect(removeItemPoint(three, 0, 0)).toBe(three)
    expect(toggleItemCorner(square(), 0, 2).shapes[0].points[2]).toEqual([0.6, 0.6, 1])
    expect(toggleItemCorner(square(), 0, 0).shapes[0].points[0]).toEqual([0.2, 0.2])
  })

  it('mirrors a shape across the middle into a copy just above it, and orders shapes', () => {
    const named = editItemShape(square(), 0, { name: 'Side' })
    const both = mirrorItemShape(named, 0)
    expect(both.shapes).toHaveLength(2)
    expect(both.shapes[1]).toEqual({ tone: 'base', name: 'Side, mirrored', points: [[0.8, 0.6], [0.4, 0.6], [0.4, 0.2, 1], [0.8, 0.2, 1]] })
    expect(moveShapeInOrder(both, 0, 1).shapes[0].name).toBe('Side, mirrored')
    expect(moveShapeInOrder(both, 1, 1)).toBe(both)
  })

  it('names, colours and tones a shape, and says what it is coloured with', () => {
    const pic = editItemShape(square(), 0, { name: 'Glass', color: '#f3d27a', tone: 'shadow' })
    expect(pic.shapes[0]).toMatchObject({ name: 'Glass', color: '#f3d27a', tone: 'shadow' })
    expect(shapeColourText(pic.shapes[0])).toBe('fixed, light · shadow')
    const back = editItemShape(pic, 0, { name: ' ', color: null })
    expect(back.shapes[0]).not.toHaveProperty('name')
    expect(back.shapes[0]).not.toHaveProperty('color')
    expect(shapeColourText(back.shapes[0])).toBe('the item’s colour · shadow')
    expect(shapeColourText({ tone: 'base', points: [], color: '#2f2c2b' })).toBe('fixed')
    expect(shapeName(back.shapes[0], 0)).toBe('Shadow 1')
    expect(shapeName({ tone: 'base', points: [] }, 2)).toBe('Shape 3')
  })

  it('keeps the colours writers pick from: no repeats, one at least, the first its own', () => {
    const pic = addColour(square(), '#ABCDEF')
    expect(pic.colors).toEqual(['#8a5530', '#2f2c2b', '#abcdef'])
    expect(addColour(pic, '#abcdef')).toBe(pic)
    expect(addColour(pic, 'red')).toBe(pic)
    expect(ownColour(pic, '#abcdef').colors[0]).toBe('#abcdef')
    expect(removeColour(pic, '#2f2c2b').colors).toEqual(['#8a5530', '#abcdef'])
    const one = { ...pic, colors: ['#8a5530'] }
    expect(removeColour(one, '#8a5530')).toBe(one)
  })

  it('makes new pictures and copies with ids of their own, and finds pictures', () => {
    const lib = starterLibrary()
    const fresh = newItemPicture(lib, 'tool')
    expect(fresh).toMatchObject({ id: 'item.new', name: 'New picture', kind: 'tool' })
    expect(fresh.shapes[0].name).toBe('Body')
    expect(newItemPicture({ ...lib, items: [...lib.items, fresh] }, 'tool').id).toBe('item.new-2')
    const lantern = lib.items.find(i => i.id === 'item.lantern')!
    expect(copyOfItemPicture(lib, lantern)).toMatchObject({ id: 'item.lantern-copy', name: 'Lantern (copy)', kind: 'tool' })
    expect(searchPictures(lib, 'BO').map(i => i.name)).toEqual(expect.arrayContaining(['Boat', 'Bow', 'Book', 'Bottle']))
    expect(searchPictures(lib, '  ')).toEqual([])
  })
})

describe('the list of item kinds (C4d)', () => {
  it('makes ids from names, adds, renames (the id stays), takes off (one stays) and moves kinds', () => {
    expect(kindIdFrom('Magic items!', DEFAULT_KINDS)).toBe('magic-items')
    expect(kindIdFrom('Tool', DEFAULT_KINDS)).toBe('tool-2')
    expect(kindIdFrom('???', DEFAULT_KINDS)).toBe('kind')
    const { kinds, id } = addKind(DEFAULT_KINDS)
    expect(id).toBe('new-kind')
    expect(kinds.at(-1)).toEqual({ id: 'new-kind', name: 'New kind' })
    expect(renameKind(kinds, 'tool', ' Tools ').find(k => k.id === 'tool')?.name).toBe('Tools')
    expect(renameKind(kinds, 'tool', '  ')).toBe(kinds)
    expect(removeKind(kinds, 'tool').map(k => k.id)).not.toContain('tool')
    expect(removeKind([{ id: 'a', name: 'A' }], 'a')).toHaveLength(1)
    expect(moveKind(DEFAULT_KINDS, 'other', 'weapon').map(k => k.id).slice(0, 2)).toEqual(['other', 'weapon'])
    expect(moveKind(DEFAULT_KINDS, 'weapon', null).at(-1)?.id).toBe('weapon')
    expect(sameKinds(DEFAULT_KINDS, [...DEFAULT_KINDS])).toBe(true)
    expect(sameKinds(DEFAULT_KINDS, renameKind(DEFAULT_KINDS, 'tool', 'Tools'))).toBe(false)
  })

  it('names a kind the list no longer has, and finds the pictures that keep one', () => {
    const lib = starterLibrary()
    const kinds = removeKind(DEFAULT_KINDS, 'vehicle')
    expect(kindName(kinds, 'vehicle')).toBe('vehicle (not in the list)')
    expect(kindName(kinds, 'tool')).toBe('Tool')
    expect(strayPictures(lib, kinds).map(i => i.id)).toEqual(['item.boat'])
  })
})
