import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CharacterDoc, CharacterState, CreatorLook, OutlineNode, PlotNode, PlotPlacement } from '../../../../../api/types'
import { newCharacter } from '../../../../../designSystem/mockCharacters'
import { getKv } from '../../../../../settings/settingsStore'
import { charactersBackend } from '../../../../../test/charactersBackend'
import { makeWorkspace } from '../../../../../test/makeWorkspace'
import { outlineNode, plotNode } from '../../../../../test/workspaceBackend'
import CharactersConsole from '../CharactersConsole'
import { choose, defaultLook, setColour } from '../creator/look'
import { starterLibrary } from '../creator/starterSet'
import { areaWords } from '../creator/words'
import { storyPoints } from '../story'
import { AREAS, LOOK_AREAS, areaOf, areasIn, fieldId, sameIn, setId } from './areas'
import { SILHOUETTES_KEY } from './CharacterSheet'
import { editForm } from './forms'
import { seeded } from './rolls'

// A character's sheet (R3), in the Characters console as the Plot shows it for one character: the lineup of their forms and of the cast, a form opened (the
// figure with its areas, an area's tools and what the story has of it), and what the sheet asks of the workspace.

// (A form opened draws the figure, large, and a picture for every choice of the area that is open: slow in jsdom.)
vi.setConfig({ testTimeout: 30000 })

const lib = starterLibrary()
const OUTLINE: OutlineNode[] = [
  outlineNode('book', 'book', null, 'Book'),
  outlineNode('ch1', 'chapter', 'book', 'Landfall', 0), outlineNode('sc1', 'scene', 'ch1', 'On the quay'),
  outlineNode('ch2', 'chapter', 'book', 'The wreck', 1), outlineNode('ch3', 'chapter', 'book', 'Adrift', 2), outlineNode('ch4', 'chapter', 'book', 'Home', 3),
]
const points = storyPoints(OUTLINE)
// Ada: shoulder-length auburn hair, green eyes, a long coat; no beard, no marks.
const BASE: CreatorLook = { ...defaultLook(), parts: { ...defaultLook().parts, hair: ['hair.shoulderwavy'], outer: ['outer.longcoat'] }, colours: { skin: '#e3b792', hair: '#8a3b1e', eyes: '#4f7a4a' }, partColours: { 'outer.longcoat': '#2f4a5a' } }
const form = (id: string, at: string, extra: Partial<CharacterState> = {}): CharacterState => ({ id, at, storyTime: '', mood: '', goal: '', where: '', note: '', inventory: [], portrait: null, creatorLook: null, name: '', outside: false, changes: {}, ...extra })
const ada = (states: CharacterState[] = [], over: Partial<CharacterDoc> = {}): CharacterDoc => ({ ...newCharacter('chr_ada', { name: 'Ada Marsh', creatorLook: BASE }, 0), states, ...over })
const bram = (): CharacterDoc => newCharacter('chr_b', { name: 'Bram Quill', creatorLook: { ...defaultLook(), body: { ...defaultLook().body, cm: 192 } } }, 1)
// Ada with a form at chapter 2 (her hair cropped, a scar) and one at chapter 4 (grey hair); `wreck` is the first of them alone.
const wreck = (): CharacterDoc => editForm(ada([form('s1', 'ch2', { name: 'After the wreck' })]), points, 's1', l => choose(choose(l, 'hair', 'hair.crop'), 'marks', 'marks.scar'))
const story = (): CharacterDoc => editForm({ ...wreck(), states: [form('s2', 'ch4'), ...wreck().states] }, points, 's2', l => setColour(l, 'hair', '#8d8f93'))

// ---- the workspace: the plot's side of the sheet ----
const on = (targetId: string, extra: Partial<PlotPlacement> = {}): PlotPlacement => ({ id: `at-${targetId}`, targetId, paragraphIndex: null, awareness: null, ...extra })
// The Character element with every built-in area as a field in its fieldset, and Ada's plotline under it.
const ELEMENT = plotNode('el-character', 'element', null, 'Character', {
  element: 'character', customFieldSets: [...new Set(AREAS.map(a => a.set))].map(s => ({ id: setId(s), name: s, locked: true })),
  customFieldDefs: AREAS.map(a => ({ id: fieldId(a.id), name: a.name, setId: setId(a.set), locked: true })),
})
const LINE = plotNode('line', 'plotline', 'el-character', 'Ada Marsh', { characterId: 'chr_ada', keywords: ['The Navigator'] })
let made = 0
// A plotpoint of the look in an area (its words as the look says them), and one the writer wrote.
const lookPoint = (areaId: string, over: Partial<PlotNode> = {}, formId = '', look: CreatorLook = BASE): PlotNode =>
  plotNode(`look-${areaId}-${(made += 1)}`, 'plotpoint', 'line', areaWords(lib, look, areaId).title, { fieldId: fieldId(areaId), order: made, trait: { form: formId, made: true }, ...over })
const written = (areaId: string, title: string, formId = '', over: Partial<PlotNode> = {}): PlotNode =>
  plotNode(`own-${areaId}-${(made += 1)}`, 'plotpoint', 'line', title, { fieldId: fieldId(areaId), order: made, trait: { form: formId }, ...over })
function workspace(points: PlotNode[] = [], o: { areasOff?: string[]; line?: PlotNode } = {}) {
  const line = o.line ?? LINE
  const nodes = [ELEMENT, line, ...points]
  const children = new Map<string | null, PlotNode[]>()
  for (const n of nodes) children.set(n.parentId, [...(children.get(n.parentId) ?? []), n])
  for (const list of children.values()) list.sort((a, b) => a.order - b.order)
  const calls = {
    addPlotKeyword: vi.fn(), removePlotKeyword: vi.fn(), setCharacterAreasOff: vi.fn(async () => {}), addSheetPoint: vi.fn(() => 'fresh'),
    setPlotTrait: vi.fn(), updatePlotValue: vi.fn(), removePlotValue: vi.fn(), setPlotTime: vi.fn(),
  }
  const w = makeWorkspace({
    activeProjectId: 'p1', activeProject: { settings: { timeSystems: [], characterAreasOff: o.areasOff } }, outlineNodes: OUTLINE, plotNodes: nodes,
    plotNodeById: new Map(nodes.map(n => [n.id, n])), plotChildrenByParentId: children, highlightedPointId: null, projectHue: 200, ...calls,
  })
  return { w, line, calls }
}

// ---- the page ----
type User = ReturnType<typeof userEvent.setup>
interface Options { cast?: CharacterDoc[]; outline?: OutlineNode[]; plot?: ReturnType<typeof workspace> }
async function open(o: Options = {}) {
  const cast = o.cast ?? [ada(), bram()]
  const backend = charactersBackend(cast)
  const onOpenCharacter = vi.fn()
  const view = render(<CharactersConsole projectId="p1" characterId={cast[0].id} outline={o.outline ?? OUTLINE} w={o.plot?.w} line={o.plot?.line} onOpenCharacter={onOpenCharacter} />)
  await screen.findByRole('group', { name: `${cast[0].name}: the forms, in the story's order` })
  const user = userEvent.setup()
  // The character as the server has it after a Save.
  const saved = async (): Promise<CharacterDoc> => {
    const before = backend.of('PUT').length
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(backend.of('PUT').length).toBe(before + 1))
    return backend.cast.get(cast[0].id)!
  }
  return { ...view, backend, user, onOpenCharacter, saved }
}
const lineup = (name = 'Ada Marsh') => screen.getByRole('group', { name: `${name}: the forms, in the story's order` })
const forms = () => within(lineup()).getAllByRole('button').map(b => b.getAttribute('aria-label'))
const caption = (formName: string) => within(within(lineup()).getByRole('button', { name: `Open ${formName}` }).closest('.shStood') as HTMLElement)
const openForm = async (user: User, formName: string) => { await user.click(within(lineup()).getByRole('button', { name: `Open ${formName}` })); await screen.findByRole('button', { name: 'Back to the lineup' }) }
const tag = (name: string) => screen.getByRole('button', { name: `${name}, on the figure` })
const tags = () => within(screen.getByRole('group', { name: /: the areas on the figure$/ })).getAllByRole('button').map(b => b.getAttribute('aria-label')!.replace(', on the figure', ''))
const beside = () => within(screen.getByRole('region', { name: 'Areas with no place on the figure' }))
const panel = (name: string) => within(screen.getByRole('region', { name }))
const begins = () => screen.getByRole('combobox', { name: 'Where this form begins' })
const area = (id: string) => areaOf(id)!

afterEach(() => { vi.restoreAllMocks() })

