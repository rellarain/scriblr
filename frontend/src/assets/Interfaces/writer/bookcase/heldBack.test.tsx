import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetSettingsForTests } from '../../../../settings/settingsStore'
import { draftBackend } from '../../../../test/draftBackend'
import { outlineNode, projectIndex, standInBackend } from '../../../../test/workspaceBackend'
import { useWriterWorkspace, type WriterWorkspace } from '../useWriterWorkspace'
import { DraftsProvider } from './draft/DraftsProvider'
import OutlineTile from './outline/OutlineTile'
import { AssignProvider } from './plot/assignTool'
import { useTemplates } from './useTemplates'
import WriterSettings from './WriterSettings'

// Publishing, held back for WUI v2 (features.ts), comes back where it belongs when the switch is on: the readers in the writer's settings, and Publish in a
// book's and a chapter's form in the Outline.
vi.mock('../../../../features', () => ({ V2_FEATURES: true, SCHEDULE_V2: true }))

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests() })

const OUTLINE = [outlineNode('b1', 'book', null, 'Low Water'), outlineNode('c1', 'chapter', 'b1', 'The ferry'), { ...outlineNode('t1', 'moment', 'c1', '', -1), freeDraft: true }]
let w: WriterWorkspace
function Outline() {
  w = useWriterWorkspace()
  return w.hasOpenProject ? <DraftsProvider w={w}><AssignProvider w={w}><OutlineTile w={w} onPlot={() => {}} /></AssignProvider></DraftsProvider> : null
}

describe('publishing, when it is on', () => {
  it('lists the books readers have in the writer\u2019s settings', async () => {
    standInBackend({}, path => (path === '/author/books' ? [] : undefined))
    const Settings = () => <WriterSettings tool={useTemplates()} projects={[]} open={null} />
    render(<Settings />)
    expect(await screen.findByText('Readers and earnings')).toBeTruthy()
  })

  it('is in a chapter\u2019s form, which keeps a dated copy of its text, and in a book\u2019s', async () => {
    const draft = draftBackend({ c1: { t1: 'The ferry came in.' } })
    const published: unknown[] = []
    standInBackend({ p1: { index: projectIndex('p1', 'Harbor'), outline: OUTLINE } }, (path, method, init) => {
      if (path.endsWith('/publications/c1')) { if (method === 'POST') published.push({ id: 'pub1', publishedAt: '2026-12-20T10:00:00Z' }); return published }
      if (path.includes('/analytics')) return { perChapter: [], perBook: [], nodeWordCounts: { t1: 4, c1: 4, b1: 4 } }
      if (path === '/library/readers') return []
      if (path.endsWith('/feedback')) return null
      if (path.endsWith('/listing')) return { listed: false, editions: [], invites: {}, meta: { type: 'novel', blurb: '', genres: [], tags: [], tropes: [], flags: [], buyPriceCents: 900, coverHue: null } }
      return draft.answer(path, method, init)
    })
    render(<Outline />)
    await waitFor(() => expect(w.projects).toHaveLength(1))
    await act(async () => { await w.openProject('p1') })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /^Low Water, book 1/ }))
    await user.click(screen.getByRole('button', { name: 'Edit Chapter 1' }))
    expect(screen.getByText('Not published yet')).toBeTruthy()
    const publish = screen.getByRole('button', { name: 'Publish chapter' })
    await waitFor(() => expect(publish).toBeEnabled())
    await user.click(publish)
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Publish' }))
    expect(await screen.findByText(/^Last published /)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Edit Book' }))
    await user.click(screen.getByRole('button', { name: 'Publish' }))
    expect(await screen.findByText('Publish the book', { selector: '.wrCardTitle' })).toBeTruthy()
  })
})
