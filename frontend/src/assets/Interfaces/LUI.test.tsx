import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { loadAccount } from '../../account/accountStore'
import { mockAccount } from '../../designSystem/mockAccount'
import { getKv, setKv } from '../../settings/settingsStore'
import { emptyProgress, sampleContent, seedContent, learningBackend } from '../../test/learningBackend'
import { decideDispute, loadLearning } from './learning/learningStore'
import { localSlot } from './learning/learningTime'
import { mondayOf } from '../../schedule/roleCalendar'
import { addDays } from '../../lib/projection'
import LUI from './LUI'

// Learning against the pretend API's sample courses (designSystem/mockLearning.ts): "Scenes that turn" (writing: Goals and stakes > Wants and
// needs > The want, The need; Turning points, which requires Goals and stakes, > Collisions > When they collide), "Revision passes" (writing, which
// requires Scenes that turn) and "Close reading" (reading).

// A row's second line, read whole (its description's words are drawn in an element of their own).
const detail = (text: string | RegExp) => (_: string, el: Element | null) => !!el && el.classList.contains('lrRowDetail') && (typeof text === 'string' ? el.textContent === text : text.test(el.textContent ?? ''))

const level = (name: string) => screen.getByRole('region', { name })
const tab = (levelName: string, label: string) => within(level(levelName)).getByRole('button', { name: label })
type User = ReturnType<typeof userEvent.setup>

// The Desk, once the courses have loaded.
async function desk() {
  await screen.findByRole('region', { name: 'Learning Desk (max)' })
}

// Opens a course from the Desk's catalog (on its Home).
async function openFromCatalog(user: User, title: string) {
  await user.click(tab('Learning Desk (max)', 'Catalog'))
  const lists = screen.getAllByRole('list').filter(l => /^(Courses of |Other courses)/.test(l.getAttribute('aria-label') ?? ''))
  await user.click(lists.flatMap(l => within(l).queryAllByRole('button', { name: `Open ${title}` }))[0])
}

// Opens a course from the catalog, and its Modules tab.
async function toModules(user: User, title: string) {
  await openFromCatalog(user, title)
  await user.click(tab(`${title} (max)`, 'Modules'))
}

// Down to the first lesson of Scenes that turn.
async function toLesson(user: User) {
  await toModules(user, 'Scenes that turn')
  await user.click(screen.getByRole('button', { name: 'Open Goals and stakes' }))
  await user.click(screen.getByRole('button', { name: 'Open Wants and needs' }))
}