describe('the lineup of a character\'s forms', () => {
  it('lists the forms as buttons, in the story\'s order, the ones outside the story last', async () => {
    const doc = story()
    await open({ cast: [{ ...doc, states: [form('s3', '', { name: 'At nine', outside: true }), ...doc.states] }, bram()] })
    expect(forms()).toEqual(['Open At the start', 'Open After the wreck', 'Open Home', 'Open At nine'])
  })

  it('names a form by its own name, else by where it begins', async () => {
    await open({ cast: [ada([form('s1', 'ch3'), form('s2', 'sc1', { name: 'On the quay, soaked' }), form('s3', '', { outside: true })])] })
    expect(forms()).toEqual(['Open At the start', 'Open On the quay, soaked', 'Open Adrift', 'Open Outside the story'])
  })

  it('says under each form its name, its age and the areas it changes', async () => {
    await open({ cast: [story()] })
    expect(caption('At the start').getByText('At the start')).toBeInTheDocument()
    expect(caption('At the start').getByText('adult')).toBeInTheDocument()
    expect(caption('At the start').getByText('Every area')).toBeInTheDocument()
    const chips = (name: string) => [...(caption(name).getByText(name).closest('.shCap') as HTMLElement).querySelectorAll('.shChips i')].map(i => i.textContent)
    expect(chips('After the wreck')).toEqual(['Marks', 'Hairstyle'])
    expect(chips('Home')).toEqual(['Hair colour'])
  })

  it('says the age typed for the character under their first form', async () => {
    const doc = ada()
    await open({ cast: [{ ...doc, profile: { ...doc.profile, age: '29' } }] })
    expect(caption('At the start').getByText('age 29')).toBeInTheDocument()
  })

  it('says of a form that changes nothing of the look that it does not', async () => {
    await open({ cast: [ada([form('s1', 'ch2', { name: 'Wary' })])] })
    expect(caption('Wary').getByText('Nothing of the look')).toBeInTheDocument()
  })

  it('names three of the areas a form changes and counts the rest', async () => {
    const doc = editForm(ada([form('s1', 'ch2', { name: 'Disguised' })]), points, 's1', l => setColour(setColour(choose(choose(choose(l, 'hair', 'hair.crop'), 'outer', null), 'marks', 'marks.scar'), 'hair', '#111111'), 'eyes', '#3f5d73'))
    await open({ cast: [doc] })
    const chips = [...(caption('Disguised').getByText('Disguised').closest('.shCap') as HTMLElement).querySelectorAll('.shChips i')].map(i => i.textContent)
    expect(chips).toEqual(['Eyes', 'Marks', 'Hairstyle', '+2'])
  })

  it('says of a form outside the story that it is', async () => {
    await open({ cast: [ada([form('s1', '', { name: 'At nine', outside: true })])] })
    expect(caption('At nine').getByText(/outside the story$/)).toBeInTheDocument()
    expect(caption('At the start').queryByText(/outside the story$/)).not.toBeInTheDocument()
  })

  it('draws each form as a figure in its button', async () => {
    await open({ cast: [story()] })
    for (const button of within(lineup()).getAllByRole('button')) expect(button.querySelectorAll('svg path').length).toBeGreaterThan(20)
  })

  it('says how to go on: with one form, and with several', async () => {
    const one = await open({ cast: [ada()] })
    expect(screen.getByText(/^One form so far\. Press it to open it/)).toBeInTheDocument()
    one.unmount()
    await open({ cast: [story()] })
    expect(screen.getByText(/^Press a form to open it\. Under the floor, each area that changes across the chapters/)).toBeInTheDocument()
  })

  it('has a row under the floor for each area that changes', async () => {
    const { container } = await open({ cast: [story()] })
    expect([...container.querySelectorAll('.shRowName')].map(t => t.textContent)).toEqual(['Marks', 'Hairstyle', 'Hair colour'])
    expect(container.querySelectorAll('.shBar--said')).toHaveLength(0)
  })

  it('has no rows for a character with one form', async () => {
    const { container } = await open({ cast: [ada()] })
    expect(container.querySelectorAll('.shRowName')).toHaveLength(0)
  })

  it('fills a row where the story says it, when the plot is at hand', async () => {
    const doc = story()
    const plot = workspace([lookPoint('hair-colour', { placements: [on('ch2')] })])
    const { container } = await open({ cast: [doc], plot })
    expect(container.querySelectorAll('.shBar--said')).toHaveLength(1)
  })

  it('outlines a row, and does not fill it, where its plotpoint is placed but the reader is not told', async () => {
    const plot = workspace([lookPoint('hair-colour', { placements: [on('ch2', { readerKnows: false })] })])
    const { container } = await open({ cast: [story()], plot })
    expect(container.querySelectorAll('.shBar--hidden')).toHaveLength(1)
    expect(container.querySelectorAll('.shBar--said')).toHaveLength(0)
    const titles = [...container.querySelectorAll('.shBar title')].map(t => t.textContent)
    expect(titles).toContain('Hair colour: Auburn hair (placed where it is outlined; the reader is not told yet)')
  })

  it('says on each bar, for the pointer, what the look is there and whether the story says it', async () => {
    const plot = workspace([lookPoint('hair-colour', { placements: [on('ch2')] })])
    const { container } = await open({ cast: [story()], plot })
    const titles = [...container.querySelectorAll('.shBar title')].map(t => t.textContent)
    expect(titles).toContain('Hair colour: Auburn hair (in the story where it is filled)')
    expect(titles).toContain('Hair colour: Grey hair (not placed in the story yet)')
    expect(titles).toContain('Marks: A scar (not placed in the story yet)')
  })

  it('says of a form with no point of the story that it has no chapter yet, after a line', async () => {
    const { container } = await open({ cast: [ada([form('s1', 'ch2', { name: 'After the wreck' }), form('s2', '', { name: 'Some day' })])] })
    expect(forms()).toEqual(['Open At the start', 'Open After the wreck', 'Open Some day'])
    expect(caption('Some day').getByText(/no chapter yet$/)).toBeInTheDocument()
    expect(caption('After the wreck').queryByText(/no chapter yet$/)).not.toBeInTheDocument()
    expect(container.querySelectorAll('.shDivide')).toHaveLength(1)
  })

  it('draws a line before the forms outside the story, and none when every form is in it', async () => {
    const inside = await open({ cast: [story()] })
    expect(inside.container.querySelectorAll('.shDivide')).toHaveLength(0)
    inside.unmount()
    const { container } = await open({ cast: [ada([form('s1', 'ch2'), form('s2', '', { name: 'Some day' }), form('s3', '', { name: 'At nine', outside: true })])] })
    expect(container.querySelectorAll('.shDivide')).toHaveLength(2)
  })

  it('heads a column with its chapter where a form begins, and with its number alone elsewhere', async () => {
    const { container } = await open({ cast: [story()] })
    expect([...container.querySelectorAll('.shColName')].map(t => t.textContent)).toEqual(['Chapter 1', 'Chapter 2', '3', 'Chapter 4'])
    expect([...container.querySelectorAll('.shCol title')].map(t => t.textContent)).toEqual(['Chapter 1: Landfall', 'Chapter 2: The wreck', 'Chapter 3: Adrift', 'Chapter 4: Home'])
  })
})

describe('opening a character made before the sheet', () => {
  // Her form of before holds a whole copy of the look, with the hair cropped.
  const old = (): CharacterDoc => ada([form('s1', 'ch2', { name: 'After the wreck', mood: 'wary', creatorLook: choose(BASE, 'hair', 'hair.crop') })])

  it('turns a form\'s whole copy of the look into what it changes, and saves it so', async () => {
    const { saved } = await open({ cast: [old()] })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled())
    const doc = await saved()
    expect(doc.states).toHaveLength(1)
    expect(doc.states[0].changes).toEqual({ hairstyle: { parts: { hair: ['hair.crop'] } } })
    expect(doc.states[0].creatorLook).toBeNull()
    expect(doc.states[0]).toMatchObject({ id: 's1', at: 'ch2', name: 'After the wreck', mood: 'wary' })
    // Her own look is as it was.
    expect(doc.creatorLook).toEqual(BASE)
  })

  it('shows the form as changing only what differed', async () => {
    await open({ cast: [old()] })
    await waitFor(() => expect(caption('After the wreck').getByText('Hairstyle')).toBeInTheDocument())
    expect([...(caption('After the wreck').getByText('After the wreck').closest('.shCap') as HTMLElement).querySelectorAll('.shChips i')].map(i => i.textContent)).toEqual(['Hairstyle'])
  })

  it('has nothing to save for a character whose forms already hold only changes', async () => {
    await open({ cast: [wreck()] })
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })
})

