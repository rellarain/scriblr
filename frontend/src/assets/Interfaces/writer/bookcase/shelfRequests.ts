import { useEffect, useRef } from 'react'

// Asking the open shelf to show something from a tile that does not hold the others (Setting and Timeline ST10): the Timeline's Scenes lane shows the
// Outline's Timeline, and the Outline's Timeline the Timeline element. The shelf listens while it is open.

export type ShelfRequest = { tile: 'outline' | 'plot' | 'draft' | 'settings' | 'scratch' } | { plot: string }

const listeners = new Set<(r: ShelfRequest) => void>()
export function requestShelf(r: ShelfRequest): void { for (const l of listeners) l(r) }

export function useShelfRequests(onRequest: (r: ShelfRequest) => void): void {
  const latest = useRef(onRequest)
  latest.current = onRequest
  useEffect(() => {
    const l = (r: ShelfRequest) => latest.current(r)
    listeners.add(l)
    return () => { listeners.delete(l) }
  }, [])
}
