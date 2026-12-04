import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { CreatorItemPicture } from '../../../../../api/types'
import { shade } from './geometry'
import { ItemArt } from './ItemArt'
import { itemColour, renderItem } from './renderItem'
import { starterItems } from './starterSet'

const square: CreatorItemPicture['shapes'][number]['points'] = [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]
const pic: CreatorItemPicture = { id: 'item.x', name: 'X', kind: 'tool', colors: ['#8a5530', '#6b3a2a'], shapes: [{ points: square, tone: 'base' }, { points: square, tone: 'shadow' }, { points: square, tone: 'base', color: '#c9a54a' }, { points: [[0, 0], [1, 1]], tone: 'base' }] }

describe('an item\'s picture', () => {
  it('is drawn on a 64-unit square in the item\'s colour (else the picture\'s own), or a shape\'s fixed one, as its base or its shadow', () => {
    expect(renderItem(pic).shapes.map(s => s.fill)).toEqual(['#8a5530', shade('#8a5530'), '#c9a54a'])
    expect(renderItem(pic, '#2f4a5a').shapes.map(s => s.fill)).toEqual(['#2f4a5a', shade('#2f4a5a'), '#c9a54a'])
    expect(renderItem(pic).shapes[0].d).toMatch(/^M0 0C.*64 64.*Z$/)
    expect(itemColour(pic, 'not a colour')).toBe('#8a5530')
    expect(itemColour({ colors: [] })).toBe('#8a8a8a')
  })

  it('is named for a screen reader, or hidden beside its name', () => {
    const { container, rerender } = render(<ItemArt picture={pic} label="A key" size={40} />)
    expect(screen.getByRole('img', { name: 'A key' }).querySelectorAll('path')).toHaveLength(3)
    rerender(<ItemArt picture={pic} label="" />)
    expect(container.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true')
  })

  it('comes for every kind of item in the starter set', () => {
    const items = starterItems()
    expect(items.length).toBeGreaterThanOrEqual(30)
    expect(items.every(p => renderItem(p).shapes.length > 0)).toBe(true)
  })
})
