import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { OutlineNode, PlotNode } from '../../../../api/types'
import { emptyDay } from '../../../../lib/facets'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import { mockFetchBy } from '../../../../test/mockFetch'
import { localToday } from '../schedule/useSchedule'
import ShelfAnalytics from './ShelfAnalytics'

const o = (id: string, kind: OutlineNode['kind'], parentId: string | null, order = 0, over: Partial<OutlineNode> = {}): OutlineNode =>
  ({ id, kind, parentId, order, title: id, synopsis: '', draftRef: null, chapterCountTarget: null, wordCountGoal: null, ...over } as OutlineNode)
const p = (id: string, kind: PlotNode['kind'], parentId: string | null, over: Partial<PlotNode> = {}): PlotNode =>
  ({ id, kind, parentId, order: 0, title: id, body: '', sourceFieldId: null, customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null, ...over } as PlotNode)
const at = (targetId: string) => [{ id: `pl-${targetId}`, targetId, paragraphIndex: null, awareness: null }]

const outlineNodes = [
  o('frost', 'book', null, 0, { title: 'Frost', wordCountGoal: 1000 }), o('f1', 'chapter', 'frost', 0), o('f1m', 'moment', 'f1'),
  o('f2', 'chapter', 'frost', 1), o('f3', 'chapter', 'frost', 2), o('f4', 'chapter', 'frost', 3),
  o('thaw', 'book', null, 1, { title: 'Thaw' }), o('t1', 'chapter', 'thaw', 0),
]
const plotNodes = [
  p('romance', 'category', null, { title: 'Romance' }), p('wren', 'plotline', 'romance', { title: 'Wren Ashby' }),
  p('w1', 'plotpoint', 'wren', { placements: at('f1m') }), p('w2', 'plotpoint', 'wren', { placements: at('f4') }),
]

function answers() {
  const today = localToday()
  return mockFetchBy(url => {
    if (url.endsWith('/analytics')) return { perChapter: [], perBook: [{ nodeId: 'frost', wordCount: 820 }], nodeWordCounts: { frost: 820 } }
    if (url.includes('/activity/facets')) return { today, events: [], daily: { [today]: { ...emptyDay(), draft: 400 } }, monthly: {}, sittings: { [today]: 2 } }
    if (url.includes('/revision-summaries')) return [{ chapterId: 'f1', snapshotId: 's', createdAt: '', label: '', trigger: 'manual', wordCount: 0 }]
    if (url.includes('/characters')) return [{}, {}, {}]
    if (url.includes('/items')) return [{}]
    if (url.includes('/places')) return [{}, {}]
    return {}
  })
}

const w = makeWorkspace({ activeProjectId: 'p1', outlineNodes, plotNodes })

describe('the Project console\'s Analytics tile (SL2)', () => {
  it('reads the whole project: each book\'s progress, what the project holds, the plotlines through each chapter, the balance and the pace', async () => {
    answers()
    render(<ShelfAnalytics w={w} />)
    const progress = screen.getByRole('region', { name: 'Progress' })
    expect(within(progress).getByRole('group', { name: 'Frost' })).toBeTruthy()
    expect(within(progress).getByRole('group', { name: 'Thaw' })).toBeTruthy()
    await waitFor(() => expect(within(screen.getByRole('group', { name: 'Frost' })).getByText('82%')).toBeTruthy())
    // one chapter of four with moments, and one revised; its one plotline, with both its plotpoints placed
    expect(within(screen.getByRole('group', { name: 'Frost' })).getAllByText('25%')).toHaveLength(2)
    expect(within(screen.getByRole('group', { name: 'Frost' })).getAllByText('100%')).toHaveLength(2)
    expect(within(screen.getByRole('group', { name: 'Thaw' })).getByText('no word goal')).toBeTruthy()

    const complexity = screen.getByRole('region', { name: 'Complexity' })
    await waitFor(() => expect(within(complexity).getByText('3').nextSibling?.textContent).toBe('characters'))
    expect(within(complexity).getByRole('img', { name: 'From 0 to 1 plotlines a chapter; the most in chapter 1' })).toBeTruthy()
    expect(within(complexity).getByText('Wren Ashby (Romance)')).toBeTruthy()
    expect(within(complexity).getByText('2 chapters, 2 to 3')).toBeTruthy()

    const heat = within(screen.getByRole('region', { name: 'Balance' })).getByRole('img', { name: 'How much of each chapter each plotline takes up' })
    expect(heat.querySelectorAll('i')).toHaveLength(5) // one plotline, five chapters across the two books

    const pace = screen.getByRole('region', { name: 'Pace' })
    await waitFor(() => expect(within(pace).getByText('200')).toBeTruthy()) // 400 words in two sittings
    expect(within(pace).getByText(/no word goal yet/)).toBeTruthy()
  })

  it('narrows to one book from the choice of books', async () => {
    answers()
    const user = userEvent.setup()
    render(<ShelfAnalytics w={w} />)
    const choice = screen.getByRole('group', { name: 'Which books' })
    expect(within(choice).getByRole('button', { name: 'Whole project' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(choice).getByRole('button', { name: 'Thaw' }))
    expect(within(choice).getByRole('button', { name: 'Thaw' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(screen.getByRole('region', { name: 'Progress' })).queryByRole('group', { name: 'Frost' })).toBeNull()
    expect(screen.getByText('Plotlines through each chapter of Thaw')).toBeTruthy()
    expect(screen.getByText('Place plotpoints in chapters to see how the plotlines share them.')).toBeTruthy()
  })
})
