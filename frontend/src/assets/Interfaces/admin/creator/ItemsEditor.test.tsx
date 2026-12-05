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

const side = () => within(screen.getByRole('complementary', { name: 'Item kinds' }))
const panel = () => within(screen.getByRole('complementary', { name: 'Picture' }))
const kindNames = () => side().getAllByRole('button').filter(b => b.closest('.crEdKinds') && b.classList.contains('crEdPart')).map(b => b.querySelector('.crEdPartName')?.textContent)
const pictures = () => within(side().getByRole('region', { name: 'Pictures' }))
const pictureNames = () => pictures().queryAllByRole('button').filter(b => b.classList.contains('crEdPic')).map(b => b.querySelector('.crEdPicName')?.textContent)
const kind = (name: string) => side().getAllByRole('button').find(b => b.classList.contains('crEdPart') && b.querySelector('.crEdPartName')?.textContent === name)!
const picture = (name: string) => pictures().getAllByRole('button').find(b => b.querySelector('.crEdPicName')?.textContent === name)!
// The square at ten pixels a unit (64 units across, 4 around it), so a place on the square (0 to 1) is a place on the screen.
function stage(name: string) {
  const svg = screen.getByRole('img', { name: `${name} on its square` }) as unknown as SVGSVGElement
  const [x, y, w, h] = (svg.getAttribute('viewBox') ?? '0 0 1 1').split(' ').map(Number)
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: w * 10, height: h * 10, right: w * 10, bottom: h * 10, x: 0, y: 0, toJSON: () => ({}) })
  const client = (u: number, v: number) => ({ clientX: (u * 64 - x) * 10, clientY: (v * 64 - y) * 10 })
  return { svg, client, click: (u: number, v: number, shiftKey = false) => fireEvent.pointerDown(svg, { ...client(u, v), shiftKey, pointerId: 1 }) }
}
async function openItems(user: ReturnType<typeof userEvent.setup>) {
  render(<DesignerConsole />)
  await user.click(await screen.findByRole('tab', { name: 'Items' }))
  return side()
}
async function openLantern(user: ReturnType<typeof userEvent.setup>) {
  await openItems(user)
  await user.click(kind('Tool'))
  await user.click(picture('Lantern'))
}

