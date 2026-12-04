import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CreatorArt } from './CreatorArt'
import { AVERAGE_BODY } from './figure'
import { renderLook } from './render'
import { starterLibrary } from './starterSet'

const look = { body: AVERAGE_BODY, parts: {}, colours: { skin: '#c68e6a' }, pose: 'standing', expression: 'neutral' }

describe('a character as the creator draws it', () => {
  it('is the whole figure, named for a screen reader, or its portrait crop, hidden beside a name', () => {
    const lib = starterLibrary()
    const drawing = renderLook(lib, look)
    const { container, rerender } = render(<CreatorArt library={lib} look={look} label="Ada" />)
    const figure = screen.getByRole('img', { name: 'Ada' })
    const r = (n: number) => Math.round(n * 100) / 100
    expect(figure.getAttribute('viewBox')).toBe(`${r(drawing.box.x)} ${r(drawing.box.y)} ${r(drawing.box.w)} ${r(drawing.box.h)}`)
    expect(figure.querySelectorAll('path')).toHaveLength(drawing.shapes.length)
    rerender(<CreatorArt library={lib} look={look} crop="portrait" label="" />)
    const svg = container.querySelector('svg')!
    expect(svg.getAttribute('aria-hidden')).toBe('true')
    const [, , w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number)
    expect(w).toBe(h)
  })
})
