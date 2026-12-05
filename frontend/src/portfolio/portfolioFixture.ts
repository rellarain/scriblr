import type { TrainingAssessment, TrainingState } from '../api/types'

// A learner for the Portfolio's tests: three courses (two writing, one reading); one writing course running, one complete with its project still
// to place, and the reading course complete.

const quiz = (id: string, title: string): TrainingAssessment => ({ id, title, description: '', passMark: 70, text: '' })

export function portfolioTraining(): TrainingState {
  return {
    content: {
      schemaVersion: 2,
      curricula: [
        { id: 'cw', title: 'Writing craft', description: '', hue: null, service: 'writer', courseIds: ['scenes', 'basics'] },
        { id: 'cr', title: 'Reading closely', description: '', hue: null, service: 'reader', courseIds: ['close'] },
      ],
      courses: [
        {
          id: 'scenes', title: 'Scenes that turn', description: '', hue: null, exams: [],
          modules: [{ id: 'm1', title: 'Goals', description: '', tests: [quiz('t1', 'Turning points')], lessons: [
            { id: 'l1', title: 'Wants and needs', description: '', body: '', exercises: [{ id: 'e1', title: 'A want', description: '' }, { id: 'e2', title: 'A need', description: '' }], quizzes: [quiz('q1', 'Scene goals')] },
            { id: 'l2', title: 'The turn', description: '', body: '', exercises: [], quizzes: [] },
          ] }],
          projects: [{ id: 'pj-light', title: 'Lighthouse Exercises', description: '', exerciseIds: ['e1', 'e2'] }],
        },
        {
          id: 'basics', title: 'Story basics', description: '', hue: null, exams: [quiz('x1', 'Story basics')],
          modules: [{ id: 'm2', title: 'Shape', description: '', tests: [], lessons: [
            { id: 'l3', title: 'Beginnings', description: '', body: '', exercises: [{ id: 'e3', title: 'An opening', description: '' }], quizzes: [] },
          ] }],
          projects: [{ id: 'pj-work', title: 'Story Basics Workbook', description: '', exerciseIds: ['e3'] }],
        },
        {
          id: 'close', title: 'Close reading', description: '', hue: null, exams: [quiz('x2', 'Close reading')], modules: [],
          projects: [{ id: 'pj-salt', title: 'The Salt Road, annotated', description: '', exerciseIds: [] }],
        },
      ],
    },
    progress: {
      schemaVersion: 1,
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
