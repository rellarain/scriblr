import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { __resetSettingsForTests } from '../../../../settings/settingsStore'
import { creatorEditorBackend } from '../../../../test/creatorEditorBackend'
import { __resetCharacterLibraryForTests } from '../../writer/characters/creator/libraryStore'
import DesignerConsole from './DesignerConsole'

// jsdom has no PointerEvent: a mouse event with a pointer id stands in.
beforeAll(() => {
  if (!('PointerEvent' in window)) {
    class PointerEventStandIn extends MouseEvent {
      pointerId: number
      constructor(type: string, init: PointerEventInit = {}) { super(type, init); this.pointerId = init.pointerId ?? 1 }
    }
    Object.defineProperty(window, 'PointerEvent', { value: PointerEventStandIn, configurable: true, writable: true })
  }
})
beforeEach(() => {
  window.localStorage.clear()
  __resetSettingsForTests()
  __resetCharacterLibraryForTests()
})

const panel = () => within(screen.getByRole('complementary', { name: 'Expression' }))
const list = () => within(screen.getByRole('complementary', { name: 'Expressions' }))
function stage() {
  const svg = screen.getByRole('img', { name: /on the starter face$/ }) as unknown as SVGSVGElement
  const [x, y, w, h] = (svg.getAttribute('viewBox') ?? '0 0 1 1').split(' ').map(Number)
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: w * 10, height: h * 10, right: w * 10, bottom: h * 10, x: 0, y: 0, toJSON: () => ({}) })
  return { svg, client: (fx: number, fy: number) => ({ clientX: (fx - x) * 10, clientY: (fy - y) * 10 }), within: within(svg as unknown as HTMLElement) }
}
async function openExpressions(user: ReturnType<typeof userEvent.setup>) {
  render(<DesignerConsole />)
  await user.click(await screen.findByRole('tab', { name: 'Expressions' }))
  return list()
}
const names = () => list().getAllByRole('button').filter(b => b.classList.contains('crEdPart')).map(b => b.textContent)

const EMOTIONS = ['Happy', 'Excited', 'Loving', 'Proud', 'Amused', 'Relieved', 'Awed', 'Curious', 'Pensive', 'Determined', 'Confused', 'Suspicious', 'Smug', 'Shocked', 'Scared', 'Anxious', 'Shy', 'Ashamed', 'Sad', 'Angry', 'Disgusted', 'In pain', 'Tired', 'Bored']

