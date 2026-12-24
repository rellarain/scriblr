import { describe, expect, it } from 'vitest'
import type { PlotNode } from '../../../api/types'
import { ADMIN_ELEMENTS, PLOT_ELEMENTS, elementNodeId, elementNodeOf, elementOf, elementOfCategory, isElementNode, plotlineHome, plotlinesByElement } from './plotElements'

const p = (id: string, kind: PlotNode['kind'], parentId: string | null, over: Partial<PlotNode> = {}): PlotNode =>
  ({ id, kind, parentId, order: 0, title: id, body: '', sourceFieldId: null, customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null, ...over } as PlotNode)

const nodes = [
  p('romance', 'category', null), p('sub', 'subcategory', 'romance'), p('l1', 'plotline', 'sub'),
  p('cast', 'category', null, { element: 'character' }), p('wren', 'plotline', 'cast'), p('tom', 'plotline', 'cast'), p('pt', 'plotpoint', 'wren'),
]
const byId = new Map(nodes.map(n => [n.id, n]))

describe('the Plot\'s elements (SL3)', () => {
  it('are the six the admin sets up, the Timeline (ST9), then Custom', () => {
    expect(PLOT_ELEMENTS).toEqual(['character', 'items', 'setting', 'timeline', 'style', 'conflict', 'theme', 'custom'])
    expect(ADMIN_ELEMENTS).toEqual(['character', 'items', 'setting', 'style', 'conflict', 'theme'])
  })

  it('puts a category without one in Custom, and everything under a category in its element', () => {
    expect(elementOfCategory(byId.get('romance') as PlotNode)).toBe('custom')
    expect(elementOf(byId.get('l1') as PlotNode, byId)).toBe('custom')
    expect(elementOf(byId.get('pt') as PlotNode, byId)).toBe('character')
    // only a category carries an element
    expect(elementOfCategory(p('x', 'plotline', null, { element: 'theme' }))).toBe('custom')
  })

  it('counts the plotlines of each element', () => {
    expect(plotlinesByElement(nodes)).toEqual({ character: 2, items: 0, setting: 0, timeline: 0, style: 0, conflict: 0, theme: 0, custom: 1 })
  })
})

describe('the elements as nodes (PE1)', () => {
  it('name an element\'s node, find it above a category, and read the element of the node itself', () => {
    const el = p('el-character', 'element', null, { element: 'character' })
    const index = new Map([...nodes, el].map(n => [n.id, n]))
    expect(elementNodeId('theme')).toBe('el-theme')
    expect(isElementNode(el)).toBe(true)
    expect(elementOfCategory(el)).toBe('character')
    expect(elementNodeOf(index.get('cast') as PlotNode, index)).toBe(el)
    expect(elementNodeOf(index.get('romance') as PlotNode, index)).toBeUndefined() // Custom's node is not in this plot
    expect(elementOf(el, index)).toBe('character')
    // an element node holds no plotlines: the counts are the categories'
    expect(plotlinesByElement([...nodes, el]).character).toBe(2)
  })
})

describe('where a new character, item or place goes', () => {
  const lock = { locked: true, writerAdds: ['plotline'] as Array<'plotline' | 'cluster'> }
  const levels = [
    p('mine', 'category', null, { element: 'setting' }),
    p('adm-world', 'category', null, { element: 'setting', order: 1, ...lock }),
    p('adm-world-b', 'subcategory', 'adm-world', { order: 1, ...lock }), p('adm-world-a', 'subcategory', 'adm-world', lock),
    p('adm-world-a-n', 'cluster', 'adm-world-a', lock),
  ]
  it('takes the admin\u2019s first category, down its first subcategory and cluster', () => {
    expect(plotlineHome(levels, 'setting')).toBe('adm-world-a-n')
  })
  it('stops where the levels take no plotlines, and has the writer\u2019s own when the admin has none', () => {
    const closed = levels.map(n => (n.kind === 'cluster' ? { ...n, writerAdds: ['cluster' as const] } : n))
    expect(plotlineHome(closed, 'setting')).toBe('adm-world-a')
    expect(plotlineHome(levels.slice(0, 1), 'setting')).toBe('mine')
    expect(plotlineHome([], 'setting')).toBeUndefined()
  })
})
