import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MapShape, OutlineNode } from '../../../../api/types'
import { storyPoints } from '../characters/story'
import { momentKey, setStorySystems } from '../storyTime'
import { standardSystem } from '../timeSystem'
import { TimeBar } from './TimeBar'

// A map in time (ST10): a slider over this map's changes and the scenes set here, in time order; Play; and any chapter, scene or moment.

const day = (y: number) => ({ system: 'standard', values: { year: y, month: 0, day: 1 } })
let order = 0
const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, extra: Partial<OutlineNode> = {}) =>
  ({ id, kind, parentId, order: order++, title: id, synopsis: '', draftRef: null, ...extra } as OutlineNode)
const outline = [node('b', 'book', null), node('c1', 'chapter', 'b'), node('s1', 'scene', 'c1', { title: 'Arrival', time: day(1880) }), node('c2', 'chapter', 'b'), node('s2', 'scene', 'c2', { time: day(1890) })]
const points = storyPoints(outline)
const mill = { id: 'mill', name: 'The Mill', points: [], history: [
  { id: 'a', at: 's2', state: 'ruined', note: 'the flood', points: [] },
  { id: 'b', at: '', time: day(1885), state: 'changed', note: '', points: [] },
] } as unknown as MapShape

afterEach(() => setStorySystems([]))

function bar(at = '') {
  const onAt = vi.fn()
  render(<TimeBar draft={{ id: 'm', shapes: [mill] }} points={points} at={at} onAt={onAt} scenes={[{ id: 's1', title: 'Arrival' }]} />)
  return { onAt, group: within(screen.getByRole('group', { name: 'The map in time' })) }
}

describe('the time bar', () => {
  it('steps through the changes and the scenes set here in time order', () => {
    setStorySystems([standardSystem()])
    const { onAt, group } = bar()
    const slider = group.getByRole('slider', { name: "Step through this map's changes and scenes" })
    expect(slider).toHaveAttribute('max', '3')
    expect(slider).toHaveAttribute('aria-valuetext', 'From the start')
    fireEvent.change(slider, { target: { value: '1' } })
    expect(onAt).toHaveBeenLastCalledWith('s1')
    fireEvent.change(slider, { target: { value: '2' } })
    expect(onAt).toHaveBeenLastCalledWith(momentKey(day(1885)))
    fireEvent.change(slider, { target: { value: '3' } })
    expect(onAt).toHaveBeenLastCalledWith('s2')
    // A chip for each change and for the scene set here (not one already a change's).
    expect(group.getByRole('button', { name: 's2' })).toHaveAttribute('title', 'The Mill ruined: the flood')
    expect(group.getByRole('button', { name: 'Arrival' })).toHaveAttribute('title', 'The scene Arrival, set here')
  })

  it('says where it is, and takes any chapter, scene or moment from its list', () => {
    setStorySystems([standardSystem()])
    const { onAt, group } = bar(momentKey(day(1885)))
    expect(group.getByRole('slider')).toHaveAttribute('aria-valuetext', 'Thursday, January 1, 1885')
    const list = group.getByRole('combobox', { name: 'Show the map at' })
    expect(within(list).getAllByRole('option').map(o => o.textContent)).toContain('Thursday, January 1, 1885')
    fireEvent.change(list, { target: { value: 'c2' } })
    expect(onAt).toHaveBeenLastCalledWith('c2')
    expect(group.getByRole('button', { name: 'Play the changes' })).not.toBeDisabled()
  })
})
