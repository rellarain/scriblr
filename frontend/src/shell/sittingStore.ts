import { useSyncExternalStore } from 'react'

// A sitting (the Writer as a desk, D2): while the writer is at the page and wants only that, the shell steps back. The UUI bar, the side
// interfaces' rails and the Writer's own rail fold to a thin edge and come back at the pointer (shell.scss, .uiShell--sitting). The Writer says
// when one is on; the shell only listens. Nothing is kept: a sitting ends with the page that began it.

let on = false
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

export const isSitting = (): boolean => on
export function setSitting(next: boolean): void {
  if (next === on) return
  on = next
  listeners.forEach(fn => fn())
}
export const useSitting = (): boolean => useSyncExternalStore(subscribe, isSitting, isSitting)

export function __resetSittingForTests(): void { on = false; listeners.clear() }
