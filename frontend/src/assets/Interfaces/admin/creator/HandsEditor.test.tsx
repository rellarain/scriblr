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

const panel = () => within(screen.getByRole('complementary', { name: 'Hand shape' }))
const list = () => within(screen.getByRole('complementary', { name: 'Hand shapes' }))
const names = () => list().getAllByRole('button').filter(b => b.classList.contains('crEdPart')).map(b => b.textContent)
// The stage at four pixels a unit from the page's corner.
function stage() {
  const svg = screen.getByRole('img', { name: /, the hand$/ }) as unknown as SVGSVGElement
  const [x, y, w, h] = (svg.getAttribute('viewBox') ?? '0 0 1 1').split(' ').map(Number)
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: w * 4, height: h * 4, right: w * 4, bottom: h * 4, x: 0, y: 0, toJSON: () => ({}) })
  return { svg, client: (fx: number, fy: number) => ({ clientX: (fx - x) * 4, clientY: (fy - y) * 4 }), within: within(svg as unknown as HTMLElement) }
}
async function openHands(user: ReturnType<typeof userEvent.setup>) {
  render(<DesignerConsole />)
  await user.click(await screen.findByRole('tab', { name: 'Hands' }))
  return list()
}
const curled = (digit: string) => Number(/Curled (-?\d+)%/.exec(within(panel().getByRole('region', { name: digit })).getByText(/^Curled/).textContent ?? '')?.[1])

