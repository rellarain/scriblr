// An item asked to be opened in the Schedule from elsewhere (the top bar's reminder; roadmap GS8). The request waits until a Schedule tile takes it:
// the one open now takes it at once, or the one that opens next (the reminder takes the writer to the Writer first).

import type { Item } from '../../api/scheduleApi'

export interface OpenRequest { projectId: string; key: string; day: string }

export const SCHEDULE_OPEN = 'scriblr:schedule-open'

let pending: OpenRequest | null = null

export function requestOpen(request: OpenRequest): void {
  pending = request
  window.dispatchEvent(new Event(SCHEDULE_OPEN))
}

/** Said on the window when a timed exercise started from the Schedule has been kept: its time is marked done there. */
export const SCHEDULE_MARK = 'scriblr:schedule-mark'
export interface MarkRequest { projectId: string; itemId: string; due: string }
export const requestMark = (mark: MarkRequest): void => { window.dispatchEvent(new CustomEvent<MarkRequest>(SCHEDULE_MARK, { detail: mark })) }

/** Said on the window to bring the Schedule's timeline into focus (Project settings' plan, which is set up there; roadmap GS9). */
export const SCHEDULE_TIMELINE = 'scriblr:schedule-timeline'
export const requestTimeline = (): void => { window.dispatchEvent(new Event(SCHEDULE_TIMELINE)) }

/** Said on the window to open the Schedule's drawer under the top bar (the desk's Project tab shows only today: the rest is there). */
export const SCHEDULE_SHOW = 'scriblr:schedule-show'
export const requestSchedule = (): void => { window.dispatchEvent(new Event(SCHEDULE_SHOW)) }

/** A timed exercise started in the Schedule outside the Writer (as a desk the Schedule is in the top bar only): the app goes to the Writer, whose
 * bookcase takes it and opens the project on a timed sitting. */
export const SCHEDULE_EXERCISE = 'scriblr:schedule-exercise'
export interface ExerciseRequest { projectId: string; item: Item; mark: { projectId: string; due: string } }
let exercise: ExerciseRequest | null = null
export function requestExercise(request: ExerciseRequest): void {
  exercise = request
  window.dispatchEvent(new Event(SCHEDULE_EXERCISE))
}
export const hasExercise = (): boolean => exercise !== null
export function takeExercise(): ExerciseRequest | null {
  const r = exercise
  exercise = null
  return r
}

/** The request waiting, taken (so only one tile opens it). */
export function takeOpen(): OpenRequest | null {
  const r = pending
  pending = null
  return r
}
