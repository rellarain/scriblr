import { describe, expect, it } from 'vitest'
import { sampleContent } from '../../../../designSystem/mockLearning'
import {
  LIMITS, add, addCheck, canAdd, coverChoices, draftOf, faults, find, homeOf, inheritedHue, isBlank, kindOf, labelOf, moveItem, moveTo, newId, nudgeItem, nudgeRef,
  parentChoices, patch, patchCheck, questionsOf, remove, removeCheck, reorderRefs, requireChoices, setCovers, setMembership, setRequires, takenIds, type Draft,
  withQuestionIds,
} from './instructorModel'

// The pretend API's sample courses (designSystem/mockLearning.ts): "Scenes that turn" (scenes: m1 > l1 > a1 with practice, a2; m2, requiring m1,
// > l2 > a3 with practice; a test, a quiz, a project and an exam) and "Close reading" (close: m1 > l1 > a1).
const draft = (): Draft => draftOf(sampleContent())
// Scenes that turn with no quiz, test, exam or project (each place holds one at most).
const bare = (): Draft => {
  const d = draft()
  const c = d.courses[0]
  c.exams = []
  c.projects = []
  for (const m of c.modules) {
    m.tests = []
    for (const l of m.lessons) l.quizzes = []
  }
  return d
}
const course = (d: Draft, id: string) => d.courses.find(c => c.id === id)!

describe('ids', () => {
  it('makes `<kind>-<six characters>` that matches the server\'s pattern and is not taken', () => {
    const taken = takenIds(draft())
    const id = newId('lesson', taken)
    expect(id).toMatch(/^lesson-[a-z0-9]{6}$/)
    expect(taken.has(id)).toBe(false)
    expect(/^[A-Za-z0-9_-]{1,80}$/.test(id)).toBe(true)
  })

  it('tries again when an id is taken', () => {
    const seq = [0, 0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]
    let i = 0
    expect(newId('module', new Set(['module-aaaaaa']), () => seq[i++])).toBe('module-ssssss')
  })

  it('knows every id of the draft, an article’s exercises and practice too', () => {
    const ids = takenIds(draft())
    for (const id of ['writer', 'scenes', 'scenes-m1', 'scenes-l1', 'scenes-a1', 'scenes-a1-ex', 'scenes-a1-pr', 'scenes-q1', 'scenes-t1', 'scenes-p', 'scenes-x']) expect(ids.has(id)).toBe(true)
  })
})

