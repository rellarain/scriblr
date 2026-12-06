import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountPlan, AccountView } from '../api/types'
import { mockAccount } from '../designSystem/mockAccount'
import { initSettings } from '../settings/settingsStore'
import { portfolioTraining } from './portfolioFixture'
import Portfolio from './Portfolio'

// UUI Account › Portfolio (U7) against a pretend backend: the learner of portfolioFixture (Story basics complete, its project still to place) on
// Writer+ (6 shelves), with `projects` projects kept.

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, statusText: '', json: async () => body })
interface Call { method: string; url: string; body: unknown }
let calls: Call[] = []
let account: AccountView

function backend(projects: number, courseProjects: Record<string, string> = {}) {
  account = { ...mockAccount({ kind: 'writer', writerStep: 1, readerStep: 0 }), displayName: 'Mara Quill', usage: { projects, perProject: [] } }
  calls = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const body = init?.body ? JSON.parse(String(init.body)) : null
    calls.push({ method, url, body })
    if (url === '/api/training') { const t = portfolioTraining(); t.progress.projects = courseProjects; return reply(200, t) }
    if (/^\/api\/projects\/p-course-[a-z]+\/shelve$/.test(url) && method === 'POST') {
      account = { ...account, usage: { ...account.usage, projects: account.usage.projects + 1 } }
      return reply(200, { projectId: url.split('/')[3], title: 'Story Basics Workbook', shelved: true })
    }
    if (/^\/api\/projects\/p-course-[a-z]+$/.test(url) && method === 'DELETE') return reply(204, null)
    if (url === '/api/account' && method === 'GET') return reply(200, account)
    if (url === '/api/account/plan' && method === 'PUT') {
      const plan = body as AccountPlan
      account = { ...mockAccount(plan), displayName: 'Mara Quill', usage: account.usage }
      return reply(200, account)
    }
    if (url === '/api/projects/overview') {
      return reply(200, [{ index: { projectId: 'p-glass', title: 'The Glass Orchard', updatedAt: '2026-10-03T12:00:00' }, outline: [], progress: { b1: { words: { done: 12400, total: 80000 } } } }])
    }
    if (url === '/api/projects' && method === 'POST') {
      account = { ...account, usage: { ...account.usage, projects: account.usage.projects + 1 } }
      return reply(200, { projectId: 'p-new', title: (body as { title: string }).title })
    }
    if (url === '/api/projects/p-glass' && method === 'DELETE') {
      account = { ...account, usage: { ...account.usage, projects: account.usage.projects - 1 } }
      return reply(204, null)
    }
    return reply(404, { detail: 'Not here' })
  }))
}

const card = (title: string) => screen.getByText(title, { selector: 'b' }).closest('li') as HTMLElement
const posts = () => calls.filter(c => c.method === 'POST' && c.url === '/api/projects')
// What was changed in the projects and the account (not the settings the placements are saved in).
const changes = () => calls.filter(c => c.method !== 'GET' && /^\/api\/(projects|account)/.test(c.url)).map(c => `${c.method} ${c.url}`)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-05T12:00:00'))
})
afterEach(() => { vi.useRealTimers() })

describe('the Portfolio: course projects made at enrolment (LUI L5)', () => {
  it('puts the Writer project made at enrolment on the free shelf, instead of making one', async () => {
    backend(5, { basics: 'p-course-basics' })
    await initSettings()
    render(<Portfolio />)
    await waitFor(() => expect(within(card('Story Basics Workbook')).getByText('On a shelf')).toBeTruthy())
    expect(changes()).toEqual(['POST /api/projects/p-course-basics/shelve'])
  })

  it('clears the course project from the Writer when that is chosen', async () => {
    backend(6, { basics: 'p-course-basics' })
    await initSettings()
    render(<Portfolio />)
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('radio', { name: /Clear the course project/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: /^Clear Story Basics Workbook/ }))
    await waitFor(() => expect(within(card('Story Basics Workbook')).getByText('Cleared')).toBeTruthy())
    expect(changes()).toEqual(['DELETE /api/projects/p-course-basics'])
  })
})

