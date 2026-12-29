import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { CharacterDoc, OutlineNode, PlotNode, PlotPlacement, PlotTrait } from '../../../../../api/types'
import { newCharacter } from '../../../../../designSystem/mockCharacters'
import { charactersBackend } from '../../../../../test/charactersBackend'
import { makeWorkspace } from '../../../../../test/makeWorkspace'
import { outlineNode, plotNode } from '../../../../../test/workspaceBackend'
import { PlotValueCard } from '../../PlotValueCard'
import { fieldId, setId } from './areas'
import { BAND_WORDS, HOLD_WORDS } from './canon'

// A plotpoint of a character's sheet as a card (R3; PlotValueCard.tsx with sheet/PointSheet.tsx): its words read from the look, the form it belongs to, a tick
// for each part of its area, how long it holds, the lock by hand and the band on its right side.

const OUTLINE: OutlineNode[] = [
  outlineNode('book', 'book', null, 'Book'),
  outlineNode('ch1', 'chapter', 'book', 'Landfall'), outlineNode('sc1', 'scene', 'ch1', 'On the quay'),
  outlineNode('ch2', 'chapter', 'book', 'The wreck', 1),
]
const FIELDS = ['eyes', 'hair-colour', 'hairstyle', 'build', 'role']
const element = plotNode('el-character', 'element', null, 'Character', {
  element: 'character', customFieldSets: [{ id: setId('face'), name: 'Face', locked: true }],
  customFieldDefs: FIELDS.map(a => ({ id: fieldId(a), name: a === 'eyes' ? 'Eyes' : a, locked: true, ...(a === 'eyes' ? { setId: setId('face') } : {}) })),
})
const line = plotNode('line', 'plotline', 'el-character', 'Ada Marsh', { characterId: 'chr_ada' })
const ada = (): CharacterDoc => ({
  ...newCharacter('chr_ada', { name: 'Ada Marsh' }, 0),
  states: [{ id: 's1', at: 'ch2', storyTime: '', mood: '', goal: '', where: '', note: '', inventory: [], name: 'After the wreck', changes: {} }],
})
const on = (targetId: string, extra: Partial<PlotPlacement> = {}): PlotPlacement => ({ id: `at-${targetId}`, targetId, paragraphIndex: null, awareness: null, ...extra })
// A plotpoint of the look in an area's field: her eyes unless another area is asked for.
const made = (trait: Partial<PlotTrait> = {}, over: Partial<PlotNode> = {}, area = 'eyes'): PlotNode =>
  plotNode('pt', 'plotpoint', 'line', 'Green almond eyes', { fieldId: fieldId(area), body: 'Almond eyes, green.', trait: { form: '', made: true, ...trait }, ...over })

// The card of a plotpoint, with the cast read. `calls` are the workspace's actions the card may use.
async function show(point: PlotNode, cast: CharacterDoc[] = [ada()]) {
  const backend = charactersBackend(cast)
  const calls = { setPlotTrait: vi.fn(), updatePlotValue: vi.fn(), removePlotValue: vi.fn(), setPlotTime: vi.fn() }
  const nodes = [element, line, point]
  const w = makeWorkspace({
    activeProjectId: 'p1', activeProject: { settings: { timeSystems: [] } }, outlineNodes: OUTLINE, plotNodes: nodes, plotNodeById: new Map(nodes.map(n => [n.id, n])),
    highlightedPointId: null, projectHue: 200, ...calls,
  })
  const view = render(<PlotValueCard w={w} point={point} fieldName="Eyes" />)
  // (The cast is read by a plotpoint of a sheet: its answer is let in before the test looks.)
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
  const card = view.container.querySelector<HTMLElement>('.wrPlotValue')!
  return { ...view, ...calls, backend, card, user: userEvent.setup(), band: () => card.querySelector<HTMLElement>('.wrBand') }
}
const ticks = () => within(screen.getByRole('group', { name: 'What the story states of Green almond eyes' }))

