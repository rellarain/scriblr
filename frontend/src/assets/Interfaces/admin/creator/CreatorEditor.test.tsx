import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { __resetSettingsForTests } from '../../../../settings/settingsStore'
import { creatorEditorBackend } from '../../../../test/creatorEditorBackend'
import { __resetCharacterLibraryForTests } from '../../writer/characters/creator/libraryStore'
import CreatorEditor from './CreatorEditor'

beforeEach(() => {
  window.localStorage.clear()
  __resetSettingsForTests()
  __resetCharacterLibraryForTests()
})

const tree = () => within(screen.getByRole('complementary', { name: 'Library' }))
const panel = () => within(screen.getByRole('complementary', { name: 'Part' }))
async function openPart(user: ReturnType<typeof userEvent.setup>, category: string, name: string) {
  await user.click(await tree().findByRole('button', { name: new RegExp(`^${category}`) }))
  await user.click(tree().getByRole('button', { name: new RegExp(`^${name}`) }))
}

describe('AUI > Designer > Parts (the character creator’s editor, C4)', () => {
  it('lists the library by group and category, and shows a part on the grey base body with its panel', async () => {
    creatorEditorBackend()
    const user = userEvent.setup()
    render(<CreatorEditor />)
    await screen.findByRole('complementary', { name: 'Library' })
    expect(await tree().findByRole('region', { name: 'Clothes' })).toBeTruthy()
    for (const group of ['Base body', 'Face', 'Hair', 'Accessories']) expect(tree().getByRole('region', { name: group })).toBeTruthy()
    expect(screen.getByText(/Pick a part in the library/)).toBeTruthy()
    await openPart(user, 'Outer', 'Blazer')
    expect((panel().getByRole('textbox', { name: 'Part name' }) as HTMLInputElement).value).toBe('Blazer')
    expect(panel().getByText('Published')).toBeTruthy()
    const value = (label: string) => { const s = panel().getByRole('combobox', { name: label }) as HTMLSelectElement; return s.options[s.selectedIndex].text }
    expect(value('Category')).toBe('Clothes › Outer')
    expect(value('Layer')).toBe('Outer (over tops)')
    expect(value('Colour slot')).toBe('Clothes · third')
    expect(value('Follows')).toBe('Torso')
    expect(panel().getByText('Torso, both arms')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Blazer on the base body' })).toBeTruthy()
    expect(screen.getByText('· Blazer · published')).toBeTruthy()
    // Writers already have it as it is.
    expect((screen.getByRole('button', { name: 'Publish to writers' }) as HTMLButtonElement).disabled).toBe(true)
    // The fit on three bodies, and the tile writers see.
    for (const body of ['slim', 'heavy', 'child']) expect(panel().getByRole('img', { name: `Blazer on a ${body} body` })).toBeTruthy()
    expect(panel().getByRole('img', { name: 'Blazer, as writers see its tile' })).toBeTruthy()
    expect(panel().getByText(/writers’ Clothes and accessories tab/)).toBeTruthy()
    // The base body is grey (a token), the part in its own colours; widths and joints are shown.
    const stage = screen.getByRole('img', { name: 'Blazer on the base body' })
    expect(stage.querySelectorAll('path.crEdBody').length).toBeGreaterThan(3)
    expect(stage.querySelectorAll('.crEdJoints circle')).toHaveLength(12)
    expect(stage.querySelector('.crEdWidths text')?.textContent).toBe('Shoulders')
    expect(stage.querySelectorAll('.crEdPoint').length).toBeGreaterThan(10)
  }, 20000)

  it('keeps a change as a draft, undoes it, and publishes one part to writers', async () => {
    const backend = creatorEditorBackend()
    const user = userEvent.setup()
    render(<CreatorEditor />)
    await screen.findByRole('complementary', { name: 'Library' })
    await openPart(user, 'Outer', 'Blazer')
    const name = panel().getByRole('textbox', { name: 'Part name' })
    await user.clear(name)
    await user.type(name, 'Long blazer')
    expect(panel().getByText('Changed')).toBeTruthy()
    expect(tree().getByRole('button', { name: /^Long blazer/ })).toBeTruthy()
    expect(tree().getByText('1 change not published')).toBeTruthy()
    // The typing is one step: Undo puts the name back.
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect((panel().getByRole('textbox', { name: 'Part name' }) as HTMLInputElement).value).toBe('Blazer')
    expect(panel().getByText('Published')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Redo' }))
    expect((panel().getByRole('textbox', { name: 'Part name' }) as HTMLInputElement).value).toBe('Long blazer')
    // Publish saves the draft first, then publishes the part; writers' library is read again.
    await user.click(screen.getByRole('button', { name: 'Publish to writers' }))
    await waitFor(() => expect(panel().getByText('Published')).toBeTruthy())
    const order = backend.calls.filter(c => c.startsWith('PUT') || c.startsWith('POST'))
    expect(order).toEqual(['PUT /character-library/draft', 'POST /character-library/publish'])
    expect(backend.bodies.find(b => b.call === 'POST /character-library/publish')?.body).toEqual({ parts: ['outer.blazer'] })
    expect(backend.library.parts.find(p => p.id === 'outer.blazer')?.name).toBe('Long blazer')
    await waitFor(() => expect(backend.calls).toContain('GET /character-library'))
    expect(tree().queryByText(/not published/)).toBeNull()
  }, 20000)

  it('makes a new part in a category, which cannot be published before it has a shape, and takes it out again', async () => {
    creatorEditorBackend()
    const user = userEvent.setup()
    render(<CreatorEditor />)
    await screen.findByRole('complementary', { name: 'Library' })
    await user.click(await tree().findByRole('button', { name: 'New part in Tops' }))
    expect((panel().getByRole('textbox', { name: 'Part name' }) as HTMLInputElement).value).toBe('New part')
    expect(panel().getByText('Draft')).toBeTruthy()
    expect(tree().getByRole('button', { name: /^New part ?Draft/ }).getAttribute('aria-current')).toBe('true')
    const publish = screen.getByRole('button', { name: 'Publish to writers' }) as HTMLButtonElement
    expect(publish.disabled).toBe(true)
    expect(publish.title).toBe('Draw a shape first')
    expect(panel().getByText(/once it has a shape/)).toBeTruthy()
    await user.click(panel().getByRole('button', { name: 'Take out' }))
    expect(panel().getByText('Delete this draft?')).toBeTruthy()
    await user.click(panel().getByRole('button', { name: 'Confirm take out' }))
    expect(tree().queryByRole('button', { name: /^New part ?Draft/ })).toBeNull()
    expect(tree().queryByText(/not published/)).toBeNull()
  }, 20000)

  it('takes a published part out for writers only once that is published, and puts it back', async () => {
    const backend = creatorEditorBackend()
    const user = userEvent.setup()
    render(<CreatorEditor />)
    await screen.findByRole('complementary', { name: 'Library' })
    await openPart(user, 'Outer', 'Blazer')
    await user.click(panel().getByRole('button', { name: 'Duplicate' }))
    expect((panel().getByRole('textbox', { name: 'Part name' }) as HTMLInputElement).value).toBe('Blazer copy')
    await user.click(tree().getByRole('button', { name: /^Blazer$/ }))
    await user.click(panel().getByRole('button', { name: 'Take out' }))
    expect(panel().getByText('Writers keep it until you publish.')).toBeTruthy()
    await user.click(panel().getByRole('button', { name: 'Confirm take out' }))
    const taken = within(tree().getByRole('region', { name: 'Taken out' }))
    expect(taken.getByText('Blazer')).toBeTruthy()
    expect(tree().getByText('2 changes not published')).toBeTruthy()
    await user.click(taken.getByRole('button', { name: 'Put back' }))
    await waitFor(() => expect(tree().queryByRole('region', { name: 'Taken out' })).toBeNull())
    expect(backend.bodies.find(b => b.call === 'POST /character-library/discard')?.body).toEqual({ parts: ['outer.blazer'] })
    expect(tree().getByText('1 change not published')).toBeTruthy()
    await user.click(tree().getByRole('button', { name: 'Publish all' }))
    await waitFor(() => expect(tree().queryByText(/not published/)).toBeNull())
    expect(backend.library.parts.some(p => p.id === 'outer.blazer.copy')).toBe(true)
  }, 20000)

  it('finds a part by name, draws a face part close up, and turns the mirror off', async () => {
    creatorEditorBackend()
    const user = userEvent.setup()
    render(<CreatorEditor />)
    await screen.findByRole('complementary', { name: 'Library' })
    await user.type(await tree().findByRole('searchbox', { name: 'Search the library' }), 'almond')
    expect(tree().getByRole('button', { name: /^Eyes/ }).getAttribute('aria-expanded')).toBe('true')
    expect(tree().queryByRole('button', { name: /^Outer/ })?.getAttribute('aria-expanded')).toBe('false')
    await user.click(tree().getByRole('button', { name: /^Almond/ }))
    const view = within(screen.getByRole('toolbar', { name: 'Stage' }))
    expect(view.getByRole('button', { name: 'Close up' }).getAttribute('aria-pressed')).toBe('true')
    expect(view.getByRole('button', { name: 'Mirror' }).getAttribute('aria-pressed')).toBe('true')
    const before = screen.getByRole('img', { name: /on the base body/ }).querySelectorAll('.crEdPoint--mirror').length
    expect(before).toBeGreaterThan(0)
    await user.click(view.getByRole('button', { name: 'Mirror' }))
    expect(view.getByRole('button', { name: 'Mirror' }).getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('img', { name: /on the base body/ }).querySelectorAll('.crEdPoint--mirror')).toHaveLength(0)
    expect(panel().getByText('Changed')).toBeTruthy()
  }, 20000)
})
