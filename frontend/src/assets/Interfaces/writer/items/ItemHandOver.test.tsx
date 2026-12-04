import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { CharacterDoc, ItemDoc, ItemHolding, MapPlace, OutlineNode } from '../../../../api/types'
import { newCharacter } from '../../../../designSystem/mockCharacters'
import { newItem } from '../../../../designSystem/mockItems'
import { itemsBackend } from '../../../../test/itemsBackend'
import { CardHandOver } from './ItemHandOver'
import { Inventory } from './Inventory'
import { SceneItems } from './SceneItems'
import ItemsConsole from './ItemsConsole'
import { changeItem } from './itemWrites'

// Hand-overs as one action (a character's inventory, the Draft's item card) and quick add (an inventory, a scene), and the Items console taking what they save.

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, order: number, title: string, location = ''): OutlineNode => ({ id, kind, parentId, order, title, location } as OutlineNode)
const outline = [node('b1', 'book', null, 0, 'Book'), node('c1', 'chapter', 'b1', 0, 'The Ferry'), node('s1', 'scene', 'c1', 0, 'The quay', 'map_a/vault'), node('s2', 'scene', 'c1', 1, 'The landing')]
const scenes = outline.filter(n => n.kind === 'scene')
const ada = (): CharacterDoc => ({ ...newCharacter('chr_a', { name: 'Ada' }, 0), appearances: ['s1', 's2'] })
const bram = (): CharacterDoc => ({ ...newCharacter('chr_b', { name: 'Bram' }, 1), appearances: ['s2'] })
const VAULT: MapPlace = { key: 'map_a/vault', mapId: 'map_a', placeId: 'vault', name: 'The vault', path: 'World > The vault', kind: 'area', mapTitle: 'World', mapIds: [] }
const h = (id: string, holders: string[], at: string, amount: number | null = null): ItemHolding => ({ id, holders, at, note: '', amount })
const item = (id: string, name: string, order: number, holdings: ItemHolding[], counted = false): ItemDoc => ({ ...newItem(id, { name }, order), holdings, counted })
const library = () => [
  item('itm_bag', 'Satchel', 0, [h('h1', ['char:chr_a'], '')]),
  item('itm_letter', 'Letter', 1, [h('h1', ['item:itm_bag'], '')]),
  item('itm_coins', 'Coins', 2, [h('h1', ['char:chr_a'], '', 30)], true),
  item('itm_lamp', 'Storm lantern', 3, [h('h1', ['place:map_a/vault'], '')]),
]
function backend() {
  return itemsBackend(library(), path => (path.endsWith('/characters/all') ? [ada(), bram()] : path.endsWith('/maps/places/all') ? [VAULT] : []))
}
const holdings = (b: ReturnType<typeof backend>, id: string) => b.items.get(id)!.holdings.map(x => [x.holders, x.at, x.amount])

