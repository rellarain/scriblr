import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { CharacterDoc, ItemDoc, OutlineNode } from '../../../../api/types'
import { newItem } from '../../../../designSystem/mockItems'
import { newCharacter } from '../../../../designSystem/mockCharacters'
import { charactersBackend } from '../../../../test/charactersBackend'
import CharactersConsole from './CharactersConsole'

// What the console's sections of before held, in the character's sheet (R3): the relationships and the story's links are areas of a form (the list beside its
// figure), a state is a form of the lineup, and the look in words is beside the figure.

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, order: number, title: string): OutlineNode => ({
  id, kind, parentId, order, title, synopsis: '', draftRef: null, flag: null, color: null, chapterCountTarget: null, plotlineIds: [], wordCountGoal: null,
})
const OUTLINE = [node('b1', 'book', null, 0, 'Book One'), node('c1', 'chapter', 'b1', 0, 'First'), node('c2', 'chapter', 'b1', 1, 'Second'), node('s1', 'scene', 'c1', 0, 'Arrival')]

const ada = (): CharacterDoc => newCharacter('chr_a', { name: 'Ada' }, 0)
const bram = (): CharacterDoc => newCharacter('chr_b', { name: 'Bram' }, 1)
const cleo = (): CharacterDoc => newCharacter('chr_c', { name: 'Cleo' }, 2)

type User = ReturnType<typeof userEvent.setup>

// The console opens on the lineup of the first character's forms.
async function open(cast: CharacterDoc[] = [ada(), bram(), cleo()]) {
  const backend = charactersBackend(cast)
  render(<CharactersConsole projectId="p1" outline={OUTLINE} />)
  await screen.findByRole('heading', { name: 'Characters', level: 2 })
  const user = userEvent.setup()
  await screen.findByRole('button', { name: 'Open At the start' })
  return { backend, user }
}
// A form of the lineup opened: the figure, large, with its areas.
async function openForm(user: User, name = 'At the start') {
  await user.click(await screen.findByRole('button', { name: `Open ${name}` }))
  await screen.findByRole('button', { name: 'Back to the lineup' })
}
// A later form made from the lineup: it opens at once.
async function addForm(user: User) {
  await user.click(screen.getByRole('button', { name: 'A form' }))
  await screen.findByRole('textbox', { name: 'The name of this form' })
}
const toLineup = async (user: User) => {
  await user.click(screen.getByRole('button', { name: 'Back to the lineup' }))
  await screen.findByRole('group', { name: 'Who stands in the lineup' })
}
// Open a general area of the form: one with a box on the figure (the body, the face, the hair, the clothes), or one of the list beside it.
const ON_FIGURE = ['Body', 'Face', 'Hair', 'Clothes']
async function area(user: User, name: string) {
  const back = screen.queryByRole('button', { name: 'All areas' })
  if (back) await user.click(back)
  await user.click(screen.getByRole('button', { name: ON_FIGURE.includes(name) ? `${name}, on the figure` : name }))
  await screen.findByRole('button', { name: 'All areas' })
}
type Backend = ReturnType<typeof charactersBackend>
const save = () => screen.getByRole('button', { name: 'Save' })
// (What the console remembers for the writer is saved to the settings: those are not saves of a character.)
const puts = (b: Backend) => b.fetch.mock.calls.filter(c => (c[1] as RequestInit | undefined)?.method === 'PUT' && !String(c[0]).includes('/user-settings/'))
const lastPut = (b: Backend) => JSON.parse((puts(b).at(-1)![1] as RequestInit).body as string) as CharacterDoc
const tile = (category: string, name: string) => within(screen.getByRole('group', { name: `${category} choices` })).getByRole('button', { name })
// The forms standing in the lineup, by the names of their buttons.
const forms = () => within(screen.getByRole('group', { name: "Ada: the forms, in the story's order" }))
const standing = () => forms().getAllByRole('button').map(b => b.getAttribute('aria-label'))

describe('the console\'s bar', () => {
  it('leaves out For readers until WUI v2, with publishing', async () => {
    await open()
    expect(screen.getByRole('toolbar', { name: 'The character’s sheet' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'For readers' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'For readers' })).toBeNull()
  })
})

