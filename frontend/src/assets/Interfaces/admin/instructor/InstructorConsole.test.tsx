import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { TrainingAssessment, TrainingContent, TrainingCourse } from '../../../../api/types'
import { emptyProgress, learningBackend, type LearningBackend } from '../../../../test/learningBackend'
import { getLearningData } from '../../learning/learningStore'
import InstructorConsole from './InstructorConsole'
import { __resetStaffForTests } from '../../../../feedback/staffStore'

const tree = () => within(screen.getByRole('tree', { name: 'Curricula and courses' }))
const row = (name: string) => tree().getByRole('button', { name })
const editor = (kind: string) => within(screen.getByRole('region', { name: `${kind} editor` }))
const head = () => within(screen.getByRole('complementary', { name: 'Courses' }))
const save = () => screen.getByRole('button', { name: 'Save' })
const grip = (name: string) => screen.getByRole('button', { name: `Move ${name} (Alt+Up or Down)` })
// An article's exercises and practice rows carry no title of their own: they are found under their article.
const under = (article: string) => within(tree().getByRole('group', { name: `What ${article} holds` }))

const bank = (id: string, title: string, text = ''): TrainingAssessment => ({ id, title, description: '', passMark: 70, text, draw: 0 })

// Two curricula with a course each, and a course in neither; every title is its own, so a row is found by its name.
function course(key: string, role: string): TrainingCourse {
  const c = `${key}-c1`, m = `${c}-m1`, l = `${m}-l1`, a = `${l}-a1`
  return {
    id: c, title: `${role} Course`, description: '', hue: null, requires: [], waitHours: 0, covers: {},
    modules: [{
      id: m, title: `${role} Module`, description: '', requires: [],
      lessons: [{
        id: l, title: `${role} Lesson`, description: '', intro: '', requires: [],
        articles: [{ id: a, title: `${role} Article`, description: '', body: '', exercises: { id: `${a}-ex`, text: '' }, practice: { id: `${a}-pr`, text: '', checks: [] } }],
        quizzes: [bank(`${l}-q1`, `${role} Quiz`, '????#qa1b2 Which act?\n?! The second\n?? The first')],
      }],
      tests: [bank(`${m}-t1`, `${role} Test`)],
    }],
    projects: [{ id: `${c}-p1`, title: `${role} Project`, description: '' }],
    exams: [bank(`${c}-x1`, `${role} Exam`)],
  }
}
const fixture = (): TrainingContent => ({
  schemaVersion: 3,
  curricula: [
    { id: 'writer', title: 'Writer Training', description: '', hue: 200, service: 'writer', courseIds: ['writer-c1'] },
    { id: 'reader', title: 'Reader Training', description: '', hue: null, service: 'reader', courseIds: ['reader-c1'] },
  ],
  courses: [course('writer', 'Writer'), course('reader', 'Reader'), course('extra', 'Extra')],
})

async function open(backend: LearningBackend = learningBackend(fixture())) {
  render(<InstructorConsole />)
  await screen.findByRole('heading', { name: 'Instructor' })
  return backend
}

// The courses as the backend holds them now.
const stored = (b: LearningBackend, id: string) => b.state.content.courses.find(c => c.id === id)!
const writerArticle = (b: LearningBackend) => stored(b, 'writer-c1').modules[0].lessons[0].articles[0]

