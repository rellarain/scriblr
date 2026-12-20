import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetSettingsForTests } from '../../../settings/settingsStore'
import { outlineNode, placing, plotNode, projectIndex, standInBackend } from '../../../test/workspaceBackend'
import { useWriterWorkspace } from './useWriterWorkspace'

vi.mock('../../../features', () => ({ V2_FEATURES: false, BOOKCASE: true }))

// The workspace in the Writer as a bookcase: what is assigned where, and how plotpoints and plotlines follow the outline and the plot as they change.

const OUTLINE = [
  { ...outlineNode('b1', 'book', null, 'Book'), plotlineIds: ['line'] },
  outlineNode('c1', 'chapter', 'b1', 'Chapter'),
  outlineNode('c2', 'chapter', 'b1', 'Another', 1),
  outlineNode('a1', 'act', 'c2', 'Act'),
]
const PLOT = [
  plotNode('cat', 'category', null, 'Category'),
  plotNode('cat2', 'category', null, 'Second', { order: 1 }),
  plotNode('line', 'plotline', 'cat', 'Plotline', { customFieldDefs: [{ id: 'f1', name: 'Beats' }] }),
  plotNode('line2', 'plotline', 'cat', 'Another', { order: 1, customFieldDefs: [{ id: 'f2', name: 'Beats' }] }),
  plotNode('p1', 'plotpoint', 'line', 'A beat', { fieldId: 'f1' }),
  plotNode('p2', 'plotpoint', 'line2', 'Another beat', { fieldId: 'f2', placements: [placing('a1', 'back')] }),
]

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests() })

async function opened() {
  const backend = standInBackend({ p1: { index: projectIndex('p1', 'First'), outline: OUTLINE, plot: PLOT } })
  const hook = renderHook(() => useWriterWorkspace())
  await waitFor(() => expect(hook.result.current.projects).toHaveLength(1))
  await act(async () => { await hook.result.current.openProject('p1') })
  await waitFor(() => expect(hook.result.current.plotStatus).toBe('idle'))
  const point = (id: string) => hook.result.current.plotNodes.find(n => n.id === id)!
  const where = (id: string) => (point(id).placements ?? []).map(p => [p.targetId, p.awareness ?? null])
  const lines = (id: string) => hook.result.current.outlineNodes.find(n => n.id === id)!.plotlineIds
  return { ...hook, backend, point, where, lines }
}

describe('assigning', () => {
  it('puts a plotpoint on a chapter or its lowest level, with its plotline, and takes it away', async () => {
    const { result, where, lines } = await opened()
    act(() => { result.current.assignPlot('p1', 'c1') })
    // (Its plotline reaches the chapter from the book already. On a chapter it has no eye.)
    expect(where('p1')).toEqual([['c1', null]])
    expect(lines('c1')).toEqual([])
    act(() => { result.current.assignPlot('p2', 'c1') })
    expect(lines('c1')).toEqual(['line2'])
    act(() => { result.current.assignPlot('p1', 'a1') })
    expect(where('p1')).toEqual([['c1', null], ['a1', 'front']])
    act(() => { result.current.assignPlot('p1', 'b1') })
    expect(where('p1')).toHaveLength(2)
    act(() => { result.current.unassignPlot('p1', 'c1') })
    expect(where('p1')).toEqual([['a1', 'front']])
  })

  it('puts a plotline on a book, an arc or a chapter, and takes it away', async () => {
    const { result, lines } = await opened()
    act(() => { result.current.assignPlot('line2', 'b1') })
    act(() => { result.current.assignPlot('line2', 'a1') })
    expect(lines('b1')).toEqual(['line', 'line2'])
    expect(lines('a1')).toEqual([])
    act(() => { result.current.unassignPlot('line2', 'b1') })
    expect(lines('b1')).toEqual(['line'])
  })
})

describe('following the outline', () => {
  it('moves plotpoints down to a new level, and up to the chapter when it goes', async () => {
    const { result, where } = await opened()
    act(() => { result.current.assignPlot('p1', 'c1') })
    let act1 = ''
    act(() => { act1 = result.current.addOutlineNode('c1', 'act') })
    expect(where('p1')).toEqual([[act1, 'front']])
    act(() => { result.current.deleteOutlineNode(act1) })
    expect(where('p1')).toEqual([['c1', null]])
    act(() => { result.current.deleteOutlineNode('c2') })
    expect(where('p2')).toEqual([])
  })
})

describe('the plot tree', () => {
  it('moves a node, and leaves nothing of a deleted plotline in the outline', async () => {
    const { result, point, lines } = await opened()
    act(() => { result.current.movePlotNode('line2', 'cat2', null) })
    expect(point('line2').parentId).toBe('cat2')
    act(() => { result.current.removePlotValue('p1') })
    act(() => { result.current.deletePlotNode('line') })
    expect(lines('b1')).toEqual([])
  })
})