describe('the Portfolio', () => {
  it('puts a finished writing course’s project on a free shelf, and shows the courses, scores, certificates and weeks', async () => {
    backend(5)
    await initSettings()
    render(<Portfolio />)
    await waitFor(() => expect(within(card('Story Basics Workbook')).getByText('On a shelf')).toBeTruthy())
    expect(posts().map(c => c.body)).toEqual([{ title: 'Story Basics Workbook' }])
    expect(within(card('Lighthouse Exercises')).getByText(/1 of 2 practice met/)).toBeTruthy()
    expect(within(card('Lighthouse Exercises')).getByRole('button', { name: 'Open the course' })).toBeTruthy()

    const opened = vi.fn()
    window.addEventListener('scriblr:open-notice', opened)
    fireEvent.click(within(card('Story Basics Workbook')).getByRole('button', { name: 'Open in the Writer' }))
    expect((opened.mock.calls[0][0] as CustomEvent).detail).toEqual({ page: 'writer', target: 'p-new', label: 'Story Basics Workbook' })
    window.removeEventListener('scriblr:open-notice', opened)

    const courses = screen.getByRole('region', { name: 'Courses' })
    expect(within(courses).getAllByRole('row').slice(1).map(r => r.textContent)).toEqual(['Scenes that turn1 of 2 lessons1.2 h', 'Story basicscomplete0 h', 'Close readingcomplete0.3 h'])
    const exams = screen.getByRole('region', { name: 'Exams' })
    expect(within(exams).getAllByRole('row')[1].textContent).toBe('Quiz: Scene goalsScenes that turn82% · passedDec 5')
    expect(within(screen.getByRole('region', { name: 'Certificates' })).getAllByRole('listitem').map(li => li.querySelector('b')?.textContent)).toEqual(['Close reading', 'Story basics'])
    expect(screen.getByRole('img', { name: /^Hours learned each week for 8 weeks: 0, 0, 0, 0, 0, 0.7, 0, 0.8$/ })).toBeTruthy()
  })

  it('asks what to do when every shelf holds a project: clear the course project, or decide later', async () => {
    backend(6)
    await initSettings()
    render(<Portfolio />)
    const dialog = await screen.findByRole('dialog', { name: 'Story basics is complete' })
    expect(dialog.textContent).toContain('All 6 of your shelves hold projects')
    await within(dialog).findByRole('option', { name: 'The Glass Orchard · 12,400 words · last written Oct 3' })

    fireEvent.click(within(dialog).getByRole('button', { name: 'Decide later' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(within(card('Story Basics Workbook')).getByRole('button', { name: 'Find it a shelf' }))

    const again = await screen.findByRole('dialog', { name: 'Story basics is complete' })
    fireEvent.click(within(again).getByRole('radio', { name: 'Clear the course project' }))
    fireEvent.click(within(again).getByRole('button', { name: 'Clear Story Basics Workbook' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(within(card('Story Basics Workbook')).getByText('Cleared')).toBeTruthy()
    expect(posts()).toHaveLength(0)
  })

  it('clears a shelf for it', async () => {
    backend(6)
    await initSettings()
    render(<Portfolio />)
    const dialog = await screen.findByRole('dialog', { name: 'Story basics is complete' })
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Clear The Glass Orchard' }))
    await waitFor(() => expect(within(card('Story Basics Workbook')).getByText('On a shelf')).toBeTruthy())
    expect(changes()).toEqual(['DELETE /api/projects/p-glass', 'POST /api/projects'])
  })

  it('buys another shelf with a step up', async () => {
    backend(6)
    await initSettings()
    render(<Portfolio />)
    const dialog = await screen.findByRole('dialog', { name: 'Story basics is complete' })
    await within(dialog).findByRole('option', { name: /The Glass Orchard/ })
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Buy another shelf' }))
    expect(dialog.textContent).toContain('Step up to Writer++: 9 shelves')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Step up to Writer++' }))
    await waitFor(() => expect(within(card('Story Basics Workbook')).getByText('On a shelf')).toBeTruthy())
    expect(changes()).toEqual(['PUT /api/account/plan', 'POST /api/projects'])
    expect(calls.find(c => c.method === 'PUT' && c.url === '/api/account/plan')?.body).toEqual({ kind: 'writer', writerStep: 2, readerStep: 0 })
  })

  it('shows a certificate and saves it as a PDF by printing it alone', async () => {
    backend(5)
    const print = vi.fn()
    vi.stubGlobal('print', print)
    render(<Portfolio />)
    await waitFor(() => expect(calls.some(c => c.url === '/api/account')).toBe(true))
    fireEvent.click(await screen.findByRole('button', { name: 'View the certificate for Story basics' }))
    const dialog = screen.getByRole('dialog', { name: 'The certificate for Story basics' })
    expect(within(dialog).getByLabelText('Certificate: Story basics').textContent).toBe(
      'Scriblr LearningCertificate of completionThis certifies thatMara Quillcompleted the courseStory basicsin Writing crafton November 20, 2026',
    )
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save as PDF' }))
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(document.querySelector('.pfPrintSheet')).toBeNull())
    expect(document.body.classList.contains('pfPrinting')).toBe(false)
  })
})