describe('AUI > Designer > Items (C4d)', () => {
  it('lists the kinds in order with how many pictures each has, and opens a picture on its square with its panel', async () => {
    creatorEditorBackend()
    const user = userEvent.setup()
    await openItems(user)
    expect(kindNames()).toEqual(['Weapon', 'Tool', 'Clothing', 'Jewel', 'Document', 'Vehicle', 'Treasure', 'Other'])
    expect(kind('Weapon').querySelector('.crEdCount')?.textContent).toBe('7')
    // It opens on the first kind's first picture.
    expect(screen.getByText('· Cutlass · published')).toBeTruthy()
    await user.click(kind('Tool'))
    expect(pictureNames()).toEqual(['Key', 'Lantern', 'Rope', 'Compass', 'Phone'])
    await user.click(picture('Lantern'))
    expect(screen.getByRole('img', { name: 'Lantern on its square' })).toBeTruthy()
    expect((panel().getByRole('textbox', { name: 'Picture name' }) as HTMLInputElement).value).toBe('Lantern')
    expect((panel().getByRole('combobox', { name: 'Kind' }) as HTMLSelectElement).value).toBe('tool')
    expect(within(panel().getByRole('region', { name: 'Shapes' })).getAllByRole('button').filter(b => b.classList.contains('crEdShapeCard'))).toHaveLength(11)
    for (const size of [132, 52, 40, 20]) expect(panel().getByRole('img', { name: `Lantern at ${size} pixels` })).toBeTruthy()
    expect(panel().getByText('Publish adds it to an item’s picture tiles, under Tool. Writers never see a draft.')).toBeTruthy()
    expect(window.localStorage.getItem('scriblr.aui.designer.tab')).toContain('items')
  }, 20000)

  it('draws a shape snapped to tenths, names it, colours it fixed and makes it a shadow, and publishes the picture alone', async () => {
    const backend = creatorEditorBackend()
    const user = userEvent.setup()
    await openLantern(user)
    const view = within(screen.getByRole('toolbar', { name: 'Stage' }))
    await user.click(view.getByRole('button', { name: 'Draw' }))
    const s = stage('Lantern')
    s.click(0.12, 0.13, true)
    s.click(0.52, 0.1)
    s.click(0.3, 0.42)
    fireEvent.keyDown(s.svg, { key: 'Enter' })
    expect(screen.getByText('· Lantern · changed · not published')).toBeTruthy()
    const shape = () => within(panel().getByRole('group', { name: 'The shape picked' }))
    await user.type(shape().getByRole('textbox', { name: 'Shape name' }), 'Wick')
    await user.click(shape().getByRole('button', { name: 'Fixed' }))
    await user.click(shape().getByRole('button', { name: 'Shadow' }))
    // As the lantern's glass shadow is.
    expect(panel().getAllByText('fixed, light · shadow')).toHaveLength(2)
    // Mirror makes a copy flipped across the middle.
    await user.click(view.getByRole('button', { name: 'Mirror' }))
    expect((shape().getByRole('textbox', { name: 'Shape name' }) as HTMLInputElement).value).toBe('Wick, mirrored')
    await user.click(screen.getByRole('button', { name: 'Publish to writers' }))
    await waitFor(() => expect(panel().getByText('Published')).toBeTruthy())
    expect(backend.bodies.find(b => b.call === 'POST /character-library/publish')?.body).toEqual({ items: ['item.lantern'] })
    const lantern = backend.library.items.find(i => i.id === 'item.lantern')!
    expect(lantern.shapes).toHaveLength(13)
    expect(lantern.shapes[11]).toEqual({ tone: 'shadow', name: 'Wick', color: '#f3d27a', points: [[0.1, 0.1, 1], [0.5, 0.1], [0.3, 0.4]] })
    expect(lantern.shapes[12].points).toEqual([[0.7, 0.4], [0.5, 0.1], [0.9, 0.1, 1]])
  }, 20000)

  it('moves the shape picked with Select and the arrow keys, and drags a point with Points', async () => {
    creatorEditorBackend()
    const user = userEvent.setup()
    await openItems(user)
    await user.click(kind('Tool'))
    await user.click(pictures().getByRole('button', { name: 'New picture' }))
    expect((panel().getByRole('textbox', { name: 'Picture name' }) as HTMLInputElement).value).toBe('New picture')
    expect(panel().getByText('Draft')).toBeTruthy()
    const s = stage('New picture')
    const body = s.svg.querySelector('.crEdHit') as SVGPathElement
    fireEvent.pointerDown(body, { ...s.client(0.5, 0.5), pointerId: 1 })
    fireEvent.pointerMove(s.svg, { ...s.client(0.62, 0.48), pointerId: 1 })
    fireEvent.pointerUp(s.svg, { ...s.client(0.62, 0.48), pointerId: 1 })
    fireEvent.keyDown(s.svg, { key: 'ArrowDown' })
    const view = within(screen.getByRole('toolbar', { name: 'Stage' }))
    await user.click(view.getByRole('button', { name: 'Points' }))
    const svg = within(s.svg as unknown as HTMLElement)
    fireEvent.pointerDown(svg.getByRole('button', { name: 'Point 1' }), { ...s.client(0.4, 0.4), pointerId: 1 })
    fireEvent.pointerMove(s.svg, { ...s.client(0.33, 0.31), pointerId: 1 })
    fireEvent.pointerUp(s.svg, { ...s.client(0.33, 0.31), pointerId: 1 })
    const points = Array.from(s.svg.querySelectorAll('.crEdPoint')).map(c => [Number(c.getAttribute('cx')) / 64, Number(c.getAttribute('cy')) / 64].map(n => Math.round(n * 100) / 100))
    expect(points).toEqual([[0.3, 0.3], [0.8, 0.4], [0.8, 0.8], [0.4, 0.8]])
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(Array.from(s.svg.querySelectorAll('.crEdPoint')).map(c => Number(c.getAttribute('cx')) / 64)[0]).toBeCloseTo(0.4)
  }, 20000)

  it('keeps the list of kinds: renames, adds, takes off and moves one; a picture keeps a kind taken off; the list publishes on its own', async () => {
    const backend = creatorEditorBackend()
    const user = userEvent.setup()
    await openItems(user)
    await user.click(kind('Tool'))
    const name = side().getByRole('textbox', { name: 'Kind name' })
    await user.clear(name)
    await user.type(name, 'Tools')
    await user.click(side().getByRole('button', { name: 'Rename' }))
    expect(kindNames()[1]).toBe('Tools')
    expect(side().getByText('The list is changed, not published')).toBeTruthy()
    // A new kind, with a picture of it.
    await user.click(side().getByRole('button', { name: 'Add a kind' }))
    expect(kindNames().at(-1)).toBe('New kind')
    expect(pictures().getByText('No pictures of this kind yet.')).toBeTruthy()
    await user.click(pictures().getByRole('button', { name: 'New picture' }))
    expect((panel().getByRole('combobox', { name: 'Kind' }) as HTMLSelectElement).value).toBe('new-kind')
    // Taken off, Tools' pictures keep it: they are Not in the list.
    await user.click(kind('Tools'))
    await user.click(side().getByRole('button', { name: 'Take Tools off the list' }))
    expect(kindNames()).not.toContain('Tools')
    await user.click(kind('Not in the list'))
    expect(pictureNames()).toEqual(['Key', 'Lantern', 'Rope', 'Compass', 'Phone'])
    await user.click(picture('Key'))
    expect((panel().getByRole('combobox', { name: 'Kind' }) as HTMLSelectElement).selectedOptions[0].text).toBe('tool (not in the list)')
    // Other moved up one with its grip.
    fireEvent.keyDown(side().getByRole('button', { name: 'Move Other (Alt+Up or Down)' }), { key: 'ArrowUp', altKey: true })
    expect(kindNames().slice(-3)).toEqual(['Other', 'Treasure', 'New kind'])
    await user.click(side().getByRole('button', { name: 'Publish the list' }))
    await waitFor(() => expect(side().queryByText('The list is changed, not published')).toBeNull())
    expect(backend.bodies.find(b => b.call === 'POST /character-library/publish')?.body).toEqual({ kinds: true })
    expect(backend.kinds.map(k => k.id)).toEqual(['weapon', 'clothing', 'jewel', 'document', 'vehicle', 'other', 'treasure', 'new-kind'])
    // The new picture is still a draft.
    expect(backend.draft.items.map(i => i.id)).toEqual(['item.new'])
  }, 20000)

  it('keeps the colours writers pick from: adds one, makes it its own, takes one off; the picture in each', async () => {
    creatorEditorBackend()
    const user = userEvent.setup()
    await openLantern(user)
    const colours = () => within(panel().getByRole('region', { name: 'Colours writers pick from' }))
    expect(colours().getAllByRole('img').length).toBe(6)
    fireEvent.input(colours().getByLabelText('A colour to add'), { target: { value: '#123456' } })
    await user.click(colours().getByRole('button', { name: 'Add' }))
    expect(colours().getByRole('button', { name: '#123456' }).getAttribute('aria-pressed')).toBe('true')
    await user.click(colours().getByRole('button', { name: 'Make it its own' }))
    expect(colours().getByRole('button', { name: '#123456, its own' })).toBeTruthy()
    await user.click(colours().getByRole('button', { name: '#d4af37' }))
    await user.click(colours().getByRole('button', { name: 'Take it off' }))
    expect(colours().queryByRole('button', { name: '#d4af37' })).toBeNull()
    // The stage previews in a colour of the picture.
    await user.click(within(screen.getByRole('toolbar', { name: 'Stage' })).getByRole('button', { name: 'Preview in #b38a3a' }))
    expect(colours().getByRole('button', { name: '#b38a3a' }).getAttribute('aria-pressed')).toBe('true')
  }, 20000)

  it('finds pictures across kinds, duplicates one, and takes one out and puts it back', async () => {
    const backend = creatorEditorBackend()
    const user = userEvent.setup()
    await openLantern(user)
    await user.type(side().getByRole('searchbox', { name: 'Search the pictures' }), 'bo')
    expect(pictures().getByRole('heading').textContent).toMatch(/^Found/)
    expect(pictureNames()).toEqual(expect.arrayContaining(['Boat', 'Bottle', 'Bow', 'Book']))
    await user.clear(side().getByRole('searchbox', { name: 'Search the pictures' }))
    await user.click(panel().getByRole('button', { name: 'Duplicate' }))
    expect((panel().getByRole('textbox', { name: 'Picture name' }) as HTMLInputElement).value).toBe('Lantern (copy)')
    await user.click(picture('Key'))
    await user.click(panel().getByRole('button', { name: 'Take out' }))
    await user.click(panel().getByRole('button', { name: 'Confirm take out' }))
    const taken = within(side().getByRole('region', { name: 'Taken out' }))
    expect(taken.getByText('Key')).toBeTruthy()
    await user.click(taken.getByRole('button', { name: 'Put back' }))
    await waitFor(() => expect(side().queryByRole('region', { name: 'Taken out' })).toBeNull())
    expect(backend.bodies.find(b => b.call === 'POST /character-library/discard')?.body).toEqual({ items: ['item.key'] })
  }, 20000)
})
