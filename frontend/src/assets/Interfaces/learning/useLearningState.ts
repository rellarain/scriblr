import { useMemo } from 'react'
import type { TrainingState } from '../../../api/types'
import { useStoredState } from '../writer/storage'
import { requestTab } from '../writer/levels/levelNav'
import type { Step } from './learningPlan'
import {
  DESK, openArticle, openArticleIn, openCourse, openLesson, openModule, promote, resolvePath,
  type SizeOverrides, type LearningLevel, type LearningPath,
} from './learningPath'
import * as store from './learningStore'

// Learning was called Training, and what it keeps on users' machines is saved under that name: the keys keep it, so where each user is and how
// they arranged the levels and tiles survive the rename.
export const LEARNING_KEY_PREFIX = 'scriblr.training'

// Where each level keeps its tabs. (A level whose tabs were renamed keeps its new tabs under a key of its own: the Course level's first tab was
// Curriculum, then Modules before Home; the Lesson's Material.)
const TAB_KEYS: Record<LearningLevel, string> = { desk: 'desk', course: 'courseHome', module: 'module', lesson: 'lessonTabs', article: 'article' }
export const levelTabsKey = (level: LearningLevel): string => `${LEARNING_KEY_PREFIX}.${TAB_KEYS[level]}`

// What the levels work from: the courses and the learner's progress (from the backend, learningStore.ts), and where the user is in the levels
// (the open course, module, lesson and article) and the Min/Mid toggles of the levels, which are this machine's (LEARNING_KEY_PREFIX).
export function useLearningState(training: TrainingState, startAt: LearningPath = DESK) {
  const [stored, setPath] = useStoredState<LearningPath>(`${LEARNING_KEY_PREFIX}.path`, startAt)
  const [overrides, setOverrides] = useStoredState<SizeOverrides>(`${LEARNING_KEY_PREFIX}.levelSizes`, {})
  const { content, progress } = training
  // A stored path that names something no longer in the courses is cut to what is.
  const path = useMemo(() => resolvePath(stored, content), [stored, content])

  return {
    content,
    progress,
    path,
    overrides,
    isEnrolled: (courseId: string) => courseId in progress.enrolled,
    toggleEnrolled: (courseId: string) => { void (courseId in progress.enrolled ? store.leave(courseId) : store.enrol(courseId)) },
    isDone: (itemId: string) => itemId in progress.completed,
    toggleDone: (itemId: string) => { void store.setCompleted(itemId, !(itemId in progress.completed)) },
    showDesk: () => setPath(DESK),
    openCourse: (courseId: string) => setPath(openCourse(courseId)),
    openModule: (moduleId: string) => setPath(openModule(path, moduleId)),
    openLesson: (lessonId: string) => setPath(openLesson(path, lessonId)),
    openArticle: (articleId: string) => setPath(openArticle(path, articleId)),
    openArticleIn: (courseId: string, moduleId: string, lessonId: string, articleId: string) => setPath(openArticleIn(courseId, moduleId, lessonId, articleId)),
    // Open a place of a course (something to review).
    openAt: (at: LearningPath) => setPath(at),
    // Continue: open where the next step is, on its tab (an article's reading or practice, a lesson's quiz, a module's test, the course's exam).
    goTo: (step: Step) => { setPath(step.path); requestTab(levelTabsKey(step.level), step.tab) },
    promote: (level: LearningLevel) => setPath(promote(path, level)),
    setSize: (level: LearningLevel) => (size: 'min' | 'mid') => setOverrides(prev => ({ ...prev, [level]: size })),
  }
}

export type LearningState = ReturnType<typeof useLearningState>
