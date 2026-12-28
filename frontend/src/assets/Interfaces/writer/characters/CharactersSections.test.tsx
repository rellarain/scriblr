import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { CharacterDoc, ItemDoc, OutlineNode } from '../../../../api/types'
import { newItem } from '../../../../designSystem/mockItems'
import { newCharacter } from '../../../../designSystem/mockCharacters'
import { charactersBackend } from '../../../../test/charactersBackend'
import CharactersConsole from './CharactersConsole'

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, order: number, title: string): OutlineNode => ({
  id, kind, parentId, order, title, synopsis: '', draftRef: null, flag: null, color: null, chapterCountTarget: null, plotlineIds: [], wordCountGoal: null,
})
const OUTLINE = [node('b1', 'book', null, 0, 'Book One'), node('c1', 'chapter', 'b1', 0, 'First'), node('c2', 'chapter', 'b1', 1, 'Second'), node('s1', 'scene', 'c1', 0, 'Arrival')]

const ada = (): CharacterDoc => newCharacter('chr_a', { name: 'Ada' }, 0)
const bram = (): CharacterDoc => newCharacter('chr_b', { name: 'Bram' }, 1)
const cleo = (): CharacterDoc => newCharacter('chr_c', { name: 'Cleo' }, 2)

async function open(cast: CharacterDoc[] = [ada(), bram(), cleo()]) {
  const backend = charactersBackend(cast)
  render(<CharactersConsole projectId="p1" initialSection="appearance" outline={OUTLINE} />)
  await screen.findByRole('heading', { name: 'Characters', level: 2 })
  const user = userEvent.setup()
  // The console opens on the words (Appearance) with the first character open.
  await screen.findByRole('textbox', { name: 'Name of the character' })
  return { backend, user }
}
type Backend = ReturnType<typeof charactersBackend>
const save = () => screen.getByRole('button', { name: 'Save' })
// (What the console remembers for the writer, its section and its tab, is saved to the settings: those are not saves of a character.)
const puts = (b: Backend) => b.fetch.mock.calls.filter(c => (c[1] as RequestInit | undefined)?.method === 'PUT' && !String(c[0]).includes('/user-settings/'))
const lastPut = (b: Backend) => JSON.parse((puts(b).at(-1)![1] as RequestInit).body as string) as CharacterDoc
const goto = (user: ReturnType<typeof userEvent.setup>, name: string) => user.click(within(screen.getByRole('toolbar', { name: 'What to work on' })).getByRole('button', { name }))

describe('the sections', () => {
  it('leave out For readers until WUI v2, with publishing', async () => {
    await open()
    const names = within(screen.getByRole('toolbar', { name: 'What to work on' })).getAllByRole('button').map(b => b.textContent)
    expect(names).toContain('Story')
    expect(names).not.toContain('For readers')
  })
})

describe('the profile', () => {
  it('is edited in place, and typing in a field is one undo step', async () => {
    const { backend, user } = await open()
    await goto(user, 'Profile')
    await user.type(screen.getByRole('textbox', { name: 'Role in the story' }), 'Navigator')
    await user.type(screen.getByRole('textbox', { name: 'Personality' }), 'Dry and careful')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).profile).toMatchObject({ role: 'Navigator', personality: 'Dry and careful' })
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(screen.getByRole('textbox', { name: 'Personality' })).toHaveValue('')
    expect(screen.getByRole('textbox', { name: 'Role in the story' })).toHaveValue('Navigator')
  })

  it('has fields of your own and possessions, added and removed', async () => {
    const { backend, user } = await open()
    await goto(user, 'Profile')
    await user.click(screen.getByRole('button', { name: 'Add a field' }))
    await user.type(screen.getByRole('textbox', { name: 'Label of field 1' }), 'Motto')
    await user.type(screen.getByRole('textbox', { name: 'Text of field 1' }), 'Measure twice')
    await user.click(screen.getByRole('button', { name: 'Add a possession' }))
    await user.type(screen.getByRole('textbox', { name: 'Name of possession 1' }), 'Sextant')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).profile.fields).toMatchObject([{ label: 'Motto', value: 'Measure twice' }])
    expect(lastPut(backend).possessions).toMatchObject([{ name: 'Sextant' }])
    await user.click(screen.getByRole('button', { name: 'Remove field 1' }))
    await user.click(screen.getByRole('button', { name: 'Remove possession 1' }))
    expect(screen.queryByRole('textbox', { name: 'Label of field 1' })).not.toBeInTheDocument()
  })
})