describe('the tools above the lineup', () => {
  it('rename the character from the name box', async () => {
    const { user, saved } = await open({ cast: [ada()] })
    const name = screen.getByRole('textbox', { name: 'Name of the character' })
    expect(name).toHaveValue('Ada Marsh')
    await user.clear(name)
    await user.type(name, 'Ada Quill{Enter}')
    await user.tab()
    await screen.findByRole('group', { name: 'Ada Quill: the forms, in the story\'s order' })
    expect((await saved()).name).toBe('Ada Quill')
  })

  it('carry what the console puts at the end of the row: the sheet saved as a picture', async () => {
    await open({ cast: [ada()] })
    expect(screen.getByRole('button', { name: 'Save the character sheet as an image' })).toBeInTheDocument()
  })

  describe('A form', () => {
    const add = (user: User) => user.click(screen.getByRole('button', { name: 'A form' }))

    it('adds a form at the chapter after the last form\'s, and opens it', async () => {
      const { user, saved } = await open({ cast: [wreck()] })
      await add(user)
      // It is open: it has a name to give and a place to begin.
      expect(await screen.findByRole('textbox', { name: 'The name of this form' })).toHaveValue('')
      expect(begins()).toHaveValue('ch3')
      const doc = await saved()
      expect(doc.states.map(s => [s.id, s.at, !!s.outside])).toEqual([['s1', 'ch2', false], ['s2', 'ch3', false]])
      expect(doc.states[1].changes).toEqual({})
      await user.click(screen.getByRole('button', { name: 'Back to the lineup' }))
      expect(forms()).toEqual(['Open At the start', 'Open After the wreck', 'Open Adrift'])
    })

    it('adds the first later form at the second chapter', async () => {
      const { user } = await open({ cast: [ada()] })
      await add(user)
      await screen.findByRole('textbox', { name: 'The name of this form' })
      expect(begins()).toHaveValue('ch2')
    })

    it('adds a form at the last chapter when the last form is already there', async () => {
      const { user, saved } = await open({ cast: [story()] })
      await add(user)
      await screen.findByRole('textbox', { name: 'The name of this form' })
      expect(begins()).toHaveValue('ch4')
      expect((await saved()).states.map(s => s.at).sort()).toEqual(['ch2', 'ch4', 'ch4'])
    })

    it('adds a form outside the story when the story has no chapters', async () => {
      const { user, saved } = await open({ cast: [ada()], outline: [] })
      await add(user)
      await screen.findByRole('textbox', { name: 'The name of this form' })
      const doc = await saved()
      expect(doc.states.map(s => [s.at, s.outside])).toEqual([['', true]])
    })
  })

  describe('Silhouettes', () => {
    const chip = () => screen.getByRole('button', { name: 'Silhouettes' })

    it('draws every figure in one flat colour, and back', async () => {
      const { user } = await open({ cast: [story()] })
      expect(chip()).toHaveAttribute('aria-pressed', 'false')
      expect(lineup()).not.toHaveClass('shLineup--one')
      await user.click(chip())
      expect(chip()).toHaveAttribute('aria-pressed', 'true')
      expect(lineup()).toHaveClass('shLineup--one')
      for (const button of within(lineup()).getAllByRole('button')) expect(new Set([...button.querySelectorAll('svg path')].map(p => p.getAttribute('fill')))).toEqual(new Set(['currentColor']))
      await user.click(chip())
      expect(lineup()).not.toHaveClass('shLineup--one')
    })

    it('is kept for the writer, and is on again the next time a sheet is shown', async () => {
      const first = await open({ cast: [story()] })
      await first.user.click(chip())
      expect(getKv(SILHOUETTES_KEY)).toBe(true)
      first.unmount()
      await open({ cast: [story()] })
      expect(chip()).toHaveAttribute('aria-pressed', 'true')
      expect(lineup()).toHaveClass('shLineup--one')
    })

    it('leaves out the callouts of small marks while it is on', async () => {
      const { container, user } = await open({ cast: [story()] })
      // The scar of the later forms is pointed out.
      expect([...container.querySelectorAll('.shCallText')].map(t => t.textContent)).toEqual(['scar', 'scar'])
      await user.click(chip())
      expect(container.querySelectorAll('.shCallText')).toHaveLength(0)
    })
  })

  describe('The cast', () => {
    const who = () => within(screen.getByRole('group', { name: 'Who stands in the lineup' }))
    const cast = () => screen.getByRole('group', { name: 'The cast at this point of the story' })

    it('shows the character\'s own forms until it is pressed', async () => {
      await open()
      expect(who().getByRole('button', { name: 'Their forms' })).toHaveAttribute('aria-pressed', 'true')
      expect(who().getByRole('button', { name: 'The cast' })).toHaveAttribute('aria-pressed', 'false')
      expect(screen.queryByRole('group', { name: 'The cast at this point of the story' })).not.toBeInTheDocument()
    })

    it('shows everyone of the cast, each by name with their height', async () => {
      const { user } = await open()
      await user.click(who().getByRole('button', { name: 'The cast' }))
      await waitFor(() => expect(within(cast()).getAllByRole('button').map(b => b.getAttribute('aria-label'))).toEqual(['Open Ada Marsh', 'Open Bram Quill']))
      expect(screen.queryByRole('group', { name: 'Ada Marsh: the forms, in the story\'s order' })).not.toBeInTheDocument()
      const bramCap = within(cast()).getByRole('button', { name: 'Open Bram Quill' }).closest('.shStood') as HTMLElement
      expect(within(bramCap).getByText(/192 cm$/)).toBeInTheDocument()
      expect(screen.getByText('Everyone as they are at this point of the story. Press someone to open them.')).toBeInTheDocument()
      // The open character is the one marked.
      expect(within(cast()).getByRole('button', { name: 'Open Ada Marsh' })).toHaveAttribute('aria-pressed', 'true')
      expect(within(cast()).getByRole('button', { name: 'Open Bram Quill' })).toHaveAttribute('aria-pressed', 'false')
    })

    it('asks to open another character when they are pressed', async () => {
      const { user, onOpenCharacter } = await open()
      await user.click(who().getByRole('button', { name: 'The cast' }))
      await user.click(await within(cast()).findByRole('button', { name: 'Open Bram Quill' }))
      expect(onOpenCharacter).toHaveBeenCalledTimes(1)
      expect(onOpenCharacter).toHaveBeenCalledWith('chr_b')
    })

    it('opens the character\'s own first form when they are pressed themselves', async () => {
      const { user, onOpenCharacter } = await open()
      await user.click(who().getByRole('button', { name: 'The cast' }))
      await user.click(await within(cast()).findByRole('button', { name: 'Open Ada Marsh' }))
      expect(await screen.findByRole('button', { name: 'Back to the lineup' })).toBeInTheDocument()
      expect(screen.getByText('At the start')).toBeInTheDocument()
      expect(onOpenCharacter).not.toHaveBeenCalled()
    })

    it('can be asked for the cast at a point of the story', async () => {
      const { user } = await open()
      expect(screen.queryByRole('combobox', { name: 'The cast at' })).not.toBeInTheDocument()
      await user.click(who().getByRole('button', { name: 'The cast' }))
      const at = screen.getByRole('combobox', { name: 'The cast at' })
      expect(at).toHaveValue('')
      expect(within(at).getByRole('option', { name: 'From the start' })).toBeInTheDocument()
      expect(within(at).getByRole('option', { name: 'At Book > The wreck' })).toBeInTheDocument()
    })

    it('shows the open character as they are being edited, before a Save', async () => {
      const { user } = await open()
      const name = screen.getByRole('textbox', { name: 'Name of the character' })
      await user.clear(name)
      await user.type(name, 'Ada Quill')
      await user.tab()
      await user.click(who().getByRole('button', { name: 'The cast' }))
      await waitFor(() => expect(within(cast()).getAllByRole('button').map(b => b.getAttribute('aria-label'))).toEqual(['Open Ada Quill', 'Open Bram Quill']))
    })
  })

  describe('Brainstorm and Readers\u2019 versions', () => {
    it('opens brainstorming on the first form, and comes back to the lineup', async () => {
      const { user } = await open({ cast: [wreck()] })
      await user.click(screen.getByRole('button', { name: 'Brainstorm' }))
      expect(screen.getByText('Brainstorming Ada Marsh')).toBeInTheDocument()
      expect(screen.getAllByRole('button', { name: /^Take candidate \d whole$/ })).toHaveLength(6)
      await user.click(screen.getByRole('button', { name: 'Back' }))
      expect(forms()).toEqual(['Open At the start', 'Open After the wreck'])
    })

    it('gives the character the candidate that is taken', async () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.4242)
      const { user, saved } = await open({ cast: [ada()] })
      await user.click(screen.getByRole('button', { name: 'Brainstorm' }))
      await user.click(screen.getByRole('button', { name: 'Take candidate 2 whole' }))
      const doc = await saved()
      expect(doc.creatorLook).not.toEqual(BASE)
      expect([doc.creatorLook!.pose, doc.creatorLook!.tile]).toEqual([BASE.pose, BASE.tile])
      expect(doc.states).toEqual([])
    })

    it('takes a candidate as one step, which Undo takes back', async () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.4242)
      const { user, saved } = await open({ cast: [ada()] })
      await user.click(screen.getByRole('button', { name: 'Brainstorm' }))
      await user.click(screen.getByRole('button', { name: 'Take candidate 2 whole' }))
      expect((await saved()).creatorLook).not.toEqual(BASE)
      await user.click(screen.getByRole('button', { name: 'Undo' }))
      expect((await saved()).creatorLook).toEqual(BASE)
    })

    it('opens the readers\' versions, and comes back to the lineup', async () => {
      const { user } = await open({ cast: [wreck()] })
      await user.click(screen.getByRole('button', { name: 'Readers\u2019 versions' }))
      expect(screen.getByText('Readers\u2019 versions of Ada Marsh')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Back to the lineup' }))
      expect(forms()).toEqual(['Open At the start', 'Open After the wreck'])
    })

    it('takes a reader\'s version over as a new form outside the story, opened to work from', async () => {
      const { user, saved } = await open({ cast: [ada()] })
      await user.click(screen.getByRole('button', { name: 'Readers\u2019 versions' }))
      await user.click(screen.getByRole('button', { name: 'Take reader 2\u2019s version over' }))
      expect(await screen.findByRole('textbox', { name: 'The name of this form' })).toHaveValue('A reader\u2019s version')
      expect(begins()).toHaveValue('')
      const doc = await saved()
      expect(doc.states).toHaveLength(1)
      expect(doc.states[0]).toMatchObject({ name: 'A reader\u2019s version', outside: true, at: '' })
      const changes = doc.states[0].changes ?? {}
      expect(Object.keys(changes).length).toBeGreaterThan(3)
      // What is the same in every reader's version is not a change of the form: the body, and no beard or limb that ends.
      for (const same of ['build', 'height', 'age', 'limbs', 'facial-hair']) expect(Object.keys(changes)).not.toContain(same)
      // Her own look is not touched.
      expect(doc.creatorLook).toEqual(BASE)
    })
  })
})

