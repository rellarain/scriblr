import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CreatorArt } from './CreatorArt'
import { AVERAGE_BODY } from './figure'
import { renderLook, standingBox } from './render'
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

  it('FG6: stands figures at their true heights in pictures of one height, on one floor', () => {
    const lib = starterLibrary()
    const of = (body: Partial<typeof AVERAGE_BODY>) => ({ ...look, body: { ...AVERAGE_BODY, ...body } })
    const looks = [of({ cm: 194 }), of({ cm: 158 }), of({ age: 'child' }), of({ stature: 'shortLimbed' }), of({ age: 'infant' })]
    for (const l of looks) {
      const d = renderLook(lib, l), box = standingBox(d, 194)
      // five wide to eight tall, the floor under the feet, and as many centimetres tall as the row's tallest needs (with room for the hair)
      expect(box.w / box.h).toBeCloseTo(5 / 8)
      expect(box.y + box.h).toBeCloseTo(d.box.y + d.box.h)
      expect(box.h * d.figure.unit).toBeCloseTo(194 * 1.07)
      // so the figure fills its share of the picture: its own height over the row's
      const soles = d.figure.head.chin + d.figure.below
      expect((soles - d.figure.head.top) / box.h).toBeCloseTo(d.figure.cm / (194 * 1.07), 3)
      expect(d.box.y).toBeGreaterThanOrEqual(box.y)
      expect(d.box.x).toBeGreaterThan(box.x)
      expect(d.box.x + d.box.w).toBeLessThan(box.x + box.w)
    }
    // a figure taller than the picture is asked to be gets the room it needs
    const tall = renderLook(lib, looks[0])
    expect(standingBox(tall, 150).h * tall.figure.unit).toBeCloseTo(194 * 1.07)
    const { container } = render(<CreatorArt library={lib} look={looks[1]} stand={194} label="" />)
    const svg = container.querySelector('svg')!
    const r = (n: number) => Math.round(n * 100) / 100
    const b = standingBox(renderLook(lib, looks[1]), 194)
    expect(svg.getAttribute('viewBox')).toBe(`${r(b.x)} ${r(b.y)} ${r(b.w)} ${r(b.h)}`)
    expect(svg.getAttribute('preserveAspectRatio')).toBe('xMidYMax meet')
  })
})
