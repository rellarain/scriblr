import { useEffect, useSyncExternalStore } from 'react'

// A request from elsewhere to open one project in the Writer (Learning's "Open the project in the Writer", Portfolio's "Open in the Writer"): the
// app switches to the Writer page, and the Writer opens the project once its list has it. A request waits until the Writer takes it.

let pending: string | null = null
let version = 0
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

// Project ids are made by the server as `prj_…` (the pretend APIs: `prj-…`).
export const isProjectId = (target: string): boolean => /^prj[_-]/.test(target)

export function requestOpenProject(projectId: string): void {
  pending = projectId
  version += 1
  listeners.forEach(fn => fn())
}

// In the Writer: open the project asked for once it is in the list.
export function useOpenProjectRequest(projectIds: string[], open: (projectId: string) => void): void {
  const seen = useSyncExternalStore(subscribe, () => version)
  const known = projectIds.join()
  useEffect(() => {
    if (!pending || !projectIds.includes(pending)) return
    const id = pending
    pending = null
    open(id)
  }, [seen, known])  // eslint-disable-line react-hooks/exhaustive-deps
}

export function __resetOpenProjectRequestForTests(): void { pending = null; version = 0; listeners.clear() }
