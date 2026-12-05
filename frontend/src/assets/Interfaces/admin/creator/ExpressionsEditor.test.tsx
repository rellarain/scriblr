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

describe('AUI > Designer > Expressions (C5b)', () => {
  it('lists the eight expressions and shows what one moves, on the starter faces', async () => {
    creatorEditorBackend()
    const user = userEvent.setup()
    const exprs = await openExpressions(user)
    expect(names()).toEqual(['Neutral', 'Happy', 'Sad', 'Angry', 'Surprised', 'Afraid', 'Disgusted', 'Thinking'])
    expect(panel().getByText('Nothing moves: it is neutral.')).toBeTruthy()
    await user.click(exprs.getByRole('button', { name: 'Disgusted' }))
    expect(panel().getByText('Inner brow, both')).toBeTruthy()
    expect(panel().getByText('Mouth corner, the left')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Disgusted on the starter face' })).toBeTruthy()
    for (const f of ['almond', 'round', 'hooded', 'large']) expect(panel().getByRole('img', { name: `Disgusted on a face with ${f} eyes` })).toBeTruthy()
    // A handle for each landmark, on each side (one for a lip), the closing lids among them.
    const s = stage()
    expect(s.within.getAllByRole('button')).toHaveLength(16)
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
    await user.click(exprs.getByRole('button', { name: 'Thinking' }))
    await user.click(panel().getByRole('button', { name: 'Neutral' }))
    expect(panel().getByText('Nothing moves: it is neutral.')).toBeTruthy()
    expect(panel().getByText('Changed')).toBeTruthy()
    await user.click(panel().getByRole('button', { name: 'Take out' }))
    await user.click(panel().getByRole('button', { name: 'Confirm take out' }))
    expect(names()).not.toContain('Thinking')
    expect(within(list().getByRole('region', { name: 'Taken out' })).getByText('Thinking')).toBeTruthy()
    expect(panel().queryByRole('button', { name: 'Take out' })).toBeNull()
  }, 20000)
})
