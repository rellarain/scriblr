import { describe, expect, it } from 'vitest'
import { plotNode, placing } from '../../../../test/workspaceBackend'
import { placedOf, plotlineBars, wordsLine, wordsTitle } from './shelfBars'

describe('a shelf\u2019s bars', () => {
  it('has a part for each plotline with plotpoints, in the plot\u2019s order and colours', () => {
    const nodes = [
      plotNode('cat', 'category', null, 'Plots', { hue: 40, customFieldDefs: [{ id: 'mood', name: 'Mood', kind: 'dropdown' }] }),
      plotNode('b', 'plotline', 'cat', 'Second', { order: 1 }), plotNode('a', 'plotline', 'cat', 'First'), plotNode('none', 'plotline', 'cat', 'Empty', { order: 2 }),
      plotNode('p1', 'plotpoint', 'a', 'One', { placements: [placing('m1')] }), plotNode('p2', 'plotpoint', 'a', 'Two'),
      plotNode('p3', 'plotpoint', 'a', 'An answer', { fieldId: 'mood' }), plotNode('p4', 'plotpoint', 'b', 'Three'),
    ]
    const bars = plotlineBars(nodes)
    expect(bars).toEqual([{ id: 'a', title: 'First', hue: 40, total: 2, placed: 1 }, { id: 'b', title: 'Second', hue: 40, total: 1, placed: 0 }])
    expect(placedOf(bars)).toEqual({ placed: 1, total: 3 })
  })

  it('says the words, with the goal when there is one', () => {
    expect(wordsLine({ done: 1200, total: 0 })).toBe('1,200 words')
    expect(wordsLine({ done: 1200, total: 90000 })).toBe('1,200 / 90,000')
    expect(wordsTitle({ done: 5, total: 4 })).toBe('Draft: 5 of 4 words, past the goal')
  })
})
