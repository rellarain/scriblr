import { describe, expect, it } from 'vitest'
import { emptyPlanner, newExercise, newMilestone, newPhase, newProcess, newTask, type Planner } from './facets'
import { removePhase } from './planEdit'

const base = (): Planner => ({
  ...emptyPlanner(),
  phases: [newPhase('ph', 'Draft'), newPhase('ph2', 'Revise')],
  milestones: [newMilestone('m', 'Outline locked', { phaseId: 'ph' })],
  items: [newTask('t', 'Write', null, { phaseId: 'ph', processId: 'pr' })],
  goals: [{ id: 'g', facet: 'draft', scope: 'project', nodeId: null, kind: null, daily: null, weekly: null, total: 1, deadline: null, phaseId: 'ph' }],
  processes: [newProcess('pr', 'Revise', { phaseIds: ['ph', 'ph2'], requiredMilestoneIds: ['m'], links: [{ otherId: 'pr2', relation: 'before' }] }), newProcess('pr2', 'Proof', { links: [{ otherId: 'pr', relation: 'after' }] })],
  exercises: [newExercise('ex', 'Sprint', { phaseIds: ['ph'] })],
})

describe('removing from the plan', () => {
  it('takes a phase off everything tagged with it', () => {
    const p = removePhase(base(), 'ph')
    expect(p.phases.map(x => x.id)).toEqual(['ph2'])
    expect(p.milestones[0].phaseId).toBeNull()
    expect(p.items[0].phaseId).toBeNull()
    expect(p.goals[0].phaseId).toBeNull()
    expect(p.processes[0].phaseIds).toEqual(['ph2'])
    expect(p.exercises[0].phaseIds).toEqual([])
  })

})