describe('the relationships', () => {
  it('link a character to another with a kind, a label and a description, and the other sees the link', async () => {
    const { backend, user } = await open()
    await goto(user, 'Relationships')
    await user.click(await screen.findByRole('button', { name: 'Add a relationship' }))
    const who = await screen.findByRole('combobox', { name: 'Who relationship r1 is with' })
    await user.selectOptions(who, 'chr_b')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Kind of relationship with Bram' }), 'rival')
    await user.type(screen.getByRole('textbox', { name: 'What Bram is to Ada' }), 'Old rival')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).relationships).toMatchObject([{ targetId: 'chr_b', kind: 'rival', label: 'Old rival' }])
    // Bram has the link in the list of who is linked to him.
    await user.click(within(screen.getByRole('navigation', { name: 'Cast' })).getByRole('button', { name: 'Open Bram' }))
    const incoming = within(await screen.findByRole('region', { name: 'Who is linked to them' }))
    expect(await incoming.findByText(/Rival: Old rival/)).toBeInTheDocument()
    expect(incoming.getByRole('button', { name: 'Ada' })).toBeInTheDocument()
  })

  it('draws the web of the cast and the family tree from family links', async () => {
    const mum = { ...ada(), relationships: [{ id: 'r1', targetId: 'chr_b', kind: 'family' as const, family: 'child' as const, label: '', description: '', changes: [] }] }
    const { user } = await open([mum, bram(), cleo()])
    await goto(user, 'Relationships')
    expect(await screen.findByRole('img', { name: /Web of relationships: Ada and Bram, Family/ })).toBeInTheDocument()
    const tree = within(screen.getByRole('region', { name: 'Family tree' }))
    expect(await tree.findByRole('group', { name: 'Children' })).toBeInTheDocument()
    expect(tree.getByRole('button', { name: 'Bram' })).toBeInTheDocument()
    await user.click(tree.getByRole('button', { name: 'Bram' }))
    expect(await screen.findByRole('heading', { name: 'Relationships of Bram' })).toBeInTheDocument()
  })

  it('change over the story, and read as they stand at a point', async () => {
    const withRel = { ...ada(), relationships: [{ id: 'r1', targetId: 'chr_b', kind: 'friend' as const, family: null, label: 'Friend', description: 'close', changes: [] }] }
    const { backend, user } = await open([withRel, bram()])
    await goto(user, 'Relationships')
    await user.click(await screen.findByRole('button', { name: /Changes over the story/ }))
    await user.click(screen.getByRole('button', { name: 'Add a change' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Where change 1 happens' }), 'c2')
    await user.type(screen.getByRole('textbox', { name: 'New label of change 1' }), 'Rival')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Read the relationships as they stand at' }), 'c2')
    expect(screen.getByText(/At this point: Rival/)).toBeInTheDocument()
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).relationships[0].changes).toMatchObject([{ at: 'c2', label: 'Rival' }])
  })
})

