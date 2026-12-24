import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { OutlineNode, TimeSystem } from '../../../../api/types'
import { formatMoment } from '../../../../lib/calendar'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import { standardSystem } from '../timeSystem'
import TimelineTile from './TimelineTile'

let order = 0
const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, extra: Partial<OutlineNode> = {}) =>
  ({ id, kind, parentId, order: order++, title: id, synopsis: '', draftRef: null, ...extra } as OutlineNode)
// Years only, a year as long as an Earth year, anchored: its 412 is 1871.
const tides: TimeSystem = {
  id: 'tides', name: 'The Tidal Reckoning', baseLength: 24 * 365, units: [{ id: 'year', label: 'Year', kind: 'number', names: [] }],
  anchor: { system: 'standard', at: { year: 412 }, equals: { year: 1871, month: 0, day: 1 } },
}
const systems = [standardSystem(), tides]
const meltwater = { system: 'standard', values: { year: 1872, month: 2, day: 1 } }
const melt = formatMoment(systems, meltwater)

const nodes = [
  node('frost', 'book', null, { title: 'Frost' }),
  node('f1', 'chapter', 'frost', { title: 'The orchard keeper' }), node('f1s', 'scene', 'f1', { time: { system: 'tides', values: { year: 412 } } }),
  node('f2', 'chapter', 'frost', { title: 'The First Frost' }), node('f2s', 'scene', 'f2', { time: { system: 'tides', values: { year: 398 } } }),
  node('f3', 'chapter', 'frost', { title: 'Loose ends' }),
  node('thaw', 'book', null, { title: 'Thaw' }),
  node('t1', 'chapter', 'thaw', { title: 'Meltwater' }), node('t1s', 'scene', 't1', { time: meltwater }),
]

function timeline() {
  const openChapter = vi.fn()
  render(<TimelineTile w={makeWorkspace({
    activeProject: { projectId: 'p1', title: 'Orchard', settings: { timeSystems: systems } },
    outlineNodes: nodes, levelFillOf: () => 'rgb(40, 60, 90)', openChapter,
  })} />)
  return { openChapter }
}
const blocks = (group: string) => within(screen.getByRole('group', { name: group })).getAllByRole('button').map(b => b.getAttribute('aria-label'))

describe('the Outline\'s Timeline (ST9: every time in its calendar)', () => {
  it('puts the dated chapters in one story order across the calendars, with an axis for each', () => {
    timeline()
    expect(melt).toBe('Friday, March 1, 1872')
    expect(blocks('Story order')).toEqual([
      'Chapter 2, The First Frost: Year 398, a flashback', 'Chapter 1, The orchard keeper: Year 412', `Chapter 1, Meltwater: ${melt}`,
    ])
    expect(screen.getByText('Dated in The Tidal Reckoning and Standard date & time, which meet at their anchors')).toBeInTheDocument()
    const grid = screen.getByRole('group', { name: 'Story order' })
    expect(within(grid).getByText('398')).toBeInTheDocument()
    expect(within(grid).getByText('1872')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Not dated yet' })).getByRole('button', { name: 'Frost: 3 Loose ends' })).toBeInTheDocument()
  })

  it('shows reading order, book after book, each chapter with its time', () => {
    timeline()
    fireEvent.click(screen.getByRole('button', { name: 'Reading order' }))
    expect(screen.getByRole('button', { name: 'Reading order' })).toHaveAttribute('aria-pressed', 'true')
    expect(blocks('Reading order')).toEqual([
      'Chapter 1, The orchard keeper: Year 412', 'Chapter 2, The First Frost: Year 398, a flashback', 'Chapter 3, Loose ends: not dated', `Chapter 1, Meltwater: ${melt}`,
    ])
  })

  it('hides a book that is not chosen', () => {
    timeline()
    fireEvent.click(within(screen.getByRole('group', { name: 'Books shown' })).getByRole('button', { name: 'Frost' }))
    expect(blocks('Story order')).toEqual([`Chapter 1, Meltwater: ${melt}`])
    expect(screen.queryByRole('group', { name: 'Not dated yet' })).toBeNull()
  })

  it('tells the chosen chapter, a flashback with the chapter it is set before, and writes it', () => {
    const { openChapter } = timeline()
    fireEvent.click(screen.getByRole('button', { name: 'Chapter 2, The First Frost: Year 398, a flashback' }))
    const detail = screen.getByLabelText('The chosen chapter')
    expect(detail.textContent).toContain('Year 398. Read 2nd in Frost, happens 1st of 3 in story order: a flashback, set before chapter 1, The orchard keeper.')
    fireEvent.click(within(detail).getByRole('button', { name: 'Write the chapter' }))
    expect(openChapter).toHaveBeenCalledWith('f2')
    fireEvent.click(screen.getByRole('button', { name: 'Frost: 3 Loose ends' }))
    expect(screen.getByLabelText('The chosen chapter').textContent).toContain('Not dated yet')
  })
})
