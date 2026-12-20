import type { RevisionFlag } from '../schedule/scheduleApi'

// The open project's revision flags are listed in several places at once (the Draft, the Scratchpad, the Plot, the Outline, the passes): a change made in one
// is told to all of them (useRevisionFlags.ts).

// A flag as it is now, or one gone.
export type FlagChange = { projectId: string; flag: RevisionFlag } | { projectId: string; gone: string }

const listeners = new Set<(change: FlagChange) => void>()

export function subscribeFlagChanges(listener: (change: FlagChange) => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export function publishFlagChange(change: FlagChange) {
  listeners.forEach(l => l(change))
}
