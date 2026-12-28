import { describe, expect, it, vi } from 'vitest'
import type { PlotNode } from '../../../../../api/types'
import { plotNode } from '../../../../../test/workspaceBackend'
import { UNSORTED, addPoint, makeEntry, placeSpot, spotFor } from './addEntry'

// Where an entry made with no category chosen for it goes (the Writer as a desk, D6).

const PLOT: PlotNode[] = [
  plotNode('el-character', 'element', null, '', { element: 'character' }), plotNode('el-items', 'element', null, '', { element: 'items' }),
  plotNode('cast', 'category', null, 'Cast', { element: 'character' }), plotNode('guild', 'subcategory', 'cast', 'The guild'), plotNode('clerks', 'cluster', 'guild', 'Clerks'),
  plotNode('mara', 'plotline', 'clerks', 'Mara', { characterId: 'ch1' }), plotNode('towns', 'category', null, 'Townsfolk', { element: 'character', order: 1 }),
  plotNode('secrets', 'category', null, 'Secrets', { element: 'conflict' }), plotNode('lie', 'plotline', 'secrets', 'The lie'),
  plotNode('mine', 'category', null, 'My plots', { order: 2 }), plotNode('later', 'category', null, 'Later', { order: 3 }),
  plotNode('coast', 'place', null, 'The coast'), plotNode('brenford', 'place', 'coast', 'Brenford'),
]

describe('where a new entry goes', () => {
  it('goes into the group that is open, when that is of its element', () => {
    expect(spotFor(PLOT, 'character', 'towns')).toEqual({ parentId: 'towns', group: false })
    // (A plotline open: the group it is in.)
    expect(spotFor(PLOT, 'character', 'mara')).toEqual({ parentId: 'clerks', group: false })
    expect(spotFor(PLOT, 'plotline', 'lie')).toEqual({ parentId: 'secrets', group: false })
  })

  it('goes to its element\u2019s first open group when nothing of that element is open', () => {
    // Down the first category, its first subcategory and its first cluster.
    expect(spotFor(PLOT, 'character', null)).toEqual({ parentId: 'clerks', group: false })
    expect(spotFor(PLOT, 'character', 'secrets')).toEqual({ parentId: 'clerks', group: false })
    // A plain plotline is not filed among the characters: it goes to the first of the writer's own categories.
    expect(spotFor(PLOT, 'plotline', 'mara')).toEqual({ parentId: 'mine', group: false })
    expect(spotFor(PLOT, 'plotline', null)).toEqual({ parentId: 'mine', group: false })
  })

  it('says when there is no group for it yet', () => {
    expect(spotFor(PLOT, 'item', null)).toEqual({ parentId: null, group: true })
    expect(spotFor(PLOT.filter(n => n.id !== 'mine' && n.id !== 'later'), 'plotline', null)).toEqual({ parentId: null, group: true })
  })

  it('puts a place in the place that is open, or in the world; the first place of a project at the top of Setting (R0 FX3)', () => {
    expect(spotFor(PLOT, 'place', 'brenford')).toEqual({ parentId: 'brenford', group: false })
    // No place is open: inside the project's world, its first place at the top.
    expect(spotFor(PLOT, 'place', 'mara')).toEqual({ parentId: 'coast', group: false })
    expect(spotFor(PLOT, 'place', null)).toEqual({ parentId: 'coast', group: false })
    expect(spotFor(PLOT.filter(n => n.kind !== 'place'), 'place', 'mara')).toEqual({ parentId: null, group: false })
  })

  it('puts a place where what it is says: beside a place of its own size, inside the nearest larger one (R0 FX3)', () => {
    const world: PlotNode[] = [
      ...PLOT.filter(n => n.kind !== 'place'),
      plotNode('aster', 'place', null, 'Aster', { level: 'planetary' }), plotNode('vale', 'place', 'aster', 'Tarrow Vale', { level: 'regional' }),
      plotNode('bren', 'place', 'vale', 'Brenford', { level: 'local' }), plotNode('inn', 'place', 'bren', 'The Lantern Inn', { level: 'architectural' }),
      plotNode('moon', 'place', null, 'The moon', { level: 'planetary', order: 1 }),
    ]
    // With a town open: a building is inside it, a town beside it, a region beside its region, a world at the top.
    expect(placeSpot(world, 'bren', 'architectural')).toBe('bren')
    expect(placeSpot(world, 'bren', 'local')).toBe('vale')
    expect(placeSpot(world, 'bren', 'regional')).toBe('aster')
    expect(placeSpot(world, 'bren', 'planetary')).toBeNull()
    expect(placeSpot(world, 'bren', 'galactic')).toBeNull()
    // A plotpoint of a place is in that place.
    expect(placeSpot([...world, plotNode('pp', 'plotpoint', 'inn', 'The fire')], 'pp', 'interior')).toBe('inn')
    // Nothing of Setting open: from the world (the first place at the top) down.
    expect(placeSpot(world, 'mara', 'local')).toBe('aster')
    expect(placeSpot(world, null, 'planetary')).toBeNull()
    // No level said: the place that is open, or the world.
    expect(placeSpot(world, 'bren')).toBe('bren')
    expect(placeSpot(world, null)).toBe('aster')
    expect(placeSpot(PLOT.filter(n => n.kind !== 'place'), null, 'local')).toBeNull()
  })

  it('does not put an entry on a node of the admin\u2019s that takes none', () => {
    const locked = PLOT.map(n => (n.id === 'clerks' ? { ...n, locked: true } : n.id === 'guild' ? { ...n, locked: true, writerAdds: ['plotline' as const] } : n))
    expect(spotFor(locked, 'character', 'mara')).toEqual({ parentId: 'guild', group: false })
  })
})