describe('AUI > Designer > Expressions (C5b)', () => {
  it('lists the plain face and the emotions, opens an emotion to its grid, and shows what a face moves, on the starter faces', async () => {
    creatorEditorBackend()
    const user = userEvent.setup()
    const exprs = await openExpressions(user)
    expect(names()).toEqual(['Neutral', ...EMOTIONS])
    expect(panel().getByText('Nothing moves: it is neutral.')).toBeTruthy()
    // (R2) An emotion opens to its grid: the levels across, the variations down; a made cell picks its face.
    await user.click(exprs.getByRole('button', { name: 'Disgusted' }))
    const grid = within(exprs.getByRole('table', { name: 'Disgusted: faces by level and variation' }))
    expect(grid.getAllByRole('button', { name: /: made$/ }).map(b => b.getAttribute('aria-label'))).toEqual(['Disgusted 2A: made', 'Disgusted 5A: made', 'Disgusted 9A: made'])
    expect(grid.getByRole('button', { name: 'Disgusted 7A: worked out: make this face' })).toBeTruthy()
    expect(grid.getByRole('button', { name: 'Disgusted 5B: make this face' })).toBeTruthy()
    await user.click(grid.getByRole('button', { name: 'Disgusted 5A: made' }))
    expect(panel().getByText('Inner brow, both')).toBeTruthy()
    expect(panel().getByText('Mouth corner, the left')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Disgusted 5 on the starter face' })).toBeTruthy()
    for (const f of ['almond', 'round', 'hooded', 'large']) expect(panel().getByRole('img', { name: `Disgusted 5 on a face with ${f} eyes` })).toBeTruthy()
    expect((panel().getByRole('combobox', { name: 'Emotion' }) as HTMLSelectElement).value).toBe('disgusted')
    expect((panel().getByRole('combobox', { name: 'Level' }) as HTMLSelectElement).value).toBe('5')
    expect((panel().getByRole('combobox', { name: 'Variation' }) as HTMLSelectElement).value).toBe('A')
    // A handle for each landmark, on each side (one for a lip), the closing lids among them.
    const s = stage()
    // (R2: and where each eye looks, and the teeth.)
    expect(s.within.getAllByRole('button')).toHaveLength(19)
    expect(s.within.getByRole('button', { name: 'Where the eye looks, the left' })).toBeTruthy()
    expect(s.within.getByRole('button', { name: 'Upper lid, closing, the left' })).toBeTruthy()
  }, 20000)

  it('moves a landmark by dragging it (both sides with the mirror, one side without), and publishes the expression', async () => {
    const backend = creatorEditorBackend()
    const user = userEvent.setup()
    const exprs = await openExpressions(user)
    await user.click(exprs.getByRole('button', { name: 'New expression' }))
    expect(panel().getByText('Draft')).toBeTruthy()
    let s = stage()
    const brow = s.within.getByRole('button', { name: 'Inner brow, the right' })
    const [bx, by] = [Number(brow.getAttribute('cx')), Number(brow.getAttribute('cy'))]
    fireEvent.pointerDown(brow, { ...s.client(bx, by), pointerId: 1 })
    fireEvent.pointerMove(s.svg, { ...s.client(bx, by + 2.8), pointerId: 1 })
    fireEvent.pointerUp(s.svg, { ...s.client(bx, by + 2.8), pointerId: 1 })
    expect(panel().getByText('Inner brow, both')).toBeTruthy()
    expect(panel().getByText('down 3')).toBeTruthy()
    // The arrow keys move the landmark picked; without the mirror, one side.
    await user.click(panel().getByRole('button', { name: 'Both sides alike' }))
    s = stage()
    fireEvent.pointerDown(s.within.getByRole('button', { name: 'Mouth corner, the left' }), { pointerId: 1 })
    fireEvent.pointerUp(s.svg, { pointerId: 1 })
    fireEvent.keyDown(s.svg, { key: 'ArrowUp', shiftKey: true })
    fireEvent.keyDown(s.svg, { key: 'ArrowUp', shiftKey: true })
    const card = panel().getAllByText('Mouth corner, the left').find(el => el.tagName === 'SPAN')?.parentElement as HTMLElement
    expect(within(card).getByText('up 2')).toBeTruthy()
    await user.clear(panel().getByRole('textbox', { name: 'Expression name' }))
    await user.type(panel().getByRole('textbox', { name: 'Expression name' }), 'Smirk')
    await user.click(screen.getByRole('button', { name: 'Publish to writers' }))
    await waitFor(() => expect(panel().getByText('Published')).toBeTruthy())
    expect(backend.bodies.find(b => b.call === 'POST /character-library/publish')?.body).toEqual({ expressions: ['expression'] })
    const smirk = backend.library.expressions.find(e => e.id === 'expression')
    expect(smirk?.name).toBe('Smirk')
    expect(smirk?.moves['mouthCorner.L']?.[1]).toBeCloseTo(-0.02, 3)
    expect(smirk?.moves.browIn?.[1]).toBeGreaterThan(0.02)
  }, 20000)

  it('makes an expression neutral again and takes it out', async () => {
    creatorEditorBackend()
    const user = userEvent.setup()
    const exprs = await openExpressions(user)
    await user.click(exprs.getByRole('button', { name: 'Pensive' }))
    await user.click(exprs.getByRole('button', { name: 'Pensive 5A: made' }))
    await user.click(panel().getByRole('button', { name: 'Neutral' }))
    expect(panel().getByText('Nothing moves: it is neutral.')).toBeTruthy()
    expect(panel().getByText('Changed')).toBeTruthy()
    await user.click(panel().getByRole('button', { name: 'Take out' }))
    await user.click(panel().getByRole('button', { name: 'Confirm take out' }))
    expect(exprs.getByRole('button', { name: 'Pensive 5A: worked out: make this face' })).toBeTruthy()
    expect(within(list().getByRole('region', { name: 'Taken out' })).getByText('Pensive 5')).toBeTruthy()
    expect(panel().queryByRole('button', { name: 'Take out' })).toBeNull()
  }, 20000)

  it('makes a face at a level that is worked out, gives an emotion its words, and adds an emotion (R2)', async () => {
    const backend = creatorEditorBackend()
    const user = userEvent.setup()
    const exprs = await openExpressions(user)
    await user.click(exprs.getByRole('button', { name: 'Shocked' }))
    await user.click(exprs.getByRole('button', { name: 'Shocked 7A: worked out: make this face' }))
    // It is made, starting from what was worked out there, and picked: a draft.
    expect(exprs.getByRole('button', { name: 'Shocked 7A: made' })).toHaveAttribute('aria-pressed', 'true')
    expect((panel().getByRole('textbox', { name: 'Expression name' }) as HTMLInputElement).value).toBe('Shocked 7')
    expect(panel().getByText('Draft')).toBeTruthy()
    expect(panel().getByText('Lower lip')).toBeTruthy()
    // The head's own tilt, and a mark it brings.
    fireEvent.change(panel().getByRole('slider', { name: 'Head: tilt' }), { target: { value: '6' } })
    await user.click(panel().getByRole('button', { name: 'Tears' }))
    expect(panel().getByRole('button', { name: 'Tears' })).toHaveAttribute('aria-pressed', 'true')
    // Its place: a level another face of the variation has is not offered.
    const level = panel().getByRole('combobox', { name: 'Level' }) as HTMLSelectElement
    expect([...level.options].filter(o => o.disabled).map(o => o.value)).toEqual(['2', '5', '9'])
    // The emotion's words, low to high.
    const word = exprs.getByRole('textbox', { name: 'Word for levels 7 to 9' }) as HTMLInputElement
    expect(word.value).toBe('stunned')
    await user.clear(word)
    await user.type(word, 'aghast')
    // A new emotion: nothing made yet, so every cell makes its first face.
    await user.click(exprs.getByRole('button', { name: 'New emotion' }))
    expect((exprs.getByRole('textbox', { name: 'Emotion name' }) as HTMLInputElement).value).toBe('New emotion')
    expect(exprs.getAllByRole('button', { name: /^New emotion \dA: make this face$/ })).toHaveLength(10)
    // Published together: the face, and what changed of the emotions.
    await user.click(exprs.getByRole('button', { name: 'Publish all' }))
    await waitFor(() => expect(backend.library.expressions.find(e => e.id === 'shocked.7A')).toMatchObject({ emotion: 'shocked', level: 7, variation: 'A', tilt: 6, marks: ['marks.tears'] }))
    expect(backend.library.emotions.find(e => e.id === 'shocked')?.words).toEqual(['surprised', 'shocked', 'aghast'])
    expect(backend.library.emotions).toHaveLength(25)
  }, 30000)
})