describe('a character\'s inventory', () => {
  it('starts at the last scene they are in and gives an item to someone there, as one action that can be undone', async () => {
    const b = backend()
    const user = userEvent.setup()
    render(<Inventory projectId="p1" characterId="chr_a" outline={outline} />)
    const inv = await screen.findByRole('region', { name: 'Inventory' })
    await waitFor(() => expect(within(inv).getByRole('combobox', { name: 'Inventory at' })).toHaveValue('s2'))
    await user.click(await within(inv).findByRole('button', { name: 'Give Satchel' }))
    const form = within(inv).getByRole('group', { name: 'Give Satchel' })
    await user.click(within(form).getByRole('button', { name: 'Bram' }))
    expect(form).toHaveTextContent('From Book > The Ferry > The landing: Bram.')
    await user.click(within(form).getByRole('button', { name: 'Give' }))
    await waitFor(() => expect(holdings(b, 'itm_bag')).toEqual([[['char:chr_a'], '', null], [['char:chr_b'], 's2', null]]))
    expect(within(inv).getByRole('status')).toHaveTextContent('Gave Satchel to Bram, from The landing.')
    await user.click(within(inv).getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(holdings(b, 'itm_bag')).toEqual([[['char:chr_a'], '', null]]))
  })

  it('splits a counted item, takes out what is inside, loses and drops at the scene\'s place', async () => {
    const b = backend()
    const user = userEvent.setup()
    render(<Inventory projectId="p1" characterId="chr_a" outline={outline} />)
    const inv = await screen.findByRole('region', { name: 'Inventory' })
    await user.click(await within(inv).findByRole('button', { name: 'Give Coins' }))
    const form = within(inv).getByRole('group', { name: 'Give Coins' })
    await user.click(within(form).getByRole('button', { name: 'Bram' }))
    const many = within(form).getByRole('spinbutton', { name: 'How many' })
    await user.clear(many)
    await user.type(many, '12')
    expect(form).toHaveTextContent('Ada 18 · Bram 12')
    await user.click(within(form).getByRole('button', { name: 'Give' }))
    await waitFor(() => expect(holdings(b, 'itm_coins')).toEqual([[['char:chr_a'], '', 30], [['char:chr_a'], 's2', 18], [['char:chr_b'], 's2', 12]]))

    await user.click(within(inv).getByRole('button', { name: 'Take Letter out of Satchel' }))
    await waitFor(() => expect(holdings(b, 'itm_letter').at(-1)).toEqual([['char:chr_a'], 's2', null]))
    await user.click(within(inv).getByRole('button', { name: 'Lose Satchel' }))
    await waitFor(() => expect(holdings(b, 'itm_bag').at(-1)).toEqual([[], 's2', null]))
    // The landing takes the vault from the quay.
    await user.click(await within(inv).findByRole('button', { name: 'Drop Letter here' }, { timeout: 4000 }))
    await waitFor(() => expect(holdings(b, 'itm_letter').at(-1)).toEqual([['place:map_a/vault'], 's2', null]))
  })

  it('takes an item from the library, or makes a new one, by typing its name', async () => {
    const b = backend()
    const user = userEvent.setup()
    render(<Inventory projectId="p1" characterId="chr_b" outline={outline} />)
    const inv = await screen.findByRole('region', { name: 'Inventory' })
    await waitFor(() => expect(within(inv).getByRole('combobox', { name: 'Inventory at' })).toHaveValue('s2'))
    const field = within(inv).getByRole('textbox', { name: "Add an item to Bram's inventory" })
    await user.type(field, 'lant')
    await user.click(within(inv).getByRole('button', { name: /Take Storm lantern here/ }))
    await waitFor(() => expect(holdings(b, 'itm_lamp').at(-1)).toEqual([['char:chr_b'], 's2', null]))
    await user.type(field, 'Brass key{Enter}')
    await waitFor(() => expect([...b.items.values()].find(i => i.name === 'Brass key')?.holdings).toEqual([h('h1', ['char:chr_b'], 's2')]))
    expect(within(inv).getByRole('status')).toHaveTextContent('Made Brass key, with Bram from The landing.')
  })

  it('waits for a point before anything is handed over', async () => {
    backend()
    const user = userEvent.setup()
    render(<Inventory projectId="p1" characterId="chr_a" outline={outline} />)
    const inv = await screen.findByRole('region', { name: 'Inventory' })
    await user.selectOptions(await within(inv).findByRole('combobox', { name: 'Inventory at' }), '')
    expect(within(inv).queryByRole('button', { name: 'Give Satchel' })).not.toBeInTheDocument()
    expect(within(inv).getByText(/Choose a chapter or scene/)).toBeInTheDocument()
  })
})

describe('quick add in a scene', () => {
  it('leaves a new item at the scene\'s place', async () => {
    const b = backend()
    const user = userEvent.setup()
    render(<SceneItems projectId="p1" outline={outline} scene={scenes[0]} scenes={scenes} />)
    const group = await screen.findByRole('group', { name: 'Items in this scene' })
    await user.type(within(group).getByRole('textbox', { name: 'Add an item here' }), 'Rope{Enter}')
    await waitFor(() => expect([...b.items.values()].find(i => i.name === 'Rope')?.holdings).toEqual([h('h1', ['place:map_a/vault'], 's1')]))
  })
})

describe('the Draft\'s item card', () => {
  it('hands the item over from the moment\'s scene', async () => {
    const b = backend()
    const user = userEvent.setup()
    render(<CardHandOver projectId="p1" outline={outline} itemId="itm_bag" at="s2" />)
    await user.click(await screen.findByRole('button', { name: /Hand over/ }))
    const form = screen.getByRole('group', { name: 'Give Satchel' })
    await user.click(within(form).getByRole('button', { name: 'Bram' }))
    await user.click(within(form).getByRole('button', { name: 'Give' }))
    await waitFor(() => expect(holdings(b, 'itm_bag').at(-1)).toEqual([['char:chr_b'], 's2', null]))
    expect(screen.getByRole('status')).toHaveTextContent('Gave Satchel to Bram')
  })
})

describe('the Items console', () => {
  it('shows a change saved elsewhere on the item it has open', async () => {
    backend()
    render(<ItemsConsole projectId="p1" outline={outline} />)
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Name of the item' })).toHaveValue('Satchel'))
    await act(async () => { await changeItem('p1', 'itm_bag', d => ({ ...d, description: 'Mended at the quay.' })) })
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue('Mended at the quay.'))
  })
})