describe('a form opened', () => {
  it('shows the first form as the character\'s own look: no name to give, no beginning, nothing to delete', async () => {
    const { user } = await open({ cast: [wreck()] })
    await openForm(user, 'At the start')
    expect(screen.getByText('At the start')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'The name of this form' })).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Where this form begins' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Delete the form/ })).not.toBeInTheDocument()
    expect(screen.queryByText('About this form')).not.toBeInTheDocument()
  })

  it('shows the general areas on the figure, and lists beside it the ones with no place there', async () => {
    const { user } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    expect(screen.getByRole('group', { name: 'Ada Marsh, At the start: the areas on the figure' })).toBeInTheDocument()
    expect(tags()).toEqual(['Body', 'Hair', 'Face', 'Clothes'])
    for (const name of tags()) expect(tag(name)).toHaveAttribute('aria-pressed', 'false')
    expect(beside().getAllByRole('button').map(b => b.textContent)).toEqual(['Accessories', 'Pose and emotion', 'Identity', 'Personality', 'Background', 'Manner', 'Story', 'Inventory', 'Relationships', 'Other names'])
    expect(beside().getByText('Press an area on the figure, or one of these, to open it.')).toBeInTheDocument()
  })

  it('says the form in words', async () => {
    const { user } = await open({ cast: [wreck()] })
    await openForm(user, 'After the wreck')
    const words = within(screen.getByRole('region', { name: 'This form in words' }))
    expect(words.getByText(/scar/i)).toBeInTheDocument()
  })

  it('goes back to the lineup', async () => {
    const { user } = await open({ cast: [wreck()] })
    await openForm(user, 'After the wreck')
    expect(screen.queryByRole('group', { name: 'Ada Marsh: the forms, in the story\'s order' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back to the lineup' }))
    expect(forms()).toEqual(['Open At the start', 'Open After the wreck'])
  })

  it('gives a later form its name, and the lineup follows', async () => {
    const { user, saved } = await open({ cast: [ada([form('s1', 'ch3')])] })
    await openForm(user, 'Adrift')
    const name = screen.getByRole('textbox', { name: 'The name of this form' })
    expect(name).toHaveValue('')
    // (Until it has a name it is called by where it begins.)
    expect(name).toHaveAttribute('placeholder', 'Adrift')
    await user.type(name, 'Thin')
    expect(name).toHaveValue('Thin')
    expect(screen.getByRole('group', { name: 'Ada Marsh, Thin: the areas on the figure' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back to the lineup' }))
    expect(forms()).toEqual(['Open At the start', 'Open Thin'])
    expect((await saved()).states[0].name).toBe('Thin')
  })

  it('shows where a later form begins, and moves it to another point of the story', async () => {
    const { user, saved } = await open({ cast: [wreck()] })
    await openForm(user, 'After the wreck')
    expect(begins()).toHaveValue('ch2')
    expect(within(begins()).getAllByRole('option').map(o => o.textContent)).toEqual(['Outside the story', 'Book > Landfall', 'Book > Landfall > On the quay', 'Book > The wreck', 'Book > Adrift', 'Book > Home', 'A moment\u2026'])
    await user.selectOptions(begins(), 'ch4')
    expect(begins()).toHaveValue('ch4')
    expect((await saved()).states[0]).toMatchObject({ id: 's1', at: 'ch4', outside: false })
  })

  it('puts a form outside the story, and back into it', async () => {
    const { user, saved } = await open({ cast: [wreck()] })
    await openForm(user, 'After the wreck')
    await user.selectOptions(begins(), 'Outside the story')
    expect(begins()).toHaveValue('')
    expect((await saved()).states[0]).toMatchObject({ id: 's1', at: '', outside: true })
    await user.click(screen.getByRole('button', { name: 'Back to the lineup' }))
    expect(caption('After the wreck').getByText(/outside the story$/)).toBeInTheDocument()
    await openForm(user, 'After the wreck')
    await user.selectOptions(begins(), 'sc1')
    expect((await saved()).states[0]).toMatchObject({ id: 's1', at: 'sc1', outside: false })
  })

  it('keeps what a form outside the story changes when it is put there', async () => {
    const { user, saved } = await open({ cast: [wreck()] })
    await openForm(user, 'After the wreck')
    await user.selectOptions(begins(), 'Outside the story')
    expect((await saved()).states[0].changes).toEqual({ hairstyle: { parts: { hair: ['hair.crop'] } }, marks: { parts: { marks: ['marks.scar'] } } })
  })

  it('deletes a later form after it is confirmed, and goes back to the lineup', async () => {
    const { user, saved } = await open({ cast: [wreck()] })
    await openForm(user, 'After the wreck')
    await user.click(screen.getByRole('button', { name: 'Delete the form After the wreck' }))
    const confirm = within(screen.getByRole('group', { name: 'Delete After the wreck?' }))
    await user.click(confirm.getByRole('button', { name: 'Confirm delete' }))
    expect(forms()).toEqual(['Open At the start'])
    expect((await saved()).states).toEqual([])
  })

  it('keeps the form when the deletion is cancelled', async () => {
    const { user } = await open({ cast: [wreck()] })
    await openForm(user, 'After the wreck')
    await user.click(screen.getByRole('button', { name: 'Delete the form After the wreck' }))
    await user.click(screen.getByRole('button', { name: 'Cancel delete' }))
    expect(screen.queryByRole('group', { name: 'Delete After the wreck?' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete the form After the wreck' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('goes back to the lineup when the form that is open is undone', async () => {
    const { user } = await open({ cast: [ada()] })
    await user.click(screen.getByRole('button', { name: 'A form' }))
    await screen.findByRole('textbox', { name: 'The name of this form' })
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(forms()).toEqual(['Open At the start'])
  })

  it('keeps what is said about a later form: how they are, what they want, where they are', async () => {
    const { user, saved } = await open({ cast: [wreck()] })
    await openForm(user, 'After the wreck')
    await user.click(screen.getByText('About this form'))
    await user.type(screen.getByRole('textbox', { name: 'How they are' }), 'Wary')
    await user.type(screen.getByRole('textbox', { name: 'Where they are' }), 'Ashore')
    expect((await saved()).states[0]).toMatchObject({ mood: 'Wary', where: 'Ashore', goal: '', note: '' })
  })

  it('opens brainstorming of the form that is open, and comes back to it', async () => {
    const { user } = await open({ cast: [wreck()] })
    await openForm(user, 'After the wreck')
    await user.click(screen.getByRole('button', { name: 'Brainstorm this form' }))
    expect(screen.getByText('Brainstorming Ada Marsh: After the wreck')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('textbox', { name: 'The name of this form' })).toHaveValue('After the wreck')
  })
})

describe('the areas on the figure', () => {
  const chips = (title: string) => within(screen.getByRole('group', { name: `The areas of ${title}` })).getAllByRole('button').map(b => b.textContent)
  const chip = (title: string, name: string) => within(screen.getByRole('group', { name: `The areas of ${title}` })).getByRole('button', { name })
  const tools = (category: string) => screen.queryByRole('group', { name: `${category} choices` })
  const heading = () => document.querySelector('.shPanelTitle')?.textContent

  it('show the face\'s specific areas when the face is pressed, and a panel with a chip for each', async () => {
    const { user } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    await user.click(tag('Face'))
    expect(tags()).toEqual(['Face shape', 'Brows', 'Eyes', 'Nose', 'Mouth', 'Ears'])
    expect(heading()).toBe('Face')
    expect(chips('Face')).toEqual(['All', 'Face shape', 'Eyes', 'Brows', 'Nose', 'Mouth', 'Ears', 'Marks'])
    expect(chip('Face', 'All')).toHaveAttribute('aria-pressed', 'true')
    // The tools of every area of the face are there.
    for (const category of ['head', 'eyes', 'brows', 'nose', 'mouth', 'ears', 'marks']) expect(tools(category)).toBeInTheDocument()
    // The list of the areas with no place on the figure has made room for the panel.
    expect(screen.queryByRole('region', { name: 'Areas with no place on the figure' })).not.toBeInTheDocument()
  })

  it('give a specific area with nothing drawn a chip but no tag: the marks, until there is one', async () => {
    const { user } = await open({ cast: [wreck()] })
    await openForm(user, 'At the start')
    await user.click(tag('Face'))
    expect(tags()).not.toContain('Marks')
    expect(chips('Face')).toContain('Marks')
    await user.click(screen.getByRole('button', { name: 'Back to the lineup' }))
    // Her later form has a scar.
    await openForm(user, 'After the wreck')
    await user.click(tag('Face'))
    expect(tags()).toContain('Marks')
  })

  it('narrow the tools to the eyes when the eyes are pressed on the figure', async () => {
    const { user } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    await user.click(tag('Face'))
    await user.click(tag('Eyes'))
    expect(tag('Eyes')).toHaveAttribute('aria-pressed', 'true')
    expect(tag('Nose')).toHaveAttribute('aria-pressed', 'false')
    expect(heading()).toBe('Face \u203a Eyes')
    expect(chip('Face', 'Eyes')).toHaveAttribute('aria-pressed', 'true')
    expect(chip('Face', 'All')).toHaveAttribute('aria-pressed', 'false')
    expect(tools('eyes')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Eyes' })).toBeInTheDocument()
    for (const category of ['head', 'brows', 'nose', 'mouth', 'ears', 'marks']) expect(tools(category)).not.toBeInTheDocument()
    // The figure still shows every area of the face, to go to another.
    expect(tags()).toEqual(['Face shape', 'Brows', 'Eyes', 'Nose', 'Mouth', 'Ears'])
  })

  it('narrow them by the panel\'s chip too, and All widens them again', async () => {
    const { user } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    await user.click(tag('Face'))
    await user.click(chip('Face', 'Nose'))
    expect(tag('Nose')).toHaveAttribute('aria-pressed', 'true')
    expect(tools('nose')).toBeInTheDocument()
    expect(tools('eyes')).not.toBeInTheDocument()
    await user.click(chip('Face', 'All'))
    expect(heading()).toBe('Face')
    expect(tools('eyes')).toBeInTheDocument()
    expect(tag('Nose')).toHaveAttribute('aria-pressed', 'false')
  })

  it('go back to the general areas with All areas', async () => {
    const { user } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    expect(screen.queryByRole('button', { name: 'All areas' })).not.toBeInTheDocument()
    await user.click(tag('Face'))
    await user.click(tag('Eyes'))
    await user.click(screen.getByRole('button', { name: 'All areas' }))
    expect(tags()).toEqual(['Body', 'Hair', 'Face', 'Clothes'])
    expect(screen.getByRole('region', { name: 'Areas with no place on the figure' })).toBeInTheDocument()
    expect(document.querySelector('.shPanel')).toBeNull()
  })

  it('show the garments that are worn when the clothes are pressed', async () => {
    const { user } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    await user.click(tag('Clothes'))
    expect(tags()).toEqual(['Outerwear', 'Top', 'Bottoms', 'Shoes'])
    expect(chips('Clothes')).toEqual(['All', 'Top', 'Bottoms', 'Dress', 'Outerwear', 'Shoes', 'Style'])
  })

  it('keep the general areas on the figure for the body, which has no specific areas to show there', async () => {
    const { user } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    await user.click(tag('Body'))
    expect(tags()).toEqual(['Body', 'Hair', 'Face', 'Clothes'])
    expect(tag('Body')).toHaveAttribute('aria-pressed', 'true')
    expect(chips('Body')).toEqual(['All', 'Build', 'Height', 'Age', 'Skin', 'Limbs', 'In words'])
  })

  it('change the first form\'s look with an area\'s tools: the character\'s own', async () => {
    const { user, saved } = await open({ cast: [wreck()] })
    await openForm(user, 'At the start')
    await user.click(tag('Hair'))
    await user.click(tag('Hairstyle'))
    await user.click(within(screen.getByRole('group', { name: 'hair choices' })).getByRole('button', { name: 'Afro' }))
    const doc = await saved()
    expect(doc.creatorLook?.parts.hair).toEqual(['hair.afro'])
    // The later form still changes what it changed.
    expect(doc.states[0].changes).toEqual({ hairstyle: { parts: { hair: ['hair.crop'] } }, marks: { parts: { marks: ['marks.scar'] } } })
  })

  it('change only what a later form changes with an area\'s tools there', async () => {
    const { user, saved } = await open({ cast: [ada([form('s1', 'ch2', { name: 'After the wreck' })])] })
    await openForm(user, 'After the wreck')
    await user.click(tag('Hair'))
    await user.click(tag('Hairstyle'))
    await user.click(within(screen.getByRole('group', { name: 'hair choices' })).getByRole('button', { name: 'Afro' }))
    const doc = await saved()
    expect(doc.creatorLook).toEqual(BASE)
    expect(doc.states[0].changes).toEqual({ hairstyle: { parts: { hair: ['hair.afro'] } } })
    // Changed back to what she had before, the form no longer changes it.
    await user.click(within(screen.getByRole('group', { name: 'hair choices' })).getByRole('button', { name: lib.parts.find(p => p.id === 'hair.shoulderwavy')!.name }))
    expect((await saved()).states[0].changes).toEqual({})
  })
})

describe('the areas with no place on the figure', () => {
  it.each([
    ['Accessories', ['accessory choices']], ['Pose and emotion', ['stance choices', 'emotion choices']],
  ] as const)('open the %s panel with its tools', async (name, groups) => {
    const { user } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    await user.click(beside().getByRole('button', { name }))
    expect(document.querySelector('.shPanelTitle')).toHaveTextContent(name)
    for (const group of groups) expect(screen.getByRole('group', { name: group })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'All areas' })).toBeInTheDocument()
    // The figure keeps its general areas, none of them pressed.
    expect(tags()).toEqual(['Body', 'Hair', 'Face', 'Clothes'])
  })

  it.each([
    ['Identity', ['Role', 'Occupation', 'In a sentence']], ['Personality', ['Personality', 'What they want', 'Why they want it', 'What they fear', 'Their flaw', 'Their strength']],
    ['Background', ['History']], ['Manner', ['Voice', 'Bearing']], ['Story', ['Arc', 'Life events']], ['Inventory', ['Belongings']],
  ] as const)('open the %s panel with its areas of words', async (name, areas) => {
    const { user } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    await user.click(beside().getByRole('button', { name }))
    expect(document.querySelector('.shPanelTitle')).toHaveTextContent(name)
    expect(screen.getByText('In the story')).toBeInTheDocument()
    // (Without the plot at hand, each says where its plotpoints are.)
    for (const a of areas) expect(panel(`${a}, in words`).getByText('Its plotpoints are with the plot.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Roll / })).not.toBeInTheDocument()
  })

  it('open the inventory with what they carry', async () => {
    const { user } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    await user.click(beside().getByRole('button', { name: 'Inventory' }))
    expect(document.querySelector('.shPanelTitle')).toHaveTextContent('Inventory')
    expect(await screen.findByRole('combobox', { name: 'Inventory at' })).toBeInTheDocument()
  })

  it('open the relationships, with the console\'s editor of them', async () => {
    const { user } = await open()
    await openForm(user, 'At the start')
    await user.click(beside().getByRole('button', { name: 'Relationships' }))
    expect(document.querySelector('.shPanelTitle')).toHaveTextContent('Relationships')
    expect(screen.getByRole('button', { name: 'Add a relationship' })).toBeInTheDocument()
    expect(screen.queryByText('In the story')).not.toBeInTheDocument()
  })

  it('open the other names: without the plot at hand, a word on where they are kept', async () => {
    const { user } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    await user.click(beside().getByRole('button', { name: 'Other names' }))
    expect(document.querySelector('.shPanelTitle')).toHaveTextContent('Other names')
    expect(screen.getByText('Other names and titles are kept as the keywords of Ada Marsh\u2019s plotline, in the plot.')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Another name or title' })).not.toBeInTheDocument()
  })

  it('list More of their own when the character\'s plotline has fields of its own', async () => {
    const line = { ...LINE, customFieldDefs: [{ id: 'own-motto', name: 'Motto' }] }
    const plot = workspace([plotNode('motto', 'plotpoint', 'line', 'Measure twice', { fieldId: 'own-motto' })], { line })
    const { user } = await open({ cast: [ada()], plot })
    await openForm(user, 'At the start')
    await user.click(beside().getByRole('button', { name: 'More of their own' }))
    expect(document.querySelector('.shPanelTitle')).toHaveTextContent('More of their own')
    expect(panel('Motto, in the story').getByRole('textbox', { name: 'Motto value title' })).toHaveValue('Measure twice')
    await user.click(screen.getByRole('button', { name: 'Write a plotpoint of Motto for At the start' }))
    expect(plot.calls.addSheetPoint).toHaveBeenCalledWith('line', 'own-motto', '')
  })

  it('do not list More of their own otherwise', async () => {
    const { user } = await open({ cast: [ada()], plot: workspace() })
    await openForm(user, 'At the start')
    expect(beside().queryByRole('button', { name: 'More of their own' })).not.toBeInTheDocument()
  })
})

describe('the dice of a form', () => {
  // (The dice asks Math.random: a seeded one here, so each run rolls the same.)
  const seed = (n: number) => { vi.spyOn(Math, 'random').mockImplementation(seeded(n)) }
  const faceAreas = areasIn('face'), others = (...sets: string[]) => LOOK_AREAS.filter(a => !sets.includes(a.set))
  const same = (a: CreatorLook, b: CreatorLook, areas: typeof LOOK_AREAS) => areas.every(x => sameIn(a, b, x))
  const changed = (a: CreatorLook, b: CreatorLook, areas: typeof LOOK_AREAS) => areas.filter(x => !sameIn(a, b, x)).map(x => x.id)

  it('rolls the face, the hair and the clothes when no area is open, and the body stays', async () => {
    seed(11)
    const { user, saved } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    await user.click(screen.getByRole('button', { name: 'Roll the face, the hair and the clothes (the body stays)' }))
    const look = (await saved()).creatorLook!
    expect(same(look, BASE, [...areasIn('body'), ...areasIn('pose-and-emotion')].filter(a => a.look))).toBe(true)
    expect(look.body).toEqual(BASE.body)
    for (const set of ['face', 'hair', 'clothes']) expect(changed(look, BASE, areasIn(set).filter(a => a.look)).length).toBeGreaterThan(0)
    expect([look.pose, look.tile]).toEqual([BASE.pose, BASE.tile])
  })

  it('rolls only the general area that is open', async () => {
    seed(12)
    const { user, saved } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    await user.click(tag('Face'))
    await user.click(screen.getByRole('button', { name: 'Roll the face' }))
    const look = (await saved()).creatorLook!
    expect(changed(look, BASE, faceAreas).length).toBeGreaterThan(1)
    expect(changed(look, BASE, others('face'))).toEqual([])
  })

  it('rolls only the specific area that is open', async () => {
    seed(13)
    const { user, saved } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    await user.click(tag('Face'))
    await user.click(tag('Eyes'))
    await user.click(screen.getByRole('button', { name: 'Roll the eyes' }))
    const look = (await saved()).creatorLook!
    expect(changed(look, BASE, LOOK_AREAS)).toEqual(['eyes'])
  })

  it('leaves alone a part whose plotpoint is placed in the story, and an area locked by hand', async () => {
    seed(12)
    // Her eyes are said in chapter 1; her nose is locked by hand.
    const plot = workspace([lookPoint('eyes', { placements: [on('ch1')] }), lookPoint('nose', { trait: { form: '', made: true, lock: true } })])
    const { user, saved } = await open({ cast: [ada()], plot })
    await openForm(user, 'At the start')
    await user.click(tag('Face'))
    await user.click(screen.getByRole('button', { name: 'Roll the face' }))
    const look = (await saved()).creatorLook!
    expect(sameIn(look, BASE, area('eyes'))).toBe(true)
    expect(sameIn(look, BASE, area('nose'))).toBe(true)
    // The rest of the face is rolled.
    expect(changed(look, BASE, faceAreas).length).toBeGreaterThan(0)
    expect(changed(look, BASE, faceAreas)).not.toContain('eyes')
    expect(changed(look, BASE, others('face'))).toEqual([])
  })

  it('rolls the same face freely when nothing is placed or locked', async () => {
    seed(12)
    const plot = workspace([lookPoint('eyes'), lookPoint('nose')])
    const { user, saved } = await open({ cast: [ada()], plot })
    await openForm(user, 'At the start')
    await user.click(tag('Face'))
    await user.click(screen.getByRole('button', { name: 'Roll the face' }))
    const look = (await saved()).creatorLook!
    expect(changed(look, BASE, faceAreas)).toEqual(expect.arrayContaining(['eyes', 'nose']))
  })

  it('leaves alone only the parts a placed plotpoint states', async () => {
    seed(13)
    // The story says the colour of her eyes, not their shape.
    const plot = workspace([lookPoint('eyes', { placements: [on('ch1')], trait: { form: '', made: true, stated: ['colour'] } })])
    const { user, saved } = await open({ cast: [ada()], plot })
    await openForm(user, 'At the start')
    await user.click(tag('Face'))
    await user.click(tag('Eyes'))
    await user.click(screen.getByRole('button', { name: 'Roll the eyes' }))
    const look = (await saved()).creatorLook!
    expect(look.colours.eyes).toBe(BASE.colours.eyes)
    expect(look.parts.eyes).not.toEqual(BASE.parts.eyes)
  })

  it('does not count a plotpoint the writer wrote, placed or not', async () => {
    seed(13)
    const plot = workspace([written('eyes', 'A sailor\u2019s squint', '', { placements: [on('ch1')] })])
    const { user, saved } = await open({ cast: [ada()], plot })
    await openForm(user, 'At the start')
    await user.click(tag('Face'))
    await user.click(tag('Eyes'))
    await user.click(screen.getByRole('button', { name: 'Roll the eyes' }))
    expect(sameIn((await saved()).creatorLook!, BASE, area('eyes'))).toBe(false)
  })

  it('rolls a later form\'s own changes, and leaves the character\'s own look alone', async () => {
    seed(14)
    const { user, saved } = await open({ cast: [wreck()] })
    await openForm(user, 'After the wreck')
    await user.click(tag('Hair'))
    await user.click(screen.getByRole('button', { name: 'Roll the hair' }))
    const doc = await saved()
    expect(doc.creatorLook).toEqual(BASE)
    // The scar it had stays; what it changes of the hair is rolled.
    expect(doc.states[0].changes?.marks).toEqual({ parts: { marks: ['marks.scar'] } })
    expect(Object.keys(doc.states[0].changes ?? {}).every(id => id === 'marks' || area(id).set === 'hair')).toBe(true)
    expect(doc.states[0].changes?.hairstyle).not.toEqual({ parts: { hair: ['hair.crop'] } })
  })

  it('leaves alone in a later form what it has from an earlier one whose plotpoint is placed', async () => {
    seed(14)
    // The first form's hair colour is said in chapter 1; the later form does not change it.
    const plot = workspace([lookPoint('hair-colour', { placements: [on('ch1')] })])
    const { user, saved } = await open({ cast: [wreck()], plot })
    await openForm(user, 'After the wreck')
    await user.click(tag('Hair'))
    await user.click(screen.getByRole('button', { name: 'Roll the hair' }))
    const doc = await saved()
    expect(doc.states[0].changes?.['hair-colour']).toBeUndefined()
  })

  it('is not offered for the stance and the emotion, nor for an area of words', async () => {
    const { user } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    expect(screen.getByRole('button', { name: /^Roll / })).toBeInTheDocument()
    await user.click(beside().getByRole('button', { name: 'Pose and emotion' }))
    expect(screen.queryByRole('button', { name: /^Roll / })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'All areas' }))
    await user.click(beside().getByRole('button', { name: 'Identity' }))
    expect(screen.queryByRole('button', { name: /^Roll / })).not.toBeInTheDocument()
  })

  it('says what it rolls and what it leaves alone', async () => {
    const { user } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    await user.click(beside().getByRole('button', { name: 'Accessories' }))
    expect(screen.getByRole('button', { name: 'Roll the accessories' })).toHaveAttribute('title', 'Roll the accessories at random. What is placed in the story or locked by hand is left alone.')
  })

  it('is not offered for the age and the limbs, which a roll leaves as they are', async () => {
    const { user } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    await user.click(tag('Body'))
    const chip = (name: string) => within(screen.getByRole('group', { name: 'The areas of Body' })).getByRole('button', { name })
    expect(screen.getByRole('button', { name: 'Roll the body' })).toBeInTheDocument()
    await user.click(chip('Height'))
    expect(screen.getByRole('button', { name: 'Roll the height' })).toBeInTheDocument()
    await user.click(chip('Age'))
    expect(screen.queryByRole('button', { name: /^Roll / })).not.toBeInTheDocument()
    await user.click(chip('Limbs'))
    expect(screen.queryByRole('button', { name: /^Roll / })).not.toBeInTheDocument()
  })

  it('is not offered for an area of words that stands among the areas of the look', async () => {
    const { user } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    await user.click(tag('Body'))
    await user.click(within(screen.getByRole('group', { name: 'The areas of Body' })).getByRole('button', { name: 'In words' }))
    expect(screen.queryByRole('button', { name: /^Roll / })).not.toBeInTheDocument()
  })

  it('leaves the age and the limbs as they are when the body is rolled', async () => {
    seed(15)
    const look: CreatorLook = { ...BASE, body: { ...BASE.body, age: 'older', limbs: { armR: { at: 'below' } } } }
    const { user, saved } = await open({ cast: [ada([], { creatorLook: look })] })
    await openForm(user, 'At the start')
    await user.click(tag('Body'))
    await user.click(screen.getByRole('button', { name: 'Roll the body' }))
    const rolled = (await saved()).creatorLook!
    expect(rolled.body.age).toBe('older')
    expect(rolled.body.limbs).toEqual({ armR: { at: 'below' } })
    expect(changed(rolled, look, LOOK_AREAS).every(id => area(id).set === 'body')).toBe(true)
    expect(changed(rolled, look, LOOK_AREAS).length).toBeGreaterThan(0)
  })
})

describe('the other names of a character', () => {
  const names = () => panel('Other names of Ada Marsh')
  async function opened(line: PlotNode = LINE) {
    const plot = workspace([], { line })
    const page = await open({ cast: [ada()], plot })
    await openForm(page.user, 'At the start')
    await page.user.click(beside().getByRole('button', { name: 'Other names' }))
    return { ...page, ...plot.calls }
  }

  it('are the keywords of their plotline, each with a way to remove it', async () => {
    await opened({ ...LINE, keywords: ['The Navigator', 'Marsh'] })
    expect(names().getAllByRole('listitem').map(li => li.textContent)).toEqual(['The Navigator', 'Marsh'])
    expect(names().getByRole('button', { name: 'Remove the name Marsh' })).toBeInTheDocument()
  })

  it('say so when there are none yet', async () => {
    await opened({ ...LINE, keywords: [] })
    expect(names().getByText('None yet.')).toBeInTheDocument()
  })

  it('add a name as a keyword of the plotline, and clear the box', async () => {
    const { user, addPlotKeyword } = await opened()
    const box = names().getByRole('textbox', { name: 'Another name or title' })
    expect(names().getByRole('button', { name: 'Add the name' })).toBeDisabled()
    await user.type(box, 'Marsh')
    await user.click(names().getByRole('button', { name: 'Add the name' }))
    expect(addPlotKeyword).toHaveBeenCalledTimes(1)
    expect(addPlotKeyword).toHaveBeenCalledWith('line', 'Marsh')
    expect(box).toHaveValue('')
  })

  it('add a name with Enter', async () => {
    const { user, addPlotKeyword } = await opened()
    await user.type(names().getByRole('textbox', { name: 'Another name or title' }), 'Captain Marsh{Enter}')
    expect(addPlotKeyword).toHaveBeenCalledWith('line', 'Captain Marsh')
  })

  it('add nothing for a name of spaces', async () => {
    const { user, addPlotKeyword } = await opened()
    await user.type(names().getByRole('textbox', { name: 'Another name or title' }), '   {Enter}')
    expect(names().getByRole('button', { name: 'Add the name' })).toBeDisabled()
    expect(addPlotKeyword).not.toHaveBeenCalled()
  })

  it('remove a name from the plotline\'s keywords', async () => {
    const { user, removePlotKeyword } = await opened()
    await user.click(names().getByRole('button', { name: 'Remove the name The Navigator' }))
    expect(removePlotKeyword).toHaveBeenCalledTimes(1)
    expect(removePlotKeyword).toHaveBeenCalledWith('line', 'The Navigator')
  })
})

describe('the areas this project uses', () => {
  const fold = () => within(screen.getByText('Areas this project uses').closest('details') as HTMLElement)
  async function opened(areasOff?: string[]) {
    const plot = workspace([], { areasOff })
    const page = await open({ cast: [ada()], plot })
    await openForm(page.user, 'At the start')
    return { ...page, ...plot.calls }
  }

  it('are not asked where the plot is not at hand', async () => {
    const { user } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    expect(screen.queryByText('Areas this project uses')).not.toBeInTheDocument()
  })

  it('are the general areas of words, each ticked, with their areas under them', async () => {
    const { user } = await opened()
    await user.click(screen.getByText('Areas this project uses'))
    const sets = [...(screen.getByText('Areas this project uses').closest('details') as HTMLElement).querySelectorAll<HTMLElement>('.shUseSet')]
    expect(sets.map(l => l.textContent?.trim())).toEqual(['Identity', 'Personality', 'Background', 'Manner', 'Story', 'Inventory'])
    for (const box of fold().getAllByRole('checkbox')) expect(box).toBeChecked()
    // A general area of several areas lists them; one of a single area does not.
    const under = (name: string) => [...(sets.find(l => l.textContent?.trim() === name)!.parentElement as HTMLElement).querySelectorAll('.shUseAreas label')].map(l => l.textContent?.trim())
    expect(under('Identity')).toEqual(['Role', 'Occupation', 'In a sentence'])
    expect(under('Manner')).toEqual(['Voice', 'Bearing'])
    expect(under('Background')).toEqual([])
    // The areas of the look are always used: they are not asked.
    for (const look of ['Body', 'Face', 'Hair', 'Clothes', 'Accessories', 'Pose and emotion']) expect(sets.map(l => l.textContent?.trim())).not.toContain(look)
  })

  it('tell the project when a general area is unticked', async () => {
    const { user, setCharacterAreasOff } = await opened()
    await user.click(screen.getByText('Areas this project uses'))
    await user.click(fold().getByRole('checkbox', { name: 'Manner' }))
    expect(setCharacterAreasOff).toHaveBeenCalledTimes(1)
    expect(setCharacterAreasOff).toHaveBeenCalledWith([setId('manner')])
  })

  it('tell the project when one area is unticked', async () => {
    const { user, setCharacterAreasOff } = await opened()
    await user.click(screen.getByText('Areas this project uses'))
    await user.click(fold().getByRole('checkbox', { name: 'What they fear' }))
    expect(setCharacterAreasOff).toHaveBeenCalledWith([fieldId('what-they-fear')])
  })

  it('add to what is already left out, and tick an area back in', async () => {
    const { user, setCharacterAreasOff } = await opened([setId('manner'), fieldId('occupation')])
    await user.click(screen.getByText('Areas this project uses'))
    expect(fold().getByRole('checkbox', { name: 'Manner' })).not.toBeChecked()
    expect(fold().getByRole('checkbox', { name: 'Occupation' })).not.toBeChecked()
    // The areas of a general area that is left out are not asked.
    expect(fold().queryByRole('checkbox', { name: 'Voice' })).not.toBeInTheDocument()
    await user.click(fold().getByRole('checkbox', { name: 'Story' }))
    expect(setCharacterAreasOff).toHaveBeenLastCalledWith([setId('manner'), fieldId('occupation'), setId('story')])
    await user.click(fold().getByRole('checkbox', { name: 'Manner' }))
    expect(setCharacterAreasOff).toHaveBeenLastCalledWith([fieldId('occupation')])
    await user.click(fold().getByRole('checkbox', { name: 'Occupation' }))
    expect(setCharacterAreasOff).toHaveBeenLastCalledWith([setId('manner')])
  })

  it('leave a general area the project does not use out of the list beside the figure', async () => {
    await opened([setId('manner'), setId('inventory')])
    expect(beside().getAllByRole('button').map(b => b.textContent)).toEqual(['Accessories', 'Pose and emotion', 'Identity', 'Personality', 'Background', 'Story', 'Relationships', 'Other names'])
  })

  it('leave an area the project does not use out of its general area\'s panel', async () => {
    const { user } = await opened([fieldId('what-they-fear')])
    await user.click(beside().getByRole('button', { name: 'Personality' }))
    expect(within(screen.getByRole('group', { name: 'The areas of Personality' })).getAllByRole('button').map(b => b.textContent)).toEqual(['All', 'Personality', 'What they want', 'Why they want it', 'Their flaw', 'Their strength'])
    expect(screen.queryByRole('region', { name: 'What they fear, in the story' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Their flaw, in the story' })).toBeInTheDocument()
  })
})

describe('an area in the story', () => {
  it('lists the plotpoints of an area of words as cards to type in', async () => {
    const plot = workspace([written('role', 'Navigator'), written('role', 'Mutineer'), written('occupation', 'Ship\u2019s cartographer')])
    const { user } = await open({ cast: [ada()], plot })
    await openForm(user, 'At the start')
    await user.click(beside().getByRole('button', { name: 'Identity' }))
    expect(screen.getByText('In the story')).toBeInTheDocument()
    expect(panel('Role, in the story').getAllByRole('textbox', { name: 'Role value title' }).map(t => (t as HTMLInputElement).value)).toEqual(['Navigator', 'Mutineer'])
    expect(panel('Occupation, in the story').getByRole('textbox', { name: 'Occupation value title' })).toHaveValue('Ship\u2019s cartographer')
    expect(panel('In a sentence, in the story').getByText('Nothing in this form yet.')).toBeInTheDocument()
    expect(panel('Role, in the story').queryByText('Nothing in this form yet.')).not.toBeInTheDocument()
  })

  it('passes what is typed on a card to the workspace', async () => {
    const role = written('role', 'Navigator')
    const plot = workspace([role])
    const { user } = await open({ cast: [ada()], plot })
    await openForm(user, 'At the start')
    await user.click(beside().getByRole('button', { name: 'Identity' }))
    await user.type(panel('Role, in the story').getByRole('textbox', { name: 'Role value title' }), '!')
    expect(plot.calls.updatePlotValue).toHaveBeenCalledWith(role.id, { title: 'Navigator!' })
  })

  it('says where each plotpoint is placed', async () => {
    const plot = workspace([written('role', 'Navigator', '', { placements: [on('ch2')] }), written('occupation', 'Cartographer')])
    const { user } = await open({ cast: [ada()], plot })
    await openForm(user, 'At the start')
    await user.click(beside().getByRole('button', { name: 'Identity' }))
    expect(panel('Role, in the story').getByText('Chapter 2: The wreck')).toBeInTheDocument()
    expect(panel('Occupation, in the story').getByText('Not placed in the story yet')).toBeInTheDocument()
  })

  it('writes a plotpoint of the area for the first form with the plus', async () => {
    const plot = workspace()
    const { user } = await open({ cast: [ada()], plot })
    await openForm(user, 'At the start')
    await user.click(beside().getByRole('button', { name: 'Identity' }))
    await user.click(screen.getByRole('button', { name: 'Write a plotpoint of Role for At the start' }))
    expect(plot.calls.addSheetPoint).toHaveBeenCalledTimes(1)
    expect(plot.calls.addSheetPoint).toHaveBeenCalledWith('line', fieldId('role'), '')
    await user.click(screen.getByRole('button', { name: 'Write a plotpoint of In a sentence for At the start' }))
    expect(plot.calls.addSheetPoint).toHaveBeenLastCalledWith('line', fieldId('in-a-sentence'), '')
  })

  it('writes a plotpoint for the later form that is open, and folds away the ones of other forms', async () => {
    const plot = workspace([written('role', 'Navigator'), written('role', 'Captain', 's1')])
    const { user } = await open({ cast: [wreck()], plot })
    await openForm(user, 'After the wreck')
    await user.click(beside().getByRole('button', { name: 'Identity' }))
    const role = screen.getByRole('region', { name: 'Role, in the story' })
    const other = within(role).getByText('One in another form').closest('details') as HTMLElement
    expect(within(other).getByRole('textbox', { name: 'Role value title' })).toHaveValue('Navigator')
    const mine = within(role).getAllByRole('textbox', { name: 'Role value title' }).filter(t => !other.contains(t))
    expect(mine.map(t => (t as HTMLInputElement).value)).toEqual(['Captain'])
    await user.click(within(role).getByRole('button', { name: 'Write a plotpoint of Role for After the wreck' }))
    expect(plot.calls.addSheetPoint).toHaveBeenCalledWith('line', fieldId('role'), 's1')
  })

  it('shows the plotpoint the look makes for an area, read from the look, with its ticks and its band', async () => {
    const plot = workspace([lookPoint('eyes', { body: 'Almond eyes, green.', placements: [on('ch1')] })])
    const { user } = await open({ cast: [ada()], plot })
    await openForm(user, 'At the start')
    await user.click(tag('Face'))
    await user.click(tag('Eyes'))
    const eyes = panel('Eyes, in the story')
    expect(eyes.getByText('Green almond eyes')).toBeInTheDocument()
    expect(eyes.getByText('Almond eyes, green.')).toBeInTheDocument()
    expect(eyes.queryByRole('textbox', { name: 'Eyes value title' })).not.toBeInTheDocument()
    expect(eyes.getByText('From the look')).toBeInTheDocument()
    expect(within(eyes.getByRole('group', { name: 'What the story states of Green almond eyes' })).getAllByRole('checkbox')).toHaveLength(2)
    expect(eyes.getByRole('img', { name: 'In the story: placed in the outline, and the reader is told' })).toBeInTheDocument()
    expect(eyes.getByText('Chapter 1: Landfall')).toBeInTheDocument()
  })

  it('passes a tick on a card to the workspace', async () => {
    const eyesPoint = lookPoint('eyes')
    const plot = workspace([eyesPoint])
    const { user } = await open({ cast: [ada()], plot })
    await openForm(user, 'At the start')
    await user.click(tag('Face'))
    await user.click(tag('Eyes'))
    await user.click(panel('Eyes, in the story').getByRole('checkbox', { name: 'Shape' }))
    expect(plot.calls.setPlotTrait).toHaveBeenCalledWith(eyesPoint.id, { stated: ['colour'] })
  })

  it('says of an area a later form does not change that it has it from an earlier one, and shows that one\'s plotpoint', async () => {
    const plot = workspace([lookPoint('eyes')])
    const { user } = await open({ cast: [wreck()], plot })
    await openForm(user, 'After the wreck')
    await user.click(tag('Face'))
    await user.click(tag('Eyes'))
    const eyes = panel('Eyes, in the story')
    expect(eyes.getByText('As in At the start: this form does not change eyes. Change it above to give this form its own.')).toBeInTheDocument()
    expect(eyes.getByText('Green almond eyes')).toBeInTheDocument()
    expect(eyes.queryByText(/in another form$/)).not.toBeInTheDocument()
  })

  it('shows a later form\'s own plotpoint for an area it changes, and folds the earlier form\'s away', async () => {
    const doc = wreck()
    // Her hairstyle's plotpoint of the first form, and the one of the later form, whose hair is cropped.
    const plot = workspace([lookPoint('hairstyle'), lookPoint('hairstyle', {}, 's1', choose(BASE, 'hair', 'hair.crop'))])
    const { user } = await open({ cast: [doc], plot })
    await openForm(user, 'After the wreck')
    await user.click(tag('Hair'))
    await user.click(tag('Hairstyle'))
    const hair = screen.getByRole('region', { name: 'Hairstyle, in the story' })
    expect(within(hair).queryByText(/^As in /)).not.toBeInTheDocument()
    const other = within(hair).getByText('One in another form').closest('details') as HTMLElement
    expect(within(other).getByText(areaWords(lib, BASE, 'hairstyle').title)).toBeInTheDocument()
    const own = within(hair).getByText(areaWords(lib, choose(BASE, 'hair', 'hair.crop'), 'hairstyle').title)
    expect(other.contains(own)).toBe(false)
  })

  it('shows an area\'s words plainly where the plot is not at hand', async () => {
    const { user } = await open({ cast: [ada()] })
    await openForm(user, 'At the start')
    await user.click(tag('Face'))
    await user.click(tag('Eyes'))
    const eyes = panel('Eyes, in words')
    expect(eyes.getByText('Green almond eyes')).toBeInTheDocument()
    expect(eyes.getByText('Almond eyes, green.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Write a plotpoint of/ })).not.toBeInTheDocument()
  })
})
