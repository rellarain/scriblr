import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PlotNode } from '../../../api/types'
import PlotView from './PlotView'
import { plotNode, startingPlot, useFakeWorkspace } from './plotTestWorkspace'

// The character's own tiles are the Characters console, which has its own tests: here it is stood in for, saying which character it shows.
vi.mock('./characters/CharactersConsole', () => ({
  default: ({ characterId }: { characterId?: string }) => <div>the tiles of {characterId}</div>,
}))
vi.mock('./items/ItemsConsole', () => ({
  default: ({ itemId }: { itemId?: string }) => <div>the item tiles of {itemId}</div>,
}))
vi.mock('./maps/MapsConsole', () => ({
  default: ({ mapId }: { mapId?: string }) => <div>the map of {mapId}</div>,
}))

function Editor({ start, focused }: { start: PlotNode[]; focused: string }) {
  const { w } = useFakeWorkspace(start, focused)
  return <PlotView w={{ ...w, activeProjectId: 'p1' }} />
}

const tile = (name: string) => within(screen.getByRole('region', { name }))
const cast = (): PlotNode[] => [
  ...startingPlot(),
  plotNode('home', 'category', null, { title: 'Characters', element: 'character', locked: true, writerAdds: ['cluster', 'plotline'] }),
  plotNode('wren', 'plotline', 'home', { title: 'Wren Ashby', characterId: 'chr-wren' }),
]

describe('characters as plotlines of Character (SL5a)', () => {
  it('lists the characters under a category of Character, with + Character to make one', async () => {
    render(<Editor start={cast()} focused="home" />)
    const editor = tile('Editor')
    expect(editor.getByText('Characters', { selector: '.wrLabel' })).toBeInTheDocument()
    fireEvent.click(editor.getByRole('button', { name: /Character$/ }))
    await waitFor(() => expect(tile('Editor').getByText(/^the tiles of chr-/)).toBeInTheDocument())
    expect(tile('Plot tree').getByRole('button', { name: 'New character' })).toBeInTheDocument()
  })

  it("opens a character's plotline on its own tiles, with its beats a click away, and names it from the character", () => {
    render(<Editor start={cast()} focused="wren" />)
    const editor = tile('Editor')
    expect(editor.getByText('the tiles of chr-wren')).toBeInTheDocument()
    const choice = editor.getByRole('group', { name: 'What to show of Wren Ashby' })
    expect(within(choice).getByRole('button', { name: 'Character' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(choice).getByRole('button', { name: 'Beats' }))
    expect(editor.getByRole('heading', { name: 'Wren Ashby' })).toBeInTheDocument() // not a field: the name is the character's
    expect(editor.queryByPlaceholderText('Plotline title')).toBeNull()
    expect(editor.getByText('character', { selector: '.wrKindBadge' })).toBeInTheDocument()
    expect(editor.queryByText('the tiles of chr-wren')).toBeNull()
  })

  it('keeps a plain plotline as it was', () => {
    render(<Editor start={cast()} focused="line" />)
    expect(tile('Editor').getByPlaceholderText('Plotline title')).toHaveValue('Meet cute')
    expect(tile('Editor').queryByRole('group', { name: /What to show of/ })).toBeNull()
  })
})

describe('items as plotlines of Items (SL5b)', () => {
  const things = (): PlotNode[] => [
    ...startingPlot(),
    plotNode('shelf', 'category', null, { title: 'Items', element: 'items', locked: true, writerAdds: ['cluster', 'plotline'] }),
    plotNode('ledger', 'plotline', 'shelf', { title: 'The orchard ledger', itemId: 'itm-ledger' }),
  ]

  it('makes an item with + Item, and opens an item on its own tiles with its beats beside', async () => {
    render(<Editor start={things()} focused="shelf" />)
    expect(tile('Editor').getByText('Items', { selector: '.wrLabel' })).toBeInTheDocument()
    fireEvent.click(tile('Editor').getByRole('button', { name: /Item$/ }))
    await waitFor(() => expect(tile('Editor').getByText(/^the item tiles of itm-/)).toBeInTheDocument())
    expect(tile('Plot tree').getByRole('button', { name: 'New item' })).toBeInTheDocument()
  })

  it('names the item from its own tiles and deletes the item with it', () => {
    render(<Editor start={things()} focused="ledger" />)
    const choice = tile('Editor').getByRole('group', { name: 'What to show of The orchard ledger' })
    expect(within(choice).getByRole('button', { name: 'Item' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(choice).getByRole('button', { name: 'Beats' }))
    expect(tile('Editor').getByRole('heading', { name: 'The orchard ledger' })).toBeInTheDocument()
    expect(tile('Editor').getByText('item', { selector: '.wrKindBadge' })).toBeInTheDocument()
  })
})

describe('places as plotlines of Setting (SL5c)', () => {
  const places = (): PlotNode[] => [
    ...startingPlot(),
    plotNode('geo', 'category', null, { title: 'Places', element: 'setting', locked: true, writerAdds: ['cluster', 'plotline'] }),
    plotNode('orchard', 'plotline', 'geo', { title: 'The Glass Orchard', mapId: 'map-orchard' }),
  ]

  it('makes a place with + Place, and opens a place on its map with its beats beside', async () => {
    render(<Editor start={places()} focused="geo" />)
    expect(tile('Editor').getByText('Places', { selector: '.wrLabel' })).toBeInTheDocument()
    fireEvent.click(tile('Editor').getByRole('button', { name: /Place$/ }))
    await waitFor(() => expect(tile('Editor').getByText(/^the map of map-/)).toBeInTheDocument())
    expect(tile('Plot tree').getByRole('button', { name: 'New place' })).toBeInTheDocument()
  })

  it('shows a place as a place, named on its map', () => {
    render(<Editor start={places()} focused="orchard" />)
    const choice = tile('Editor').getByRole('group', { name: 'What to show of The Glass Orchard' })
    expect(within(choice).getByRole('button', { name: 'Map' })).toHaveAttribute('aria-pressed', 'true')
    expect(tile('Editor').getByText('the map of map-orchard')).toBeInTheDocument()
    fireEvent.click(within(choice).getByRole('button', { name: 'Beats' }))
    expect(tile('Editor').getByText('place', { selector: '.wrKindBadge' })).toBeInTheDocument()
  })
})

