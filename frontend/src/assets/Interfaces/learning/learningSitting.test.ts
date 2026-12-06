import { describe, expect, it } from 'vitest'
import type { TrainingProgress } from '../../../api/types'
import { emptyProgress, sampleContent } from '../../../designSystem/mockLearning'
import { emptyResponse } from '../../../lib/markup/score'
import { courseById } from './learningContent'
import { answersOf, bankQuestions, coversOf, drawSitting, examSitting, isAnswered, nextTryAt, responseText, reviewItems } from './learningSitting'

const content = sampleContent()
const scenes = courseById(content, 'scenes')!
const with_ = (p: Partial<TrainingProgress>): TrainingProgress => ({ ...emptyProgress(), ...p })

describe('a bank’s questions', () => {
  it('keys each question by its owner and id, and a pulled-in question keeps its own owner', () => {
    expect(bankQuestions(content, 'scenes-q1', scenes.modules[0].lessons[0].quizzes[0].text).map(q => q.key)).toEqual(['scenes-q1#qs01'])
    // the exam pulls in The want's exercise: it stays that exercise's question, so what it covers stays The want
    const exam = bankQuestions(content, 'scenes-x', scenes.exams[0].text)
    expect(exam.map(q => [q.key, q.ownerId])).toEqual([['scenes-a1-ex#qw01', 'scenes-a1-ex']])
    expect(coversOf(scenes, exam[0])).toEqual(['The want'])
  })

  it('keys a question not saved yet by its line, leaves out a pull-in that goes nowhere, and takes a question once', () => {
    const text = ['???? New one', '?! yes', '', '?????@training@scenes@nope#q1', '?????@training@scenes@scenes-m1@scenes-l1@scenes-a1#qw01', '?????@training@scenes@scenes-m1@scenes-l1@scenes-a1#qw01'].join('\n')
    expect(bankQuestions(content, 'own', text).map(q => q.key)).toEqual(['own#line1', 'scenes-a1-ex#qw01'])
  })

  it('draws a sitting: shuffled, the first `draw` of it, or all of it when the draw is 0 or no smaller than the bank', () => {
    const bank = ['a', 'b', 'c', 'd'].map(k => ({ key: k, ownerId: 'x', q: bankQuestions(content, 'scenes-q1', scenes.modules[0].lessons[0].quizzes[0].text)[0].q }))
    const first = () => 0 // always swaps with the first: a fixed order
    expect(drawSitting(bank, 2, first).map(q => q.key)).toEqual(['b', 'c'])
    expect(drawSitting(bank, 0, first)).toHaveLength(4)
    expect(drawSitting(bank, 9, first)).toHaveLength(4)
    expect(new Set(drawSitting(bank, 0).map(q => q.key))).toEqual(new Set(['a', 'b', 'c', 'd']))
  })
})

describe('what a question covers', () => {
  it('is its home (an exercise’s article, a quiz’s lesson, a test’s module) unless it is tagged; an exam’s own question has none', () => {
    const quiz = { key: 'scenes-q1#qs01', ownerId: 'scenes-q1', q: bankQuestions(content, 'scenes-q1', scenes.modules[0].lessons[0].quizzes[0].text)[0].q }
    expect(coversOf(scenes, quiz)).toEqual(['Wants and needs'])
    expect(coversOf(scenes, { ...quiz, key: 'scenes-t1#qt01', ownerId: 'scenes-t1' })).toEqual(['Goals and stakes'])
    expect(coversOf(scenes, { ...quiz, key: 'scenes-x#own', ownerId: 'scenes-x' })).toEqual([])
    const tagged = { ...scenes, covers: { 'scenes-q1#qs01': ['scenes-a2', 'scenes-m2', 'gone'] } }
    expect(coversOf(tagged, quiz)).toEqual(['The need', 'Turning points'])
  })
})