describe('the story', () => {
  it('has states that carry forward, looked up at a point', async () => {
    const { backend, user } = await open()
    await goto(user, 'Story')
    await user.click(screen.getByRole('button', { name: 'Add a state' }))
    await user.type(screen.getByRole('textbox', { name: 'Mood in state s1' }), 'Calm')
    await user.type(screen.getByRole('textbox', { name: 'Carrying in state s1 (separate with commas)' }), 'rope, lamp, rope')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Look up the state at' }), 'c2')
    expect(screen.getByRole('status')).toHaveTextContent('From Book One > First: Calm')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).states[0]).toMatchObject({ at: 'c1', mood: 'Calm', inventory: ['rope', 'lamp'] })
  })

  it('captures the look in two states, shows what changed between them, and opens a state\'s look in Look', async () => {
    const { backend, user } = await open()
    await goto(user, 'Story')
    await user.click(screen.getByRole('button', { name: 'Add a state' }))
    await user.click(screen.getByRole('button', { name: 'Capture the look here' }))
    expect(screen.getByRole('img', { name: 'Look kept for state 1' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add a state' }))
    await user.click(screen.getByRole('button', { name: 'Capture the look here' }))
    expect(await screen.findByText(/No change/)).toBeInTheDocument()
    // the second state's look, changed in Look at its point, shows as a change
    const second = screen.getAllByRole('button', { name: 'Change the look here' })[1]
    await user.click(second)
    expect(await screen.findByRole('combobox', { name: 'Look at' })).toHaveValue('s1')
    await user.click(screen.getByRole('tab', { name: 'Hair and colours' }))
    await user.click(within(screen.getByRole('group', { name: 'hair choices' })).getByRole('button', { name: 'Afro' }))
    await goto(user, 'Story')
    const gaps = within(screen.getByRole('region', { name: 'Changes of appearance' }))
    expect(await gaps.findByText('Hair: Short crop > Afro')).toBeInTheDocument()
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    const saved = lastPut(backend)
    expect(saved.states.find(s => s.at === 's1')?.creatorLook?.parts.hair).toEqual(['hair.afro'])
    expect(saved.creatorLook ?? null).toBeNull()
  })

  it('forgets a captured look, and leaves the old look of a state alone', async () => {
    const { backend, user } = await open()
    await goto(user, 'Story')
    await user.click(screen.getByRole('button', { name: 'Add a state' }))
    await user.click(screen.getByRole('button', { name: 'Capture the look here' }))
    await user.click(screen.getByRole('button', { name: 'Forget the look' }))
    expect(screen.queryByRole('img', { name: 'Look kept for state 1' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Capture the look here' })).toBeInTheDocument()
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).states[0]).toMatchObject({ portrait: null, creatorLook: null })
  })

  it('has an arc in stages and a life timeline', async () => {
    const { backend, user } = await open()
    await goto(user, 'Story')
    await user.click(screen.getByRole('button', { name: 'Add an arc stage' }))
    await user.type(screen.getByRole('textbox', { name: 'Name of arc stage 1' }), 'Denial')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Where arc stage 1 begins' }), 's1')
    await user.click(screen.getByRole('button', { name: 'Add a life event' }))
    // ST10: a life event's time is a moment in the time selector.
    await user.click(screen.getByRole('button', { name: 'When life event 1 happened' }))
    await user.type(screen.getByLabelText('Type the time'), 'October 12, 1884{Enter}')
    await user.type(screen.getByRole('textbox', { name: 'What happened in life event 1' }), 'Lost the ship')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).arc).toMatchObject([{ name: 'Denial', at: 's1' }])
    expect(lastPut(backend).events).toMatchObject([{ time: { system: 'standard', values: { year: 1884, month: 9, day: 12 } }, title: 'Lost the ship' }])
    await user.click(screen.getByRole('button', { name: 'Remove arc stage 1' }))
    await user.click(screen.getByRole('button', { name: 'Remove life event 1' }))
    expect(screen.queryByRole('textbox', { name: 'Name of arc stage 1' })).not.toBeInTheDocument()
  })
})