describe('the Instructor console: loading', () => {
  it('says it is loading, then shows the tree with the first curriculum open for editing', async () => {
    const backend = learningBackend(fixture())
    backend.hold()
    render(<InstructorConsole />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading the courses')
    backend.release()
    expect(await screen.findByRole('heading', { name: 'Instructor' })).toBeInTheDocument()
    expect(editor('Curriculum').getByLabelText('Title')).toHaveValue('Writer Training')
    expect(tree().getAllByRole('group', { name: 'Curricula' })).toHaveLength(1)
  })

  it('says why it could not load, and tries again from the button', async () => {
    const user = userEvent.setup()
    const backend = learningBackend(fixture())
    backend.failNext('/training', 500, 'The courses could not be read.')
    render(<InstructorConsole />)
    expect(await screen.findByRole('alert')).toHaveTextContent('The courses could not be read.')
    await user.click(screen.getByRole('button', { name: 'Try loading again' }))
    expect(await screen.findByRole('heading', { name: 'Instructor' })).toBeInTheDocument()
  })

  it('groups the courses by curriculum, and the courses in none under Other courses', async () => {
    await open()
    expect(tree().getByRole('heading', { name: 'Other courses' })).toBeInTheDocument()
    expect(within(tree().getByRole('group', { name: 'Other courses' })).getByRole('button', { name: 'Extra Course' })).toBeInTheDocument()
    expect(within(tree().getByRole('group', { name: 'Courses of Writer Training' })).getByRole('button', { name: 'Writer Course' })).toBeInTheDocument()
  })

  it('shows a lesson\'s articles, each with its exercises and practice under it, then its quiz', async () => {
    await open()
    expect(within(tree().getByRole('group', { name: 'Articles of Writer Lesson' })).getByRole('button', { name: 'Writer Article' })).toBeInTheDocument()
    expect(under('Writer Article').getAllByRole('button').map(b => b.textContent)).toEqual(['Exercises', 'Practice'])
    expect(within(tree().getByRole('group', { name: 'Quiz of Writer Lesson' })).getByRole('button', { name: 'Writer Quiz' })).toBeInTheDocument()
    // they go where their article goes: no grip of their own
    expect(screen.queryByRole('button', { name: 'Move Exercises (Alt+Up or Down)' })).toBeNull()
  })
})

describe('the Instructor console: editing and saving', () => {
  it('sets the service a curriculum belongs to, which the plans follow (UUI U1)', async () => {
    const user = userEvent.setup()
    const backend = await open()
    const service = editor('Curriculum').getByRole('combobox', { name: 'Service' })
    expect(service).toHaveValue('writer')
    await user.selectOptions(service, 'user')
    await user.click(save())
    await waitFor(() => expect(backend.state.content.curricula.find(c => c.id === 'writer')!.service).toBe('user'))
  })

  it('renames a course and describes it, and Save sends the courses once, which Learning then shows', async () => {
    const user = userEvent.setup()
    const backend = await open()
    await user.click(row('Writer Course'))
    fireEvent.change(editor('Course').getByLabelText('Title'), { target: { value: 'Writing Well' } })
    fireEvent.change(editor('Course').getByLabelText('Description'), { target: { value: 'How to write.' } })
    expect(backend.calls.filter(c => c === 'PUT /training/content')).toHaveLength(0) // autosave is off: it waits for Save
    await user.click(save())
    await waitFor(() => expect(backend.calls.filter(c => c === 'PUT /training/content')).toHaveLength(1))
    expect(stored(backend, 'writer-c1')).toMatchObject({ title: 'Writing Well', description: 'How to write.' })
    await waitFor(() => expect(getLearningData().training!.content.courses.find(c => c.id === 'writer-c1')!.title).toBe('Writing Well'))
    expect(row('Writing Well')).toBeInTheDocument()
  })

  it('keeps the progress of an item that was renamed (its id does not change)', async () => {
    const user = userEvent.setup()
    const backend = await open(learningBackend(fixture(), { ...emptyProgress(), enrolled: { 'writer-c1': 'x' }, completed: { 'writer-c1-m1-l1': 'x', 'writer-c1-m1-l1-a1': 'x' } }))
    await user.click(row('Writer Lesson'))
    fireEvent.change(editor('Lesson').getByLabelText('Title'), { target: { value: 'Acts' } })
    await user.click(save())
    await waitFor(() => expect(backend.calls).toContain('PUT /training/content'))
    expect(Object.keys(backend.state.progress.completed).sort()).toEqual(['writer-c1-m1-l1', 'writer-c1-m1-l1-a1'])
    expect(Object.keys(backend.state.progress.enrolled)).toEqual(['writer-c1'])
  })

  it('holds Save, with the reason beside the item, while a title is blank', async () => {
    const user = userEvent.setup()
    const backend = await open()
    await user.click(row('Writer Course'))
    fireEvent.change(editor('Course').getByLabelText('Title'), { target: { value: '   ' } })
    expect(editor('Course').getByText('Course needs a title.')).toBeInTheDocument()
    expect(tree().getByText('Course needs a title.')).toBeInTheDocument()
    await user.click(save())
    expect(await screen.findByText(/Cannot save yet: Course needs a title\./)).toBeInTheDocument()
    expect(backend.calls).not.toContain('PUT /training/content')
    fireEvent.change(editor('Course').getByLabelText('Title'), { target: { value: 'Back' } })
    await user.click(save())
    await waitFor(() => expect(backend.calls).toContain('PUT /training/content'))
  })

  it('shows what the server refused as readable text, not as an object', async () => {
    const user = userEvent.setup()
    const backend = await open()
    backend.failNext('/training/content', 422, [{ type: 'value_error', loc: ['body'], msg: "Value error, id 'x' is used twice", input: {} }])
    await user.click(row('Writer Course'))
    fireEvent.change(editor('Course').getByLabelText('Title'), { target: { value: 'Changed' } })
    await user.click(save())
    expect(await screen.findByRole('alert')).toHaveTextContent("id 'x' is used twice")
    expect(screen.queryByText(/object Object/)).toBeNull()
  })
})

describe('the Instructor console: adding, deleting and ordering', () => {
  it('adds a curriculum and a course (a course inside the selected curriculum), each with the cursor in its title', async () => {
    const user = userEvent.setup()
    await open()
    await user.click(head().getByRole('button', { name: 'Add a curriculum' }))
    const title = editor('Curriculum').getByLabelText('Title')
    expect(title).toHaveValue('New curriculum')
    expect(title).toHaveFocus()
    await user.click(head().getByRole('button', { name: 'Add a course' }))
    expect(editor('Course').getByLabelText('Title')).toHaveValue('New course')
    expect(within(tree().getByRole('group', { name: 'Courses of New curriculum' })).getByRole('button', { name: 'New course' })).toBeInTheDocument()
  })

  it('adds a module, a lesson, an article (with its exercises) and a practice; one project, exam, test, quiz and practice each, with the reason on the button', async () => {
    const user = userEvent.setup()
    await open()
    await user.click(row('Writer Course'))
    await user.click(editor('Course').getByRole('button', { name: 'Add a module' }))
    expect(editor('Module').getByLabelText('Title')).toHaveValue('New module')
    await user.click(row('Writer Course'))
    expect(editor('Course').getByRole('button', { name: 'Add a project' })).toHaveAttribute('title', 'A course has one project: it gathers every article’s practice.')
    expect(editor('Course').getByRole('button', { name: 'Add an exam' })).toBeDisabled()
    await user.click(row('Writer Module'))
    expect(editor('Module').getByRole('button', { name: 'Add a test' })).toBeDisabled()
    await user.click(editor('Module').getByRole('button', { name: 'Add a lesson' }))
    expect(editor('Lesson').getByLabelText('Introduction')).toHaveValue('')
    await user.click(editor('Lesson').getByRole('button', { name: 'Add a quiz' }))
    expect(row('New quiz')).toBeInTheDocument()
    await user.click(row('New lesson'))
    expect(editor('Lesson').getByRole('button', { name: 'Add a quiz' })).toBeDisabled()
    await user.click(editor('Lesson').getByRole('button', { name: 'Add an article' }))
    expect(editor('Article').getByLabelText('Title')).toHaveValue('New article')
    expect(under('New article').getAllByRole('button').map(b => b.textContent)).toEqual(['Exercises']) // its exercises come with it
    await user.click(editor('Article').getByRole('button', { name: 'Add a practice' }))
    expect(screen.getByRole('region', { name: 'Practice editor' })).toBeInTheDocument()
    expect(under('New article').getAllByRole('button').map(b => b.textContent)).toEqual(['Exercises', 'Practice'])
    await user.click(row('Writer Article'))
    expect(editor('Article').getByRole('button', { name: 'Add a practice' })).toHaveAttribute('title', 'An article has one practice: add more checks to it.')
  })

  it('asks before deleting something written, takes what is inside it, and the course leaves its curriculum', async () => {
    const user = userEvent.setup()
    const backend = await open()
    await user.click(row('Writer Course'))
    await user.click(editor('Course').getByRole('button', { name: 'Delete Writer Course' }))
    expect(editor('Course').getByRole('group', { name: 'Delete Writer Course?' })).toBeInTheDocument()
    await user.click(editor('Course').getByRole('button', { name: 'Cancel delete' }))
    expect(row('Writer Course')).toBeInTheDocument()
    await user.click(editor('Course').getByRole('button', { name: 'Delete Writer Course' }))
    await user.click(editor('Course').getByRole('button', { name: 'Confirm delete' }))
    expect(tree().queryByRole('button', { name: 'Writer Course' })).toBeNull()
    expect(row('Reader Lesson')).toBeInTheDocument() // other courses stay whole
    await user.click(save())
    await waitFor(() => expect(backend.calls).toContain('PUT /training/content'))
    expect(backend.state.content.courses.map(c => c.id)).not.toContain('writer-c1')
    expect(backend.state.content.curricula.find(c => c.id === 'writer')!.courseIds).toEqual([])
  })

  it('deletes something nothing has been written in at once, and never an article\'s exercises alone', async () => {
    const user = userEvent.setup()
    await open()
    await user.click(row('Writer Course'))
    await user.click(editor('Course').getByRole('button', { name: 'Add a module' }))
    await user.click(editor('Module').getByRole('button', { name: 'Delete New module' }))
    expect(screen.queryByRole('group', { name: /^Delete/ })).toBeNull()
    expect(tree().queryByRole('button', { name: 'New module' })).toBeNull()
    expect(editor('Course').getByLabelText('Title')).toHaveValue('Writer Course') // the item it was in is open again
    await user.click(under('Writer Article').getByRole('button', { name: 'Exercises' }))
    expect(editor('Exercises').queryByRole('button', { name: /^Delete/ })).toBeNull()
  })

  it('deletes a practice and its checks, leaving the article', async () => {
    const user = userEvent.setup()
    const backend = await open()
    await user.click(under('Writer Article').getByRole('button', { name: 'Practice' }))
    await user.click(editor('Practice').getByRole('button', { name: 'Delete Practice' })) // blank: at once
    expect(under('Writer Article').getAllByRole('button').map(b => b.textContent)).toEqual(['Exercises'])
    expect(editor('Article').getByLabelText('Title')).toHaveValue('Writer Article')
    await user.click(save())
    await waitFor(() => expect(writerArticle(backend).practice).toBeNull())
  })

  it('moves an item one place with Alt+Down on its grip, and saves the order', async () => {
    const user = userEvent.setup()
    const backend = await open()
    await user.click(row('Writer Course'))
    await user.click(editor('Course').getByRole('button', { name: 'Add a module' }))
    const modules = () => within(tree().getByRole('group', { name: 'Modules of Writer Course' })).getAllByRole('button', { name: /^(Writer Module|New module)$/ }).map(b => b.textContent)
    expect(modules()).toEqual(['Writer Module', 'New module'])
    fireEvent.keyDown(grip('Writer Module'), { key: 'ArrowDown', altKey: true })
    expect(modules()).toEqual(['New module', 'Writer Module'])
    fireEvent.keyDown(grip('Writer Module'), { key: 'ArrowDown', altKey: true }) // already last
    expect(modules()).toEqual(['New module', 'Writer Module'])
    await user.click(save())
    await waitFor(() => expect(stored(backend, 'writer-c1').modules.map(m => m.title)).toEqual(['New module', 'Writer Module']))
  })

  it('folds and unfolds what is under an item', async () => {
    const user = userEvent.setup()
    await open()
    expect(row('Writer Lesson')).toBeInTheDocument()
    const fold = tree().getAllByRole('button', { name: 'Fold Writer Course' })[0]
    await user.click(fold)
    expect(row('Reader Module')).toBeInTheDocument() // other courses are still open
    expect(within(tree().getByRole('group', { name: 'Courses of Writer Training' })).queryByRole('group', { name: 'Modules of Writer Course' })).toBeNull()
    await user.click(tree().getByRole('button', { name: 'Unfold Writer Course' }))
    expect(within(tree().getByRole('group', { name: 'Courses of Writer Training' })).getByRole('group', { name: 'Modules of Writer Course' })).toBeInTheDocument()
    await user.click(tree().getByRole('button', { name: 'Fold Writer Article' }))
    expect(tree().queryByRole('group', { name: 'What Writer Article holds' })).toBeNull()
  })
})

describe('the Instructor console: the fields of each kind', () => {
  it('moves an item to another parent, keeping it open, and takes off question tags that named it in its old course', async () => {
    const user = userEvent.setup()
    const content = fixture()
    content.courses[0].covers = { 'writer-c1-m1-l1-q1#qa1b2': ['writer-c1-m1-l1'] }
    const backend = await open(learningBackend(content))
    await user.click(row('Writer Lesson'))
    expect(screen.getAllByText(/stop naming them/).length).toBeGreaterThan(0)
    const move = editor('Lesson').getByRole('combobox', { name: 'Move to' })
    expect(within(move).getAllByRole('option').map(o => o.textContent)).toContain('Reader Course › Reader Module')
    await user.selectOptions(move, 'Reader Course › Reader Module')
    expect(editor('Lesson').getByLabelText('Title')).toHaveValue('Writer Lesson')
    await user.click(save())
    await waitFor(() => expect(stored(backend, 'reader-c1').modules[0].lessons.map(l => l.id)).toEqual(['reader-c1-m1-l1', 'writer-c1-m1-l1']))
    expect(stored(backend, 'writer-c1').modules[0].lessons).toEqual([])
    expect(stored(backend, 'writer-c1').covers).toEqual({}) // the quiz and the lesson left together; nothing in the old course names them
  })

  it('moves an article to another lesson, and its exercises and practice go with it', async () => {
    const user = userEvent.setup()
    const backend = await open()
    await user.click(row('Writer Article'))
    await user.selectOptions(editor('Article').getByRole('combobox', { name: 'Move to' }), 'Reader Course › Reader Module › Reader Lesson')
    expect(under('Writer Article').getAllByRole('button').map(b => b.textContent)).toEqual(['Exercises', 'Practice'])
    await user.click(save())
    await waitFor(() => expect(stored(backend, 'reader-c1').modules[0].lessons[0].articles.map(a => a.id)).toEqual(['reader-c1-m1-l1-a1', 'writer-c1-m1-l1-a1']))
    expect(stored(backend, 'reader-c1').modules[0].lessons[0].articles[1]).toMatchObject({ exercises: { id: 'writer-c1-m1-l1-a1-ex' }, practice: { id: 'writer-c1-m1-l1-a1-pr' } })
  })

  it('puts a course in curricula with the checkboxes, and a curriculum collects courses and orders them', async () => {
    const user = userEvent.setup()
    const backend = await open()
    await user.click(row('Writer Course'))
    await user.click(editor('Course').getByRole('checkbox', { name: 'Reader Training' }))
    expect(within(tree().getByRole('group', { name: 'Courses of Reader Training' })).getAllByRole('button', { name: 'Writer Course' })).toHaveLength(1)
    await user.click(tree().getAllByRole('button', { name: 'Reader Training' })[0])
    const list = within(editor('Curriculum').getByRole('list', { name: 'Courses of Reader Training' }))
    expect(list.getAllByRole('listitem').map(li => li.textContent)).toEqual(['Reader Course', 'Writer Course'])
    fireEvent.keyDown(editor('Curriculum').getByRole('button', { name: 'Move Writer Course (Alt+Up or Down)' }), { key: 'ArrowUp', altKey: true })
    expect(list.getAllByRole('listitem').map(li => li.textContent)).toEqual(['Writer Course', 'Reader Course'])
    await user.selectOptions(editor('Curriculum').getByRole('combobox', { name: 'Add a course to this curriculum' }), 'Extra Course')
    expect(list.getAllByRole('listitem')).toHaveLength(3)
    await user.click(editor('Curriculum').getByRole('button', { name: 'Take Extra Course out of this curriculum' }))
    expect(list.getAllByRole('listitem')).toHaveLength(2)
    await user.click(save())
    await waitFor(() => expect(backend.state.content.curricula.find(c => c.id === 'reader')!.courseIds).toEqual(['writer-c1', 'reader-c1']))
  })

  it('gives a curriculum a colour or takes it away, and lets a course follow its curriculum\'s', async () => {
    const user = userEvent.setup()
    const backend = await open()
    await user.click(tree().getAllByRole('button', { name: 'Writer Training' })[0])
    expect(editor('Curriculum').getByRole('slider', { name: 'Curriculum colour' })).toBeInTheDocument()
    await user.click(editor('Curriculum').getByRole('button', { name: 'Remove curriculum colour' }))
    expect(editor('Curriculum').getByText(/No colour of its own/)).toBeInTheDocument()
    await user.click(editor('Curriculum').getByRole('button', { name: 'Choose curriculum colour' }))
    expect(editor('Curriculum').getByRole('slider', { name: 'Curriculum colour' })).toBeInTheDocument()
    await user.click(row('Writer Course'))
    expect(editor('Course').getByRole('button', { name: 'Inherit parent colour' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(editor('Course').getByRole('button', { name: 'Inherit parent colour' }))
    expect(editor('Course').getByRole('button', { name: 'Inherit parent colour' })).toHaveAttribute('aria-pressed', 'false')
    await user.click(save())
    await waitFor(() => expect(stored(backend, 'writer-c1').hue).toBe(200))
    expect(backend.state.content.curricula.find(c => c.id === 'writer')!.hue).toBe(200)
  })

  it('makes a course require other courses, never one that requires it, and sets the wait after a failed test or exam', async () => {
    const user = userEvent.setup()
    const backend = await open()
    await user.click(row('Writer Course'))
    const add = () => editor('Course').getByRole('combobox', { name: 'Add something Writer Course requires' })
    expect(editor('Course').getByText('Nothing: it can be started at once.')).toBeInTheDocument()
    expect(within(add()).getAllByRole('option').map(o => o.textContent)).toEqual(['Add…', 'Reader Course', 'Extra Course'])
    await user.selectOptions(add(), 'Reader Course')
    expect(within(editor('Course').getByRole('list', { name: 'What Writer Course requires' })).getAllByRole('listitem').map(li => li.textContent)).toEqual(['Reader Course'])
    fireEvent.change(editor('Course').getByRole('spinbutton', { name: 'Wait after a failed test or exam' }), { target: { value: '24' } })
    await user.click(row('Reader Course'))
    // Reader Course cannot require Writer Course now: that would be a loop
    expect(within(editor('Course').getByRole('combobox', { name: 'Add something Reader Course requires' })).getAllByRole('option').map(o => o.textContent)).toEqual(['Add…', 'Extra Course'])
    await user.click(save())
    await waitFor(() => expect(stored(backend, 'writer-c1')).toMatchObject({ requires: ['reader-c1'], waitHours: 24 }))
  })

  it('makes a module or lesson require only what comes before it in its course', async () => {
    const user = userEvent.setup()
    const backend = await open()
    await user.click(row('Writer Module'))
    expect(editor('Module').getByRole('combobox', { name: 'Add something Writer Module requires' })).toBeDisabled() // nothing comes before it
    await user.click(row('Writer Course'))
    await user.click(editor('Course').getByRole('button', { name: 'Add a module' }))
    const add = editor('Module').getByRole('combobox', { name: 'Add something New module requires' })
    expect(within(add).getAllByRole('option').map(o => o.textContent)).toEqual(['Add…', 'Module: Writer Module', 'Writer Module › Writer Lesson'])
    await user.selectOptions(add, 'Writer Module › Writer Lesson')
    await user.click(editor('Module').getByRole('button', { name: 'Stop requiring Writer Module › Writer Lesson' }))
    await user.selectOptions(editor('Module').getByRole('combobox', { name: 'Add something New module requires' }), 'Module: Writer Module')
    await user.click(save())
    await waitFor(() => expect(stored(backend, 'writer-c1').modules[1].requires).toEqual(['writer-c1-m1']))
  })

  it('steps a pass mark between 0 and 100, writes the test bank in the markup, and says the exam is the pre-test and the post-test', async () => {
    const backend = await open()
    fireEvent.click(row('Writer Exam'))
    expect(editor('Exam').getByText(/taken as the pre-test and the post-test/)).toBeInTheDocument()
    expect(editor('Exam').queryByRole('spinbutton', { name: 'Questions a sitting draws' })).toBeNull()
    const mark = within(editor('Exam').getByRole('group', { name: 'Pass mark' }))
    expect(mark.getByText('70%')).toBeInTheDocument()
    fireEvent.click(mark.getByRole('button', { name: 'Raise Pass mark' }))
    expect(mark.getByText('71%')).toBeInTheDocument()
    for (let k = 0; k < 4; k++) fireEvent.click(mark.getByRole('button', { name: 'Raise Pass mark' }), { shiftKey: true })
    expect(mark.getByText('100%')).toBeInTheDocument()
    expect(mark.getByRole('button', { name: 'Raise Pass mark' })).toBeDisabled()
    fireEvent.change(editor('Exam').getByRole('textbox', { name: 'Test bank' }), { target: { value: '???? Which act?\n?! The second\n?? The first' } })
    fireEvent.click(save())
    // saved with its question's permanent id, which the field then shows
    await waitFor(() => expect(stored(backend, 'writer-c1').exams[0]).toMatchObject({ passMark: 100, text: expect.stringMatching(/^\?\?\?\?#q[0-9a-f]{4} Which act\?\n\?! The second\n\?\? The first$/) }))
    expect(editor('Exam').getByRole('textbox', { name: 'Test bank' })).toHaveValue(stored(backend, 'writer-c1').exams[0].text)
  })

  it('sets how many questions a quiz sitting draws from its bank', async () => {
    const user = userEvent.setup()
    const backend = await open()
    await user.click(row('Writer Quiz'))
    expect(editor('Quiz').getByText('of 1 in the bank')).toBeInTheDocument()
    fireEvent.change(editor('Quiz').getByRole('spinbutton', { name: 'Questions a sitting draws' }), { target: { value: '3' } })
    await user.click(save())
    await waitFor(() => expect(stored(backend, 'writer-c1').modules[0].lessons[0].quizzes[0].draw).toBe(3))
  })

  it('tags what a question covers, beyond where it was written', async () => {
    const user = userEvent.setup()
    const backend = await open()
    await user.click(row('Writer Quiz'))
    const covers = within(editor('Quiz').getByRole('list', { name: 'What each question covers' }))
    expect(covers.getByText('Which act?')).toBeInTheDocument()
    expect(covers.getByText('Writer Lesson')).toBeInTheDocument() // its home, while untagged
    await user.selectOptions(covers.getByRole('combobox', { name: 'Tag Which act?' }), 'Article: Writer Article')
    expect(covers.getByRole('button', { name: 'Take Article: Writer Article off Which act?' })).toBeInTheDocument()
    await user.click(save())
    await waitFor(() => expect(stored(backend, 'writer-c1').covers).toEqual({ 'writer-c1-m1-l1-q1#qa1b2': ['writer-c1-m1-l1-a1'] }))
  })

  it('writes a lesson\'s introduction in the markup and reads it formatted', async () => {
    const user = userEvent.setup()
    const backend = await open()
    await user.click(row('Writer Lesson'))
    fireEvent.change(editor('Lesson').getByRole('textbox', { name: 'Introduction' }), { target: { value: '###### Acts\n\nThree of them.' } })
    await user.click(within(editor('Lesson').getByRole('group', { name: 'View of Introduction' })).getByRole('button', { name: 'Read-only' }))
    const rendered = within(editor('Lesson').getByRole('region', { name: 'Introduction, formatted' }))
    expect(rendered.getByRole('heading', { name: 'Acts' })).toBeInTheDocument()
    expect(rendered.getByText('Three of them.')).toBeInTheDocument()
    await user.click(within(editor('Lesson').getByRole('group', { name: 'View of Introduction' })).getByRole('button', { name: 'Write' }))
    expect(editor('Lesson').getByRole('textbox', { name: 'Introduction' })).toHaveValue('###### Acts\n\nThree of them.')
    await user.click(save())
    await waitFor(() => expect(stored(backend, 'writer-c1').modules[0].lessons[0].intro).toContain('Three of them.'))
  })

  it('writes an article\'s reading, and its exercises with the questions it checks', async () => {
    const user = userEvent.setup()
    const backend = await open()
    await user.click(row('Writer Article'))
    fireEvent.change(editor('Article').getByRole('textbox', { name: 'Reading' }), { target: { value: 'A want drives a scene.' } })
    await user.click(under('Writer Article').getByRole('button', { name: 'Exercises' }))
    expect(editor('Exercises').getByText(/The questions that check/)).toHaveTextContent('Writer Article')
    fireEvent.change(editor('Exercises').getByRole('textbox', { name: 'Questions' }), { target: { value: '???? What drives a scene?\n? Type it\n! a want' } })
    await user.click(save())
    await waitFor(() => expect(writerArticle(backend).exercises.text).toMatch(/^\?\?\?\?#q[0-9a-f]{4} What drives a scene\?/))
    expect(writerArticle(backend).body).toBe('A want drives a scene.')
  })

  it('writes a practice\'s task and its checks on the course project, each said in words', async () => {
    const user = userEvent.setup()
    const backend = await open()
    await user.click(under('Writer Article').getByRole('button', { name: 'Practice' }))
    fireEvent.change(editor('Practice').getByRole('textbox', { name: 'The task' }), { target: { value: 'Give your hero a want.' } })
    expect(editor('Practice').getByText(/No checks yet/)).toBeInTheDocument()
    await user.click(editor('Practice').getByRole('button', { name: 'Add a check' }))
    await user.selectOptions(editor('Practice').getByRole('combobox', { name: 'Check 1: area' }), 'draft')
    fireEvent.change(editor('Practice').getByRole('spinbutton', { name: 'Check 1: at least' }), { target: { value: '300' } })
    const checks = within(editor('Practice').getByRole('list', { name: 'Checks on the course project' }))
    expect(checks.getByText('300 words')).toBeInTheDocument()
    await user.click(editor('Practice').getByRole('button', { name: 'Add a check' }))
    await user.click(editor('Practice').getByRole('button', { name: 'Remove check 2' }))
    expect(checks.getAllByRole('listitem')).toHaveLength(1)
    await user.click(save())
    await waitFor(() => expect(writerArticle(backend).practice).toMatchObject({ text: 'Give your hero a want.', checks: [{ area: 'draft', count: 300 }] }))
  })

  it('says what a course project is', async () => {
    const user = userEvent.setup()
    await open()
    await user.click(row('Writer Project'))
    expect(editor('Project').getByText(/gathers every article’s practice/)).toBeInTheDocument()
  })
})

describe('the Instructor console: Figures and who writes courses (LUI L7)', () => {
  it('shows the open course’s question statistics, progress and qualified helpers', async () => {
    const backend = learningBackend(fixture(), {
      ...emptyProgress(), enrolled: { 'writer-c1': '2026-12-01T10:00:00.000Z' },
      attempts: { 'writer-c1-m1-l1-q1': [{ score: 0, passed: false, at: '2026-12-02T10:00:00.000Z', answers: [{ key: 'writer-c1-m1-l1-q1#qa1b2', credit: 0, text: 'The first' }] }] },
    })
    await open(backend)
    fireEvent.click(row('Writer Course'))
    fireEvent.click(screen.getByRole('button', { name: 'Figures' }))
    const figures = within(await screen.findByRole('region', { name: 'Figures of Writer Course' }))
    const stats = within(figures.getByRole('region', { name: 'Question statistics' }))
    expect(stats.getAllByRole('row')[1].textContent).toBe('Which act?Writer Lesson1100%“The first” 1none')
    expect(within(figures.getByRole('region', { name: 'Course progress' })).getByText(/^Yes, since /)).toBeInTheDocument()
    expect(figures.getByText('No helper has completed this course yet.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Write' }))
    expect(screen.queryByRole('region', { name: 'Figures of Writer Course' })).toBeNull()
  })

  it('leaves the courses to instructors: acting as someone who is not one, it says so', async () => {
    const backend = learningBackend(fixture())
    const base = backend.fetch.getMockImplementation()!
    const person = (id: string, instructor: boolean) => ({ id, name: id, kind: 'admin', active: true, departmentId: null, teamId: null, allotment: null, supports: [], training: [], tier: null, instructor })
    backend.fetch.mockImplementation(async (url: string, init?: RequestInit) => (String(url) === '/api/staff'
      ? { ok: true, status: 200, statusText: 'OK', json: async () => ({ people: [person('owner', true), person('adm-x', false)], departments: [], teams: [], sla: {}, allotments: [] }) }
      : base(url, init)))
    __resetStaffForTests('adm-x')
    render(<InstructorConsole />)
    expect(await screen.findByText(/^Only an instructor writes Learning’s courses/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Instructor' })).toBeNull()
  })
})

describe('the Instructor console: a staff role’s course (LUI L8)', () => {
  it('names the roles a course is needed for and how long it lasts, and saves them', async () => {
    const backend = await open()
    fireEvent.click(row('Writer Course'))
    const course = editor('Course')
    const recert = course.getByRole('spinbutton', { name: 'Recertify after' })
    expect(recert).toHaveValue(0)
    fireEvent.click(course.getByRole('checkbox', { name: 'Instructor' }))
    fireEvent.change(recert, { target: { value: '12' } })
    fireEvent.click(save())
    await waitFor(() => expect(stored(backend, 'writer-c1')).toMatchObject({ roles: ['instructor'], recertifyMonths: 12 }))
  })
})
