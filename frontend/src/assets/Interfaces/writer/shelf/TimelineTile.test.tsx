import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { OutlineNode, TimeSystem } from '../../../../api/types'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import { standardSystem } from '../timeSystem'
import TimelineTile from './TimelineTile'

let order = 0
const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, extra: Partial<OutlineNode> = {}) =>
  ({ id, kind, parentId, order: order++, title: id, synopsis: '', draftRef: null, ...extra } as OutlineNode)
const tides: TimeSystem = { id: 'tides', name: 'The Tidal Reckoning', units: [{ id: 'year', label: 'Year', kind: 'number', names: [] }], link: { systemId: 'standard', at: 412, equals: 1871 } }

const nodes = [
  node('frost', 'book', null, { title: 'Frost', timeSystemId: 'tides' }),
  node('f1', 'chapter', 'frost', { title: 'The orchard keeper' }), node('f1s', 'scene', 'f1', { timeValue: { year: 412 } }),
  node('f2', 'chapter', 'frost', { title: 'The First Frost' }), node('f2s', 'scene', 'f2', { timeValue: { year: 398 } }),
  node('f3', 'chapter', 'frost', { title: 'Loose ends' }),
  node('thaw', 'book', null, { title: 'Thaw' }),
  node('t1', 'chapter', 'thaw', { title: 'Meltwater' }), node('t1s', 'scene', 't1', { timeValue: { year: 1872, month: 2 } }),
]

function timeline() {
  const openChapter = vi.fn()
  render(<TimelineTile w={makeWorkspace({
    activeProject: { projectId: 'p1', title: 'Orchard', settings: { timeSystems: [standardSystem(), tides] } },
    outlineNodes: nodes, levelFillOf: () => 'rgb(40, 60, 90)', openChapter,
  })} />)
  return { openChapter }
}
const blocks = (group: string) => within(screen.getByRole('group', { name: group })).getAllByRole('button').map(b => b.getAttribute('aria-label'))

describe('the Outline console\'s Timeline tile (SL7)', () => {
  it('puts the dated chapters in story order, linked systems together, with the axes of both systems', () => {
    timeline()
    expect(blocks('Story order: The Tidal Reckoning')).toEqual([
      'Chapter 2, The First Frost: Year 398, a flashback', 'Chapter 1, The orchard keeper: Year 412', 'Chapter 1, Meltwater: March, 1872',
    ])
    expect(screen.getByText('Dated in The Tidal Reckoning; Standard date & time follows its link')).toBeInTheDocument()
    const grid = screen.getByRole('group', { name: 'Story order: The Tidal Reckoning' })
    expect(within(grid).getByText('Year 1857')).toBeInTheDocument() // 398 in the Gregorian years
    expect(within(grid).getByText('Year 413')).toBeInTheDocument() // Thaw's 1872 in the Tidal Reckoning
    expect(within(screen.getByRole('group', { name: 'Not dated yet' })).getByRole('button', { name: 'Frost: 3 Loose ends' })).toBeInTheDocument()
  })

  it('shows reading order, book after book, each chapter with its time', () => {
    timeline()
    fireEvent.click(screen.getByRole('button', { name: 'Reading order' }))
    expect(screen.getByRole('button', { name: 'Reading order' })).toHaveAttribute('aria-pressed', 'true')
    expect(blocks('Reading order')).toEqual([
      'Chapter 1, The orchard keeper: Year 412', 'Chapter 2, The First Frost: Year 398, a flashback', 'Chapter 3, Loose ends: not dated', 'Chapter 1, Meltwater: March, 1872',
    ])
  })

  it('hides a book that is not chosen', () => {
    timeline()
    fireEvent.click(within(screen.getByRole('group', { name: 'Books shown' })).getByRole('button', { name: 'Frost' }))
    expect(blocks('Story order: Standard date & time')).toEqual(['Chapter 1, Meltwater: March, 1872'])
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
