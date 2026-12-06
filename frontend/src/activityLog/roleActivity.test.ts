import { describe, expect, it } from 'vitest'
import type { TrainingState } from '../api/types'
import type { FacetActivityData } from '../lib/facets'
import type { PlanItem } from '../plan/planTypes'
import type { Chat } from '../support/supportTypes'
import type { StaffMessage } from '../feedback/feedbackTypes'
import { adminDay, duration, helperDay, learningDay, readingDay, writingDay } from './roleActivity'

const at = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00`).toISOString()
const facets = (events: Partial<FacetActivityData['events'][number]>[], draft: number): FacetActivityData => ({
  today: '2026-12-05',
  events: events.map(e => ({ ts: '', date: '2026-12-05', slot: 54, facet: 'draft', action: 'words', nodeId: null, kind: null, label: null, amount: 0, ...e })),
  daily: { '2026-12-05': { outline: 0, plot: 0, draft, revision: 0, project: 0, flagsResolved: 0 } as FacetActivityData['daily'][string] },
  monthly: {},
})

describe('the Activity Log (UUI U6)', () => {
  it('sums a day of writing across projects, with the time it took, and lists each piece once', () => {
    const day = writingDay([
      { title: 'Harbour Lights', data: facets([{ slot: 55, nodeId: 'c12', label: 'Chapter 12 “The flood”', amount: 500 }, { slot: 56, nodeId: 'c12', label: 'Chapter 12 “The flood”', amount: 360 }, { slot: 60, facet: 'outline', action: 'create', label: 'Chapter 13', nodeId: 'c13', amount: 3 }], 860) },
      { title: 'The Glass Orchard', data: facets([{ slot: 87, nodeId: 'c2', label: 'Chapter 2', amount: 380 }], 380) },
      { title: 'Quiet', data: facets([], 0) },
    ], '2026-12-05')
    expect(day?.summary).toBe('1,240 words in 2 projects · 40 min')
    expect(day?.events).toEqual([
      { time: '09:10', text: 'Harbour Lights · Draft, Chapter 12 “The flood”: 860 words' },
      { time: '10:00', text: 'Harbour Lights · Outline, Chapter 13: 3 added' },
      { time: '14:30', text: 'The Glass Orchard · Draft, Chapter 2: 380 words' },
    ])
    expect(writingDay([{ title: 'Quiet', data: facets([], 0) }], '2026-12-05')).toBeNull()
    expect(duration(130)).toBe('2 h 10 min')
  })

  it('reads a day of reading from the pages read and the ledger', () => {
    const day = readingDay(
      { '2026-12-04': { pages: 48, minutes: 35, sessions: 2 } },
      [{ id: 'l1', at: at('2026-12-04', '20:15'), kind: 'borrow', delta: -2, note: '', bookId: 'salt', holdingId: 'h1' }, { id: 'l2', at: at('2026-12-04', '08:00'), kind: 'grant', delta: 10, note: '', bookId: null, holdingId: null }],
      id => (id === 'salt' ? 'The Salt Road' : id), '2026-12-04',
    )
    expect(day).toEqual({ role: 'reading', summary: '48 pages · 35 min · 1 book borrowed or changed', events: [
      { time: null, text: 'Read 48 pages in 2 sessions, 35 min' }, { time: '20:15', text: 'Borrowed “The Salt Road” (2 credits)' },
    ] })
    expect(readingDay({}, [], id => id, '2026-12-04')).toBeNull()
  })

  it('names what was finished and the scores of a day of learning', () => {
    const state = {
      content: { schemaVersion: 2, curricula: [], courses: [{ id: 'c1', title: 'Scenes that turn', description: '', hue: null, projects: [], exams: [], modules: [{ id: 'm1', title: 'Goals', description: '', tests: [], lessons: [{ id: 'l1', title: 'Wants and needs', description: '', articles: [], quizzes: [{ id: 'q1', title: 'Scene goals' }] }] }] }] },
      progress: { schemaVersion: 1, enrolled: {}, completed: { l1: at('2026-12-05', '10:00') }, attempts: { q1: [{ score: 82, passed: true, at: at('2026-12-05', '10:20') }, { score: 50, passed: false, at: at('2026-12-01', '09:00') }] } },
    } as unknown as TrainingState
    const day = learningDay(state, '2026-12-05')
    expect(day?.summary).toBe('1 lesson, 1 assessment passed of 1 (82%)')
    expect(day?.events).toEqual([{ time: '10:00', text: 'Lesson complete: “Wants and needs”' }, { time: '10:20', text: 'Quiz “Scene goals”: 82%, passed' }])
    expect(learningDay(state, '2026-12-03')).toBeNull()
  })

  it('gives the day’s learning time first, and a line for each course at its first block (LUI L6)', () => {
    const state = {
      content: { schemaVersion: 3, curricula: [], courses: [{ id: 'c1', title: 'Scenes that turn', description: '', hue: null, projects: [], exams: [], modules: [] }] },
      progress: {
        schemaVersion: 3, enrolled: {}, completed: {}, attempts: {},
        time: { c1: { '2026-12-05': { learning: [60, 61, 62], writer: [62, 63] }, '2026-12-04': { learning: [10], writer: [] } } },
      },
    } as unknown as TrainingState
    expect(learningDay(state, '2026-12-05')).toEqual({ role: 'learning', summary: '40 min learning', events: [
      { time: '10:00', text: 'Learned 40 min in “Scenes that turn” (20 min in the Writer, on its project)' },
    ] })
    expect(learningDay(state, '2026-12-04')?.events).toEqual([{ time: '01:40', text: 'Learned 10 min in “Scenes that turn”' }])
    expect(learningDay(state, '2026-12-03')).toBeNull()
  })

  it('counts the chats a helper closed and the shift, and what an admin did', () => {
    const chat = (id: string, staffId: string, closedAt: string): Chat => ({
      id, userId: 'u', userName: 'Mara', queue: 'q', focal: 'f', tier: 1, staffId, status: 'closed', stage: 'issue', createdAt: '', waitingSince: '',
      events: [{ id: 'e', at: closedAt, kind: 'closed', by: 'staff', staffId, text: '', nodeId: null, draft: null, toQueue: null, toTier: null }],
    }) as Chat
    const helper = helperDay([chat('a', 'me', at('2026-12-04', '15:10')), chat('b', 'other', at('2026-12-04', '15:20'))], 'me',
      [{ start: '2026-11-30', blocks: [{ day: 4, start: 13, hours: 2 }], hours: 2, own: true }], '2026-12-05', '2026-12-04')
    expect(helper).toEqual({ role: 'helper', summary: 'a 2 h shift, 1 chat closed', events: [{ time: '13:00', text: 'Helper shift, 13:00–15:00' }, { time: '15:10', text: 'Closed the chat with Mara' }] })
    const item = { id: 'i1', title: 'Shelf limits copy', doneAt: at('2026-12-05', '11:00'), claimedBy: 'me', assignee: null } as unknown as PlanItem
    const message = { id: 'f1', text: 'Pasting freezes the editor.', checkedByMe: true, checkedAt: at('2026-12-05', '09:30') } as unknown as StaffMessage
    expect(adminDay([item], 'me', [message], '2026-12-05')).toEqual({ role: 'admin', summary: '1 plan item done, 1 feedback message checked', events: [
      { time: '09:30', text: 'Checked feedback “Pasting freezes the editor.”' }, { time: '11:00', text: 'Plan item done: “Shelf limits copy”' },
    ] })
    expect(adminDay([item], 'someone else', [], '2026-12-05')).toBeNull()
  })
})
