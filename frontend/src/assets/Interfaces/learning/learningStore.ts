import { useSyncExternalStore } from 'react'
import * as api from '../../../api/trainingApi'
import type { PracticeResult, TrainingAnswerIn, TrainingContentDraft, TrainingDecision, TrainingDisputeIn, TrainingState, TrainingTimeWhere } from '../../../api/types'
import { getKv, setKv } from '../../../settings/settingsStore'
import { localSlot } from './learningTime'

// Learning's data, shared by every level: the courses and one learner's progress, both kept by the backend. Each action answers with the new
// state, which replaces the old one (nothing is shown before the server has said so). Where the user is in the levels, and the Min/Mid toggles,
// are not here: they are this machine's (useLearningState.ts).

export interface LearningData {
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: string | null
  training: TrainingState | null
  // What the last action that failed said; cleared by the next one that works.
  actionError: string | null
  // Each course's practice as last checked on its project or book (LUI L5), by practice id.
  practice: Record<string, Record<string, PracticeResult>>
}

const EMPTY: LearningData = { status: 'idle', error: null, training: null, actionError: null, practice: {} }
let data: LearningData = EMPTY
const listeners = new Set<() => void>()
let inflight: Promise<void> | null = null

function set(next: Partial<LearningData>): void {
  data = { ...data, ...next }
  listeners.forEach(fn => fn())
}

export const subscribeLearning = (fn: () => void): (() => void) => {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
export const getLearningData = (): LearningData => data
export const useLearning = (): LearningData => useSyncExternalStore(subscribeLearning, getLearningData)

// Before the courses were kept by the backend, the courses a user enrolled in were this machine's (`scriblr.training.enrolled`). They are
// carried over once, when the backend has none, and the old value is cleared.
const OLD_ENROLLED_KEY = 'scriblr.training.enrolled'
async function importOldEnrolment(state: TrainingState): Promise<TrainingState> {
  const old = getKv<string[]>(OLD_ENROLLED_KEY)
  if (!Array.isArray(old) || old.length === 0) return state
  let next = state
  if (Object.keys(state.progress.enrolled).length === 0) {
    const known = new Set(state.content.courses.map(c => c.id))
    for (const id of old) if (known.has(id)) next = await api.enrol(id)
  }
  setKv(OLD_ENROLLED_KEY, [])
  return next
}

export function loadLearning(force = false): Promise<void> {
  if (inflight) return inflight
  if (data.status === 'ready' && !force) return Promise.resolve()
  if (data.status !== 'ready') set({ status: 'loading', error: null })
  inflight = api.getTraining()
    .then(importOldEnrolment)
    .then(training => set({ status: 'ready', error: null, training }))
    .catch((e: unknown) => set({ status: 'error', error: e instanceof Error ? e.message : 'Learning could not be loaded.' }))
    .finally(() => { inflight = null })
  return inflight
}

async function act(call: () => Promise<TrainingState>): Promise<void> {
  try {
    const training = await call()
    set({ training, actionError: null })
  } catch (e) {
    set({ actionError: e instanceof Error ? e.message : 'That could not be saved.' })
  }
}

// The courses as the server has them after something other than an action here saved them (the Instructor console's save): replaces the state, and
// the Learning page shows it at once.
export function adoptLearning(training: TrainingState): void {
  set({ status: 'ready', error: null, training, actionError: null })
}

export const enrol = (courseId: string) => act(() => api.enrol(courseId))
export const leave = (courseId: string) => act(() => api.leave(courseId))
export const setCompleted = (itemId: string, done: boolean) => act(() => (done ? api.setCompleted(itemId) : api.clearCompleted(itemId)))
export const recordAttempt = (assessmentId: string, score: number, answers: TrainingAnswerIn[] = []) => act(() => api.recordAttempt(assessmentId, score, answers))
export const setBook = (courseId: string, bookId: string) => act(() => api.setBook(courseId, bookId))

// Check a course's practice on its project or book: the state (practice met is marked done) and each practice's checks.
export async function checkPractice(courseId: string): Promise<void> {
  try {
    const out = await api.checkPractice(courseId)
    set({ training: out.state, actionError: null, practice: { ...data.practice, [courseId]: Object.fromEntries(out.results.map(r => [r.practiceId, r])) } })
  } catch (e) {
    set({ actionError: e instanceof Error ? e.message : 'The practice could not be checked.' })
  }
}

// Activity on a course (LUI L6): its 10-minute slot counts as learning time. Sent once a slot for each course and place (the server counts a
// slot once anyway); a failure is let go (the next slot tries again). The answer replaces the state only once Learning has loaded it.
const noted = new Map<string, string>()
export async function noteTime(courseId: string, where: TrainingTimeWhere, now: Date = new Date()): Promise<void> {
  const { date, slot } = localSlot(now)
  const key = `${courseId}|${where}`
  const at = `${date}#${slot}`
  if (noted.get(key) === at) return
  noted.set(key, at)
  try {
    const training = await api.noteTime(courseId, where)
    if (data.status === 'ready') set({ training })
  } catch {
    if (noted.get(key) === at) noted.delete(key)
  }
}

export const recordPretest = (courseId: string, body: { skip: boolean; score?: number; answers?: TrainingAnswerIn[] }) => act(() => api.recordPretest(courseId, body))
export const recordExercises = (exercisesId: string, answers: TrainingAnswerIn[], done: boolean) => act(() => api.recordExercises(exercisesId, answers, done))
export const saveContent = (draft: TrainingContentDraft) => act(() => api.saveTrainingContent(draft))
// Disputes (LUI L7): the learner sends one; an instructor decides it (the Office Inbox's Disputes). Both answer with the state.
export const sendDispute = (body: TrainingDisputeIn) => act(() => api.sendDispute(body))
export const decideDispute = (adminId: string, disputeId: string, decision: TrainingDecision) => act(() => api.decideDispute(adminId, disputeId, decision))

// For tests: start again from nothing.
export function __resetLearningForTests(): void {
  data = EMPTY
  inflight = null
  listeners.clear()
  noted.clear()
}
