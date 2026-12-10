import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import type { OutlineNode, PlotNode } from '../../../../api/types'
import { __resetSettingsForTests } from '../../../../settings/settingsStore'
import { outlineNode, plotNode } from '../plotTestWorkspace'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import { PlotlinesSection, inheritedPlotlines } from './PlotlinesSection'

// A book's or a chapter's Plotlines section (R4): chips, cards or the picker; a book's plotlines inherited by its chapters.

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests() })

const OUTLINE: OutlineNode[] = [
  outlineNode('b', 'book', null, { title: 'Frost', plotlineIds: ['wren'] }),
  outlineNode('a', 'arc', 'b', { title: 'Winter' }),
  outlineNode('c', 'chapter', 'a', { title: 'The orchard keeper', plotlineIds: ['lantern'] }),
]
const PLOT: PlotNode[] = [
  plotNode('cast', 'category', null, { title: 'Main cast', element: 'character', body: 'Who the story follows.' }),
  plotNode('wren', 'plotline', 'cast', { title: 'Wren Ashby', body: 'The keeper’s granddaughter.', keywords: ['orchard'] }),
  plotNode('hollis', 'plotline', 'cast', { title: 'Hollis Vane', order: 1 }),
  plotNode('things', 'category', null, { title: 'Things', element: 'items' }),
  plotNode('lantern', 'plotline', 'things', { title: 'The lantern', body: 'Turned down.' }),
]

function Section({ id }: { id: string }) {
  const [nodes, setNodes] = useState(OUTLINE)
  const children = new Map<string | null, PlotNode[]>()
  for (const n of PLOT) children.set(n.parentId, [...(children.get(n.parentId) ?? []), n])
  const w = makeWorkspace({
    outlineNodes: nodes, plotNodes: PLOT, plotNodeById: new Map(PLOT.map(n => [n.id, n])), plotChildrenByParentId: children, projectHue: 200,
    updateOutlineNode: (nodeId: string, patch: Partial<OutlineNode>) => setNodes(prev => prev.map(n => (n.id === nodeId ? { ...n, ...patch } : n))),
  })
  return <><PlotlinesSection w={w} node={nodes.find(n => n.id === id)!} /><output aria-label="own">{(nodes.find(n => n.id === id)!.plotlineIds ?? []).join(',')}</output></>
}

const mode = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

describe('the Plotlines section', () => {
  it('inherits a book\'s plotlines on its chapters (an arc in between takes none)', () => {
    expect([...inheritedPlotlines(OUTLINE, 'c').entries()]).toEqual([['wren', 'Frost']])
    expect([...inheritedPlotlines(OUTLINE, 'b').entries()]).toEqual([])
  })

  it('shows the chosen plotlines as read-only chips, the inherited ones ringed', () => {
    render(<Section id="c" />)
    const chips = within(screen.getByRole('list', { name: 'Plotlines of this chapter' })).getAllByRole('listitem')
    expect(chips.map(c => c.textContent)).toEqual(['Wren Ashby', 'The lantern'])
    expect(chips[0]).toHaveClass('wrPlChip--inherited')
    expect(chips[0]).toHaveAttribute('title', 'From Frost')
    expect(chips[1]).not.toHaveClass('wrPlChip--inherited')
  })

  it('nests them as cards under their element and category, and hides the descriptions and the keywords from its buttons', () => {
    render(<Section id="c" />)
    mode('Cards')
    expect(screen.getByText('Character')).toBeInTheDocument()
    expect(screen.getByText('Main cast', { selector: '.wrPlCardTitle' })).toBeInTheDocument()
    expect(screen.getByText('The keeper’s granddaughter.')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Keywords of Wren Ashby' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Descriptions' }))
    expect(screen.queryByText('The keeper’s granddaughter.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Keywords' }))
    expect(screen.queryByRole('list', { name: 'Keywords of Wren Ashby' })).toBeNull()
  })

  it('chooses plotlines in the plot tree, the book\'s ticked and fixed on its chapter', () => {
    render(<Section id="c" />)
    mode('Choose plotlines')
    fireEvent.click(screen.getByRole('button', { name: /Character/ }))
    fireEvent.click(screen.getByRole('button', { name: /Main cast/ }))
    const wren = screen.getByRole('checkbox', { name: 'Wren Ashby matters here' })
    expect(wren).toBeChecked()
    expect(wren).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hollis Vane matters here' }))
    expect(screen.getByLabelText('own')).toHaveTextContent('lantern,hollis')
  })

  it('keeps the mode chosen', () => {
    const first = render(<Section id="b" />)
    mode('Cards')
    first.unmount()
    render(<Section id="b" />)
    expect(screen.getByRole('button', { name: 'Cards' })).toHaveAttribute('aria-pressed', 'true')
  })
})
