import type { TrainingArticle, TrainingAssessment, TrainingState } from '../api/types'

// A learner for the Portfolio's tests: three courses (two writing, one reading); one writing course running, one complete with its project still
// to place, and the reading course complete.

const quiz = (id: string, title: string): TrainingAssessment => ({ id, title, description: '', passMark: 70, text: '', draw: 0 })
// An article whose practice has the id `practiceId` (the course project counts its practice).
const article = (id: string, title: string, practiceId: string): TrainingArticle => ({ id, title, description: '', body: '', exercises: { id: `${id}-ex`, text: '' }, practice: { id: practiceId, text: '', checks: [] } })
const course = { requires: [], waitHours: 0, covers: {} }

export function portfolioTraining(): TrainingState {
  return {
    content: {
      schemaVersion: 3,
      curricula: [
        { id: 'cw', title: 'Writing craft', description: '', hue: null, service: 'writer', courseIds: ['scenes', 'basics'] },
        { id: 'cr', title: 'Reading closely', description: '', hue: null, service: 'reader', courseIds: ['close'] },
      ],
      courses: [
        {
          id: 'scenes', title: 'Scenes that turn', description: '', hue: null, exams: [], ...course,
          modules: [{ id: 'm1', title: 'Goals', description: '', requires: [], tests: [quiz('t1', 'Turning points')], lessons: [
            { id: 'l1', title: 'Wants and needs', description: '', intro: '', requires: [], articles: [article('a1', 'A want', 'e1'), article('a2', 'A need', 'e2')], quizzes: [quiz('q1', 'Scene goals')] },
            { id: 'l2', title: 'The turn', description: '', intro: '', requires: [], articles: [], quizzes: [] },
          ] }],
          projects: [{ id: 'pj-light', title: 'Lighthouse Exercises', description: '' }],
        },
        {
          id: 'basics', title: 'Story basics', description: '', hue: null, exams: [quiz('x1', 'Story basics')], ...course,
          modules: [{ id: 'm2', title: 'Shape', description: '', requires: [], tests: [], lessons: [
            { id: 'l3', title: 'Beginnings', description: '', intro: '', requires: [], articles: [article('a3', 'An opening', 'e3')], quizzes: [] },
          ] }],
          projects: [{ id: 'pj-work', title: 'Story Basics Workbook', description: '' }],
        },
        {
          id: 'close', title: 'Close reading', description: '', hue: null, exams: [quiz('x2', 'Close reading')], modules: [], ...course,
          projects: [{ id: 'pj-salt', title: 'The Salt Road, annotated', description: '' }],
        },
      ],
    },
    progress: {
      schemaVersion: 1, answers: {}, review: {}, pretests: {}, projects: {}, books: {}, disputes: [],
      time: {
        scenes: { '2026-11-18': { learning: [54, 55, 56], writer: [57] }, '2026-12-01': { learning: [60, 61], writer: [61, 62] } },
        close: { '2026-12-04': { learning: [70, 71], writer: [] } },
      },
      enrolled: { scenes: '2026-11-01T09:00:00', basics: '2026-11-01T09:00:00', close: '2026-11-01T09:00:00' },
      completed: {
        e1: '2026-12-02T10:00:00', l1: '2026-12-02T10:30:00',
        e3: '2026-11-18T10:00:00', l3: '2026-11-19T10:00:00', basics: '2026-11-20T11:00:00',
        close: '2026-11-29T15:00:00',
      },
      attempts: {
        q1: [{ score: 82, passed: true, at: '2026-12-05T10:20:00' }],
        x1: [{ score: 88, passed: true, at: '2026-11-20T10:00:00' }],
        x2: [{ score: 91, passed: true, at: '2026-11-29T14:00:00' }],
      },
    },
  }
}
