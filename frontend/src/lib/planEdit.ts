import type { Planner } from './facets'

// Taking something out of the plan, and leaving nothing pointing at it: a phase's tag comes off what was tagged with it, a milestone stops being required,
// and a process's links and the tasks it made are let go. Each returns a new planner.

export function removePhase(p: Planner, id: string): Planner {
  const untag = <T extends { phaseId?: string | null }>(list: T[]): T[] => list.map(x => (x.phaseId === id ? { ...x, phaseId: null } : x))
  return {
    ...p,
    phases: p.phases.filter(x => x.id !== id),
    milestones: untag(p.milestones),
    goals: untag(p.goals),
    routines: untag(p.routines),
    items: untag(p.items),
    ...(p.checklists ? { checklists: untag(p.checklists) } : {}),
    processes: p.processes.map(x => ({ ...x, phaseIds: x.phaseIds.filter(v => v !== id) })),
    exercises: p.exercises.map(x => ({ ...x, phaseIds: x.phaseIds.filter(v => v !== id) })),
  }
}