function fake(nodes: PlotNode[] = PLOT) {
  let n = 0
  const made: Array<[string, ...unknown[]]> = []
  const id = (what: string, ...rest: unknown[]) => { made.push([what, ...rest]); n += 1; return `new-${n}` }
  const w = {
    plotNodes: nodes, plotNodeById: new Map(nodes.map(x => [x.id, x])),
    addPlace: vi.fn(async (parentId: string | null, title?: string) => id('place', parentId, title)),
    addCharacter: vi.fn(async (parentId: string, name?: string) => id('character', parentId, name)),
    addItem: vi.fn(async (parentId: string, name?: string) => id('item', parentId, name)),
    addPlotNode: vi.fn((parentId: string | null, kind: string, title?: string) => id(kind, parentId, title)),
    addElementCategory: vi.fn((element: string) => id('element-category', element)),
    updatePlotNodeField: vi.fn((nodeId: string, field: string, value: string) => { made.push(['rename', nodeId, field, value]) }),
    addPlotField: vi.fn((nodeId: string, name: string) => id('field', nodeId, name)),
    addPlotValue: vi.fn((nodeId: string, fieldId: string) => id('value', nodeId, fieldId)),
  }
  return { w, made }
}

describe('an entry made in one step', () => {
  it('is named as it is made, at its spot', async () => {
    const { w, made } = fake()
    expect(await makeEntry(w as never, 'character', '  Joss   Venn ', 'mara')).toBe('new-1')
    expect(await makeEntry(w as never, 'plotline', 'The second ledger')).toBe('new-2')
    expect(await makeEntry(w as never, 'place', 'The salt quay', 'brenford')).toBe('new-3')
    expect(made).toEqual([['character', 'clerks', 'Joss Venn'], ['plotline', 'mine', 'The second ledger'], ['place', 'brenford', 'The salt quay']])
    // A place made at a level goes where that level says; one put somewhere by the tree's own plus stays there.
    expect(await makeEntry(w as never, 'place', 'Saltmarsh', 'brenford', undefined, 'local')).toBe('new-4')
    expect(await makeEntry(w as never, 'place', 'The cellar', 'mara', 'brenford', 'interior')).toBe('new-5')
    expect(w.addPlace.mock.calls.slice(1)).toEqual([[null, 'Saltmarsh', 'local'], ['brenford', 'The cellar', 'interior']])
  })

  it('makes a category to hold it when its element has none', async () => {
    const { w, made } = fake()
    await makeEntry(w as never, 'item', 'The seal')
    expect(made).toEqual([['element-category', 'items'], ['rename', 'new-1', 'title', UNSORTED], ['item', 'new-1', 'The seal']])
    const none = fake(PLOT.filter(n => n.id !== 'mine' && n.id !== 'later'))
    await makeEntry(none.w as never, 'plotline', 'A feud')
    expect(none.made).toEqual([['category', null, UNSORTED], ['plotline', 'new-1', 'A feud']])
  })

  it('goes where it is told, when the tree\u2019s own plus says where', async () => {
    const { w, made } = fake()
    await makeEntry(w as never, 'character', 'Old Tam', 'mara', 'towns')
    expect(made).toEqual([['character', 'towns', 'Old Tam']])
  })

  it('adds a plotpoint to a plotline\u2019s first field of beats, making one when there is none', () => {
    const withField = PLOT.map(n => (n.id === 'lie' ? { ...n, customFieldDefs: [{ id: 'f1', name: 'Beats' }] } : n))
    const a = fake(withField)
    expect(addPoint(a.w as never, withField.find(n => n.id === 'lie')!, ' The ledger is found ')).toBe('new-1')
    expect(a.made).toEqual([['value', 'lie', 'f1'], ['rename', 'new-1', 'title', 'The ledger is found']])
    const b = fake()
    addPoint(b.w as never, PLOT.find(n => n.id === 'lie')!, 'It burns')
    expect(b.made).toEqual([['field', 'lie', 'Beats'], ['value', 'lie', 'new-1'], ['rename', 'new-2', 'title', 'It burns']])
  })
})