describe('AUI > Designer > Hands (FG5)', () => {
  it('lists the hand shapes, opens one with a curl and a spread for each digit, and says which poses use it', async () => {
    creatorEditorBackend()
    const user = userEvent.setup()
    const hands = await openHands(user)
    expect(names()).toEqual(['Relaxed', 'Open', 'Fist', 'Pointing', 'Gripping', 'Flat', 'Curled', 'Fingers spread'])
    expect(window.localStorage.getItem('scriblr.aui.designer.tab')).toContain('hands')
    // The hand at rest is open first: it is every pose's hand that names none, so it cannot be taken out.
    expect((panel().getByRole('textbox', { name: 'Hand shape name' }) as HTMLInputElement).value).toBe('Relaxed')
    expect(panel().queryByRole('button', { name: 'Take out' })).toBeNull()
    expect(panel().getByText(/cannot be taken out/)).toBeTruthy()
    await user.click(hands.getByRole('button', { name: 'Flat' }))
    expect((panel().getByRole('textbox', { name: 'Hand shape name' }) as HTMLInputElement).value).toBe('Flat')
    expect(panel().getByText(/^Hands on hips, \d+ of the emotions’ bodies$/)).toBeTruthy()
    expect(panel().getByText('Published')).toBeTruthy()
    for (const digit of ['Thumb', 'First finger', 'Middle finger', 'Ring finger', 'Little finger']) expect(panel().getByRole('slider', { name: `${digit} curl` })).toBeTruthy()
    expect(panel().getByRole('slider', { name: 'Thumb out' })).toBeTruthy()
    expect(panel().getByRole('slider', { name: 'Little finger spread' })).toBeTruthy()
    // Every joint's own slider is under More.
    expect(panel().queryByRole('slider', { name: 'First finger: knuckle' })).toBeNull()
    await user.click(panel().getByRole('button', { name: 'First finger: every joint' }))
    for (const joint of ['knuckle', 'middle joint', 'end joint', 'spread']) expect(panel().getByRole('slider', { name: `First finger: ${joint}` })).toBeTruthy()
    await user.click(panel().getByRole('button', { name: 'Thumb: every joint' }))
    expect(panel().getByRole('slider', { name: 'Thumb: turned to the fingers' })).toBeTruthy()
    // The stage: the hand in the editor's grey, a handle on each fingertip; seen from four sides; and the hand on the figure.
    const s = stage()
    expect(s.svg.querySelectorAll('path.crEdBody').length).toBeGreaterThan(4)
    expect(s.within.getAllByRole('button', { name: /, its tip$/ })).toHaveLength(5)
    const view = within(screen.getByRole('toolbar', { name: 'Stage' }))
    expect(view.getByRole('button', { name: 'The back' }).getAttribute('aria-pressed')).toBe('true')
    const before = s.svg.querySelector('path')?.getAttribute('d')
    await user.click(view.getByRole('button', { name: 'The palm' }))
    expect(stage().svg.querySelector('path')?.getAttribute('d')).not.toBe(before)
    expect(panel().getByRole('img', { name: 'Flat: at the side' })).toBeTruthy()
    expect(panel().getByRole('img', { name: 'Flat: held out' })).toBeTruthy()
  }, 20000)

  it('curls a finger by its slider and by dragging its tip (one step of undo), sets a joint and the palm, and publishes the hand shape', async () => {
    const backend = creatorEditorBackend()
    const user = userEvent.setup()
    const hands = await openHands(user)
    await user.click(hands.getByRole('button', { name: 'Open' }))
    fireEvent.change(panel().getByRole('slider', { name: 'First finger curl' }), { target: { value: '0.6' } })
    expect(curled('First finger')).toBe(60)
    expect(panel().getByText('Changed')).toBeTruthy()
    expect(list().getByText('1 change to the hand shapes not published')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(curled('First finger')).toBeLessThan(10)
    expect(panel().getByText('Published')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Redo' }))
    // A fingertip dragged toward the palm curls its finger; the drag is one step of undo.
    const s = stage()
    const tip = s.within.getByRole('button', { name: 'Middle finger, its tip' })
    const [cx, cy] = [Number(tip.getAttribute('cx')), Number(tip.getAttribute('cy'))]
    const was = curled('Middle finger')
    fireEvent.pointerDown(tip, { ...s.client(cx, cy), pointerId: 1 })
    fireEvent.pointerMove(s.svg, { ...s.client(cx, cy + 30), pointerId: 1 })
    fireEvent.pointerMove(s.svg, { ...s.client(cx, cy + 60), pointerId: 1 })
    fireEvent.pointerUp(s.svg, { ...s.client(cx, cy + 60), pointerId: 1 })
    expect(curled('Middle finger')).toBeGreaterThan(was + 20)
    expect(s.within.getByRole('button', { name: 'Middle finger, its tip' }).getAttribute('aria-pressed')).toBe('true')
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(curled('Middle finger')).toBe(was)
    expect(curled('First finger')).toBe(60)
    await user.click(screen.getByRole('button', { name: 'Redo' }))
    // The arrow keys curl and spread the digit picked.
    const mid = curled('Middle finger')
    fireEvent.keyDown(stage().svg, { key: 'ArrowDown', shiftKey: true })
    expect(curled('Middle finger')).toBe(mid + 10)
    // One joint, and the palm.
    await user.click(panel().getByRole('button', { name: 'Thumb: every joint' }))
    fireEvent.change(panel().getByRole('slider', { name: 'Thumb: end joint' }), { target: { value: '40' } })
    fireEvent.change(panel().getByRole('slider', { name: 'Palm cupped' }), { target: { value: '0.5' } })
    expect(panel().getByText(/^50%: the ring and little/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Publish to writers' }))
    await waitFor(() => expect(panel().getByText('Published')).toBeTruthy())
    expect(backend.bodies.find(b => b.call === 'POST /character-library/publish')?.body).toEqual({ hands: ['open'] })
    const open = backend.library.hands.find(h => h.id === 'open')
    expect(open?.cup).toBe(0.5)
    expect(open?.thumb.ip).toBe(40)
    expect(open?.index.pip).toBeGreaterThan(50)
    expect(open?.middle.mcp).toBeGreaterThan(20)
    // The rest of the library is as it was.
    expect(backend.library.hands).toHaveLength(8)
    expect(backend.library.poses.filter(p => !p.emotion)).toHaveLength(6)
  }, 20000)

  it('makes a new hand shape, names it, duplicates one, and takes one out with a word for the poses that use it', async () => {
    const backend = creatorEditorBackend()
    const user = userEvent.setup()
    const hands = await openHands(user)
    await user.click(hands.getByRole('button', { name: 'New hand shape' }))
    const name = panel().getByRole('textbox', { name: 'Hand shape name' })
    expect((name as HTMLInputElement).value).toBe('New hand shape')
    expect(panel().getByText('Draft')).toBeTruthy()
    expect(panel().getByText('No pose yet')).toBeTruthy()
    await user.clear(name)
    await user.type(name, 'Waving')
    expect(names()).toContain('WavingDraft')
    await user.click(panel().getByRole('button', { name: 'Duplicate' }))
    expect((panel().getByRole('textbox', { name: 'Hand shape name' }) as HTMLInputElement).value).toBe('Waving copy')
    await user.click(panel().getByRole('button', { name: 'Take out' }))
    expect(panel().getByText('Delete this draft?')).toBeTruthy()
    await user.click(panel().getByRole('button', { name: 'Confirm take out' }))
    expect(names()).not.toContain('Waving copyDraft')
    // One a pose uses: the pose goes back to a hand at rest, and writers keep it until that is published.
    await user.click(list().getByRole('button', { name: 'Flat' }))
    await user.click(panel().getByRole('button', { name: 'Take out' }))
    expect(panel().getByText('The poses that use it go back to a hand at rest.')).toBeTruthy()
    await user.click(panel().getByRole('button', { name: 'Confirm take out' }))
    expect(names()).not.toContain('Flat')
    expect(within(list().getByRole('region', { name: 'Taken out' })).getByText('Flat')).toBeTruthy()
    await user.click(list().getByRole('button', { name: 'Publish all' }))
    await waitFor(() => expect(list().queryByText(/not published/)).toBeNull())
    expect(backend.library.hands.map(h => h.id)).toEqual(['relaxed', 'open', 'fist', 'pointing', 'gripping', 'curled', 'spread', 'hand'])
  }, 20000)
})
