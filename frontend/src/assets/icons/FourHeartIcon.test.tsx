import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FourHeartIcon, REACTION_NAME, ReactionHeartIcon, type Reaction } from '.'

// The desk's four reactions (the Writer as a desk, D8), each one heart.
const paths = (value: Reaction) => Array.from(render(<FourHeartIcon value={value} />).container.querySelectorAll('path'))
const filled = (p: SVGPathElement) => p.getAttribute('fill') === 'currentColor'
const outline = () => render(<ReactionHeartIcon kind="like" level={1} />).container.querySelector('path')!.getAttribute('d')

describe('FourHeartIcon', () => {
  it('like is a heart outline', () => {
    const p = paths(1)
    expect(p).toHaveLength(1)
    expect(filled(p[0])).toBe(false)
    expect(p[0].getAttribute('d')).toBe(outline())
  })

  it('love is the heart, filled', () => {
    const p = paths(2)
    expect(p).toHaveLength(1)
    expect(filled(p[0])).toBe(true)
    expect(p[0].getAttribute('d')).toBe(outline())
  })

  it('dislike is the outline with one line straight down its centre', () => {
    const p = paths(-1)
    expect(p).toHaveLength(2)
    expect(p.some(filled)).toBe(false)
    expect(p[0].getAttribute('d')).toBe(outline())
    // From the notch to the tip, on the heart's middle.
    expect(p[1].getAttribute('d')).toBe('M12 7.1V20.4')
  })

  it('hate is the filled heart split evenly down its centre: two halves, moved apart by the same', () => {
    const p = paths(-2)
    expect(p).toHaveLength(2)
    expect(p.map(filled)).toEqual([true, true])
    expect(p.map(x => x.getAttribute('transform'))).toEqual(['translate(-1.5 0)', 'translate(1.5 0)'])
    // Each half closes along the middle (x = 12): the left ends there at the notch, the right starts there.
    expect(p[0].getAttribute('d')).toMatch(/^M12 20\.4.*z$/)
    expect(p[1].getAttribute('d')).toMatch(/^M12 7\.1.*z$/)
  })

  it('names them', () => {
    expect([1, 2, -1, -2].map(v => REACTION_NAME[v as Reaction])).toEqual(['Like', 'Love', 'Dislike', 'Hate'])
  })
})