describe('answers', () => {
  it('says a response in words and sends each question’s credit, null for free writing', () => {
    const [sq] = bankQuestions(content, 'scenes-q1', scenes.modules[0].lessons[0].quizzes[0].text)
    expect(responseText(sq.q, { kind: 'choice', picked: 0 })).toBe('A quarrel that ends a friendship')
    const free = bankQuestions(content, 'own', '????#f1 Write the moment.\n? A few lines')[0]
    expect(answersOf([sq, free], { [sq.key]: { kind: 'choice', picked: 1 }, [free.key]: { kind: 'text', text: ' They meet. ' } }, emptyResponse)).toEqual([
      { key: 'scenes-q1#qs01', credit: 0, text: "A list of the castle's rooms" },
      { key: 'own#f1', credit: null, text: 'They meet.' },
    ])
  })

  it('counts an exercise answered when it was answered right, or written for free writing', () => {
    const [need] = bankQuestions(content, 'scenes-a2-ex', scenes.modules[0].lessons[0].articles[1].exercises.text)
    expect(isAnswered(emptyProgress(), need)).toBe(false)
    expect(isAnswered(with_({ answers: { [need.key]: { credit: 0.5, at: 'x', text: 'learn' } } }), need)).toBe(false)
    expect(isAnswered(with_({ answers: { [need.key]: { credit: 1, at: 'x', text: 'face' } } }), need)).toBe(true)
    const free = { key: 'own#f1', ownerId: 'own', q: bankQuestions(content, 'own', '????#f1 Write.\n? Lines')[0].q }
    expect(isAnswered(with_({ answers: { 'own#f1': { credit: null, at: 'x', text: 'They meet.' } } }), free)).toBe(true)
  })
})

describe('the wait after a failed test or exam', () => {
  const failed = (at: string) => with_({ attempts: { 'scenes-t1': [{ score: 10, passed: false, at }] } })
  it('holds a test or exam failed last time for the course’s wait; a quiz, a pass or a course with no wait are open', () => {
    const now = new Date('2026-11-02T20:00:00Z')
    expect(nextTryAt(scenes, failed('2026-11-02T12:00:00Z'), 'scenes-t1', now)?.toISOString()).toBe('2026-11-03T12:00:00.000Z')
    expect(nextTryAt(scenes, failed('2026-11-01T11:00:00Z'), 'scenes-t1', now)).toBeNull() // the wait is over
    expect(nextTryAt(scenes, with_({ attempts: { 'scenes-q1': [{ score: 0, passed: false, at: '2026-11-02T12:00:00Z' }] } }), 'scenes-q1', now)).toBeNull()
    expect(nextTryAt(scenes, with_({ attempts: { 'scenes-t1': [{ score: 90, passed: true, at: '2026-11-02T12:00:00Z' }] } }), 'scenes-t1', now)).toBeNull()
    expect(nextTryAt({ ...scenes, waitHours: 0 }, failed('2026-11-02T12:00:00Z'), 'scenes-t1', now)).toBeNull()
  })
})

describe('to review', () => {
  it('lists what wrong answers flagged, in reading order, with where it is and what flagged it', () => {
    const progress = with_({ review: {
      'scenes-l1': { at: '2026-12-04T10:00:00Z', source: 'scenes-q1', wrong: 2, kind: 'review' },
      'scenes-a2': { at: '2026-12-03T10:00:00Z', source: 'scenes-a2-ex', wrong: 1, kind: 'review' },
      'scenes-m2': { at: '2026-12-02T10:00:00Z', source: 'scenes-x', wrong: 1, kind: 'review' },
      gone: { at: 'x', source: 'x', wrong: 1, kind: 'review' },
    } })
    expect(reviewItems(scenes, progress).map(i => [i.words, i.from, i.wrong])).toEqual([
      ['Wants and needs', 'Quiz: Wants and needs', 2],
      ['Wants and needs › The need', 'Exercises of The need', 1],
      ['Turning points', 'The post-test', 1],
    ])
    expect(reviewItems(scenes, progress)[1].path).toEqual({ courseId: 'scenes', moduleId: 'scenes-m1', lessonId: 'scenes-l1', articleId: 'scenes-a2' })
  })
})

describe('the exam’s sitting (L4)', () => {
  it('draws at least one question an article, at random among those covering it, and keeps the questions covering no article', () => {
    const q = bankQuestions(content, 'scenes-q1', scenes.modules[0].lessons[0].quizzes[0].text)[0].q
    const sq = (key: string) => ({ key, ownerId: 'scenes-x', q })
    const course = { ...scenes, covers: { 'scenes-x#w1': ['scenes-a1'], 'scenes-x#w2': ['scenes-a1'], 'scenes-x#n1': ['scenes-a2'], 'scenes-x#c1': ['scenes-a3'], 'scenes-x#l1': ['scenes-l1'] } }
    const bank = ['w1', 'w2', 'n1', 'c1', 'l1', 'own'].map(k => sq(`scenes-x#${k}`))
    const keys = examSitting(course, bank, () => 0).map(x => x.key.split('#')[1]).sort()
    expect(keys).toEqual(['c1', 'l1', 'n1', 'own', 'w1']) // one of The want's two; the lesson's and the exam's own are always in
    expect(examSitting(course, bank, () => 0.99).map(x => x.key.split('#')[1]).sort()).toEqual(['c1', 'l1', 'n1', 'own', 'w2'])
  })
})