describe('Learning (LUI): loading', () => {
  it('says it is loading until the courses arrive, then shows the Desk', async () => {
    const backend = learningBackend()
    backend.hold()
    render(<LUI />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading courses')
    backend.release()
    await desk()
    expect(screen.queryByRole('status')).toBeNull()
    expect(backend.calls).toContain('GET /training')
  })

  it('says why it could not load, and tries again from the button', async () => {
    const user = userEvent.setup()
    const backend = learningBackend()
    backend.failNext('/training', 500, 'The courses could not be read.')
    render(<LUI />)
    expect(await screen.findByRole('alert')).toHaveTextContent('The courses could not be read.')
    await user.click(screen.getByRole('button', { name: 'Try loading again' }))
    await desk()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows the seeded curricula with no courses in them yet', async () => {
    const user = userEvent.setup()
    learningBackend(seedContent())
    render(<LUI />)
    await desk()
    await user.click(tab('Learning Desk (max)', 'Catalog'))
    expect(screen.getAllByText('No courses in it yet.')).toHaveLength(4)
  })
})

describe('Learning (LUI)', () => {
  it('opens on the Desk alone, with the Continue tab open and nothing enrolled', async () => {
    learningBackend()
    render(<LUI />)
    await desk()
    expect(screen.getAllByRole('region').map(r => r.getAttribute('aria-label')).filter(n => /^Learning Desk/.test(n ?? ''))).toEqual(['Learning Desk (max)'])
    expect(screen.queryByRole('region', { name: /\((mid|min)\)$/ })).toBeNull()
    expect(within(level('Learning Desk (max)')).getByText('Each course’s next step, the one you worked on last first.')).toBeInTheDocument()
    expect(screen.getByText(/not enrolled in any course yet/)).toBeInTheDocument()
    expect(within(level('Learning Desk (max)')).getAllByRole('button').map(b => b.getAttribute('aria-label')).filter(Boolean)).toEqual(expect.arrayContaining(['Continue', 'Catalog', 'Settings', 'Help']))
  })

  it('lists the courses of the curricula in the Catalog, grouped by curriculum, and enrols in one through the backend', async () => {
    const user = userEvent.setup()
    const backend = learningBackend()
    render(<LUI />)
    await desk()
    await user.click(tab('Learning Desk (max)', 'Catalog'))
    const groups = screen.getAllByRole('region').filter(r => r.classList.contains('lrGroup'))
    expect(groups.map(g => g.querySelector('.lrGroupTitle')?.textContent)).toEqual(['User Training', 'Writer Training', 'Reader Training', 'Admin Training'])
    expect(groups.map(g => [...g.querySelectorAll('.lrRowTitle')].map(t => t.textContent))).toEqual([[], ['Scenes that turn', 'Revision passes'], ['Close reading'], []])
    const catalog = within(screen.getByRole('list', { name: 'Courses of Writer Training' }))
    await user.click(catalog.getByRole('button', { name: 'Enrol in Scenes that turn' }))
    expect(await catalog.findByRole('button', { name: 'Leave Scenes that turn' })).toHaveAttribute('aria-pressed', 'true')
    expect(backend.calls).toContain('PUT /training/enrolments/scenes')
    expect(Object.keys(backend.state.progress.enrolled)).toEqual(['scenes'])
    const enrolled = within(screen.getByRole('list', { name: 'Enrolled courses' }))
    expect(enrolled.getAllByRole('listitem')).toHaveLength(1)
    await user.click(catalog.getByRole('button', { name: 'Leave Scenes that turn' }))
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Enrolled courses' })).toBeNull())
    expect(backend.state.progress.enrolled).toEqual({})
  })

  it("follows the plan: a Reader plan's Learning has no writer curriculum (UUI U1)", async () => {
    const user = userEvent.setup()
    learningBackend()
    const inner = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => (
      input === '/api/account' ? { ok: true, status: 200, json: async () => mockAccount({ kind: 'reader', writerStep: 0, readerStep: 0 }) } : inner(input, init)
    )))
    await loadAccount()
    render(<LUI />)
    await desk()
    await user.click(tab('Learning Desk (max)', 'Catalog'))
    const groups = screen.getAllByRole('region').filter(r => r.classList.contains('lrGroup'))
    expect(groups.map(g => g.querySelector('.lrGroupTitle')?.textContent)).toEqual(['User Training', 'Reader Training', 'Admin Training'])
  })

  it('shows each course enrolled in with its next step, and Continue goes straight to it', async () => {
    const user = userEvent.setup()
    const backend = learningBackend(undefined, { ...emptyProgress(), enrolled: { close: '2026-11-02T00:00:00Z' } })
    render(<LUI />)
    await desk()
    const list = within(screen.getByRole('list', { name: 'Enrolled courses' }))
    expect(list.getByText(detail('Next: Who is telling › Unreliable narrators · 0%'))).toBeInTheDocument()
    await user.click(list.getByRole('button', { name: 'Continue Close reading' }))
    expect(level('Unreliable narrators (max)')).toBeInTheDocument()
    await user.click(await within(level('Unreliable narrators (max)')).findByRole('button', { name: 'Mark Unreliable narrators complete' }))
    expect(backend.calls).toContain('PUT /training/completions/close-a1')
    await user.click(screen.getByRole('button', { name: 'Learning Desk', description: 'Open Learning Desk' }))
    const again = within(await screen.findByRole('list', { name: 'Enrolled courses' }))
    expect(await again.findByText(detail(/^Complete · \d+ min$/))).toBeInTheDocument() // a course with no exam is complete once the rest is; the time on it (L6)
    expect(again.queryByRole('button', { name: 'Continue Close reading' })).toBeNull()
  })

  it('lists the course worked on last first, complete courses after the rest', async () => {
    learningBackend(undefined, {
      ...emptyProgress(),
      enrolled: { scenes: '2026-11-01T00:00:00Z', close: '2026-11-02T00:00:00Z', revise: '2026-11-03T00:00:00Z' },
      completed: { 'scenes-a1': '2026-11-05T00:00:00Z', revise: '2026-11-06T00:00:00Z' },
    })
    render(<LUI />)
    await desk()
    const rows = within(screen.getByRole('list', { name: 'Enrolled courses' })).getAllByRole('listitem')
    expect(rows.map(r => r.querySelector('.lrRowTitle')?.textContent)).toEqual(['Scenes that turn', 'Close reading', 'Revision passes'])
    expect(rows[0].querySelector('.lrRowDetail')?.textContent).toBe('Next: Wants and needs › The need · 13%')
    expect(rows[2].querySelector('.lrRowDetail')?.textContent).toBe('Complete')
  })

  it('continues to a lesson’s quiz once its articles are done, on the Quiz tab', async () => {
    const user = userEvent.setup()
    learningBackend(undefined, { ...emptyProgress(), enrolled: { scenes: 'a' }, completed: { 'scenes-a1': 'b', 'scenes-a2': 'c' } })
    render(<LUI />)
    await desk()
    await user.click(screen.getByRole('button', { name: 'Continue Scenes that turn' }))
    expect(level('Wants and needs (max)')).toBeInTheDocument()
    expect(within(level('Wants and needs (max)')).getByRole('list', { name: 'Quiz of Wants and needs' })).toBeInTheDocument()
  })

  it('stacks a level for each thing opened: course, module, lesson, article, with the focus on the deepest', async () => {
    const user = userEvent.setup()
    learningBackend()
    render(<LUI />)
    await desk()
    await openFromCatalog(user, 'Scenes that turn')
    expect(level('Scenes that turn (max)')).toBeInTheDocument()
    expect(level('Learning Desk (mid)')).toBeInTheDocument()
    expect(['Home', 'Modules', 'Project', 'Exam'].map(n => tab('Scenes that turn (max)', n))).toHaveLength(4)
    await user.click(tab('Scenes that turn (max)', 'Modules'))
    await user.click(screen.getByRole('button', { name: 'Open Goals and stakes' }))
    expect(level('Goals and stakes (max)')).toBeInTheDocument()
    expect(level('Scenes that turn (mid)')).toBeInTheDocument()
    expect(level('Learning Desk (min)')).toBeInTheDocument()
    expect(['Lessons', 'Test'].map(n => tab('Goals and stakes (max)', n))).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Open Wants and needs' }))
    expect(level('Wants and needs (max)')).toBeInTheDocument()
    expect(['Articles', 'Quiz'].map(n => tab('Wants and needs (max)', n))).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Open The want' }))
    expect(level('The want (max)')).toBeInTheDocument()
    expect(['Reading', 'Exercises', 'Practice'].map(n => tab('The want (max)', n))).toHaveLength(3)
    expect(within(level('The want (max)')).getByText('A specific concept within its lesson’s topic.')).toBeInTheDocument()
    expect(level('Wants and needs (mid)')).toBeInTheDocument()
  })

  it('brings a level back with its title, closing what is below it, and toggles a level between Min and Mid', async () => {
    const user = userEvent.setup()
    learningBackend()
    render(<LUI />)
    await desk()
    await toLesson(user)
    // The Desk is Min here: its chevron opens it to Mid, and folds it back.
    await user.click(screen.getByRole('button', { name: 'Expand Learning Desk' }))
    expect(level('Learning Desk (mid)')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Minimize Learning Desk' }))
    expect(level('Learning Desk (min)')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Scenes that turn', description: 'Open Scenes that turn' }))
    expect(level('Scenes that turn (max)')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /^(Goals and stakes|Wants and needs) \(/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Learning Desk', description: 'Open Learning Desk' }))
    expect(level('Learning Desk (max)')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /^Scenes that turn \(/ })).toBeNull()
  })

  it('keeps where you are, and what you enrolled in, when it is opened again', async () => {
    const user = userEvent.setup()
    learningBackend()
    const first = render(<LUI />)
    await desk()
    await openFromCatalog(user, 'Close reading')
    await user.click(within(level('Close reading (max)')).getByRole('button', { name: 'Enrol in Close reading' }))
    await user.click(tab('Close reading (max)', 'Modules'))
    await user.click(screen.getByRole('button', { name: 'Open Narrators' }))
    first.unmount()
    render(<LUI />)
    expect(await screen.findByRole('region', { name: 'Narrators (max)' })).toBeInTheDocument()
    expect(level('Close reading (mid)')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Learning Desk', description: 'Open Learning Desk' }))
    expect(within(screen.getByRole('list', { name: 'Enrolled courses' })).getAllByRole('listitem')).toHaveLength(1)
  })
})

describe('Learning (LUI): what the courses hold', () => {
  it('marks a module and the course itself complete, and unmarks it', async () => {
    const user = userEvent.setup()
    const backend = learningBackend()
    render(<LUI />)
    await desk()
    await openFromCatalog(user, 'Scenes that turn')
    await user.click(screen.getByRole('button', { name: 'Mark Scenes that turn complete' }))
    expect(await screen.findByRole('button', { name: 'Mark Scenes that turn not complete' })).toHaveAttribute('aria-pressed', 'true')
    expect(backend.calls).toContain('PUT /training/completions/scenes')
    await user.click(tab('Scenes that turn (max)', 'Modules'))
    await user.click(screen.getByRole('button', { name: 'Mark Goals and stakes complete' }))
    await waitFor(() => expect(backend.state.progress.completed['scenes-m1']).toBeTruthy())
    await user.click(await screen.findByRole('button', { name: 'Mark Goals and stakes not complete' }))
    await waitFor(() => expect(backend.state.progress.completed['scenes-m1']).toBeUndefined())
    expect(backend.calls).toContain('DELETE /training/completions/scenes-m1')
  })

  it('shows a lesson’s introduction and its articles, and an article’s reading, exercises and practice', async () => {
    const user = userEvent.setup()
    const backend = learningBackend()
    render(<LUI />)
    await desk()
    await toLesson(user)
    const lesson = within(level('Wants and needs (max)'))
    expect(await lesson.findByText('A character wants one thing and needs another.')).toBeInTheDocument()
    expect(within(lesson.getByRole('list', { name: 'Articles of Wants and needs' })).getAllByRole('listitem').map(li => li.querySelector('.lrRowTitle')?.textContent)).toEqual(['The want', 'The need'])
    await user.click(lesson.getByRole('button', { name: 'Mark The need complete' }))
    await waitFor(() => expect(backend.state.progress.completed['scenes-a2']).toBeTruthy())
    await user.click(lesson.getByRole('button', { name: 'Open The want' }))
    const article = within(level('The want (max)'))
    expect(article.getByText('What the character chases on the surface.')).toBeInTheDocument()
    await user.click(tab('The want (max)', 'Exercises'))
    expect(article.getByText('Which can a character get without changing?')).toBeInTheDocument()
    await user.click(tab('The want (max)', 'Practice'))
    expect(article.getByText('Give your hero a want of their own.')).toBeInTheDocument()
    expect(within(article.getByRole('list', { name: 'Checks of the practice of The want' })).getByText('A character with Goal filled')).toBeInTheDocument()
    expect(article.queryByRole('button', { name: 'Mark the practice of The want complete' })).toBeNull() // its checks on the project decide it (L5)
  })

  it('gathers every article’s practice in the course’s Project, each opening its article', async () => {
    const user = userEvent.setup()
    learningBackend(undefined, { ...emptyProgress(), completed: { 'scenes-m1': 'a' } })
    render(<LUI />)
    await desk()
    await openFromCatalog(user, 'Scenes that turn')
    await user.click(tab('Scenes that turn (max)', 'Project'))
    const list = within(screen.getByRole('list', { name: 'Practice of Scenes that turn' }))
    expect(list.getAllByRole('listitem').map(li => li.querySelector('.lrRowTitle')?.textContent)).toEqual(['The want', 'When they collide'])
    expect(list.getByText(detail('Give a scene of your project a collision. · Collisions · 2 checks'))).toBeInTheDocument()
    await user.click(list.getByRole('button', { name: 'Open When they collide' }))
    expect(level('When they collide (max)')).toBeInTheDocument()
    expect(level('Collisions (mid)')).toBeInTheDocument()
    await user.click(tab('When they collide (max)', 'Practice'))
    expect(screen.getByText('At least 2 scenes under “Chapter 3”')).toBeInTheDocument()
    expect(screen.getByText('300 words')).toBeInTheDocument()
  })

  it('lists the quiz, test and exam with their pass mark and how the learner did', async () => {
    const user = userEvent.setup()
    learningBackend(undefined, {
      ...emptyProgress(),
      attempts: { 'scenes-x': [{ score: 40, passed: false, at: 'x' }, { score: 85.5, passed: true, at: 'y' }], 'scenes-t1': [{ score: 50, passed: false, at: 'z' }] },
    })
    render(<LUI />)
    await desk()
    await openFromCatalog(user, 'Scenes that turn')
    await user.click(tab('Scenes that turn (max)', 'Exam'))
    expect(within(screen.getByRole('list', { name: 'The exam of Scenes that turn' })).getByText(detail('Pass mark 70% · Passed: Best 85.5%.'))).toBeInTheDocument()
    await user.click(tab('Scenes that turn (max)', 'Modules'))
    await user.click(screen.getByRole('button', { name: 'Open Goals and stakes' }))
    await user.click(tab('Goals and stakes (max)', 'Test'))
    expect(within(screen.getByRole('list', { name: 'Tests of Goals and stakes' })).getByText(detail('Pass mark 70% · Best 50%, not passed'))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Open Wants and needs' }))
    await user.click(tab('Wants and needs (max)', 'Quiz'))
    expect(within(screen.getByRole('list', { name: 'Quiz of Wants and needs' })).getByText(detail('Pass mark 70% · Not tried yet'))).toBeInTheDocument()
  })

  it('takes a lesson’s quiz on one page, keeps the result, and passing it completes the lesson', async () => {
    const user = userEvent.setup()
    learningBackend()
    render(<LUI />)
    await desk()
    await toLesson(user)
    await user.click(tab('Wants and needs (max)', 'Quiz'))
    await user.click(screen.getByRole('button', { name: 'Take Wants and needs' }))
    const quiz = within(screen.getByRole('region', { name: 'Wants and needs' }))
    await user.click(quiz.getByRole('radio', { name: 'A quarrel that ends a friendship' }))
    await user.click(quiz.getByRole('button', { name: 'Submit' }))
    expect(await quiz.findByText('Score 100% · passed (pass mark 70%)')).toBeInTheDocument()
    expect(quiz.getByText('Something is different afterwards.')).toBeInTheDocument()
    await user.click(quiz.getByRole('button', { name: 'Back' }))
    expect(await within(screen.getByRole('list', { name: 'Quiz of Wants and needs' })).findByText(detail('Pass mark 70% · Best 100%, passed'))).toBeInTheDocument()
    for (const done of screen.getAllByRole('button', { name: 'Mark Wants and needs not complete' })) expect(done).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows a curriculum with no courses, and courses that are in no curriculum', async () => {
    const user = userEvent.setup()
    const content = sampleContent()
    content.curricula.push({ id: 'empty', title: 'Empty Training', description: 'Nothing in it yet.', hue: null, service: 'user', courseIds: [] })
    content.courses.push({ id: 'loose-1', title: 'A Loose Course', description: 'In no curriculum.', hue: 120, requires: [], waitHours: 0, covers: {}, modules: [], projects: [], exams: [] })
    learningBackend(content)
    render(<LUI />)
    await desk()
    await user.click(tab('Learning Desk (max)', 'Catalog'))
    const empty = within(screen.getByRole('region', { name: 'Empty Training' }))
    expect(empty.getByText('No courses in it yet.')).toBeInTheDocument()
    const other = within(screen.getByRole('region', { name: 'Other courses' }))
    expect(other.getByText('A Loose Course')).toBeInTheDocument()
    await user.click(other.getByRole('button', { name: 'Open A Loose Course' }))
    const course = level('A Loose Course (max)')
    expect(within(course).getByText('0 modules · 0 lessons · 0 articles')).toBeInTheDocument()
    await user.click(tab('A Loose Course (max)', 'Modules'))
    expect(within(course).getByText('No modules yet.')).toBeInTheDocument()
    expect(course.getAttribute('style')).toContain('--wr-level-h: 120') // its own colour
    await user.click(tab('A Loose Course (max)', 'Exam'))
    expect(within(course).getByText('No exam yet.')).toBeInTheDocument()
    await user.click(tab('A Loose Course (max)', 'Project'))
    expect(within(course).getByText('No practice yet.')).toBeInTheDocument()
  })

  it('takes a course’s colour from its first curriculum when it has none of its own', async () => {
    const user = userEvent.setup()
    learningBackend()
    render(<LUI />)
    await desk()
    await openFromCatalog(user, 'Scenes that turn')
    expect(level('Scenes that turn (max)').getAttribute('style')).toContain('--wr-level-h: 30')
  })

  it('says so when a change could not be saved, and leaves things as they were', async () => {
    const user = userEvent.setup()
    const backend = learningBackend()
    render(<LUI />)
    await desk()
    await user.click(tab('Learning Desk (max)', 'Catalog'))
    backend.failNext('/training/enrolments/close', 500, 'The progress could not be saved.')
    await user.click(screen.getByRole('button', { name: 'Enrol in Close reading' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The progress could not be saved.')
    expect(screen.getByRole('button', { name: 'Enrol in Close reading' })).toHaveAttribute('aria-pressed', 'false')
  })
})

describe('Learning (LUI): a course’s Home, prerequisites and locks (L2)', () => {
  it('shows what a course is and what it requires, and how far the learner is, with Continue', async () => {
    const user = userEvent.setup()
    learningBackend(undefined, { ...emptyProgress(), enrolled: { scenes: 'a' }, completed: { 'scenes-a1': 'b', 'scenes-a1-pr': 'c' } })
    render(<LUI />)
    await desk()
    await user.click(within(screen.getByRole('list', { name: 'Enrolled courses' })).getByRole('button', { name: 'Open Scenes that turn' }))
    const home = within(level('Scenes that turn (max)'))
    const details = within(home.getByLabelText('Details of Scenes that turn'))
    expect(details.getByText('Writer Training')).toBeInTheDocument()
    expect(details.getByText('2 modules · 2 lessons · 3 articles')).toBeInTheDocument()
    expect(details.getByText('Nothing: it can be started at once.')).toBeInTheDocument()
    const progress = within(home.getByLabelText('Progress in Scenes that turn'))
    expect(progress.getByText('1 of 3 done')).toBeInTheDocument()
    expect(progress.getAllByText('0 of 1 passed')).toHaveLength(2) // the quiz and the test
    expect(progress.getByText('1 of 2 met')).toBeInTheDocument()
    expect(progress.getByText('25%')).toBeInTheDocument()
    expect(home.getByText('Wants and needs › The need')).toBeInTheDocument()
    await user.click(home.getByRole('button', { name: 'Continue Scenes that turn' }))
    expect(level('The need (max)')).toBeInTheDocument()
  })

  it('locks a course until what it requires is complete, says what it needs, and suggests it next once it is', async () => {
    const user = userEvent.setup()
    const backend = learningBackend()
    render(<LUI />)
    await desk()
    await user.click(tab('Learning Desk (max)', 'Catalog'))
    const catalog = () => within(screen.getByRole('list', { name: 'Courses of Writer Training' }))
    const revise = () => catalog().getAllByRole('listitem')[1]
    expect(revise().querySelector('.lrBadge')?.textContent).toBe('Locked')
    expect(within(revise()).getByText(detail('Reading a draft again, one pass at a time. · 1 module · 1 lesson · 1 article · Needs: Scenes that turn complete'))).toBeInTheDocument()
    expect(catalog().getByRole('button', { name: 'Enrol in Revision passes' })).toBeDisabled()
    await user.click(catalog().getByRole('button', { name: 'Open Revision passes' }))
    const home = within(level('Revision passes (max)'))
    expect(home.getByText('Scenes that turn (not complete)')).toBeInTheDocument()
    expect(home.getByText('Locked: needs Scenes that turn complete.')).toBeInTheDocument()
    expect(home.getByRole('button', { name: 'Enrol in Revision passes' })).toBeDisabled()
    // Scenes that turn complete: Revision passes opens, and the Catalog suggests it next
    await user.click(screen.getByRole('button', { name: 'Learning Desk', description: 'Open Learning Desk' }))
    backend.state.progress.completed.scenes = 'x'
    await act(() => loadLearning(true))
    expect(revise().querySelector('.lrBadge')?.textContent).toBe('Suggested next')
    expect(within(revise()).getByText(detail('Reading a draft again, one pass at a time. · 1 module · 1 lesson · 1 article · Requires Scenes that turn (complete)'))).toBeInTheDocument()
    await user.click(catalog().getByRole('button', { name: 'Enrol in Revision passes' }))
    await waitFor(() => expect(Object.keys(backend.state.progress.enrolled)).toEqual(['revise']))
    expect(revise().querySelector('.lrBadge')?.textContent).toBe('Enrolled · 0%')
  })

  it('locks a module until what it requires is complete: a lock and what it needs, and no way in', async () => {
    const user = userEvent.setup()
    const backend = learningBackend()
    render(<LUI />)
    await desk()
    await toModules(user, 'Scenes that turn')
    const modules = () => within(screen.getByRole('list', { name: 'Modules of Scenes that turn' }))
    const [first, second] = modules().getAllByRole('listitem')
    expect(first.querySelector('.lrBadge')?.textContent).toBe('Open')
    expect(second.querySelector('.lrBadge')?.textContent).toBe('Locked')
    expect(within(second).getByText(detail('Needs: Goals and stakes complete'))).toBeInTheDocument()
    expect(modules().queryByRole('button', { name: 'Open Turning points' })).toBeNull()
    expect(modules().queryByRole('button', { name: 'Mark Turning points complete' })).toBeNull()
    await user.click(modules().getByRole('button', { name: 'Mark Goals and stakes complete' }))
    await waitFor(() => expect(backend.state.progress.completed['scenes-m1']).toBeTruthy())
    expect(await modules().findByRole('button', { name: 'Open Turning points' })).toBeInTheDocument()
    expect(modules().getAllByRole('listitem').map(li => li.querySelector('.lrBadge')?.textContent)).toEqual(['Complete', 'Open'])
  })

  it('shows a lock on a module the path reaches while it is locked (a requirement added later), with no way to take its checks', async () => {
    learningBackend()
    setKv('scriblr.training.path', { courseId: 'scenes', moduleId: 'scenes-m2', lessonId: null, articleId: null })
    render(<LUI />)
    const mod = within(await screen.findByRole('region', { name: 'Turning points (max)' }))
    expect(mod.getByRole('note')).toHaveTextContent('Locked: needs Goals and stakes complete.')
    expect(mod.queryByRole('button', { name: 'Mark Turning points complete' })).toBeNull()
    expect(mod.queryByRole('button', { name: 'Open Collisions' })).toBeNull()
  })
})

describe('Learning (LUI): checks (L3)', () => {
  it('takes a quiz drawn from its bank: each question says how it did, why and what it covers, and a wrong answer flags its lesson to review', async () => {
    const user = userEvent.setup()
    const backend = learningBackend(undefined, { ...emptyProgress(), enrolled: { scenes: 'a' } })
    render(<LUI />)
    await desk()
    await toLesson(user)
    await user.click(tab('Wants and needs (max)', 'Quiz'))
    await user.click(screen.getByRole('button', { name: 'Take Wants and needs' }))
    const quiz = within(screen.getByRole('region', { name: 'Wants and needs' }))
    expect(quiz.getByText('1 question · pass mark 70%')).toBeInTheDocument()
    await user.click(quiz.getByRole('radio', { name: "A list of the castle's rooms" }))
    await user.click(quiz.getByRole('button', { name: 'Submit' }))
    expect(await quiz.findByText('Score 0% · not passed (pass mark 70%)')).toBeInTheDocument()
    const q1 = within(quiz.getByRole('group', { name: 'Question 1' }))
    expect(q1.getByText('1 · Choice')).toBeInTheDocument()
    expect(q1.getByText('Wrong')).toBeInTheDocument()
    expect(q1.getByText('covers: Wants and needs')).toBeInTheDocument()
    expect(q1.getByText('Nothing changes.')).toBeInTheDocument() // why the choice was wrong
    expect(quiz.getByText('To review: Wants and needs (1 wrong). It is flagged on the course’s Home and on the Desk.')).toBeInTheDocument()
    await waitFor(() => expect(backend.state.progress.review['scenes-l1']).toMatchObject({ source: 'scenes-q1', wrong: 1 }))
    expect(backend.state.progress.answers['scenes-q1#qs01']).toMatchObject({ credit: 0, text: "A list of the castle's rooms" })
    // it shows on the Desk's To review and on the course's Home, each opening its place
    await user.click(screen.getByRole('button', { name: 'Learning Desk', description: 'Open Learning Desk' }))
    await user.click(tab('Learning Desk (max)', 'To review'))
    const review = within(screen.getByRole('list', { name: 'To review in Scenes that turn' }))
    expect(review.getByText(detail(/^From Quiz: Wants and needs, \w{3} \d+, \d\d:\d\d \(1 wrong\)$/))).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Enrolled courses' })).getByText(detail(/^Next: the pre-test · 0% · \d+ min · 1 to review$/))).toBeInTheDocument()
    await user.click(review.getByRole('button', { name: 'Open Wants and needs' }))
    expect(level('Wants and needs (max)')).toBeInTheDocument()
    // a right answer at the next sitting clears it (the Quiz tile is still open)
    await user.click(screen.getByRole('button', { name: 'Take Wants and needs' }))
    await user.click(screen.getByRole('radio', { name: 'A quarrel that ends a friendship' }))
    await user.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() => expect(backend.state.progress.review).toEqual({}))
  })

  it('draws as many questions as the quiz says from a bigger bank, and says so', async () => {
    const user = userEvent.setup()
    const content = sampleContent()
    const quiz = content.courses[0].modules[0].lessons[0].quizzes[0]
    quiz.text = ['????#a1 One?', '?! y', '?? n', '', '????#a2 Two?', '?! y', '?? n', '', '????#a3 Three?', '?! y', '?? n'].join('\n')
    quiz.draw = 2
    learningBackend(content)
    render(<LUI />)
    await desk()
    await toLesson(user)
    await user.click(tab('Wants and needs (max)', 'Quiz'))
    expect(screen.getByText(detail('Pass mark 70% · Draws 2 of 3 · Not tried yet'))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Take Wants and needs' }))
    expect(screen.getByText('2 questions drawn from a bank of 3 · pass mark 70%')).toBeInTheDocument()
    expect(screen.getAllByRole('group', { name: /^Question \d$/ })).toHaveLength(2)
  })

  it('holds a failed test for the course’s wait: Take it again and Take are turned off, with when it opens', async () => {
    const user = userEvent.setup()
    learningBackend()
    render(<LUI />)
    await desk()
    await toModules(user, 'Scenes that turn')
    await user.click(screen.getByRole('button', { name: 'Open Goals and stakes' }))
    await user.click(tab('Goals and stakes (max)', 'Test'))
    await user.click(screen.getByRole('button', { name: 'Take Goals and stakes' }))
    await user.click(screen.getByRole('radio', { name: 'Their need' }))
    await user.click(screen.getByRole('button', { name: 'Submit' }))
    expect(await screen.findByText(/^The next try opens \w{3} \d+, \d\d:\d\d, a new draw from the bank\.$/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Take it again' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('button', { name: 'Take Goals and stakes' })).toBeDisabled()
    expect(screen.getByText(detail(/^Pass mark 70% · Best 0%, not passed · The next try opens \w{3} \d+, \d\d:\d\d$/))).toBeInTheDocument()
  })

  it('answers an article’s exercises: a wrong answer flags the article, a right one is kept and makes the article done', async () => {
    const user = userEvent.setup()
    const backend = learningBackend()
    render(<LUI />)
    await desk()
    await toLesson(user)
    await user.click(screen.getByRole('button', { name: 'Open The need' }))
    await user.click(tab('The need (max)', 'Exercises'))
    const exercises = within(screen.getByRole('region', { name: 'Exercises of The need' }))
    expect(exercises.getByText('0 of 1 answered')).toBeInTheDocument()
    expect(exercises.getByText('1 · Fill in')).toBeInTheDocument()
    await user.type(exercises.getByRole('textbox', { name: 'Your answer' }), 'overcome')
    await user.click(exercises.getByRole('button', { name: 'Check my answers' }))
    expect(await exercises.findByText('Wrong')).toBeInTheDocument()
    expect(exercises.getByText('face')).toBeInTheDocument() // the accepted answers
    await waitFor(() => expect(backend.state.progress.review['scenes-a2']).toMatchObject({ source: 'scenes-a2-ex' }))
    await user.click(exercises.getByRole('button', { name: 'Try again' }))
    await user.type(exercises.getByRole('textbox', { name: 'Your answer' }), 'face')
    await user.click(exercises.getByRole('button', { name: 'Check my answers' }))
    expect(await exercises.findByText('1 of 1 answered')).toBeInTheDocument()
    expect(exercises.getByText('Every question is answered: the article is done.')).toBeInTheDocument()
    expect(backend.state.progress.completed['scenes-a2']).toBeTruthy()
    expect(backend.state.progress.review).toEqual({})
  })

  it('keeps free writing as done once written, and lets it be revised', async () => {
    const user = userEvent.setup()
    const content = sampleContent()
    content.courses[0].modules[0].lessons[0].articles[0].exercises.text = '????#fw1 Write the moment your hero’s want and need meet.\n? A few lines'
    const backend = learningBackend(content)
    render(<LUI />)
    await desk()
    await toLesson(user)
    await user.click(screen.getByRole('button', { name: 'Open The want' }))
    await user.click(tab('The want (max)', 'Exercises'))
    const exercises = within(screen.getByRole('region', { name: 'Exercises of The want' }))
    expect(exercises.getByText('1 · Free writing')).toBeInTheDocument()
    await user.type(exercises.getByRole('textbox', { name: 'Your answer' }), 'They meet at the door.')
    await user.click(exercises.getByRole('button', { name: 'Check my answers' }))
    expect(await exercises.findByText('1 of 1 answered')).toBeInTheDocument()
    expect(exercises.getByText('Kept')).toBeInTheDocument()
    await waitFor(() => expect(backend.state.progress.answers['scenes-a1-ex#fw1']).toMatchObject({ credit: null, text: 'They meet at the door.' }))
    expect(backend.state.progress.completed['scenes-a1']).toBeTruthy()
    await user.click(exercises.getByRole('button', { name: 'Revise question 1' }))
    const field = exercises.getByRole('textbox', { name: 'Your answer' })
    expect(field).toHaveValue('They meet at the door.')
    await user.clear(field)
    await user.type(field, 'Only one goes through.')
    await user.click(exercises.getByRole('button', { name: 'Check my answers' }))
    await waitFor(() => expect(backend.state.progress.answers['scenes-a1-ex#fw1'].text).toBe('Only one goes through.'))
  })
})

describe('Learning (LUI): the exam as pre-test and post-test (L4)', () => {
  // The sample exam pulls in The want's exercise question, so a sitting is that one question, covering The want.
  const REST = { 'scenes-a1': 'a', 'scenes-a2': 'a', 'scenes-a3': 'a', 'scenes-a1-pr': 'a', 'scenes-a3-pr': 'a', 'scenes-l1': 'a', 'scenes-m1': 'a' }

  it('takes the pre-test before the first article: an article answered right is tested out of, and the next step moves past it', async () => {
    const user = userEvent.setup()
    const backend = learningBackend(undefined, { ...emptyProgress(), enrolled: { scenes: 'a' } })
    render(<LUI />)
    await desk()
    expect(screen.getByText(detail('Next: the pre-test · 0%'))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Continue Scenes that turn' }))
    const exam = () => within(screen.getByRole('list', { name: 'The exam of Scenes that turn' }))
    expect(exam().getByText(detail('Answer what you know before the first article, and test out of those articles.'))).toBeInTheDocument()
    await user.click(exam().getByRole('button', { name: 'Take the pre-test' }))
    const pre = within(screen.getByRole('region', { name: 'The pre-test' }))
    expect(pre.getByText('1 question drawn from the test bank, at least one an article: what you answer right you test out of')).toBeInTheDocument()
    await user.click(pre.getByRole('radio', { name: 'A want' }))
    await user.click(pre.getByRole('button', { name: 'Submit' }))
    expect(await pre.findByText('You tested out of 1 article.')).toBeInTheDocument()
    expect(pre.queryByRole('button', { name: 'Take it again' })).toBeNull() // the pre-test is taken once
    expect(backend.state.progress.pretests.scenes).toMatchObject({ skipped: false, testedOut: ['scenes-a1'], refresh: [] })
    expect(backend.state.progress.completed['scenes-a1']).toBeTruthy()
    await user.click(pre.getByRole('button', { name: 'Back' }))
    expect(exam().getByText(detail(/^\w{3} \d+, \d\d:\d\d: 1 article tested out, 0 to refresh\.$/))).toBeInTheDocument()
    expect(exam().queryByRole('button', { name: 'Take the pre-test' })).toBeNull()
    const home = within(level('Scenes that turn (max)'))
    expect(home.getByText('1 of 3 done (1 tested out)')).toBeInTheDocument()
    expect(home.getByText('Wants and needs › The need')).toBeInTheDocument() // the next step
    await user.click(tab('Scenes that turn (max)', 'Modules'))
    await user.click(screen.getByRole('button', { name: 'Open Goals and stakes' }))
    await user.click(screen.getByRole('button', { name: 'Open Wants and needs' }))
    const articles = within(screen.getByRole('list', { name: 'Articles of Wants and needs' }))
    expect(articles.getAllByRole('listitem').map(li => li.querySelector('.lrBadge')?.textContent ?? '')).toEqual(['Tested out', ''])
  })

  it('skips the pre-test, after which every article is learnt as usual', async () => {
    const user = userEvent.setup()
    const backend = learningBackend(undefined, { ...emptyProgress(), enrolled: { scenes: 'a' } })
    render(<LUI />)
    await desk()
    await user.click(screen.getByRole('button', { name: 'Continue Scenes that turn' }))
    await user.click(screen.getByRole('button', { name: 'Skip the pre-test' }))
    await waitFor(() => expect(backend.state.progress.pretests.scenes?.skipped).toBe(true))
    expect(await screen.findByText(detail(/^Skipped, \w{3} \d+, \d\d:\d\d\.$/))).toBeInTheDocument()
    expect(within(level('Scenes that turn (max)')).getByText('Wants and needs › The want')).toBeInTheDocument()
  })

  it('holds the post-test until the rest is complete, and passing it completes the course and earns its certificate', async () => {
    const user = userEvent.setup()
    const backend = learningBackend(undefined, { ...emptyProgress(), enrolled: { scenes: 'a' }, pretests: { scenes: { at: '2026-11-02T12:00:00Z', skipped: true, score: null, testedOut: [], refresh: [] } } })
    render(<LUI />)
    await desk()
    await openFromCatalog(user, 'Scenes that turn')
    await user.click(tab('Scenes that turn (max)', 'Exam'))
    const exam = () => within(screen.getByRole('list', { name: 'The exam of Scenes that turn' }))
    expect(exam().getByText(detail('Pass mark 70% · Opens when the rest is complete: 3 articles, 1 quiz, 1 test and 2 practice to go.'))).toBeInTheDocument()
    expect(exam().getByRole('button', { name: 'Take the post-test' })).toBeDisabled()
    expect(within(level('Scenes that turn (max)')).getByText('When the course is complete')).toBeInTheDocument()
    // the rest complete: the post-test opens
    backend.state.progress.completed = { ...REST }
    await act(() => loadLearning(true))
    await user.click(await screen.findByRole('button', { name: 'Take the post-test' }))
    const post = within(screen.getByRole('region', { name: 'The post-test' }))
    await user.click(post.getByRole('radio', { name: 'A want' }))
    await user.click(post.getByRole('button', { name: 'Submit' }))
    expect(await post.findByText('Score 100% · passed (pass mark 70%)')).toBeInTheDocument()
    await waitFor(() => expect(backend.state.progress.completed.scenes).toBeTruthy())
    const home = within(level('Scenes that turn (max)'))
    expect(await home.findByText(/^Earned \w{3} \d+, \d\d:\d\d$/)).toBeInTheDocument()
    expect(home.getByRole('button', { name: 'Save the certificate for Scenes that turn as a PDF' })).toBeInTheDocument()
  })
})

describe('Learning (LUI): staff courses and recertification (L8)', () => {
  it('says what a staff course is for, and asks to recertify it past its time by retaking the post-test', async () => {
    const user = userEvent.setup()
    const content = sampleContent()
    const scenes = content.courses.find(c => c.id === 'scenes')!
    scenes.roles = ['helper']
    scenes.recertifyMonths = 12
    learningBackend(content, { ...emptyProgress(), enrolled: { scenes: '2024-10-01T10:00:00Z' }, completed: { scenes: '2024-11-01T10:00:00Z' } })
    render(<LUI />)
    await desk()
    const list = within(screen.getByRole('list', { name: 'Enrolled courses' }))
    expect(list.getByText(detail(/^Complete · recertify: retake the post-test/))).toBeInTheDocument()
    await user.click(list.getByRole('button', { name: 'Continue Scenes that turn' }))
    expect(level('Scenes that turn (max)')).toBeInTheDocument()
    expect(screen.getByText(/· recertification due: retake the post-test$/)).toBeInTheDocument() // the certificate on the Home
    expect(screen.getByText('Needed for the Helper role · recertify every 12 months')).toBeInTheDocument() // For staff, in the details
    await user.click(screen.getByRole('button', { name: 'Learning Desk', description: 'Open Learning Desk' }))
    await user.click(tab('Learning Desk (max)', 'Catalog'))
    const writer = within(screen.getByRole('list', { name: 'Courses of Writer Training' }))
    expect(writer.getByText(detail(/Needed for the Helper role · recertify every 12 months/))).toBeInTheDocument()
    expect(writer.getByText('Recertify')).toBeInTheDocument()
  })
})

describe('Learning (LUI): disputes (L7)', () => {
  const toNeed = async (user: User) => {
    await toLesson(user)
    await user.click(screen.getByRole('button', { name: 'Open The need' }))
    await user.click(tab('The need (max)', 'Exercises'))
    return within(screen.getByRole('region', { name: 'Exercises of The need' }))
  }

  it('disputes an answer marked wrong with why it should count, and shows what the instructor decided', async () => {
    const user = userEvent.setup()
    const backend = learningBackend(undefined, { ...emptyProgress(), enrolled: { scenes: 'a' } })
    render(<LUI />)
    await desk()
    const exercises = await toNeed(user)
    await user.type(exercises.getByRole('textbox', { name: 'Your answer' }), 'overcome')
    await user.click(exercises.getByRole('button', { name: 'Check my answers' }))
    expect(await exercises.findByText('Wrong')).toBeInTheDocument()
    await user.click(exercises.getByRole('button', { name: 'Dispute question 1' }))
    const send = exercises.getByRole('button', { name: 'Send to the instructors' })
    expect(send).toBeDisabled()
    await user.type(exercises.getByRole('textbox', { name: 'Why “overcome” should count' }), 'The reading says the hero overcomes it.')
    await user.click(send)
    expect(await exercises.findByText('Disputed: waiting for an instructor.')).toBeInTheDocument()
    const [d] = backend.state.progress.disputes
    expect(d).toMatchObject({ key: 'scenes-a2-ex#qn01', checkId: 'scenes-a2-ex', answer: 'overcome', credit: 0, rationale: 'The reading says the hero overcomes it.', status: 'waiting' })
    // an instructor approves it (the Office Inbox's Disputes): the answer becomes an accepted answer, and the learner sees it
    await act(() => decideDispute('owner', d.id, { approve: true, credit: 0.5, explanation: 'Close to face.' }))
    expect(await exercises.findByText('Your dispute was accepted: “overcome” now earns half credit. Close to face.')).toBeInTheDocument()
    expect(backend.state.content.courses[0].modules[0].lessons[0].articles[1].exercises.text).toContain('! face\n! learn\n! overcome {50%}\n!! Close to face.')
    expect(backend.state.progress.answers['scenes-a2-ex#qn01'].credit).toBe(0.5)
  })

  it('shows an answer that earns nothing with why, and offers no dispute before enrolling', async () => {
    const user = userEvent.setup()
    const content = sampleContent()
    content.courses[0].modules[0].lessons[0].articles[1].exercises.text = '????#qn01 A need is what the character must ____ to change.\n! face\n! overcome {0%}\n!! Overcoming makes the need an obstacle.'
    learningBackend(content)
    render(<LUI />)
    await desk()
    const exercises = await toNeed(user)
    await user.type(exercises.getByRole('textbox', { name: 'Your answer' }), 'overcome')
    await user.click(exercises.getByRole('button', { name: 'Check my answers' }))
    expect(await exercises.findByText('Wrong')).toBeInTheDocument()
    expect(exercises.getByText('Not accepted:')).toBeInTheDocument()
    expect(exercises.getByText('Overcoming makes the need an obstacle.')).toBeInTheDocument()
    expect([...exercises.getByText('Accepted:').parentElement!.querySelectorAll('.mkAcceptedAnswer')].map(e => e.textContent)).toEqual(['face'])
    expect(exercises.queryByRole('button', { name: 'Dispute question 1' })).toBeNull() // not enrolled
  })
})

describe('Learning (LUI): time (L6)', () => {
  const today = localSlot().date
  const monday = mondayOf(today)
  const timed = () => ({
    ...emptyProgress(),
    enrolled: { scenes: 'a', close: 'a' },
    time: {
      scenes: { [monday]: { learning: [54, 55, 56], writer: [56, 57] }, [addDays(monday, -3)]: { learning: [10], writer: [] } },
      close: { [monday]: { learning: [90, 91], writer: [] } },
    },
  })
  // a study session on the Schedule every Monday, 10:00-11:00
  const withStudy = (backend: ReturnType<typeof learningBackend>) => {
    const base = backend.fetch.getMockImplementation()!
    const study = { id: 's1', role: 'learning', kind: 'study', title: 'Study', date: monday, startSlot: 60, endSlot: 66, allDay: false, recurrence: { kind: 'weekly', every: 1, unit: 'week', days: [0], rangeMax: null, anchor: monday, until: null }, pauses: [], skipped: [], overrides: {}, note: '' }
    backend.fetch.mockImplementation(async (url: string, init?: RequestInit) =>
      String(url) === '/api/calendar' ? { ok: true, status: 200, statusText: 'OK', json: async () => ({ blocks: [study] }) } : base(url, init))
  }

  it('shows the week’s time on the Desk against the study sessions planned, each course’s time, and the time on Continue', async () => {
    const user = userEvent.setup()
    const backend = learningBackend(undefined, timed())
    withStudy(backend)
    render(<LUI />)
    await desk()
    expect(within(screen.getByRole('list', { name: 'Enrolled courses' })).getByText(detail(/^Next: .* · 0% · 50 min$/))).toBeInTheDocument()
    await user.click(tab('Learning Desk (max)', 'Time this week'))
    const head = await screen.findByText((_, el) => !!el && el.classList.contains('lrTimeHead') && el.textContent === '1 h learnedof 1 h planned in study sessions')
    expect(head).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /^Minutes learned each day this week against the study sessions planned: Monday 60 of 60, Tuesday 0 of 0, / })).toBeInTheDocument()
    const facts = screen.getByLabelText('Time this week by course')
    expect([...facts.querySelectorAll('.lrFact')].map(f => f.textContent)).toEqual(['Scenes that turn40 min (20 min of it in the Writer, on its project)', 'Close reading20 min'])
    expect(backend.calls.filter(c => c.startsWith('POST /training/time/'))).toEqual([]) // the Desk itself is no course’s time
  })

  it('says when there is no time yet and no study session planned', async () => {
    const user = userEvent.setup()
    learningBackend(undefined, { ...emptyProgress(), enrolled: { scenes: 'a' } })
    render(<LUI />)
    await desk()
    await user.click(tab('Learning Desk (max)', 'Time this week'))
    expect(await screen.findByText('No learning time this week yet.')).toBeInTheDocument()
    expect(screen.getByText('No study sessions planned this week')).toBeInTheDocument()
  })

  it('counts opening a course enrolled in as its time, and shows the course’s time on its Home', async () => {
    const user = userEvent.setup()
    const backend = learningBackend(undefined, timed())
    render(<LUI />)
    await desk()
    await openFromCatalog(user, 'Scenes that turn')
    await waitFor(() => expect(backend.calls).toContain('POST /training/time/scenes'))
    const { slot } = localSlot()
    await waitFor(() => expect(backend.state.progress.time.scenes[today].learning).toContain(slot))
    const progress = screen.getByLabelText('Progress in Scenes that turn')
    const time = [...progress.querySelectorAll('.lrFact')].find(f => f.querySelector('dt')?.textContent === 'Time')
    await waitFor(() => expect(time?.querySelector('dd')?.textContent).toMatch(/^(50 min|1 h|1 h 10 min) \(20 min of it in the Writer, on its project\)$/))
  })

  it('counts nothing for a course not enrolled in', async () => {
    const user = userEvent.setup()
    const backend = learningBackend()
    render(<LUI />)
    await desk()
    await openFromCatalog(user, 'Scenes that turn')
    expect(screen.getByRole('region', { name: 'Scenes that turn (max)' })).toBeInTheDocument()
    expect(backend.calls.filter(c => c.startsWith('POST /training/time/'))).toEqual([])
  })
})

describe('Learning (LUI): practice and the course project (L5)', () => {
  it('makes a writing course’s Writer project at enrolment, and opens it in the Writer from the Project', async () => {
    const user = userEvent.setup()
    const backend = learningBackend()
    render(<LUI />)
    await desk()
    await openFromCatalog(user, 'Scenes that turn')
    await user.click(within(level('Scenes that turn (max)')).getByRole('button', { name: 'Enrol in Scenes that turn' }))
    await waitFor(() => expect(backend.state.progress.projects).toEqual({ scenes: 'prj-scenes' }))
    await user.click(tab('Scenes that turn (max)', 'Project'))
    expect(await screen.findByText('Lighthouse Exercises')).toBeInTheDocument()
    expect(screen.getByText(/: a Writer project made when you enrolled; it takes a shelf when the course is complete\.$/)).toBeInTheDocument()
    const opened = vi.fn()
    window.addEventListener('scriblr:open-notice', opened)
    await user.click(screen.getByRole('button', { name: 'Open Lighthouse Exercises in the Writer' }))
    window.removeEventListener('scriblr:open-notice', opened)
    expect((opened.mock.calls[0][0] as CustomEvent).detail).toEqual({ page: 'writer', target: 'prj-scenes', label: 'Lighthouse Exercises' })
  })

  it('checks every practice on the project when the Project opens, and a practice whose checks are met is done', async () => {
    const user = userEvent.setup()
    const backend = learningBackend(undefined, { ...emptyProgress(), enrolled: { scenes: 'a' }, projects: { scenes: 'prj-scenes' }, completed: { 'scenes-m1': 'a' } })
    render(<LUI />)
    await desk()
    await openFromCatalog(user, 'Scenes that turn')
    await user.click(tab('Scenes that turn (max)', 'Project'))
    const list = within(await screen.findByRole('list', { name: 'Practice of Scenes that turn' }))
    expect(await list.findByText(detail('Give your hero a want of their own. · Wants and needs · 0 of 1 check met'))).toBeInTheDocument()
    expect(list.getAllByRole('listitem').map(li => li.querySelector('.lrBadge')?.textContent)).toEqual(['Not yet', 'Not yet'])
    expect(backend.calls).toContain('POST /training/practice/scenes')
    // a character with a goal on the project: checked again, the practice of The want is met
    backend.practiceCounts['scenes-a1-pr#c1'] = 1
    await user.click(screen.getByRole('button', { name: 'Check the practice again' }))
    expect(await list.findByText(detail('Give your hero a want of their own. · Wants and needs · 1 of 1 check met'))).toBeInTheDocument()
    expect(list.getAllByRole('listitem').map(li => li.querySelector('.lrBadge')?.textContent)).toEqual(['Met', 'Not yet'])
    expect(backend.state.progress.completed['scenes-a1-pr']).toBeTruthy()
    // an article's Practice shows each check against the project
    await user.click(list.getByRole('button', { name: 'Open When they collide' }))
    await user.click(tab('When they collide (max)', 'Practice'))
    const checks = within(await screen.findByRole('list', { name: 'Checks of the practice of When they collide' }))
    expect(checks.getAllByText('0 of 2 on the project').length + checks.getAllByText('0 of 300 on the project').length).toBe(2)
    expect(screen.queryByRole('button', { name: 'Mark the practice of When they collide complete' })).toBeNull() // checks decide it
  })

  it('lets a reading course’s practice be put on a book of the Reader, and says when there is none', async () => {
    const user = userEvent.setup()
    learningBackend(undefined, { ...emptyProgress(), enrolled: { close: 'a' } })
    const content = sampleContent()
    content.courses.find(c => c.id === 'close')!.modules[0].lessons[0].articles[0].practice = { id: 'close-a1-pr', text: 'Highlight the doubts.', checks: [{ id: 'c1', area: 'reader', what: 'highlight', count: 2, within: '3', fields: [] }] }
    learningBackend(content, { ...emptyProgress(), enrolled: { close: 'a' } })
    render(<LUI />)
    await desk()
    await openFromCatalog(user, 'Close reading')
    await user.click(tab('Close reading (max)', 'Project'))
    expect(await screen.findByRole('combobox', { name: 'The book your practice is on' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'No book in your Reader yet' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Open Unreliable narrators' }))
    await user.click(tab('Unreliable narrators (max)', 'Practice'))
    expect(await screen.findByText('At least 2 highlights in chapter 3')).toBeInTheDocument()
  })
})

describe('Learning (LUI): the courses an earlier version kept on this machine', () => {
  it('carries them over to the backend once, and clears them', async () => {
    const backend = learningBackend()
    setKv('scriblr.training.enrolled', ['scenes', 'gone-c1'])
    render(<LUI />)
    await desk()
    await waitFor(() => expect(Object.keys(backend.state.progress.enrolled)).toEqual(['scenes']))
    expect(getKv('scriblr.training.enrolled')).toEqual([])
    expect(within(screen.getByRole('list', { name: 'Enrolled courses' })).getAllByRole('listitem')).toHaveLength(1)
  })

  it('leaves what the backend already has alone', async () => {
    const backend = learningBackend(undefined, { ...emptyProgress(), enrolled: { close: '2026-11-02T00:00:00Z' } })
    setKv('scriblr.training.enrolled', ['scenes'])
    render(<LUI />)
    await desk()
    expect(Object.keys(backend.state.progress.enrolled)).toEqual(['close'])
    expect(backend.calls.filter(c => c.startsWith('PUT'))).toEqual([])
  })
})

describe('Learning (LUI): what it kept on this machine as Training', () => {
  it('opens where the user was, saved under the old name (a path from before articles stops at its lesson)', async () => {
    learningBackend()
    setKv('scriblr.training.path', { courseId: 'scenes', moduleId: 'scenes-m1', lessonId: 'scenes-l1', work: null })
    render(<LUI />)
    expect(await screen.findByRole('region', { name: 'Wants and needs (max)' })).toBeInTheDocument()
    expect(level('Goals and stakes (mid)')).toBeInTheDocument()
  })

  it('keeps saving where the user is under the old name', async () => {
    const user = userEvent.setup()
    learningBackend()
    render(<LUI />)
    await desk()
    await openFromCatalog(user, 'Scenes that turn')
    expect(getKv('scriblr.training.path')).toMatchObject({ courseId: 'scenes' })
  })
})
