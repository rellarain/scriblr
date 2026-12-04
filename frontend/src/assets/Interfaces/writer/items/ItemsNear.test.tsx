import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { CharacterDoc, ItemDoc, ItemHolding, MapPlace, OutlineNode } from '../../../../api/types'
import { newCharacter } from '../../../../designSystem/mockCharacters'
import { newItem } from '../../../../designSystem/mockItems'
import { itemsBackend } from '../../../../test/itemsBackend'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import { hasPending } from '../links/worldNav'
import { CarriedItems } from './CarriedItems'
import { ChapterItems } from './ChapterItems'
import { PlaceItems } from './PlaceItems'
import { SceneItemCount, SceneItems } from './SceneItems'

// The items near writing: a scene's in the Outline, the chapter's in the Draft's Items tile, what a character carries (with what is inside) and what is kept at a place.

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, order: number, title: string, location = ''): OutlineNode => ({ id, kind, parentId, order, title, location } as OutlineNode)
// Scene 1 is at the vault, and Scene 2 takes the vault from it.
const outline = [node('b1', 'book', null, 0, 'Book'), node('c1', 'chapter', 'b1', 0, 'The Ferry'), node('s1', 'scene', 'c1', 0, 'The quay', 'map_a/vault'), node('s2', 'scene', 'c1', 1, 'The landing')]
const scenes = outline.filter(n => n.kind === 'scene')
const ada = (): CharacterDoc => ({ ...newCharacter('chr_a', { name: 'Ada' }, 0), appearances: ['s1'] })
const bram = (): CharacterDoc => ({ ...newCharacter('chr_b', { name: 'Bram' }, 1), appearances: ['s2'] })
const VAULT: MapPlace = { key: 'map_a/vault', mapId: 'map_a', placeId: 'vault', name: 'The vault', path: 'World > The vault', kind: 'area', mapTitle: 'World', mapIds: [] }

const h = (id: string, holders: string[], at: string, amount: number | null = null): ItemHolding => ({ id, holders, at, note: '', amount })
const item = (id: string, name: string, order: number, holdings: ItemHolding[], counted = false): ItemDoc => ({ ...newItem(id, { name }, order), holdings, counted })
const library = () => [
  item('itm_bag', 'Satchel', 0, [h('h1', ['char:chr_a'], '')]),
  item('itm_letter', 'Letter', 1, [h('h1', ['item:itm_bag'], '')]),
  item('itm_coins', 'Coins', 2, [h('h1', ['char:chr_a'], '', 30), h('h2', ['char:chr_a'], 's2', 18), h('h3', ['char:chr_b'], 's2', 12)], true),
  item('itm_lamp', 'Lantern', 3, [h('h1', ['place:map_a/vault'], '')]),
  item('itm_ring', 'Ring', 4, [h('h1', [], '')]),
]

function backend() {
  return itemsBackend(library(), path => (path.endsWith('/characters/all') ? [ada(), bram()] : path.endsWith('/maps/places/all') ? [VAULT] : []))
}
const rows = (group: HTMLElement) => within(group).getAllByRole('button', { name: /^Open / }).map(b => b.textContent)

describe('the items of a scene in the Outline', () => {
  it('lists what its characters have (also inside what they carry) and what is kept at its place, and opens one in Items', async () => {
    backend()
    const showProject = vi.fn()
    render(<SceneItems projectId="p1" outline={outline} scene={scenes[0]} scenes={scenes} onShowProject={showProject} />)
    const group = await screen.findByRole('group', { name: 'Items in this scene' })
    await waitFor(() => expect(rows(group)).toEqual(['SatchelAda', 'LetterInside Satchel (Ada)', 'Coins · 30Ada 30', 'LanternThe vault']))
    await userEvent.setup().click(within(group).getByRole('button', { name: 'Open Lantern' }))
    expect(hasPending('item')).toBe(true)
    expect(showProject).toHaveBeenCalled()
  })

  it('takes the place of the scene before when it has none, and counts its items for the folded card', async () => {
    backend()
    render(<><SceneItems projectId="p1" outline={outline} scene={scenes[1]} scenes={scenes} /><span data-testid="count"><SceneItemCount projectId="p1" outline={outline} scene={scenes[1]} scenes={scenes} /></span></>)
    const group = await screen.findByRole('group', { name: 'Items in this scene' })
    await waitFor(() => expect(rows(group)).toEqual(['Coins · 12Ada 18 · Bram 12', 'LanternThe vault']))
    expect(screen.getByTestId('count')).toHaveTextContent('· 2 items')
  })
})

describe('the Draft\'s Items tile', () => {
  it('lists the chapter\'s items with who has them and the scenes they are in', async () => {
    backend()
    render(<ChapterItems w={makeWorkspace({ activeProjectId: 'p1', outlineNodes: outline, showProject: vi.fn() })} chapter={outline[1]} />)
    const tile = screen.getByRole('region', { name: 'Items in this chapter' })
    await waitFor(() => expect(rows(tile)).toEqual([
      'SatchelAda · Scene 1', 'LetterInside Satchel (Ada) · Scene 1', 'CoinsAda 18 · Bram 12 · Scenes 1, 2', 'LanternThe vault · Scenes 1, 2',
    ]))
  })

  it('says how an item comes to be in a chapter when none is', async () => {
    itemsBackend([])
    render(<ChapterItems w={makeWorkspace({ activeProjectId: 'p1', outlineNodes: outline, showProject: vi.fn() })} chapter={outline[1]} />)
    expect(await screen.findByText(/No items here yet/)).toBeInTheDocument()
  })
})

describe('a character\'s carried items', () => {
  it('lists what they have had, how many of a counted one, and what is inside what they still have', async () => {
    backend()
    render(<CarriedItems projectId="p1" characterId="chr_a" outline={outline} />)
    const group = await screen.findByRole('group', { name: 'Items they have had' })
    await waitFor(() => expect(rows(group)).toEqual(['Satchelhas it at the end', 'Letterinside Satchel', 'Coins · 18has it at the end']))
    expect(within(group).getByRole('list', { name: 'Inside Satchel' })).toBeInTheDocument()
  })
})

describe('a place\'s items on Maps', () => {
  it('lists what is kept there at the map\'s point, or says nothing is', async () => {
    backend()
    const { rerender } = render(<PlaceItems projectId="p1" outline={outline} placeKey="map_a/vault" at="" />)
    const group = screen.getByRole('group', { name: 'Items kept here' })
    await waitFor(() => expect(rows(group)).toEqual(['Lanternfrom the start']))
    rerender(<PlaceItems projectId="p1" outline={outline} placeKey="map_a/elsewhere" at="s1" />)
    expect(within(group).getByText(/Nothing is kept here at Book > The Ferry > The quay/)).toBeInTheDocument()
  })
})
