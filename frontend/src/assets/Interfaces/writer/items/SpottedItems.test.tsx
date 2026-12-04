import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { CharacterDoc, ItemDoc, ItemHolding, OutlineNode } from '../../../../api/types'
import { newCharacter } from '../../../../designSystem/mockCharacters'
import { newItem } from '../../../../designSystem/mockItems'
import { itemsBackend } from '../../../../test/itemsBackend'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import { ChapterItems } from './ChapterItems'
import { SceneItemCount } from './SceneItems'

// Names spotted in the draft: an item named in a scene's text that no holding places there is listed in the Draft's Items tile to record or set aside, and counted on the
// Outline's folded scene card.

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, order: number, title: string): OutlineNode => ({ id, kind, parentId, order, title, location: '' } as OutlineNode)
const outline = [
  node('b1', 'book', null, 0, 'Book'), node('c1', 'chapter', 'b1', 0, 'The Ferry'),
  node('s1', 'scene', 'c1', 0, 'The quay'), node('m1', 'moment', 's1', 0, ''), node('s2', 'scene', 'c1', 1, 'Mid-river'), node('m2', 'moment', 's2', 0, ''),
  node('c2', 'chapter', 'b1', 1, 'The Far Bank'),
]
const scenes = outline.filter(n => n.kind === 'scene')
const pip = (): CharacterDoc => ({ ...newCharacter('chr_p', { name: 'Pip' }, 0), appearances: ['s2'] })
const mara = (): CharacterDoc => ({ ...newCharacter('chr_m', { name: 'Mara' }, 1), appearances: [] })
const h = (id: string, holders: string[], at: string): ItemHolding => ({ id, holders, at, note: '', amount: null })
const key = (): ItemDoc => ({ ...newItem('itm_key', { name: 'Brass key' }, 0), holdings: [h('h1', ['char:chr_m'], 'c2')] })
const bodies = { m1: 'The ferry waited.', m2: 'Halfway over, Pip held up the brass key to the lantern light.' }

function backend(items: ItemDoc[] = [key()]) {
  return itemsBackend(items, path => {
    if (path.endsWith('/characters/all')) return [pip(), mara()]
    if (path.includes('/draft/chapter/c1')) return { schemaVersion: 2, chapterId: 'c1', updatedAt: 'x', moments: Object.fromEntries(Object.entries(bodies).map(([id, body]) => [id, { body, wordCount: 1, updatedAt: 'x' }])) }
    return []
  })
}
const tile = () => render(<ChapterItems w={makeWorkspace({ activeProjectId: 'p1', outlineNodes: outline, showProject: () => {} })} chapter={outline[1]} bodies={bodies} />)

describe('names spotted in the draft', () => {
  it('lists an item named in a scene that no holding places there, and records who has it from there', async () => {
    const b = backend()
    const user = userEvent.setup()
    tile()
    const entry = await screen.findByRole('group', { name: 'Record Brass key' })
    expect(screen.getByRole('group', { name: 'Mentioned here, not recorded' })).toHaveTextContent('Mentioned here, not recorded 1')
    expect(entry).toHaveTextContent('Named in Scene 2: “Halfway over, Pip held up the brass key to the lantern light.”')
    expect(entry).toHaveTextContent('No holding has it yet.')
    expect(within(entry).getByRole('combobox', { name: 'Who has Brass key' })).toHaveValue('char:chr_p')
    expect(within(entry).getByRole('combobox', { name: 'From when Brass key is there' })).toHaveValue('s2')
    await user.click(within(entry).getByRole('button', { name: 'Record' }))
    await waitFor(() => expect(b.items.get('itm_key')!.holdings.at(-1)).toMatchObject({ holders: ['char:chr_p'], at: 's2' }))
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Record Brass key' })).not.toBeInTheDocument(), { timeout: 3000 })
  })

  it('sets a word aside so it is not listed again for that scene, and can be undone', async () => {
    const b = backend()
    const user = userEvent.setup()
    tile()
    await user.click(within(await screen.findByRole('group', { name: 'Record Brass key' })).getByRole('button', { name: 'Not this item' }))
    await waitFor(() => expect(b.items.get('itm_key')!.setAside).toEqual(['s2']))
    expect(screen.getByText('Set aside: the word in Scene 2 is not Brass key.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Record Brass key' })).not.toBeInTheDocument(), { timeout: 3000 })
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(b.items.get('itm_key')!.setAside).toEqual([]))
  })

  it('counts what is to record on the Outline\'s folded scene card', async () => {
    backend()
    render(<><span data-testid="s1"><SceneItemCount projectId="p1" outline={outline} scene={scenes[0]} scenes={scenes} /></span><span data-testid="s2"><SceneItemCount projectId="p1" outline={outline} scene={scenes[1]} scenes={scenes} /></span></>)
    await waitFor(() => expect(screen.getByTestId('s2')).toHaveTextContent('· 1 to record'))
    expect(screen.getByTestId('s1')).toHaveTextContent('')
  })
})