describe('the relationships', () => {
  // The relationships' editor is an area of a form, in the list beside the figure. Its Add waits for the rest of the cast to be read.
  async function relationships(user: User) {
    await openForm(user)
    await area(user, 'Relationships')
  }
  const add = async (user: User) => {
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add a relationship' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Add a relationship' }))
  }

  it('link a character to another with a kind, what each is to the other and a description, and the other sees the link', async () => {
    const { backend, user } = await open()
    await relationships(user)
    await add(user)
    const who = await screen.findByRole('combobox', { name: 'Who relationship r1 is with' })
    await user.selectOptions(who, 'chr_b')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Kind of relationship with Bram' }), 'rival')
    await user.type(screen.getByRole('textbox', { name: 'What Bram is to Ada' }), 'Old rival')
    await user.type(screen.getByRole('textbox', { name: 'What Ada is to Bram' }), 'A thorn')
    await user.type(screen.getByRole('textbox', { name: 'About the relationship with Bram' }), 'Since the academy')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).relationships).toMatchObject([{ targetId: 'chr_b', kind: 'rival', label: 'Old rival', back: 'A thorn', description: 'Since the academy' }])
    // Bram has the link in the list of who is linked to him.
    await user.click(within(screen.getByRole('navigation', { name: 'Cast' })).getByRole('button', { name: 'Open Bram' }))
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Name of the character' })).toHaveValue('Bram'))
    await relationships(user)
    const incoming = within(await screen.findByRole('region', { name: 'Who is linked to them' }))
    expect(await incoming.findByText(/Rival: Old rival/)).toBeInTheDocument()
    expect(incoming.getByRole('button', { name: 'Ada' })).toBeInTheDocument()
  })

  it('draws the web of the cast and the family tree from family links', async () => {
    const mum = { ...ada(), relationships: [{ id: 'r1', targetId: 'chr_b', kind: 'family' as const, family: 'child' as const, label: '', description: '', changes: [] }] }
    const { user } = await open([mum, bram(), cleo()])
    await relationships(user)
    expect(await screen.findByRole('img', { name: /Web of relationships: Ada and Bram, Family/ })).toBeInTheDocument()
    const tree = within(screen.getByRole('region', { name: 'Family tree' }))
    expect(await tree.findByRole('group', { name: 'Children' })).toBeInTheDocument()
    expect(tree.getByRole('button', { name: 'Bram' })).toBeInTheDocument()
    // Someone pressed in the tree is opened: their sheet, on its lineup, and their own relationships from there.
    await user.click(tree.getByRole('button', { name: 'Bram' }))
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Name of the character' })).toHaveValue('Bram'))
    await relationships(user)
    expect(await screen.findByRole('heading', { name: 'Relationships of Bram' })).toBeInTheDocument()
  })

  it('change over the story, and read as they stand at a point', async () => {
    const withRel = { ...ada(), relationships: [{ id: 'r1', targetId: 'chr_b', kind: 'friend' as const, family: null, label: 'Friend', description: 'close', changes: [] }] }
    const { backend, user } = await open([withRel, bram()])
    await relationships(user)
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
}, 20000)

// A state of before is a form (R3): made from the lineup, it stands there from the point it begins at, and holds only what it changes.
describe('the forms of the story', () => {
  it('are made from the lineup: a form begins after the last one, takes a name, a point and words of its own, and is deleted after asking', async () => {
    const { backend, user } = await open()
    expect(standing()).toEqual(['Open At the start'])
    await addForm(user)
    // It begins at the chapter after the first form's, until the writer says where (outside the story is the first choice).
    const begins = () => screen.getByRole('combobox', { name: 'Where this form begins' })
    expect(begins()).toHaveValue('c2')
    expect(within(begins()).getAllByRole('option')[0]).toHaveTextContent('Outside the story')
    await user.type(screen.getByRole('textbox', { name: 'The name of this form' }), 'After the storm')
    await user.click(screen.getByText('About this form'))
    await user.type(screen.getByRole('textbox', { name: 'How they are' }), 'Calm')
    await user.type(screen.getByRole('textbox', { name: 'Where they are' }), 'The mill')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    expect(lastPut(backend).states).toMatchObject([{ at: 'c2', name: 'After the storm', mood: 'Calm', where: 'The mill', outside: false, changes: {} }])
    // It stands in the lineup after the first form, by its name.
    await toLineup(user)
    expect(standing()).toEqual(['Open At the start', 'Open After the storm'])
    // Moved to a scene of the first chapter, then outside the story.
    await openForm(user, 'After the storm')
    await user.selectOptions(begins(), 's1')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(2))
    expect(lastPut(backend).states).toMatchObject([{ at: 's1', outside: false }])
    await user.selectOptions(begins(), '')
    expect(begins()).toHaveValue('')
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(3))
    expect(lastPut(backend).states).toMatchObject([{ at: '', outside: true, name: 'After the storm' }])
    // Deleted after asking: back on the lineup, with the first form alone.
    await user.click(screen.getByRole('button', { name: 'Delete the form After the storm' }))
    await user.click(screen.getByRole('button', { name: 'Cancel delete' }))
    expect(screen.getByRole('textbox', { name: 'The name of this form' })).toHaveValue('After the storm')
    await user.click(screen.getByRole('button', { name: 'Delete the form After the storm' }))
    await user.click(screen.getByRole('button', { name: 'Confirm delete' }))
    await screen.findByRole('group', { name: 'Who stands in the lineup' })
    expect(standing()).toEqual(['Open At the start'])
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(4))
    expect(lastPut(backend).states).toEqual([])
  }, 20000)

  it('hold only what they change: the lineup names the areas a form changes under it, and the form is saved with those alone', async () => {
    const { backend, user } = await open()
    await addForm(user)
    await area(user, 'Hair')
    await user.click(tile('hair', 'Afro'))
    await toLineup(user)
    // The form is named by the chapter it begins at; under the first form every area, under this one the one it changes.
    expect(standing()).toEqual(['Open At the start', 'Open Second'])
    const chips = (form: string) => [...forms().getByRole('button', { name: `Open ${form}` }).parentElement!.querySelectorAll('.shChips i')].map(i => i.textContent)
    expect(chips('At the start')).toEqual(['Every area'])
    expect(chips('Second')).toEqual(['Hairstyle'])
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    const saved = lastPut(backend)
    expect(saved.states).toHaveLength(1)
    expect(saved.states[0]).toMatchObject({ at: 'c2', creatorLook: null, portrait: null })
    expect(saved.states[0].changes).toEqual({ hairstyle: { parts: { hair: ['hair.afro'] } } })
    // The character's own look (the first form's) is not made by it.
    expect(saved.creatorLook ?? null).toBeNull()
    // A change put back to what it was is no change.
    await openForm(user, 'Second')
    await area(user, 'Hair')
    await user.click(tile('hair', 'Short crop'))
    await toLineup(user)
    expect(chips('Second')).toEqual(['Nothing of the look'])
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(2))
    expect(lastPut(backend).states[0].changes).toEqual({})
  }, 20000)

  it('keep a change from the point they begin at: the form before is as it was', async () => {
    const { backend, user } = await open()
    await addForm(user)
    await area(user, 'Face')
    expect(tile('head', 'Oval')).toHaveAttribute('aria-pressed', 'true')
    await user.click(tile('head', 'Round'))
    await user.click(save())
    await waitFor(() => expect(puts(backend)).toHaveLength(1))
    const saved = lastPut(backend)
    expect(saved.states.find(s => s.at === 'c2')?.changes).toEqual({ 'face-shape': { parts: { head: ['head.round'] } } })
    expect(saved.creatorLook ?? null).toBeNull()
    // From the start, the face is as it was; in the form, it is the one chosen there.
    await toLineup(user)
    await openForm(user)
    await area(user, 'Face')
    expect(tile('head', 'Oval')).toHaveAttribute('aria-pressed', 'true')
    await toLineup(user)
    await openForm(user, 'Second')
    await area(user, 'Face')
    expect(tile('head', 'Round')).toHaveAttribute('aria-pressed', 'true')
  }, 20000)
})

