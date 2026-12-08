import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { OutlineNode, PlotNode } from '../../../../api/types'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import { mockFetch } from '../../../../test/mockFetch'
import StructureTile, { inheritedPlotlines, structureRows } from './StructureTile'

// The colour slider and the templates have their own tests.
vi.mock('../HueSlider', () => ({ default: ({ label }: { label: string }) => <div>{label}</div> }))
vi.mock('../outline/OutlineTemplates', () => ({ FromTemplate: () => <span>from a template</span>, SaveTemplate: () => <div>save template</div> }))

const o = (id: string, kind: OutlineNode['kind'], parentId: string | null, order = 0, over: Partial<OutlineNode> = {}): OutlineNode =>
  ({ id, kind, parentId, order, title: id, synopsis: '', draftRef: null, flag: null, color: null, chapterCountTarget: null, plotlineIds: [], wordCountGoal: null, ...over } as OutlineNode)
const p = (id: string, kind: PlotNode['kind'], parentId: string | null, over: Partial<PlotNode> = {}): PlotNode =>
  ({ id, kind, parentId, order: 0, title: id, body: '', sourceFieldId: null, customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null, ...over } as PlotNode)

const outline = [
  o('cycle', 'series', null, 0, { title: 'Orchard Cycle' }),
  o('frost', 'book', 'cycle', 0, { title: 'Frost', plotlineIds: ['wren'] }),
  o('arc1', 'arc', 'frost', 0, { title: 'The first frost' }),
  o('c1', 'chapter', 'arc1', 0, { title: 'The orchard keeper' }), o('c2', 'chapter', 'arc1', 1, { title: '' }),
  o('arc2', 'arc', 'frost', 1, { title: 'The burning' }),
  o('thaw', 'book', 'cycle', 1, { title: 'Thaw' }),
]
const plot = [
  p('cast', 'category', null, { element: 'character', title: 'Cast' }), p('wren', 'plotline', 'cast', { title: 'Wren Ashby' }), p('hollis', 'plotline', 'cast', { title: 'Hollis Vane' }),
  p('conf', 'category', null, { element: 'conflict', title: 'Tension' }), p('frostq', 'plotline', 'conf', { title: 'Who poisoned the frost?' }),
]

describe('the Outline console\'s Structure (SL6)', () => {
  it('lists series, books, arcs and chapters in order, chapters numbered across their book', () => {
    expect(structureRows(outline).map(r => [r.label, r.depth])).toEqual([
      ['Orchard Cycle', 0], ['Frost', 1], ['The first frost', 2], ['1  The orchard keeper', 3], ['2  Chapter 2', 3], ['The burning', 2], ['Thaw', 1],
    ])
  })

  it('keeps a plotline ticked above all the way down', () => {
    const from = inheritedPlotlines(outline, 'c1', n => n.title)
    expect([...from.entries()]).toEqual([['wren', 'Frost']])
  })

  it('edits the chosen node: its title, description, place among its siblings and the plotlines here', () => {
    mockFetch()
    const updateOutlineNode = vi.fn(), moveOutlineNodeInto = vi.fn()
    const w = makeWorkspace({ activeProjectId: 'p1', outlineNodes: outline, plotNodes: plot, plotNodeById: new Map(plot.map(n => [n.id, n])), updateOutlineNode, moveOutlineNodeInto, hueSliderOf: () => ({ hue: 200, centre: null, range: 360, onChange: vi.fn() }) })
    render(<StructureTile w={w} />)
    fireEvent.click(within(screen.getByRole('tree', { name: 'Structure' })).getByRole('treeitem', { name: /The first frost/ }))
    expect(screen.getByRole('textbox', { name: 'Arc title' })).toHaveValue('The first frost')
    expect(screen.getByText('1 of 2 in Frost')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Move down' }))
    expect(moveOutlineNodeInto).toHaveBeenCalledWith('arc1', 'frost', null)
    expect(screen.getByRole('button', { name: 'Move up' })).toBeDisabled()
    const here = screen.getByRole('region', { name: 'Plotlines here' })
    const wren = within(here).getByRole('checkbox', { name: /Wren Ashby/ })
    expect(wren).toBeChecked()
    expect(wren).toBeDisabled() // ticked on Frost
    expect(within(here).getByText('from Frost')).toBeInTheDocument()
    fireEvent.click(within(here).getByRole('checkbox', { name: /Who poisoned the frost/ }))
    expect(updateOutlineNode).toHaveBeenCalledWith('arc1', { plotlineIds: ['frostq'] })
    expect(within(here).getByRole('group', { name: 'Conflict' })).toBeInTheDocument()
  })
})