describe('adding', () => {
  it('adds each kind last in its list with a title that is not blank, and leaves the old draft alone', () => {
    const d = bare()
    const made: Array<[Parameters<typeof add>[1], string | null]> = [
      ['curriculum', null], ['course', null], ['module', 'scenes'], ['project', 'scenes'], ['exam', 'scenes'], ['lesson', 'scenes-m1'], ['test', 'scenes-m1'],
      ['article', 'scenes-l1'], ['quiz', 'scenes-l1'], ['practice', 'scenes-a2'],
    ]
    for (const [kind, parent] of made) {
      const r = add(d, kind, parent)
      expect(r.id).toBeTruthy()
      expect(kindOf(r.draft, r.id!)).toBe(kind)
      if (kind !== 'practice') expect(find(r.draft, r.id!)?.item.title).toBe(`New ${kind}`)
      expect(find(r.draft, r.id!)?.parentId).toBe(parent)
      expect(faults(r.draft)).toEqual([])
      expect(kindOf(d, r.id!)).toBeNull()
    }
    const w = add(d, 'module', 'scenes').draft
    expect(course(w, 'scenes').modules.map(m => m.title)).toEqual(['Goals and stakes', 'Turning points', 'New module'])
  })

  it('gives a new article its exercises, and a new lesson, module and course their empty fields', () => {
    const a = add(draft(), 'article', 'scenes-l1')
    const article = course(a.draft, 'scenes').modules[0].lessons[0].articles.at(-1)!
    expect(article).toMatchObject({ id: a.id, body: '', practice: null })
    expect(article.exercises.id).toMatch(/^exercises-[a-z0-9]{6}$/)
    expect(kindOf(a.draft, article.exercises.id)).toBe('exercises')
    const l = add(draft(), 'lesson', 'scenes-m1')
    expect(find(l.draft, l.id!)?.item).toMatchObject({ intro: '', requires: [], articles: [], quizzes: [] })
    const c = add(draft(), 'course', null)
    expect(find(c.draft, c.id!)?.item).toMatchObject({ requires: [], waitHours: 0, covers: {}, projects: [], exams: [] })
  })

  it('puts a new course made inside a curriculum in it, and one made outside in none', () => {
    const inside = add(draft(), 'course', 'writer')
    expect(inside.draft.curricula.find(c => c.id === 'writer')!.courseIds).toEqual(['scenes', 'revise', inside.id])
    const outside = add(draft(), 'course', null)
    expect(outside.draft.curricula.flatMap(c => c.courseIds)).not.toContain(outside.id)
  })

  it('gives a new quiz, test or exam a pass mark of 70 and draws every question', () => {
    const made = add(bare(), 'quiz', 'scenes-l1')
    expect(find(made.draft, made.id!)?.item).toMatchObject({ passMark: 70, text: '', draw: 0 })
  })

  it('refuses past a cap, and says so', () => {
    let d = draft()
    d = { ...d, courses: [{ ...d.courses[0], modules: Array.from({ length: LIMITS.modules }, (_, i) => ({ id: `m${i}`, title: 'M', description: '', requires: [], lessons: [], tests: [] })) }] }
    expect(canAdd(d, 'module', d.courses[0].id)).toMatch(/at most 100 modules/)
    const r = add(d, 'module', d.courses[0].id)
    expect(r.id).toBeNull()
    expect(r.draft).toBe(d)
    expect(canAdd(d, 'lesson', null)).toMatch(/nothing to add/)
    expect(canAdd(draft(), 'exercises', 'scenes-a1')).toMatch(/come with it/)
  })

  it('holds one quiz, test, exam, project and practice in each place, and says why', () => {
    const d = draft()
    expect(canAdd(d, 'exam', 'scenes')).toBe('A course has one exam: write more questions in its test bank.')
    expect(canAdd(d, 'project', 'scenes')).toBe('A course has one project: it gathers every article’s practice.')
    expect(canAdd(d, 'test', 'scenes-m1')).toBe('A module has one test: write more questions in it.')
    expect(canAdd(d, 'quiz', 'scenes-l1')).toBe('A lesson has one quiz: write more questions in it.')
    expect(canAdd(d, 'practice', 'scenes-a1')).toBe('An article has one practice: add more checks to it.')
    expect(canAdd(d, 'practice', 'scenes-a2')).toBeNull()
    expect(add(d, 'quiz', 'scenes-l1').id).toBeNull()
  })

  it('gives the questions of every bank and every article’s exercises their ids, and leaves a draft whose questions have them as it is', () => {
    const d = patch(patch(draft(), 'scenes-x', { text: '???? One\n?! a' }), 'scenes-a2-ex', { text: '???? Two\n?! b' })
    const ided = withQuestionIds(d)
    expect(course(ided, 'scenes').exams[0].text).toMatch(/^\?\?\?\?#q[0-9a-f]{4} One/)
    expect(course(ided, 'scenes').modules[0].lessons[0].articles[1].exercises.text).toMatch(/^\?\?\?\?#q[0-9a-f]{4} Two/)
    expect(withQuestionIds(ided)).toBe(ided)
  })
})

describe('changing', () => {
  it('patches a field of any kind by id, and ignores an id that is not there', () => {
    let d = patch(patch(draft(), 'scenes-x', { passMark: 55, title: 'Final' }), 'writer', { hue: 90 })
    d = patch(patch(patch(d, 'scenes-q1', { draw: 3 }), 'scenes', { waitHours: 48 }), 'scenes-l1', { intro: 'Hello' })
    expect(course(d, 'scenes').exams[0]).toMatchObject({ title: 'Final', passMark: 55 })
    expect(course(d, 'scenes')).toMatchObject({ waitHours: 48 })
    expect(find(d, 'scenes-q1')?.item).toMatchObject({ draw: 3 })
    expect(find(d, 'scenes-l1')?.item).toMatchObject({ intro: 'Hello' })
    expect(d.curricula.find(c => c.id === 'writer')!.hue).toBe(90)
    const same = draft()
    expect(patch(same, 'nope', { title: 'x' })).toBe(same)
  })

  it('keeps ids when a title changes', () => {
    const d = patch(draft(), 'scenes-l1', { title: 'Renamed' })
    expect(find(d, 'scenes-l1')?.item.title).toBe('Renamed')
    expect(takenIds(d)).toEqual(takenIds(draft()))
  })

  it('names an article’s exercises and practice by what they are', () => {
    expect(labelOf('exercises', undefined)).toBe('Exercises')
    expect(labelOf('practice', undefined)).toBe('Practice')
    expect(labelOf('lesson', '  ')).toBe('Untitled lesson')
  })
})

describe('prerequisites', () => {
  it('offers a course the courses that do not need it, and a module or lesson what comes before it, never its own module', () => {
    const d = setRequires(add(draft(), 'course', null).draft, 'close', ['scenes'])
    expect(requireChoices(d, 'scenes').map(c => c.id)).not.toContain('close') // close needs scenes
    expect(requireChoices(d, 'close').map(c => c.id)).toContain('scenes')
    expect(requireChoices(d, 'scenes-m2').map(c => c.id)).toEqual(['scenes-m1', 'scenes-l1'])
    expect(requireChoices(d, 'scenes-l2').map(c => c.id)).toEqual(['scenes-m1', 'scenes-l1'])
    expect(requireChoices(d, 'scenes-m1')).toEqual([])
    expect(requireChoices(d, 'scenes-a1')).toEqual([])
  })

  it('sets what something requires, keeping only what may be required', () => {
    const d = setRequires(draft(), 'scenes-l2', ['scenes-l1', 'scenes-m2', 'nope', 'scenes-l1'])
    expect(find(d, 'scenes-l2')?.item).toMatchObject({ requires: ['scenes-l1'] })
  })

  it('drops a requirement that no longer comes before, or is gone', () => {
    let d = setRequires(draft(), 'scenes-l2', ['scenes-l1'])
    d = moveItem(d, 'scenes-m2', 'scenes-m1') // Turning points now comes first
    expect(find(d, 'scenes-m2')?.item).toMatchObject({ requires: [] })
    expect(find(d, 'scenes-l2')?.item).toMatchObject({ requires: [] })
    const gone = remove(setRequires(draft(), 'close', ['scenes']), 'scenes')
    expect(course(gone, 'close').requires).toEqual([])
  })
})

describe('what a question covers', () => {
  it('lists the questions with ids of a bank or exercises, keyed by their owner', () => {
    expect(questionsOf('scenes-a2-ex', '????#qn01 A need is what?\n? Type\n! face\n\n???? Not saved yet\n?! x')).toEqual([{ key: 'scenes-a2-ex#qn01', id: 'qn01', prompt: 'A need is what?' }])
  })

  it('offers the course’s modules, lessons and articles, and says where a bank was written', () => {
    expect(coverChoices(course(draft(), 'close')).map(c => c.label)).toEqual(['Module: Narrators', 'Lesson: Who is telling', 'Article: Unreliable narrators'])
    expect(homeOf(draft(), 'scenes-a2-ex')).toBe('The need')
    expect(homeOf(draft(), 'scenes-q1')).toBe('Wants and needs')
    expect(homeOf(draft(), 'scenes-x')).toBe('the whole course')
  })

  it('tags a question, and untags it, keeping only what is in its course', () => {
    const d = setCovers(draft(), 'scenes', 'scenes-x#qw01', ['scenes-a2', 'close-a1', 'scenes-l2'])
    expect(course(d, 'scenes').covers).toEqual({ 'scenes-x#qw01': ['scenes-a2', 'scenes-l2'] })
    expect(course(setCovers(d, 'scenes', 'scenes-x#qw01', []), 'scenes').covers).toEqual({})
  })

  it('drops a tag naming something deleted, and a key whose bank left the course', () => {
    const d = setCovers(setCovers(draft(), 'scenes', 'scenes-x#qw01', ['scenes-a2', 'scenes-a3']), 'scenes', 'scenes-a1-ex#qw01', ['scenes-l2'])
    expect(course(remove(d, 'scenes-a3'), 'scenes').covers).toEqual({ 'scenes-x#qw01': ['scenes-a2'], 'scenes-a1-ex#qw01': ['scenes-l2'] })
    const moved = moveTo(d, 'scenes-a1', 'close-l1')
    expect(course(moved, 'scenes').covers).toEqual({ 'scenes-x#qw01': ['scenes-a2', 'scenes-a3'] })
  })
})

describe('practice checks', () => {
  it('adds a check, changes it (a new area starts on what it counts first) and removes it', () => {
    let d = addCheck(draft(), 'scenes-a1-pr')
    const practice = () => course(d, 'scenes').modules[0].lessons[0].articles[0].practice!
    expect(practice().checks.map(c => c.id)).toEqual(['c1', 'c2'])
    expect(practice().checks[1]).toEqual({ id: 'c2', area: 'outline', what: 'chapter', count: 1, within: '', fields: [] })
    d = patchCheck(d, 'scenes-a1-pr', 'c2', { area: 'draft' })
    expect(practice().checks[1]).toMatchObject({ area: 'draft', what: 'words' })
    d = patchCheck(d, 'scenes-a1-pr', 'c2', { count: 0, within: 'Chapter 3' })
    expect(practice().checks[1]).toMatchObject({ count: 1, within: 'Chapter 3' })
    d = patchCheck(d, 'scenes-a1-pr', 'c1', { fields: [' Goal ', '', 'Fear'] })
    expect(practice().checks[0].fields).toEqual(['Goal', 'Fear'])
    d = removeCheck(d, 'scenes-a1-pr', 'c1')
    expect(practice().checks.map(c => c.id)).toEqual(['c2'])
    expect(addCheck(d, 'scenes-a1')).toBe(d) // not a practice
  })
})

describe('deleting', () => {
  it('takes a course out of its curricula, with everything inside it', () => {
    const d = remove(draft(), 'scenes')
    expect(d.courses.map(c => c.id)).toEqual(['revise', 'close'])
    expect(d.curricula.find(c => c.id === 'writer')!.courseIds).toEqual(['revise'])
    expect(course(d, 'revise').requires).toEqual([]) // the course that required it stops requiring it
    expect(takenIds(d).has('scenes-a1-ex')).toBe(false)
  })

  it('leaves the courses of a deleted curriculum, in no curriculum', () => {
    const d = remove(draft(), 'writer')
    expect(d.curricula.map(c => c.id)).not.toContain('writer')
    expect(d.courses.map(c => c.id)).toContain('scenes')
  })

  it('deletes a practice from its article, never the article’s exercises on their own', () => {
    const d = remove(draft(), 'scenes-a1-pr')
    expect(course(d, 'scenes').modules[0].lessons[0].articles[0].practice).toBeNull()
    const same = draft()
    expect(remove(same, 'scenes-a1-ex')).toBe(same)
  })

  it('ignores an id that is not there', () => {
    const d = draft()
    expect(remove(d, 'nope')).toBe(d)
  })
})

describe('ordering', () => {
  it('moves an item before another of its list, or to the end', () => {
    const d = draft()
    const first = moveItem(d, 'scenes-a2', 'scenes-a1')
    expect(course(first, 'scenes').modules[0].lessons[0].articles.map(a => a.id)).toEqual(['scenes-a2', 'scenes-a1'])
    expect(course(moveItem(first, 'scenes-a2', null), 'scenes').modules[0].lessons[0].articles.map(a => a.id)).toEqual(['scenes-a1', 'scenes-a2'])
    expect(moveItem(d, 'scenes-a1', 'scenes-a1')).toBe(d)
    expect(moveItem(d, 'scenes-a1-pr', null)).toBe(d) // a practice is in no list
  })

  it('moves one place up or down, and not past the ends', () => {
    const d = draft()
    expect(course(nudgeItem(d, 'scenes-a2', -1), 'scenes').modules[0].lessons[0].articles.map(a => a.id)).toEqual(['scenes-a2', 'scenes-a1'])
    expect(nudgeItem(d, 'scenes-a2', 1)).toBe(d)
  })

  it('orders the courses of a curriculum and what something requires', () => {
    const { draft: d, id } = add(draft(), 'course', 'writer')
    expect(reorderRefs(d, 'writer', id!, 'scenes').curricula.find(c => c.id === 'writer')!.courseIds).toEqual([id, 'scenes', 'revise'])
    expect(nudgeRef(d, 'writer', id!, -1).curricula.find(c => c.id === 'writer')!.courseIds).toEqual(['scenes', id, 'revise'])
    expect(nudgeRef(d, 'writer', id!, 1)).toBe(d)
    const r = setRequires(draft(), 'scenes-l2', ['scenes-m1', 'scenes-l1'])
    expect(find(nudgeRef(r, 'scenes-l2', 'scenes-l1', -1), 'scenes-l2')?.item).toMatchObject({ requires: ['scenes-l1', 'scenes-m1'] })
  })
})

describe('moving to another parent', () => {
  it('lists where an item can go, with the path, and never where it is', () => {
    const d = draft()
    expect(parentChoices(d, 'scenes-m1').map(c => c.id)).toEqual(['revise', 'close'])
    expect(parentChoices(d, 'scenes-l1').map(c => c.label)).toEqual(['Scenes that turn › Turning points', 'Revision passes › Passes', 'Close reading › Narrators'])
    expect(parentChoices(d, 'scenes-a1').map(c => c.label)).toEqual(['Scenes that turn › Turning points › Collisions', 'Revision passes › Passes › The first pass', 'Close reading › Narrators › Who is telling'])
    expect(parentChoices(d, 'scenes-x').map(c => c.id)).toEqual(['revise', 'close'])
    expect(parentChoices(d, 'scenes')).toEqual([]) // a course goes in curricula instead
    expect(parentChoices(d, 'scenes-a1-pr')).toEqual([])
    expect(parentChoices(d, 'writer')).toEqual([])
  })

  it('moves an article to the end of another lesson, with its exercises and practice, keeping its id', () => {
    const d = moveTo(draft(), 'scenes-a1', 'close-l1')
    expect(course(d, 'close').modules[0].lessons[0].articles.map(a => a.id)).toEqual(['close-a1', 'scenes-a1'])
    expect(find(d, 'scenes-a1-pr')?.parentId).toBe('scenes-a1')
    expect(find(d, 'scenes-a1-ex')?.courseId).toBe('close')
    expect(takenIds(d)).toEqual(takenIds(draft()))
    // a quiz moves only to a lesson with none
    const quiz = moveTo(draft(), 'scenes-q1', 'close-l1')
    expect(course(quiz, 'close').modules[0].lessons[0].quizzes.map(q => q.id)).toEqual(['scenes-q1'])
    const another = add(quiz, 'quiz', 'scenes-l1')
    expect(moveTo(another.draft, another.id!, 'close-l1')).toBe(another.draft)
  })

  it('refuses a move to a parent that is not offered', () => {
    const d = draft()
    expect(moveTo(d, 'scenes-l1', 'scenes-m1')).toBe(d) // where it is
    expect(moveTo(d, 'scenes-l1', 'close')).toBe(d) // a lesson goes in a module
    expect(moveTo(d, 'scenes', 'reader')).toBe(d)
  })
})

describe('what a curriculum names', () => {
  it('puts a course in a curriculum and takes it out, once each', () => {
    const on = setMembership(draft(), 'scenes', 'reader', true)
    expect(on.curricula.find(c => c.id === 'reader')!.courseIds).toEqual(['close', 'scenes'])
    expect(setMembership(on, 'scenes', 'reader', true)).toBe(on)
    expect(setMembership(on, 'scenes', 'reader', false).curricula.find(c => c.id === 'reader')!.courseIds).toEqual(['close'])
    const d = draft()
    expect(setMembership(d, 'scenes', 'reader', false)).toBe(d)
    expect(setMembership(d, 'nope', 'reader', true)).toBe(d)
  })

  it('gives a course the colour of its first curriculum with one', () => {
    const d = setMembership(draft(), 'scenes', 'user', true)
    expect(inheritedHue(d, 'scenes')).toBe(200) // the User curriculum comes before the Writer's
    expect(inheritedHue(patch(d, 'user', { hue: null }), 'scenes')).toBe(30)
    expect(inheritedHue(draft(), 'nope')).toBeNull()
  })
})

describe('what the server would refuse', () => {
  it('finds a blank title on any kind, and says what needs it', () => {
    let d = draft()
    d = patch(d, 'scenes-q1', { title: '   ' })
    d = patch(d, 'scenes-a2', { title: '' })
    d = patch(d, 'writer', { title: '' })
    expect(faults(d)).toEqual([
      { id: 'writer', message: 'Curriculum needs a title.' }, { id: 'scenes-q1', message: 'Quiz needs a title.' }, { id: 'scenes-a2', message: 'Article needs a title.' },
    ])
    expect(faults(draft())).toEqual([])
  })
})

describe('nothing written yet', () => {
  it('is an item with the title it was made with, or none, and nothing in it', () => {
    const { draft: d, id } = add(draft(), 'article', 'scenes-l1')
    expect(isBlank(d, id!)).toBe(true)
    expect(isBlank(patch(d, id!, { title: '' }), id!)).toBe(true)
    expect(isBlank(patch(d, id!, { title: 'Acts' }), id!)).toBe(false)
    expect(isBlank(patch(d, id!, { body: 'x' }), id!)).toBe(false)
    expect(isBlank(patch(d, id!, { description: 'x' }), id!)).toBe(false)
    const practice = add(d, 'practice', id!)
    expect(isBlank(practice.draft, id!)).toBe(false)
    expect(isBlank(practice.draft, practice.id!)).toBe(true)
    expect(isBlank(addCheck(practice.draft, practice.id!), practice.id!)).toBe(false)
    expect(isBlank(draft(), 'scenes-l1')).toBe(false)
    expect(isBlank(draft(), 'nope')).toBe(false)
  })
})
