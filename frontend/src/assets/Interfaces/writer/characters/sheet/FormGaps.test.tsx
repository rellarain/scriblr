import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { CharacterDoc, CreatorLook, OutlineNode } from '../../../../../api/types'
import { newCharacter } from '../../../../../designSystem/mockCharacters'
import { charactersBackend } from '../../../../../test/charactersBackend'
import { outlineNode } from '../../../../../test/workspaceBackend'
import CharactersConsole from '../CharactersConsole'
import { defaultLook } from '../creator/look'

// A form opened, where the figure has nothing to point at: an area with nothing drawn has no box on the figure, so it is opened from the list beside it; and the
// chapters and scenes a character appears in are kept in the Story area.

vi.setConfig({ testTimeout: 30000 })

const OUTLINE: OutlineNode[] = [
  outlineNode('book', 'book', null, 'Book'),
  outlineNode('ch1', 'chapter', 'book', 'Landfall', 0), outlineNode('sc1', 'scene', 'ch1', 'On the quay'), outlineNode('ch2', 'chapter', 'book', 'The wreck', 1),
]
const dressed: CreatorLook = defaultLook()
// Bald and unclothed: nothing of the hair or the clothes is drawn.
const bare: CreatorLook = { ...dressed, parts: { ...dressed.parts, hair: [], facialHair: [], top: [], bottom: [], dress: [], outer: [], shoes: [], accessory: [] } }
const doc = (look: CreatorLook, over: Partial<CharacterDoc> = {}): CharacterDoc => ({ ...newCharacter('chr_a', { name: 'Ada', creatorLook: look }, 0), ...over })

async function openForm(cast: CharacterDoc[]) {
  const backend = charactersBackend(cast)
  render(<CharactersConsole projectId="p1" characterId="chr_a" outline={OUTLINE} />)
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Open At the start' }))
  await screen.findByRole('button', { name: 'Back to the lineup' })
  return { backend, user }
}
const onFigure = () => within(screen.getByRole('group', { name: /: the areas on the figure$/ })).getAllByRole('button').map(b => b.getAttribute('aria-label')!.replace(', on the figure', ''))
const beside = () => within(screen.getByRole('region', { name: 'Areas with no place on the figure' }))

describe('an area with nothing drawn', () => {
  it('is on the figure while something of it is drawn, and not in the list beside it', async () => {
    await openForm([doc(dressed)])
    expect(onFigure()).toEqual(expect.arrayContaining(['Body', 'Face', 'Hair', 'Clothes']))
    expect(beside().queryByRole('button', { name: 'Hair' })).toBeNull()
    expect(beside().queryByRole('button', { name: 'Clothes' })).toBeNull()
  })

  it('is opened from the list beside the figure: a bald, unclothed character can be given hair and clothes', async () => {
    const { user } = await openForm([doc(bare)])
    expect(onFigure()).not.toContain('Hair')
    expect(onFigure()).not.toContain('Clothes')
    await user.click(beside().getByRole('button', { name: 'Hair' }))
    const hair = within(screen.getByRole('region', { name: 'Hair' }))
    await user.click(within(hair.getByRole('group', { name: 'hair choices' })).getByRole('button', { name: 'Afro' }))
    // (Now that hair is drawn, it has its place on the figure again.)
    await user.click(screen.getByRole('button', { name: /All areas/ }))
    expect(onFigure()).toContain('Hair')
    expect(beside().queryByRole('button', { name: 'Hair' })).toBeNull()
    expect(beside().getByRole('button', { name: 'Clothes' })).toBeInTheDocument()
  })
})

describe('where a character appears', () => {
  it('is kept in the Story area: a chapter or scene is added from the list and taken off again', async () => {
    const { backend, user } = await openForm([doc(dressed, { appearances: ['ch2'] })])
    await user.click(beside().getByRole('button', { name: 'Story' }))
    const where = within(screen.getByRole('region', { name: 'Where they appear' }))
    expect(where.getByText(/The wreck/)).toBeInTheDocument()
    await user.selectOptions(where.getByRole('combobox', { name: 'Put them in a chapter or scene' }), 'sc1')
    expect(where.getByText(/On the quay/)).toBeInTheDocument()
    await user.click(where.getByRole('button', { name: /^Take them out of .*The wreck/ }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(backend.of('PUT').length).toBe(1))
    expect(backend.cast.get('chr_a')!.appearances).toEqual(['sc1'])
  })
})
