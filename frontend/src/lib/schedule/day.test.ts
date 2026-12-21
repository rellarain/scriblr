import { describe, expect, it } from 'vitest'
import { emptyItem, emptyRepeat, type Item, type Occurrence } from '../../api/scheduleApi'
import { entriesOn, indexOccurrences, nowAndNext } from './day'

const TODAY = '2027-01-13'
const occ = (itemId: string, date: string, patch: Partial<Occurrence> = {}): Occurrence => ({
  itemId, date, status: 'done', doneOn: null, movedTo: null, time: null, steps: [], minutes: null, ...patch,
})
const item = (id: string, patch: Partial<Item>): Item => ({ ...emptyItem(id, 'task', id), ...patch })

const sprints = item('sprints', { kind: 'routine', repeat: { ...emptyRepeat('regular'), days: [0, 2, 4], start: '2027-01-01' }, time: { start: 420, end: 480 } })
const research = item('research', { kind: 'routine', repeat: { ...emptyRepeat('irregular'), every: 3, countFrom: 'done', start: '2027-01-01' }, time: { start: 600, end: 660 } })
const lieutenant = item('lieutenant', { date: '2027-01-12' })
const museum = item('museum', { date: '2027-01-16', time: { start: 780, end: 960 } })
const check = item('check', {
  kind: 'process', title: 'Plot check',
  steps: [{ id: 's1', text: 'Read it through', done: true, doneOn: '2027-01-11', date: '2027-01-11', time: null, estimateMinutes: null },
    { id: 's2', text: 'A plotpoint in every chapter', done: false, doneOn: null, date: '2027-01-12', time: { start: 840, end: 930 }, estimateMinutes: null },
    { id: 's3', text: 'Fix the timeline', done: false, doneOn: null, date: '2027-01-15', time: { start: 360, end: 420 }, estimateMinutes: null }],
})
const ITEMS = [sprints, research, lieutenant, museum, check]

function on(day: string, occurrences: Occurrence[] = []) {
  return entriesOn(ITEMS, day, { today: TODAY, index: indexOccurrences(occurrences) })
}

describe('a day', () => {
  it('a regular item not done on a past day is missed; done, it is done; skipped, it says so', () => {
    expect(on('2027-01-11').find(e => e.item.id === 'sprints')?.status).toBe('missed')
    expect(on('2027-01-11', [occ('sprints', '2027-01-11')]).find(e => e.item.id === 'sprints')?.status).toBe('done')
    expect(on('2027-01-11', [occ('sprints', '2027-01-11', { status: 'skipped' })]).find(e => e.item.id === 'sprints')?.status).toBe('skipped')
  })
  it('tasks and dated steps not done are carried to today; done, they stay on their day', () => {
    const today = on(TODAY)
    // (research, never done since its first day, is carried too)
    expect(today.filter(e => e.status === 'carried').map(e => e.title).sort()).toEqual(['Plot check: A plotpoint in every chapter', 'lieutenant', 'research'])
    expect(on('2027-01-12').map(e => e.item.id)).not.toContain('lieutenant')
    expect(on('2027-01-11').find(e => e.item.id === 'check')?.status).toBe('done')
    expect(on('2027-01-15').find(e => e.item.id === 'check')).toMatchObject({ status: 'todo', step: 2, time: { start: 360 } })
  })
  it('an irregular item that was not done is due again today, as carried', () => {
    const late = on(TODAY, [occ('research', '2027-01-05')]).find(e => e.item.id === 'research')
    expect(late).toMatchObject({ status: 'carried', due: '2027-01-08' })
    expect(on(TODAY, [occ('research', '2027-01-10')]).find(e => e.item.id === 'research')?.status).toBe('todo')
  })
  it('a time moved to another day shows there, at its new time', () => {
    const moved = [occ('sprints', '2027-01-15', { status: 'moved', movedTo: '2027-01-16', time: { start: 540, end: 600 } })]
    expect(on('2027-01-15', moved).map(e => e.item.id)).not.toContain('sprints')
    expect(on('2027-01-16', moved).find(e => e.item.id === 'sprints')).toMatchObject({ moved: true, due: '2027-01-15', time: { start: 540 }, status: 'todo' })
  })
  it('timed first, in order; then any time; now and next', () => {
    const today = on(TODAY, [occ('research', '2027-01-10'), occ('sprints', TODAY)])
    expect(today.map(e => e.item.id)).toEqual(['sprints', 'research', 'lieutenant', 'check'])
    const nn = nowAndNext(today, 640)
    expect(nn.now?.item.id).toBe('research')
    expect(nn.next).toBeNull()
    expect(nowAndNext(on('2027-01-16'), 600).next?.item.id).toBe('museum')
  })
})
