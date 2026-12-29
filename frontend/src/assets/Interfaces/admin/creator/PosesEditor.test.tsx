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

const panel = () => within(screen.getByRole('complementary', { name: 'Pose' }))
const list = () => within(screen.getByRole('complementary', { name: 'Poses' }))
// The stage at ten pixels a unit from the page's corner.
function stage() {
  const svg = screen.getByRole('img', { name: /on the base body|on the starter character/ }) as unknown as SVGSVGElement
  const [x, y, w, h] = (svg.getAttribute('viewBox') ?? '0 0 1 1').split(' ').map(Number)
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: w * 10, height: h * 10, right: w * 10, bottom: h * 10, x: 0, y: 0, toJSON: () => ({}) })
  return { svg, client: (fx: number, fy: number) => ({ clientX: (fx - x) * 10, clientY: (fy - y) * 10 }), within: within(svg as unknown as HTMLElement) }
}
async function openPoses(user: ReturnType<typeof userEvent.setup>) {
  render(<DesignerConsole />)
  await user.click(await screen.findByRole('tab', { name: 'Poses' }))
  return list()
}

// (R2) After the stances, the emotions: each opens to its grid of bodies.
const EMOTIONS = ['Happy', 'Excited', 'Loving', 'Proud', 'Amused', 'Relieved', 'Awed', 'Curious', 'Pensive', 'Determined', 'Confused', 'Suspicious', 'Smug', 'Shocked', 'Scared', 'Anxious', 'Shy', 'Ashamed', 'Sad', 'Angry', 'Disgusted', 'In pain', 'Tired', 'Bored']