describe('a plotpoint written from the look', () => {
  it('shows its title and its description as text, not as boxes to type in', async () => {
    const { card } = await show(made())
    expect(card.querySelector('.wrPlotValueTitle')).toHaveTextContent('Green almond eyes')
    expect(card.querySelector('.wrPlotValueText')).toHaveTextContent('Almond eyes, green.')
    expect(screen.queryByRole('textbox', { name: 'Eyes value title' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Eyes value description' })).not.toBeInTheDocument()
    expect(card).toHaveClass('wrPlotValue--sheet')
  })

  it('shows no description when it has none', async () => {
    const { card } = await show(made({}, { body: '   ' }))
    expect(card.querySelector('.wrPlotValueTitle')).toHaveTextContent('Green almond eyes')
    expect(card.querySelector('.wrPlotValueText')).toBeNull()
  })

  it('has nothing to delete it with while it is free', async () => {
    const { card } = await show(made())
    expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument()
    expect(card.querySelector('.wrPlotValueIcon')).toBeEmptyDOMElement()
  })

  it('has nothing to delete it with once it is placed, and says how often it is placed', async () => {
    const { card } = await show(made({}, { placements: [on('ch1')] }))
    expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument()
    expect(card.querySelector('.wrPlotValueIcon')).toBeEmptyDOMElement()
    expect(within(card).getByLabelText('Placed once')).toBeInTheDocument()
  })

  it('says it is from the look', async () => {
    await show(made())
    expect(screen.getByText('From the look')).toBeInTheDocument()
  })

  it('says it belongs to the first form', async () => {
    const { card } = await show(made())
    expect(card.querySelector('.wrSheetForm')).toHaveTextContent('At the start')
  })

  it('says a later form it belongs to by its name', async () => {
    const { card, backend } = await show(made({ form: 's1' }))
    expect(backend.calls).toContain('GET /projects/p1/characters/all')
    await waitFor(() => expect(card.querySelector('.wrSheetForm')).toHaveTextContent('After the wreck'))
  })

  it('says a later form plainly while the cast is not at hand', async () => {
    const { card } = await show(made({ form: 's1' }), [])
    expect(card.querySelector('.wrSheetForm')).toHaveTextContent('A later form')
  })
})

describe('a plotpoint the writer wrote on the sheet', () => {
  const own = (): PlotNode => plotNode('pt', 'plotpoint', 'line', 'A sailor\u2019s squint', { fieldId: fieldId('eyes'), body: 'From years of reading the horizon.', trait: { form: '' } })

  it('is typed like any plotpoint, and can be deleted', async () => {
    const { user, updatePlotValue, removePlotValue } = await show(own())
    const title = screen.getByRole('textbox', { name: 'Eyes value title' })
    expect(title).toHaveValue('A sailor\u2019s squint')
    expect(screen.getByRole('textbox', { name: 'Eyes value description' })).toHaveValue('From years of reading the horizon.')
    await user.type(title, '!')
    expect(updatePlotValue).toHaveBeenCalledWith('pt', { title: 'A sailor\u2019s squint!' })
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(removePlotValue).toHaveBeenCalledWith('pt')
  })

  it('is not said to be from the look, and has no ticks', async () => {
    await show(own())
    expect(screen.queryByText('From the look')).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /^What the story states of/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('still says its form, how long it holds, and can be locked', async () => {
    const { card } = await show(own())
    expect(card.querySelector('.wrSheetForm')).toHaveTextContent('At the start')
    expect(screen.getByRole('button', { name: /holds until it changes/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lock A sailor\u2019s squint by hand' })).toBeInTheDocument()
  })
})

describe('the ticks of what the story states', () => {
  it('are one for each part of the area, all ticked until the plotpoint says which', async () => {
    await show(made())
    const boxes = ticks().getAllByRole('checkbox')
    expect(boxes).toHaveLength(2)
    expect(ticks().getByRole('checkbox', { name: 'Shape' })).toBeChecked()
    expect(ticks().getByRole('checkbox', { name: 'Colour' })).toBeChecked()
  })

  it('are one for each part of a body\'s build', async () => {
    await show(made({}, { title: 'Average build' }, 'build'))
    const group = within(screen.getByRole('group', { name: 'What the story states of Average build' }))
    expect(group.getAllByRole('checkbox').map(b => (b.parentElement as HTMLElement).textContent)).toEqual(['Weight', 'Muscle', 'Frame', 'Pregnancy'])
  })

  it('show which parts are stated when the plotpoint says', async () => {
    await show(made({ stated: ['colour'] }))
    expect(ticks().getByRole('checkbox', { name: 'Shape' })).not.toBeChecked()
    expect(ticks().getByRole('checkbox', { name: 'Colour' })).toBeChecked()
  })

  it('unticking a part says the parts still stated', async () => {
    const { user, setPlotTrait } = await show(made())
    await user.click(ticks().getByRole('checkbox', { name: 'Colour' }))
    expect(setPlotTrait).toHaveBeenCalledTimes(1)
    expect(setPlotTrait).toHaveBeenCalledWith('pt', { stated: ['shape'] })
  })

  it('ticking the last part again states every part: nothing is said of which', async () => {
    const { user, setPlotTrait } = await show(made({ stated: ['shape'] }))
    await user.click(ticks().getByRole('checkbox', { name: 'Colour' }))
    expect(setPlotTrait).toHaveBeenCalledWith('pt', { stated: null })
  })

  it('unticking the only part stated leaves none', async () => {
    const { user, setPlotTrait } = await show(made({ stated: ['shape'] }))
    await user.click(ticks().getByRole('checkbox', { name: 'Shape' }))
    expect(setPlotTrait).toHaveBeenCalledWith('pt', { stated: [] })
  })

  it('keeps the parts in the area\'s order, whatever order they were ticked in', async () => {
    const { user, setPlotTrait } = await show(made({ stated: ['frame', 'weight'] }, { title: 'Average build' }, 'build'))
    const group = within(screen.getByRole('group', { name: 'What the story states of Average build' }))
    await user.click(group.getByRole('checkbox', { name: 'Muscle' }))
    expect(setPlotTrait).toHaveBeenCalledWith('pt', { stated: ['weight', 'muscle', 'frame'] })
  })

  it('are not shown for an area of one part', async () => {
    await show(made({}, { title: 'Auburn hair', body: '' }, 'hair-colour'))
    expect(screen.getByText('From the look')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })
})

describe('how long a plotpoint holds', () => {
  const hold = () => screen.getByRole('button', { name: /Press to change\.$/ })

  it('is as its area does until it says otherwise: the eyes hold until they change', async () => {
    await show(made())
    expect(hold()).toHaveTextContent(HOLD_WORDS.on)
    expect(hold()).toHaveAccessibleName('Green almond eyes: holds until it changes. Press to change.')
  })

  it('is, for a hairstyle, only where it is placed', async () => {
    await show(made({}, { title: 'Short straight hair', body: '' }, 'hairstyle'))
    expect(hold()).toHaveTextContent(HOLD_WORDS.here)
    expect(hold()).toHaveAccessibleName('Short straight hair: holds only where it is placed. Press to change.')
  })

  it('is changed by pressing it: the eyes then hold only where they are placed', async () => {
    const { user, setPlotTrait } = await show(made())
    await user.click(hold())
    expect(setPlotTrait).toHaveBeenCalledWith('pt', { holds: 'here' })
  })

  it('shows the plotpoint\'s own word, and pressed again goes back to its area\'s: nothing is said', async () => {
    const { user, setPlotTrait } = await show(made({ holds: 'here' }))
    expect(hold()).toHaveTextContent(HOLD_WORDS.here)
    await user.click(hold())
    expect(setPlotTrait).toHaveBeenCalledWith('pt', { holds: null })
  })

  it('is changed the other way for a hairstyle: it then holds until it changes', async () => {
    const { user, setPlotTrait } = await show(made({}, { title: 'Short straight hair', body: '' }, 'hairstyle'))
    await user.click(hold())
    expect(setPlotTrait).toHaveBeenCalledWith('pt', { holds: 'on' })
  })

  it('goes back to a hairstyle\'s own way when pressed again: nothing is said', async () => {
    const { user, setPlotTrait } = await show(made({ holds: 'on' }, { title: 'Short straight hair', body: '' }, 'hairstyle'))
    expect(hold()).toHaveTextContent(HOLD_WORDS.on)
    await user.click(hold())
    expect(setPlotTrait).toHaveBeenCalledWith('pt', { holds: null })
  })

  it('is not asked of an area of words', async () => {
    await show(plotNode('pt', 'plotpoint', 'line', 'Navigator', { fieldId: fieldId('role'), trait: { form: '' } }))
    expect(screen.queryByRole('button', { name: /Press to change\.$/ })).not.toBeInTheDocument()
  })
})

describe('the lock by hand', () => {
  const lock = () => screen.getByRole('button', { name: 'Lock Green almond eyes by hand' })

  it('is off until it is pressed, which locks the plotpoint', async () => {
    const { user, setPlotTrait } = await show(made())
    expect(lock()).toHaveAttribute('aria-pressed', 'false')
    await user.click(lock())
    expect(setPlotTrait).toHaveBeenCalledWith('pt', { lock: true })
  })

  it('is on for a locked plotpoint, and pressed again unlocks it', async () => {
    const { user, setPlotTrait } = await show(made({ lock: true }))
    expect(lock()).toHaveAttribute('aria-pressed', 'true')
    expect(lock()).toHaveClass('wrSheetLock--on')
    await user.click(lock())
    expect(setPlotTrait).toHaveBeenCalledWith('pt', { lock: false })
  })

  it('is not there while the plotpoint is placed in the story', async () => {
    await show(made({ lock: true }, { placements: [on('ch1')] }))
    expect(screen.queryByRole('button', { name: /^Lock .* by hand$/ })).not.toBeInTheDocument()
  })

  it('is there again when the only place it was on is gone from the outline', async () => {
    await show(made({}, { placements: [on('a-chapter-that-was-deleted')] }))
    expect(lock()).toBeInTheDocument()
  })
})

describe('the band on a plotpoint\'s right side', () => {
  it('is the story\'s when it is placed and the reader is told', async () => {
    const { band } = await show(made({}, { placements: [on('ch1')] }))
    expect(band()).toHaveClass('wrBand--story')
    expect(screen.getByRole('img', { name: BAND_WORDS.story })).toBe(band())
    expect(band()).toHaveAttribute('title', BAND_WORDS.story)
  })

  it('is the story\'s when it is placed on a scene', async () => {
    const { band } = await show(made({}, { placements: [on('sc1')] }))
    expect(band()).toHaveClass('wrBand--story')
  })

  it('is hidden when it is placed and the reader is not told', async () => {
    const { band } = await show(made({}, { placements: [on('ch1', { readerKnows: false })] }))
    expect(band()).toHaveClass('wrBand--hidden')
    expect(band()).not.toHaveClass('wrBand--story')
    expect(screen.getByRole('img', { name: BAND_WORDS.hidden })).toBe(band())
  })

  it('is the story\'s as soon as one of its places tells the reader', async () => {
    const { band } = await show(made({}, { placements: [on('ch1', { readerKnows: false }), on('ch2')] }))
    expect(band()).toHaveClass('wrBand--story')
  })

  it('is the hand\'s when it is locked and not placed', async () => {
    const { band } = await show(made({ lock: true }))
    expect(band()).toHaveClass('wrBand--hand')
    expect(screen.getByRole('img', { name: BAND_WORDS.hand })).toBe(band())
  })

  it('is the story\'s, not the hand\'s, for a locked plotpoint that is placed', async () => {
    const { band } = await show(made({ lock: true }, { placements: [on('ch1')] }))
    expect(band()).toHaveClass('wrBand--story')
    expect(band()).not.toHaveClass('wrBand--hand')
  })

  it('is absent when the plotpoint is free', async () => {
    const { band } = await show(made())
    expect(band()).toBeNull()
    expect(screen.queryByRole('img', { name: BAND_WORDS[''] })).not.toBeInTheDocument()
  })

  it('is absent when its only place is gone from the outline', async () => {
    const { band } = await show(made({}, { placements: [on('a-chapter-that-was-deleted')] }))
    expect(band()).toBeNull()
  })

  it('is on a plotpoint the writer wrote on the sheet too', async () => {
    const { band } = await show(plotNode('pt', 'plotpoint', 'line', 'Navigator', { fieldId: fieldId('role'), trait: { form: '' }, placements: [on('ch1')] }))
    expect(band()).toHaveClass('wrBand--story')
  })

  it('is not on a plotpoint that is no part of a sheet', async () => {
    const { band, card } = await show(plotNode('pt', 'plotpoint', 'line', 'Navigator', { fieldId: fieldId('role'), placements: [on('ch1')] }))
    expect(band()).toBeNull()
    expect(card).not.toHaveClass('wrPlotValue--sheet')
    expect(card.querySelector('.wrSheetRow')).toBeNull()
  })
})
