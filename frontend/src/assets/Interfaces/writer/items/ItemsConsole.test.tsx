import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { CharacterDoc, ItemDoc, OutlineNode } from '../../../../api/types'
import { newCharacter } from '../../../../designSystem/mockCharacters'
import { newItem } from '../../../../designSystem/mockItems'
import { itemsBackend } from '../../../../test/itemsBackend'
import { starterLibrary } from '../characters/creator/starterSet'
import ItemsConsole from './ItemsConsole'

const ada = (): CharacterDoc => newCharacter('chr_a', { name: 'Ada' }, 0)
const bram = (): CharacterDoc => newCharacter('chr_b', { name: 'Bram' }, 1)
const sword = (): ItemDoc => ({ ...newItem('itm_s', { name: 'Sunblade', kind: 'weapon' }, 0), description: 'Warm to the touch.', holdings: [{ id: 'h1', holders: ['char:chr_a'], at: '', note: 'Hers from the start', amount: null }] })
const letter = (): ItemDoc => newItem('itm_l', { name: 'Letter', kind: 'document' }, 1)
const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, order: number, title: string): OutlineNode => ({ id, kind, parentId, order, title } as OutlineNode)
const outline = [node('b1', 'book', null, 0, 'Book'), node('c1', 'chapter', 'b1', 0, 'One'), node('c2', 'chapter', 'b1', 1, 'Two')]

// The items API is the pretend one; the cast and the links the console reads beside it are answered by path.
function open(items: ItemDoc[] = [sword(), letter()]) {
  const backend = itemsBackend(items, path => (path.endsWith('/characters/all') ? [ada(), bram()] : []))
  render(<ItemsConsole projectId="p1" outline={outline} />)
  return { backend, user: userEvent.setup() }
}
type Backend = ReturnType<typeof itemsBackend>
const save = () => screen.getByRole('button', { name: 'Save' })
const puts = (b: Backend) => b.fetch.mock.calls.filter(c => (c[1] as RequestInit | undefined)?.method === 'PUT')
const lastPut = (b: Backend) => JSON.parse((puts(b).at(-1)![1] as RequestInit).body as string) as ItemDoc
const status = () => within(screen.getByRole('region', { name: 'Who has it' })).getByRole('status')

