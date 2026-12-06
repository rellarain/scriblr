import { api } from './client'
import type { PracticeOut, TrainingAnswerIn, TrainingContentDraft, TrainingDecision, TrainingDisputeIn, TrainingState, TrainingTimeWhere } from './types'

// Training: the courses and one learner's progress. Every call answers with the whole state.
export function getTraining(): Promise<TrainingState> {
  return api.get<TrainingState>('/training')
}

// Replaces the curricula and courses; the progress is kept, minus what names something that is gone.
// Only an instructor writes the courses (LUI L7): `adminId` is the staff member acting (the owner when none is given).
export function saveTrainingContent(draft: TrainingContentDraft, adminId?: string): Promise<TrainingState> {
  return api.put<TrainingState>('/training/content', draft, adminId ? { 'X-Admin-Id': adminId } : undefined)
}

export function enrol(courseId: string): Promise<TrainingState> {
  return api.put<TrainingState>(`/training/enrolments/${encodeURIComponent(courseId)}`, undefined)
}

export function leave(courseId: string): Promise<TrainingState> {
  return api.delete<TrainingState>(`/training/enrolments/${encodeURIComponent(courseId)}`)
}

// Marks a course, module, lesson, exercise or project complete (a quiz, test or exam is passed with an attempt).
export function setCompleted(itemId: string): Promise<TrainingState> {
  return api.put<TrainingState>(`/training/completions/${encodeURIComponent(itemId)}`, undefined)
}

export function clearCompleted(itemId: string): Promise<TrainingState> {
  return api.delete<TrainingState>(`/training/completions/${encodeURIComponent(itemId)}`)
}

// Keeps a result (a score, 0 to 100) and its answers (what wrong ones point to is flagged for review); one that reaches the pass mark marks the
// lesson, module or course it checks complete. A test or exam failed last time is refused (409) until its course's wait is over.
export function recordAttempt(assessmentId: string, score: number, answers: TrainingAnswerIn[] = []): Promise<TrainingState> {
  return api.post<TrainingState>(`/training/attempts/${encodeURIComponent(assessmentId)}`, { score, answers })
}

// A course's pre-test (once, before the first article), or skipping it: what it answers right is tested out of, what it half knows is to refresh.
export function recordPretest(courseId: string, body: { skip: boolean; score?: number; answers?: TrainingAnswerIn[] }): Promise<TrainingState> {
  return api.post<TrainingState>(`/training/pretests/${encodeURIComponent(courseId)}`, { skip: body.skip, score: body.score ?? 0, answers: body.answers ?? [] })
}

// The Reader book a reading course's practice is checked on.
export function setBook(courseId: string, bookId: string): Promise<TrainingState> {
  return api.put<TrainingState>(`/training/books/${encodeURIComponent(courseId)}`, { bookId })
}

// A dispute of an answer marked wrong, with why it should count (LUI L7); it waits in the Office Inbox for an instructor.
export function sendDispute(body: TrainingDisputeIn): Promise<TrainingState> {
  return api.post<TrainingState>('/training/disputes', body)
}

// An instructor's decision on a dispute, acting as the staff member `adminId` (only an instructor may: 403).
export function decideDispute(adminId: string, disputeId: string, decision: TrainingDecision): Promise<TrainingState> {
  return api.post<TrainingState>(`/training/disputes/${encodeURIComponent(disputeId)}/decision`, decision, adminId ? { 'X-Admin-Id': adminId } : undefined)
}

// Activity on a course just now (LUI L6): its 10-minute slot counts as learning time, on its Learning pages or in the Writer on its project.
export function noteTime(courseId: string, where: TrainingTimeWhere): Promise<TrainingState> {
  return api.postQuiet<TrainingState>(`/training/time/${encodeURIComponent(courseId)}`, { where })
}

// Checks a course's practice on its project (or book); a practice whose checks are all met is marked done.
export function checkPractice(courseId: string): Promise<PracticeOut> {
  return api.post<PracticeOut>(`/training/practice/${encodeURIComponent(courseId)}`, {})
}

// Keeps answers to an article's exercises; `done` (every question answered) marks the article done.
export function recordExercises(exercisesId: string, answers: TrainingAnswerIn[], done: boolean): Promise<TrainingState> {
  return api.post<TrainingState>(`/training/exercises/${encodeURIComponent(exercisesId)}`, { answers, done })
}