describe('the look in words', () => {
  it('is written beside the figure of a form, while no area is open', async () => {
    const { user } = await open()
    await openForm(user)
    const words = within(screen.getByRole('region', { name: 'This form in words' }))
    expect(words.getByText(/^Ada is an adult, with .* skin, .* eyes and .* hair\. Wears /)).toBeInTheDocument()
    await area(user, 'Hair')
    expect(screen.queryByRole('region', { name: 'This form in words' })).toBeNull()
  })
}, 20000)

describe('worn items in the look', () => {
  it('wears an item tied to an accessory while they have it, and not once it is given away', async () => {
    const bag: ItemDoc = {
      ...newItem('i_bag', { name: "Courier's satchel" }, 0), wornAs: 'accessory.bag', color: '#4a3121',
      holdings: [{ id: 'h1', holders: ['char:chr_a'], at: '', note: '', amount: null }, { id: 'h2', holders: ['char:chr_b'], at: 'c2', note: '', amount: null }],
    }
    charactersBackend([ada(), bram(), cleo()], path => (path.endsWith('/items/all') || path.endsWith('/items') ? [bag] : {}))
    render(<CharactersConsole projectId="p1" outline={OUTLINE} />)
    const user = userEvent.setup()
    await openForm(user)
    const words = () => within(screen.getByRole('region', { name: 'This form in words' }))
    // From the start they have it: it is drawn on the figure and said in words, and the accessories say whose it is.
    expect(await words().findByText(/shoulder bag/)).toBeInTheDocument()
    await area(user, 'Accessories')
    expect(await within(await screen.findByRole('region', { name: 'Worn items' })).findByText("The shoulder bag is Courier's satchel: worn here, while they have it.")).toBeInTheDocument()
    // at the first chapter the inventory has it, tagged as worn
    await area(user, 'Inventory')
    const at = await screen.findByRole('combobox', { name: 'Inventory at' })
    await user.selectOptions(at, 'c1')
    expect(await within(at.closest('section')!).findByText('Worn')).toBeInTheDocument()
    // A form that begins at the second chapter, where it has been given away.
    await user.click(screen.getByRole('button', { name: 'Back to the lineup' }))
    await addForm(user)
    expect(screen.getByRole('combobox', { name: 'Where this form begins' })).toHaveValue('c2')
    expect(words().queryByText(/shoulder bag/)).toBeNull()
    await area(user, 'Accessories')
    expect(await within(await screen.findByRole('region', { name: 'Worn items' })).findByText("The shoulder bag is Courier's satchel: not worn here, since they do not have it.")).toBeInTheDocument()
  })
}, 20000)