describe('the Items console', () => {
  it('lists the library with who has each item, and opens the first', async () => {
    open()
    const list = within(await screen.findByRole('navigation', { name: 'Items' }))
    await waitFor(() => expect(list.getAllByRole('button', { name: /^Open / }).map(b => b.textContent)).toEqual(['SunbladeWeaponAda', 'LetterDocument']))
    expect(await screen.findByRole('textbox', { name: 'Name of the item' })).toHaveValue('Sunblade')
    expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue('Warm to the touch.')
  })

  it('says so when the library is empty and makes an item with the plus', async () => {
    const { backend, user } = open([])
    expect(await screen.findByText(/Make an item to start/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'New item' }))
    expect(await screen.findByRole('textbox', { name: 'Name of the item' })).toHaveValue('Unnamed item')
    expect(backend.of('POST')).toHaveLength(1)
  })

  it('keeps an edit waiting until Save, then saves the item whole', async () => {
    const { backend, user } = open()
    const kind = await screen.findByRole('combobox', { name: 'Kind of item' })
    expect(save()).toBeDisabled()
    await user.selectOptions(kind, 'jewel')
    expect(puts(backend)).toHaveLength(0)
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).kind).toBe('jewel')
  })

  it('offers the admin\'s kinds, and keeps a kind the list has dropped', async () => {
    open([{ ...sword(), kind: 'relic' }])
    const kind = await screen.findByRole('combobox', { name: 'Kind of item' })
    expect(within(kind).getAllByRole('option').map(o => o.textContent)).toEqual(['Weapon', 'Tool', 'Clothing', 'Jewel', 'Document', 'Vehicle', 'Treasure', 'Other', 'Relic (no longer in the list)'])
    expect(kind).toHaveValue('relic')
  })

  it('shows who has the item and lets a holding be added, given to characters together, and taken away', async () => {
    const { backend, user } = open()
    await waitFor(() => expect(status()).toHaveTextContent('At the end of the story: Ada.'))
    await user.click(screen.getByRole('button', { name: 'Add a holding' }))
    // The new holding starts at the point after the last one, with nobody known.
    expect(screen.getByRole('combobox', { name: 'From when in holding h2' })).toHaveValue('c1')
    expect(screen.getByRole('combobox', { name: 'Who has it in holding h2' })).toHaveValue('nobody')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Who has it in holding h2' }), 'chars')
    expect(status()).toHaveTextContent('At the end of the story: Ada.')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Add a character to holding h2' }), 'char:chr_b')
    expect(status()).toHaveTextContent('At the end of the story: Ada and Bram.')
    await user.click(screen.getByRole('button', { name: 'Take Ada off holding h2' }))
    expect(status()).toHaveTextContent('At the end of the story: Bram.')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).holdings.map(h => [h.holders, h.at])).toEqual([[['char:chr_a'], ''], [['char:chr_b'], 'c1']])
    await user.click(screen.getByRole('button', { name: 'Remove holding h2' }))
    expect(status()).toHaveTextContent('At the end of the story: Ada.')
  })

  it('puts an item inside another, so it goes wherever that goes', async () => {
    const satchel = { ...newItem('itm_bag', { name: 'Satchel', kind: 'clothing' }, 2), holdings: [{ id: 'h1', holders: ['char:chr_a'], at: '', note: '', amount: null }] }
    const { backend, user } = open([letter(), satchel])
    await user.click(await screen.findByRole('button', { name: 'Add a holding' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Who has it in holding h1' }), 'item')
    expect(screen.getByRole('combobox', { name: 'Item it is inside in holding h1' })).toHaveValue('item:itm_bag')
    expect(status()).toHaveTextContent('At the end of the story: Inside Satchel (Ada).')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).holdings[0].holders).toEqual(['item:itm_bag'])
  })

  it('counts a counted item in each holding and shares it out', async () => {
    const { backend, user } = open([{ ...newItem('itm_c', { name: 'Coins', kind: 'treasure' }, 0), holdings: [{ id: 'h1', holders: ['char:chr_a'], at: '', note: '', amount: null }] }])
    expect(screen.queryByRole('spinbutton', { name: 'How many in holding h1' })).not.toBeInTheDocument()
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Is it counted' }), 'yes')
    const many = screen.getByRole('spinbutton', { name: 'How many in holding h1' })
    expect(many).toHaveValue(1)
    await user.clear(many)
    await user.type(many, '30')
    await user.click(screen.getByRole('button', { name: 'Add a holding' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Who has it in holding h2' }), 'chars')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Add a character to holding h2' }), 'char:chr_b')
    await user.click(screen.getByRole('button', { name: 'Take Ada off holding h2' }))
    const second = screen.getByRole('spinbutton', { name: 'How many in holding h2' })
    await user.clear(second)
    await user.type(second, '12')
    expect(status()).toHaveTextContent('At the end of the story: Ada 30 · Bram 12.')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend)).toMatchObject({ counted: true })
    expect(lastPut(backend).holdings.map(h => [h.holders, h.amount])).toEqual([[['char:chr_a'], 30], [['char:chr_b'], 12]])
  })

  it('keeps states over the story', async () => {
    const { backend, user } = open()
    await user.click(await screen.findByRole('button', { name: 'Add a state' }))
    await user.type(screen.getByRole('textbox', { name: 'How it is in state s1' }), 'Broken.')
    expect(within(screen.getByRole('region', { name: 'States over the story' })).getByText('At the end of the story: Broken.')).toBeInTheDocument()
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).states).toEqual([{ id: 's1', at: '', text: 'Broken.', color: '', picture: '' }])
  })

  it("gives an item a picture from tiles (its kind's first) and a colour from the picture's own, and a state its own picture; the library draws it", async () => {
    const backend = itemsBackend([sword(), letter()], path => (path.endsWith('/characters/all') ? [ada(), bram()] : path.endsWith('/character-library') ? starterLibrary() : []))
    render(<ItemsConsole projectId="p1" outline={outline} />)
    const user = userEvent.setup()
    const tiles = within(await screen.findByRole('group', { name: 'Picture' }))
    await waitFor(() => expect(tiles.getByRole('button', { name: 'Sword' })).toHaveAttribute('aria-pressed', 'false'))
    expect(tiles.getByRole('button', { name: 'No picture' })).toHaveAttribute('aria-pressed', 'true')
    expect(tiles.queryByRole('button', { name: 'Letter' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Every picture' }))
    expect(tiles.getByRole('button', { name: 'Letter' })).toBeInTheDocument()
    await user.click(tiles.getByRole('button', { name: 'Sword' }))
    expect(tiles.getByRole('button', { name: 'Sword' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Colour #a8a8b0' }))
    await user.click(screen.getByRole('button', { name: 'Add a state' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Picture of state s1' }), 'item.brokencutlass')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend)).toMatchObject({ picture: 'item.sword', color: '#a8a8b0' })
    expect(lastPut(backend).states[0]).toMatchObject({ picture: 'item.brokencutlass' })
    // The library draws each item's picture as it is at the end of the story (the broken one now), the bag for one with none.
    const list = within(screen.getByRole('navigation', { name: 'Items' }))
    expect(list.getByRole('button', { name: 'Open Sunblade' }).querySelectorAll('svg path').length).toBeGreaterThan(3)
  })

  it('ties an item to an accessory or a garment it is worn as, or to none', async () => {
    const backend = itemsBackend([sword(), letter()], path => (path.endsWith('/characters/all') ? [ada(), bram()] : path.endsWith('/character-library') ? starterLibrary() : []))
    render(<ItemsConsole projectId="p1" outline={outline} />)
    const user = userEvent.setup()
    const worn = await screen.findByRole('combobox', { name: 'Worn as' })
    expect(worn).toHaveValue('')
    await waitFor(() => expect(within(worn).getByRole('option', { name: 'Shoulder bag' })).toBeInTheDocument())
    expect(within(worn).getAllByRole('group').map(g => g.getAttribute('label'))).toEqual(['Accessories', 'Outer', 'Tops', 'Dresses', 'Bottoms', 'Shoes'])
    await user.selectOptions(worn, 'accessory.bag')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).wornAs).toBe('accessory.bag')
    await user.selectOptions(worn, '')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(2))
    expect(lastPut(backend).wornAs).toBe('')
  })

  it('shows who has what at a chosen point', async () => {
    const moved = { ...sword(), holdings: [...sword().holdings, { id: 'h2', holders: ['char:chr_b'], at: 'c2', note: '', amount: null }] }
    const { user } = open([moved])
    const list = within(await screen.findByRole('navigation', { name: 'Items' }))
    await waitFor(() => expect(list.getByRole('button', { name: 'Open Sunblade' })).toHaveTextContent('Bram'))
    await user.selectOptions(list.getByRole('combobox', { name: 'Who has what at' }), 'c1')
    expect(list.getByRole('button', { name: 'Open Sunblade' })).toHaveTextContent('Ada')
    expect(status()).toHaveTextContent('At Book > One: Ada.')
  })

  it('opens another item from the list and deletes one after asking', async () => {
    const { backend, user } = open()
    await screen.findByRole('textbox', { name: 'Name of the item' })
    await user.click(screen.getByRole('button', { name: 'Open Letter' }))
    expect(await screen.findByDisplayValue('Letter')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete Letter' }))
    await user.click(screen.getByRole('button', { name: 'Confirm delete' }))
    await waitFor(() => expect(backend.of('DELETE')).toHaveLength(1))
    expect(within(screen.getByRole('navigation', { name: 'Items' })).queryByRole('button', { name: 'Open Letter' })).not.toBeInTheDocument()
  })
})
