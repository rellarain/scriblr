// An item asked to be opened in the Schedule from elsewhere (the top bar's reminder; roadmap GS8). The request waits until a Schedule tile takes it:
// the one open now takes it at once, or the one that opens next (the reminder takes the writer to the Writer first).

export interface OpenRequest { projectId: string; key: string; day: string }

export const SCHEDULE_OPEN = 'scriblr:schedule-open'

let pending: OpenRequest | null = null

export function requestOpen(request: OpenRequest): void {
  pending = request
  window.dispatchEvent(new Event(SCHEDULE_OPEN))
}

/** The request waiting, taken (so only one tile opens it). */
export function takeOpen(): OpenRequest | null {
  const r = pending
  pending = null
  return r
}
