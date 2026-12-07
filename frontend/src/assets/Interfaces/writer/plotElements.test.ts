import { describe, expect, it } from 'vitest'
import type { PlotNode } from '../../../api/types'
import { ADMIN_ELEMENTS, PLOT_ELEMENTS, elementOf, elementOfCategory, plotlinesByElement } from './plotElements'

const p = (id: string, kind: PlotNode['kind'], parentId: string | null, over: Partial<PlotNode> = {}): PlotNode =>
  ({ id, kind, parentId, order: 0, title: id, body: '', sourceFieldId: null, customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null, ...over } as PlotNode)

const nodes = [
  p('romance', 'category', null), p('sub', 'subcategory', 'romance'), p('l1', 'plotline', 'sub'),
  p('cast', 'category', null, { element: 'character' }), p('wren', 'plotline', 'cast'), p('tom', 'plotline', 'cast'), p('pt', 'plotpoint', 'wren'),
]
const byId = new Map(nodes.map(n => [n.id, n]))

describe('the Plot\'s elements (SL3)', () => {
  it('are the six the admin sets up, then Custom', () => {
    expect(PLOT_ELEMENTS).toEqual(['character', 'items', 'setting', 'style', 'conflict', 'theme', 'custom'])
    expect(ADMIN_ELEMENTS).not.toContain('custom')
  })

  it('puts a category without one in Custom, and everything under a category in its element', () => {
    expect(elementOfCategory(byId.get('romance') as PlotNode)).toBe('custom')
    expect(elementOf(byId.get('l1') as PlotNode, byId)).toBe('custom')
    expect(elementOf(byId.get('pt') as PlotNode, byId)).toBe('character')
    // only a category carries an element
    expect(elementOfCategory(p('x', 'plotline', null, { element: 'theme' }))).toBe('custom')
  })

  it('counts the plotlines of each element', () => {
    expect(plotlinesByElement(nodes)).toEqual({ character: 2, items: 0, setting: 0, style: 0, conflict: 0, theme: 0, custom: 1 })
  })
})