describe('AUI > Designer > Poses (C5a)', () => {
  it('lists the poses, opens one, and remembers the tab', async () => {
    creatorEditorBackend()
    const user = userEvent.setup()
    const poses = await openPoses(user)
    expect(poses.getAllByRole('button').filter(b => b.classList.contains('crEdPart')).map(b => b.textContent)).toEqual(['Standing', 'Sitting', 'Walking', 'Arms crossed', 'Hands on hips', 'Pointing', ...EMOTIONS])
    expect(screen.getByRole('tab', { name: 'Poses' }).getAttribute('aria-selected')).toBe('true')
    await user.click(poses.getByRole('button', { name: 'Hands on hips' }))
    expect((panel().getByRole('textbox', { name: 'Pose name' }) as HTMLInputElement).value).toBe('Hands on hips')
    expect(panel().getByText(/^Both upper arms, both forearms, both hands, both thighs, both shins/)).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Hands on hips on the base body' })).toBeTruthy()
    expect(panel().getByRole('img', { name: 'Hands on hips on a heavy body' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /^Elbow, the (right|left)/ })).toHaveLength(2)
    expect(window.localStorage.getItem('scriblr.aui.designer.tab')).toContain('poses')
  }, 20000)

  it('turns a bone by dragging its joint (one step of undo), with the mirror moving both sides, and publishes the pose', async () => {
    const backend = creatorEditorBackend()
    const user = userEvent.setup()
    await openPoses(user)
    const s = stage()
    const elbow = s.within.getByRole('button', { name: 'Elbow, the right (turns the upper arm)' })
    const sx = Number(screen.getAllByRole('img')[0] && elbow.getAttribute('cx'))
    // Drag the right elbow straight out from the shoulder: the upper arm swings out.
    const shoulder = s.within.getByRole('button', { name: 'Shoulder, the right (tilts the shoulders)' })
    const [shx, shy] = [Number(shoulder.getAttribute('x')) + Number(shoulder.getAttribute('width')) / 2, Number(shoulder.getAttribute('y')) + Number(shoulder.getAttribute('height')) / 2]
    fireEvent.pointerDown(elbow, { ...s.client(sx, Number(elbow.getAttribute('cy'))), pointerId: 1 })
    fireEvent.pointerMove(s.svg, { ...s.client(shx + 60, shy), pointerId: 1 })
    fireEvent.pointerUp(s.svg, { ...s.client(shx + 60, shy), pointerId: 1 })
    expect(panel().getByText('Changed')).toBeTruthy()
    expect(within(panel().getByRole('region', { name: 'Bone' })).getByRole('heading').textContent).toBe('The right upper arm (and the left)')
    expect((panel().getByRole('spinbutton', { name: 'Bend in degrees' }) as HTMLInputElement).value).toBe('90')
    expect(panel().getByText(/^Both upper arms/)).toBeTruthy()
    expect(s.svg.querySelector('.crEdJointLabel text')?.textContent).toBe('Elbow · 90°')
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(panel().getByText('Nothing: it is standing.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Redo' }))
    // Without the mirror, one side; the bend typed; how long it looks.
    await user.click(panel().getByRole('button', { name: 'Both sides at once' }))
    const bend = panel().getByRole('spinbutton', { name: 'Bend in degrees' })
    fireEvent.change(bend, { target: { value: '45' } })
    expect(panel().getByText(/^Both upper arms/)).toBeTruthy()
    fireEvent.change(panel().getByRole('slider', { name: 'Seen length' }), { target: { value: '0.5' } })
    expect(panel().getByText(/^50% of its length/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Publish to writers' }))
    await waitFor(() => expect(panel().getByText('Published')).toBeTruthy())
    expect(backend.bodies.find(b => b.call === 'POST /character-library/publish')?.body).toEqual({ poses: ['standing'] })
    const standing = backend.library.poses.find(p => p.id === 'standing')
    expect(standing?.angles).toMatchObject({ shoulderR: 45, shoulderL: 90 })
    expect(standing?.reach).toEqual({ shoulderR: 0.5 })
  }, 20000)

  it('makes a new pose, bends a bone with the arrow keys, stands it again and takes it out', async () => {
    creatorEditorBackend()
    const user = userEvent.setup()
    const poses = await openPoses(user)
    await user.click(poses.getByRole('button', { name: 'New pose' }))
    expect((panel().getByRole('textbox', { name: 'Pose name' }) as HTMLInputElement).value).toBe('New pose')
    expect(panel().getByText('Draft')).toBeTruthy()
    const s = stage()
    fireEvent.pointerDown(s.within.getByRole('button', { name: 'Knee, the left (turns the thigh)' }), { pointerId: 1 })
    fireEvent.pointerUp(s.svg, { pointerId: 1 })
    fireEvent.keyDown(s.svg, { key: 'ArrowRight', shiftKey: true })
    fireEvent.keyDown(s.svg, { key: 'ArrowRight' })
    expect((panel().getByRole('spinbutton', { name: 'Bend in degrees' }) as HTMLInputElement).value).toBe('3')
    expect(panel().getByText('Both thighs')).toBeTruthy()
    await user.click(panel().getByRole('button', { name: 'Standing' }))
    expect(panel().getByText('Nothing: it is standing.')).toBeTruthy()
    await user.click(panel().getByRole('button', { name: 'Take out' }))
    await user.click(panel().getByRole('button', { name: 'Confirm take out' }))
    expect(list().getAllByRole('button').filter(b => b.classList.contains('crEdPart')).map(b => b.textContent)).not.toContain('New poseDraft')
    expect((panel().getByRole('textbox', { name: 'Pose name' }) as HTMLInputElement).value).toBe('Standing')
    expect(panel().queryByRole('button', { name: 'Take out' })).toBeNull()
  }, 20000)

  it('moves the trunk by its sliders and its handles, aims the legs again, brings a limb in front and sets the hands (FG5)', async () => {
    const backend = creatorEditorBackend()
    const user = userEvent.setup()
    const poses = await openPoses(user)
    await user.click(poses.getByRole('button', { name: 'New pose' }))
    const trunk = () => within(panel().getByRole('region', { name: 'Trunk' }))
    const value = (name: string) => Number((trunk().getByRole('slider', { name }) as HTMLInputElement).value)
    fireEvent.change(trunk().getByRole('slider', { name: 'Trunk: hips' }), { target: { value: '8' } })
    expect(panel().getByText('The trunk')).toBeTruthy()
    // The pit of the neck dragged sideways leans the trunk (one step of undo).
    const s = stage()
    const neck = s.within.getByRole('button', { name: 'Pit of the neck (leans the trunk)' })
    const [nx, ny] = [Number(neck.getAttribute('x')) + Number(neck.getAttribute('width')) / 2, Number(neck.getAttribute('y')) + Number(neck.getAttribute('height')) / 2]
    fireEvent.pointerDown(neck, { ...s.client(nx, ny), pointerId: 1 })
    fireEvent.pointerMove(s.svg, { ...s.client(nx + 14, ny), pointerId: 1 })
    fireEvent.pointerUp(s.svg, { ...s.client(nx + 14, ny), pointerId: 1 })
    expect(value('Trunk: lean')).toBeGreaterThan(2)
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(value('Trunk: lean')).toBe(0)
    expect(value('Trunk: hips')).toBe(8)
    await user.click(screen.getByRole('button', { name: 'Redo' }))
    // The head follows the shoulders and the lean until it has a tilt of its own.
    const follows = trunk().getByRole('button', { name: 'The head follows' })
    expect(follows.getAttribute('aria-pressed')).toBe('true')
    await user.click(follows)
    expect(trunk().getByRole('button', { name: 'The head follows' }).getAttribute('aria-pressed')).toBe('false')
    // Tilted hips lift a foot: the legs are aimed again with the weight on one.
    await user.click(trunk().getByRole('button', { name: 'Stand on the right leg' }))
    expect(panel().getByText(/both thighs, both shins/i)).toBeTruthy()
    // A limb in front of the body.
    const front = within(panel().getByRole('group', { name: 'Limbs in front of the body' }))
    await user.click(front.getByRole('button', { name: 'Right leg' }))
    expect(front.getByRole('button', { name: 'Right leg' }).getAttribute('aria-pressed')).toBe('true')
    // The hands: with the mirror on both take the shape picked from the pictures; then one alone, its turn and its tip.
    const right = () => within(panel().getByRole('group', { name: 'The right hand' }))
    expect(within(right().getByRole('group', { name: 'The right hand’s shape' })).getAllByRole('button')).toHaveLength(8)
    expect(right().getByRole('button', { name: 'Relaxed' }).getAttribute('aria-pressed')).toBe('true')
    await user.click(right().getByRole('button', { name: 'Fist' }))
    expect(within(panel().getByRole('group', { name: 'The left hand' })).getByRole('button', { name: 'Fist' }).getAttribute('aria-pressed')).toBe('true')
    await user.click(panel().getByRole('button', { name: 'Both sides at once' }))
    expect(right().getByRole('button', { name: 'Turns as the arm lies' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.change(right().getByRole('slider', { name: 'The right hand’s turn' }), { target: { value: '120' } })
    expect(right().getByRole('button', { name: 'Turns as the arm lies' }).getAttribute('aria-pressed')).toBe('false')
    fireEvent.change(right().getByRole('slider', { name: 'The right hand’s tip' }), { target: { value: '-20' } })
    await user.click(right().getByRole('button', { name: 'Tucked under' }))
    await user.click(screen.getByRole('button', { name: 'Publish to writers' }))
    await waitFor(() => expect(panel().getByText('Published')).toBeTruthy())
    const made = backend.library.poses.find(p => p.id === 'pose')
    expect(made?.torso).toMatchObject({ hips: 8, head: 0 })
    expect(made?.torso?.lean).toBeGreaterThan(2)
    expect(made?.front).toEqual({ legR: true })
    expect(made?.hands).toEqual({ R: { shape: 'fist', turn: 120, tip: -20, under: true }, L: { shape: 'fist' } })
    expect(made?.angles.hipR).toBe(made?.angles.kneeR)
    expect(made?.reach?.hipL).toBeLessThan(1)
    // Square: the trunk as it stands.
    await user.click(trunk().getByRole('button', { name: 'Square' }))
    expect(value('Trunk: hips')).toBe(0)
    expect(trunk().getByRole('button', { name: 'The head follows' }).getAttribute('aria-pressed')).toBe('true')
  }, 20000)


  it('opens an emotion to its grid of bodies, says what a body takes in, and makes one between two made (R2)', async () => {
    creatorEditorBackend()
    const user = userEvent.setup()
    const poses = await openPoses(user)
    expect(within(poses.getByRole('region', { name: 'Poses list' })).getByText('Stances')).toBeTruthy()
    await user.click(poses.getByRole('button', { name: 'Shocked' }))
    const grid = within(poses.getByRole('table', { name: 'Shocked: bodies by level and variation' }))
    // Variation A is the face only: the bodies start at B, and the next letter is free to start one.
    expect(grid.getAllByRole('rowheader').map(h => h.textContent)).toEqual(['B', 'C', 'D'])
    expect(grid.getAllByRole('button', { name: /: made$/ }).map(b => b.getAttribute('aria-label'))).toEqual(['Shocked 4B: made', 'Shocked 9B: made', 'Shocked 7C: made', 'Shocked 9C: made'])
    await user.click(grid.getByRole('button', { name: 'Shocked 9C: made' }))
    expect((panel().getByRole('textbox', { name: 'Pose name' }) as HTMLInputElement).value).toBe('Both hands to the mouth')
    expect((panel().getByRole('combobox', { name: 'Emotion' }) as HTMLSelectElement).value).toBe('shocked')
    const takes = within(panel().getByRole('group', { name: 'What it takes in' }))
    expect(takes.getAllByRole('button').map(b => `${b.textContent}:${b.getAttribute('aria-pressed')}`)).toEqual(['Arms:true', 'Hands:true', 'Legs:true'])
    await user.click(takes.getByRole('button', { name: 'Legs' }))
    expect(takes.getByRole('button', { name: 'Legs' })).toHaveAttribute('aria-pressed', 'false')
    expect(panel().getByText('Changed')).toBeTruthy()
    // (R2) The trunk has the shoulders' raise.
    expect((panel().getByRole('slider', { name: 'Trunk: raise' }) as HTMLInputElement).value).toBe('0.5')
    // A body between two made ones is made from what is worked out there.
    await user.click(poses.getByRole('button', { name: 'Shocked 8C: worked out: make this body' }))
    expect(poses.getByRole('button', { name: 'Shocked 8C: made' })).toHaveAttribute('aria-pressed', 'true')
    expect(panel().getByText('Draft')).toBeTruthy()
  }, 30000)
})
