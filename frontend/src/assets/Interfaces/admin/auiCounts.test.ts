import { describe, expect, it } from 'vitest'
import { auiCounts } from './auiCounts'
import type { PlanItem, PlanView } from '../../../plan/planTypes'
import type { StaffBundle } from '../../../feedback/feedbackTypes'
import type { TrainingDispute } from '../../../api/types'

const item = (id: string, over: Partial<PlanItem>): PlanItem => ({ id, title: id, priority: 'normal', due: null, kind: 'task', status: 'todo', assignee: null, claimedBy: null, sla: null, ...over } as unknown as PlanItem)

describe("AUI's Outbox and Inbox counts (the shell round, SH4)", () => {
  it('counts your work and the late among it for the Outbox, and work no one has claimed for the Inbox', () => {
    const plan: PlanView = {
      me: 'me',
      items: [
        item('a', { claimedBy: 'me', status: 'inProgress' }),
        item('b', { assignee: { kind: 'staff', id: 'me' }, sla: { late: true, to: 'me', dueAt: '2026-12-01T00:00:00Z' } as PlanItem['sla'] }),
        item('c', { sla: { late: true, to: 'me', dueAt: '2026-12-01T00:00:00Z' } as PlanItem['sla'], assignee: { kind: 'staff', id: 'other' } }),
        item('d', {}),
        item('e', { claimedBy: 'me', status: 'done' }),
      ],
    }
    const bundle = { messages: [{ id: 'm1', checked: false, submittedAt: '1' }, { id: 'm2', checked: true, submittedAt: '2' }] } as unknown as StaffBundle
    const disputes = [{ status: 'waiting' }, { status: 'approved' }] as unknown as TrainingDispute[]
    expect(auiCounts(plan, bundle, disputes)).toEqual({ cameUp: 1, mine: 2, late: 2, toCheck: 1, disputes: 1, toClaim: 1, done: 1 })
  })

  it('counts nothing before anything is read', () => {
    expect(auiCounts(null, null, undefined)).toEqual({ cameUp: 0, mine: 0, late: 0, toCheck: 0, disputes: 0, toClaim: 0, done: 0 })
  })
})
