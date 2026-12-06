import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { loadAccount } from '../../account/accountStore'
import { mockAccount } from '../../designSystem/mockAccount'
import { getKv, setKv } from '../../settings/settingsStore'
import { emptyProgress, sampleContent, seedContent, learningBackend } from '../../test/learningBackend'
import LUI from './LUI'

// Learning against the pretend API's sample courses (designSystem/mockLearning.ts): "Scenes that turn" (writing: Goals and stakes > Wants and
// needs > The want, The need; Turning points > Collisions > When they collide) and "Close reading" (reading).

// A row's second line, read whole (its description's words are drawn in an element of their own).
const detail = (text: string) => (_: string, el: Element | null) => !!el && el.classList.contains('lrRowDetail') && el.textContent === text

const level = (name: string) => screen.getByRole('region', { name })
const tab = (levelName: string, label: string) => within(level(levelName)).getByRole('button', { name: label })
type User = ReturnType<typeof userEvent.setup>

// The Desk, once the courses have loaded.
async function desk() {
  await screen.findByRole('region', { name: 'Learning Desk (max)' })
}

// Opens a course from the Desk's catalog.
async function openFromCatalog(user: User, title: string) {
  await user.click(tab('Learning Desk (max)', 'Catalog'))
  await user.click(screen.getByRole('button', { name: `Open ${title}` }))
}

// Down to the first lesson of Scenes that turn.
async function toLesson(user: User) {
  await openFromCatalog(user, 'Scenes that turn')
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
  it('opens on the Desk alone, with the Courses tab open and nothing enrolled', async () => {
    learningBackend()
    render(<LUI />)
    await desk()
    expect(screen.getAllByRole('region').map(r => r.getAttribute('aria-label')).filter(n => /^Learning Desk/.test(n ?? ''))).toEqual(['Learning Desk (max)'])
    expect(screen.queryByRole('region', { name: /\((mid|min)\)$/ })).toBeNull()
    expect(within(level('Learning Desk (max)')).getByText('Your learning desk, with all the courses you are enrolled in.')).toBeInTheDocument()
    expect(screen.getByText(/not enrolled in any course yet/)).toBeInTheDocument()
    expect(within(level('Learning Desk (max)')).getAllByRole('button').map(b => b.getAttribute('aria-label')).filter(Boolean)).toEqual(expect.arrayContaining(['Courses', 'Catalog', 'Settings', 'Help']))
  })

  it('lists the courses of the curricula in the Catalog, grouped by curriculum, and enrols in one through the backend', async () => {
    const user = userEvent.setup()
    const backend = learningBackend()
    render(<LUI />)
    await desk()
    await user.click(tab('Learning Desk (max)', 'Catalog'))
    const groups = screen.getAllByRole('region').filter(r => r.classList.contains('lrGroup'))
    expect(groups.map(g => g.querySelector('.lrGroupTitle')?.textContent)).toEqual(['User Training', 'Writer Training', 'Reader Training', 'Admin Training'])
    expect(groups.map(g => [...g.querySelectorAll('.lrRowTitle')].map(t => t.textContent))).toEqual([[], ['Scenes that turn'], ['Close reading'], []])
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

  it('shows the courses enrolled in, with how far through each is', async () => {
    const user = userEvent.setup()
    const backend = learningBackend(undefined, { ...emptyProgress(), enrolled: { close: '2026-11-02T00:00:00Z' } })
    render(<LUI />)
    await desk()
    const list = within(screen.getByRole('list', { name: 'Enrolled courses' }))
    expect(list.getByText(detail('Reading for how a book works. · 0 of 1 lesson complete'))).toBeInTheDocument()
    await user.click(list.getByRole('button', { name: 'Open Close reading' }))
    await user.click(screen.getByRole('button', { name: 'Open Narrators' }))
    await user.click(await screen.findByRole('button', { name: 'Mark Who is telling complete' }))
    expect(backend.calls).toContain('PUT /training/completions/close-l1')
    await user.click(screen.getByRole('button', { name: 'Learning Desk', description: 'Open Learning Desk' }))
    expect(await within(await screen.findByRole('list', { name: 'Enrolled courses' })).findByText(detail('Reading for how a book works. · 1 of 1 lesson complete'))).toBeInTheDocument()
  })

  it('stacks a level for each thing opened: course, module, lesson, article, with the focus on the deepest', async () => {
    const user = userEvent.setup()
    learningBackend()
    render(<LUI />)
    await desk()
    await openFromCatalog(user, 'Scenes that turn')
    expect(level('Scenes that turn (max)')).toBeInTheDocument()
    expect(level('Learning Desk (mid)')).toBeInTheDocument()
    expect(['Modules', 'Exams', 'Project'].map(n => tab('Scenes that turn (max)', n))).toHaveLength(3)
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
    await user.click(screen.getByRole('button', { name: 'Enrol in Close reading' }))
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
    await user.click(article.getByRole('button', { name: 'Mark the practice of The want complete' }))
    await waitFor(() => expect(backend.state.progress.completed['scenes-a1-pr']).toBeTruthy())
  })

  it('gathers every article’s practice in the course’s Project, each opening its article', async () => {
    const user = userEvent.setup()
    learningBackend()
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
    await user.click(tab('Scenes that turn (max)', 'Exams'))
    expect(within(screen.getByRole('list', { name: 'Exams of Scenes that turn' })).getByText(detail('Pass mark 70% · Best 85.5%, passed'))).toBeInTheDocument()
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
    expect(within(course).getByText('No modules yet.')).toBeInTheDocument()
    expect(course.getAttribute('style')).toContain('--wr-level-h: 120') // its own colour
    await user.click(tab('A Loose Course (max)', 'Exams'))
    expect(within(course).getByText('No exams yet.')).toBeInTheDocument()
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