describe('the look at a point of the story', () => {
  it('captures and forgets the look at a point, and a change there keeps it from that point on', async () => {
    const { backend, user } = await open()
    await goto(user, 'Look')
    const at = await screen.findByRole('combobox', { name: 'Look at' })
    expect(at).toHaveValue('')
    expect(screen.getByText(/^Their look from the start\. Pick a chapter or scene/)).toBeInTheDocument()
    await user.selectOptions(at, 'c1')
    expect(screen.getByText('Their look from the start. A change here keeps it from this point on.')).toBeInTheDocument()
    // the inventory opens at the same point
    expect(screen.getByRole('combobox', { name: 'Inventory at' })).toHaveValue('c1')
    await user.click(screen.getByRole('button', { name: 'Capture this look' }))
    expect(screen.getByText('The look kept at this point: it holds until the next look.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Forget this look' }))
    expect(screen.getByRole('button', { name: 'Capture this look' })).toBeInTheDocument()
    // a change at the second chapter: a state there holds it; the look from the start is as it was
    await user.selectOptions(at, 'c2')
    await user.click(screen.getByRole('tab', { name: 'Face' }))
    await user.click(within(screen.getByRole('group', { name: 'head choices' })).getByRole('button', { name: 'Round' }))
    expect(screen.getByText('The look kept at this point: it holds until the next look.')).toBeInTheDocument()
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    const saved = lastPut(backend)
    expect(saved.states.find(s => s.at === 'c2')?.creatorLook?.parts.head).toEqual(['head.round'])
    expect(saved.states.find(s => s.at === 'c1')).toMatchObject({ creatorLook: null })
    expect(saved.creatorLook ?? null).toBeNull()
    // from the start, the face is as it was
    await user.selectOptions(at, '')
    expect(within(screen.getByRole('group', { name: 'head choices' })).getByRole('button', { name: 'Oval' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('writes the look in words under the stage, and copies them', async () => {
    const { user } = await open()
    // (after user-event's own clipboard is set up)
    const written = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: written }, configurable: true })
    await goto(user, 'Look')
    const words = within(await screen.findByRole('region', { name: 'Description' }))
    expect(words.getByText(/^Ada is an adult, with .* skin, .* eyes and .* hair\. Wears /)).toBeInTheDocument()
    await user.click(words.getByRole('button', { name: 'Copy the description' }))
    expect(written).toHaveBeenCalledWith(expect.stringMatching(/^Ada is an adult/))
    expect(await words.findByText('Copied')).toBeInTheDocument()
  })
}, 20000)

describe('worn items in the look', () => {
  it('wears an item tied to an accessory while they have it, and not once it is given away', async () => {
    const bag: ItemDoc = {
      ...newItem('i_bag', { name: "Courier's satchel" }, 0), wornAs: 'accessory.bag', color: '#4a3121',
      holdings: [{ id: 'h1', holders: ['char:chr_a'], at: '', note: '', amount: null }, { id: 'h2', holders: ['char:chr_b'], at: 'c2', note: '', amount: null }],
    }
    charactersBackend([ada(), bram(), cleo()], path => (path.endsWith('/items/all') || path.endsWith('/items') ? [bag] : {}))
    render(<CharactersConsole projectId="p1" initialSection="appearance" outline={OUTLINE} />)
    const user = userEvent.setup()
    await screen.findByRole('textbox', { name: 'Name of the character' })
    await goto(user, 'Look')
    await user.click(await screen.findByRole('tab', { name: 'Clothes and accessories' }))
    const worn = within(await screen.findByRole('region', { name: 'Worn items' }))
    expect(await worn.findByText("The shoulder bag is Courier's satchel: worn here, while they have it.")).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Description' })).getByText(/shoulder bag/)).toBeInTheDocument()
    // at the first chapter the inventory has it, tagged as worn
    await user.selectOptions(screen.getByRole('combobox', { name: 'Look at' }), 'c1')
    expect(await within(screen.getByRole('region', { name: 'Inventory' })).findByText('Worn')).toBeInTheDocument()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Look at' }), 'c2')
    expect(await worn.findByText("The shoulder bag is Courier's satchel: not worn here, since they do not have it.")).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Description' })).queryByText(/shoulder bag/)).toBeNull()
  })
}, 20000)
