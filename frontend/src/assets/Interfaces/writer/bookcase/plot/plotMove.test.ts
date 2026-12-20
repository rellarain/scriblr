import { describe, expect, it } from 'vitest'
import type { PlotNode } from '../../../../../api/types'
import { mayMoveTo, movePlot } from './plotMove'

const node = (id: string, kind: PlotNode['kind'], parentId: string | null, over: Partial<PlotNode> = {}) =>
  ({ id, kind, parentId, order: 0, title: id, body: '', customFieldDefs: [], customFieldValues: {}, keywords: [], placements: [], ...over } as unknown as PlotNode)
const plot = [
  node('main', 'category', null, { customFieldDefs: [{ id: 'beats', name: 'Beats' }] }), node('love', 'category', null, { order: 1 }), node('folk', 'category', null, { order: 2, element: 'character' }),
  node('sub', 'subcategory', 'main'), node('crew', 'cluster', 'sub'), node('heist', 'plotline', 'crew', { order: 1 }), node('fire', 'plotline', 'crew'),
  node('p1', 'plotpoint', 'heist', { fieldId: 'beats' }), node('p2', 'plotpoint', 'heist', { fieldId: 'beats' }),
  node('mara', 'plotline', 'folk', { characterId: 'c1' }), node('adm', 'category', null, { order: 3, element: 'style', locked: true, writerAdds: ['plotline'] }),
]
const byId = new Map(plot.map(n => [n.id, n]))
const may = (id: string, parent: string | null) => mayMoveTo(byId, byId.get(id), parent ? byId.get(parent)! : null)

describe('moving a node of the plot', () => {
  it('knows what goes under what', () => {
    expect([may('heist', 'love'), may('crew', 'love'), may('sub', 'love'), may('main', null)]).toEqual([true, true, true, true])
    expect([may('sub', 'crew'), may('heist', null), may('p1', 'love'), may('main', 'love')]).toEqual([false, false, false, false])
    expect(may('sub', 'sub')).toBe(false)
  })

  it('keeps a character in its element and the writer\u2019s plots out of the cast, and leaves the admin\u2019s alone', () => {
    expect([may('mara', 'main'), may('heist', 'folk'), may('adm', null)]).toEqual([false, false, false])
    expect([may('heist', 'adm'), may('crew', 'adm')]).toEqual([true, false])
  })

  it('puts a node before another', () => {
    const order = (nodes: PlotNode[]) => nodes.filter(n => n.parentId === 'crew').sort((a, b) => a.order - b.order).map(n => n.id)
    expect(order(plot)).toEqual(['fire', 'heist'])
    expect(order(movePlot(plot, 'heist', 'crew', 'fire'))).toEqual(['heist', 'fire'])
    expect(movePlot(plot, 'heist', 'crew', null)).toBe(plot)
    // Beside others shown A to Z, it goes where it was put among them as shown.
    expect(movePlot(plot, 'love', null, 'folk', ['adm', 'folk', 'love', 'main']).filter(n => n.kind === 'category').sort((x, y) => x.order - y.order).map(n => n.id)).toEqual(['adm', 'love', 'folk', 'main'])
  })

  it('keeps the plotpoints of a field it no longer sees, in one of its own with the same name', () => {
    const next = movePlot(plot, 'heist', 'love', null, [], () => 'mine')
    const heist = next.find(n => n.id === 'heist')!
    expect(heist.parentId).toBe('love')
    expect(heist.customFieldDefs).toEqual([{ id: 'mine', name: 'Beats' }])
    expect(next.filter(n => n.parentId === 'heist').map(n => n.fieldId)).toEqual(['mine', 'mine'])
    // Under the same category it still sees the field: nothing is made.
    expect(movePlot(plot, 'heist', 'main', null).find(n => n.id === 'heist')!.customFieldDefs).toEqual([])
  })
})
