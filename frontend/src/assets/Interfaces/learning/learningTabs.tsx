import {
  BookFaceIcon, BookOpenIcon, BriefcaseIcon, CalendarIcon, CatalogIcon, CheckIcon, CheckboxIcon, GearIcon, HelpIcon, NoteIcon, OutlineIcon, PageIcon, PencilIcon, PlusIcon, QuestionIcon, RevisionIcon, StackIcon, TicketIcon,
} from '../../icons'
import type { TrainingArticle, TrainingCourse, TrainingLesson, TrainingModule } from '../../../api/types'
import ThemeSettingsPanel from '../../../theme/ThemeSettingsPanel'
import RoleSchedule from '../../../schedule/RoleSchedule'
import HelpTile from '../../../components/help/HelpTile'
import Markup from '../../../components/markup/Markup'
import { HELP_TARGETS } from '../../../channels/helpTargets'
import { useTabbedLevel, type LevelTab } from '../writer/levels/LevelTabs'
import { LearningAbout, LearningAssessments, LearningEmpty, LearningList, LearningMaterial, LearningPage, type DoneAction, type LearningRow } from './LearningPage'
import { courseProgress, looseCourses, practicesOf, progressText } from './learningContent'
import { describeCheck } from './practiceChecks'
import { LEARNING_PAGES } from './learningPages'
import type { LearningLevel } from './learningPath'
import { LEARNING_KEY_PREFIX, type LearningState } from './useLearningState'

// Each level's tabs: at Mid one tab at a time, at Max a tile for each (writer/levels/LevelTabs.tsx, the same tabbed level as the Writer's).
// The page behind a tab says what it is and lists what is on it; what there is to open (a module, a lesson) opens the next level, and a thing
// that can be marked complete has a button for it.

const DESK_HELP = 'The Learning desk shows the courses you are enrolled in; the catalog lists every course, grouped in its curricula. Open a course to see its modules, its project and its exam, then a module for its lessons and test, a lesson for its introduction, articles and quiz, and an article for its reading, exercises and practice.'

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`

// The button that marks something complete, and says so (pressed) when it is.
const doneAction = (t: LearningState, id: string, title: string): DoneAction => {
  const done = t.isDone(id)
  return { label: done ? `Mark ${title} not complete` : `Mark ${title} complete`, done, onClick: () => t.toggleDone(id) }
}

const courseRow = (t: LearningState, c: TrainingCourse, withProgress: boolean): LearningRow => {
  const enrolled = t.isEnrolled(c.id)
  return {
    id: c.id, title: c.title,
    about: c.description,
    detail: withProgress && enrolled ? progressText(c, t.progress) : '',
    onOpen: () => t.openCourse(c.id),
    actions: [enrolled
      ? { label: `Leave ${c.title}`, Icon: CheckIcon, pressed: true, onClick: () => t.toggleEnrolled(c.id) }
      : { label: `Enrol in ${c.title}`, Icon: PlusIcon, pressed: false, onClick: () => t.toggleEnrolled(c.id) }],
  }
}

export function deskTabs(t: LearningState): LevelTab[] {
  const { content } = t
  const enrolled = content.courses.filter(c => t.isEnrolled(c.id))
  const loose = looseCourses(content)
  return [
    {
      id: 'courses', label: 'Courses', Icon: BookOpenIcon,
      render: () => (
        <LearningPage page="desk">
          {enrolled.length === 0
            ? <LearningEmpty>You are not enrolled in any course yet. Pick one from the Catalog.</LearningEmpty>
            : <LearningList label="Enrolled courses" openLabel={title => `Open ${title}`} Icon={BookFaceIcon} rows={enrolled.map(c => courseRow(t, c, true))} />}
        </LearningPage>
      ),
    },
    {
      id: 'catalog', label: 'Catalog', Icon: CatalogIcon,
      render: () => (
        <LearningPage page="catalog">
          {content.courses.length === 0 && <LearningEmpty>There are no courses yet.</LearningEmpty>}
          {content.curricula.map(cur => (
            <section key={cur.id} className="lrGroup" aria-label={cur.title}>
              <h4 className="lrGroupTitle">{cur.title}</h4>
              {cur.description.trim() !== '' && <div className="lrGroupDefinition" title={LEARNING_PAGES.curriculum.definition}><Markup text={cur.description} baseLevel={4} /></div>}
              {cur.courseIds.length === 0
                ? <LearningEmpty>No courses in it yet.</LearningEmpty>
                : <LearningList
                  label={`Courses of ${cur.title}`} openLabel={title => `Open ${title}`} Icon={BookFaceIcon}
                  rows={cur.courseIds.flatMap(id => content.courses.filter(c => c.id === id)).map(c => courseRow(t, c, false))}
                />}
            </section>
          ))}
          {loose.length > 0 && (
            <section className="lrGroup" aria-label="Other courses">
              <h4 className="lrGroupTitle">Other courses</h4>
              <p className="lrGroupDefinition">Courses that are in no curriculum.</p>
              <LearningList label="Other courses" openLabel={title => `Open ${title}`} Icon={BookFaceIcon} rows={loose.map(c => courseRow(t, c, false))} />
            </section>
          )}
        </LearningPage>
      ),
    },
    // Schedule (UUI U5): study sessions and deadlines, on the Schedule console every interface shares.
    { id: 'schedule', label: 'Schedule', Icon: CalendarIcon, render: () => <RoleSchedule roles={['learning']} label="Learning" /> },
    { id: 'settings', label: 'Settings', Icon: GearIcon, end: true, surface: true, render: () => <ThemeSettingsPanel /> },
    { id: 'help', label: 'Help', Icon: HelpIcon, render: () => <HelpTile target={HELP_TARGETS.learningDesk} fallback={DESK_HELP} /> },
  ]
}

export function courseTabs(t: LearningState, course: TrainingCourse): LevelTab[] {
  return [
    {
      id: 'modules', label: 'Modules', Icon: OutlineIcon,
      render: () => (
        <LearningPage page="module" done={doneAction(t, course.id, course.title)}>
          <LearningAbout text={course.description} />
          {course.modules.length === 0
            ? <LearningEmpty>No modules yet.</LearningEmpty>
            : <LearningList
              label={`Modules of ${course.title}`} openLabel={title => `Open ${title}`} Icon={StackIcon}
              rows={course.modules.map(m => ({ id: m.id, title: m.title, about: m.description, detail: plural(m.lessons.length, 'lesson'), onOpen: () => t.openModule(m.id), done: doneAction(t, m.id, m.title) }))}
            />}
        </LearningPage>
      ),
    },
    {
      id: 'exams', label: 'Exams', Icon: TicketIcon,
      render: () => <LearningPage page="exams"><LearningAssessments label={`Exams of ${course.title}`} items={course.exams} progress={t.progress} none="No exams yet." /></LearningPage>,
    },
    {
      id: 'project', label: 'Project', Icon: BriefcaseIcon,
      render: () => {
        const placed = practicesOf(course)
        return (
          <LearningPage page="project">
            {course.projects[0] && <LearningAbout text={course.projects[0].description} />}
            {placed.length === 0
              ? <LearningEmpty>No practice yet.</LearningEmpty>
              : <LearningList
                label={`Practice of ${course.title}`} openLabel={title => `Open ${title}`} Icon={PencilIcon}
                rows={placed.map(p => ({
                  id: p.practice.id, title: p.article.title, about: p.practice.text, detail: `${p.lesson.title} · ${plural(p.practice.checks.length, 'check')}`,
                  onOpen: () => t.openArticleIn(course.id, p.module.id, p.lesson.id, p.article.id), done: doneAction(t, p.practice.id, `the practice of ${p.article.title}`),
                }))}
              />}
          </LearningPage>
        )
      },
    },
  ]
}

export function moduleTabs(t: LearningState, mod: TrainingModule): LevelTab[] {
  return [
    {
      id: 'lessons', label: 'Lessons', Icon: NoteIcon,
      render: () => (
        <LearningPage page="lesson" done={doneAction(t, mod.id, mod.title)}>
          <LearningAbout text={mod.description} />
          {mod.lessons.length === 0
            ? <LearningEmpty>No lessons yet.</LearningEmpty>
            : <LearningList
              label={`Lessons of ${mod.title}`} openLabel={title => `Open ${title}`} Icon={NoteIcon}
              rows={mod.lessons.map(l => ({ id: l.id, title: l.title, about: l.description, onOpen: () => t.openLesson(l.id), done: doneAction(t, l.id, l.title) }))}
            />}
        </LearningPage>
      ),
    },
    {
      id: 'tests', label: 'Test', Icon: CheckboxIcon,
      render: () => <LearningPage page="tests"><LearningAssessments label={`Tests of ${mod.title}`} items={mod.tests} progress={t.progress} none="No tests yet." /></LearningPage>,
    },
  ]
}

export function lessonTabs(t: LearningState, lesson: TrainingLesson): LevelTab[] {
  return [
    {
      id: 'articles', label: 'Articles', Icon: PageIcon,
      render: () => (
        <LearningPage page="lesson" done={doneAction(t, lesson.id, lesson.title)}>
          <LearningAbout text={lesson.description} />
          {lesson.intro.trim() !== '' && <LearningMaterial source={lesson.intro} title={`${lesson.title}: introduction`} />}
          {lesson.articles.length === 0
            ? <LearningEmpty>No articles yet.</LearningEmpty>
            : <LearningList
              label={`Articles of ${lesson.title}`} openLabel={title => `Open ${title}`} Icon={PageIcon}
              rows={lesson.articles.map(a => ({ id: a.id, title: a.title, about: a.description, onOpen: () => t.openArticle(a.id), done: doneAction(t, a.id, a.title) }))}
            />}
        </LearningPage>
      ),
    },
    {
      id: 'quizzes', label: 'Quiz', Icon: QuestionIcon,
      render: () => <LearningPage page="quizzes"><LearningAssessments label={`Quiz of ${lesson.title}`} items={lesson.quizzes} progress={t.progress} none="No quiz yet." /></LearningPage>,
    },
  ]
}

export function articleTabs(t: LearningState, article: TrainingArticle): LevelTab[] {
  return [
    {
      id: 'reading', label: 'Reading', Icon: BookOpenIcon,
      render: () => (
        <LearningPage page="article" done={doneAction(t, article.id, article.title)}>
          <LearningAbout text={article.description} />
          {article.body.trim() === '' ? <LearningEmpty>No reading yet.</LearningEmpty> : <LearningMaterial source={article.body} title={article.title} />}
        </LearningPage>
      ),
    },
    {
      id: 'exercises', label: 'Exercises', Icon: RevisionIcon,
      render: () => (
        <LearningPage page="exercises">
          {article.exercises.text.trim() === '' ? <LearningEmpty>No exercises yet.</LearningEmpty> : <LearningMaterial source={article.exercises.text} title={`Exercises of ${article.title}`} />}
        </LearningPage>
      ),
    },
    {
      id: 'practice', label: 'Practice', Icon: PencilIcon,
      render: () => {
        const practice = article.practice
        return (
          <LearningPage page="practice" done={practice ? doneAction(t, practice.id, `the practice of ${article.title}`) : undefined}>
            {!practice
              ? <LearningEmpty>This article has no practice.</LearningEmpty>
              : (
                <>
                  {practice.text.trim() !== '' && <LearningMaterial source={practice.text} title={`Practice of ${article.title}`} />}
                  {practice.checks.length === 0
                    ? <LearningEmpty>No checks yet.</LearningEmpty>
                    : (
                      <ul className="lrList" aria-label={`Checks of the practice of ${article.title}`}>
                        {practice.checks.map(c => <li key={c.id} className="lrRow lrRow--static"><span className="lrRowText lrRowText--static"><span className="lrRowTitle">{describeCheck(c)}</span></span></li>)}
                      </ul>
                    )}
                </>
              )}
          </LearningPage>
        )
      },
    },
  ]
}

export { doneAction }

// The Desk's one-line summary and a course's (what a level shows folded to Min).
export const deskLine = (t: LearningState) => `${t.content.courses.filter(c => t.isEnrolled(c.id)).length} of ${plural(t.content.courses.length, 'course')} enrolled.`
export const courseLine = (t: LearningState, course: TrainingCourse) => {
  const p = courseProgress(course, t.progress)
  return `${plural(p.modules, 'module')} and ${plural(p.articles, 'article')}; ${progressText(course, t.progress).toLowerCase()}.`
}

// The tab each level opens with. A constant, not the first of the tabs given: the hook of a level that is not on the path still runs (with no tabs),
// and the state it keeps from then on must be what the level has once it is.
const FIRST_TAB: Record<LearningLevel, string> = { desk: 'courses', course: 'modules', module: 'lessons', lesson: 'articles', article: 'reading' }

// A level's tabs and the tiles they open. `tabs` is null for a level that is not on the path (folded to Min).
export function useLearningTabs(level: LearningLevel, tabs: LevelTab[] | null, size: 'min' | 'mid' | 'max') {
  const list = tabs ?? [{ id: FIRST_TAB[level], label: '', Icon: PageIcon, render: () => null }]
  // (A level whose tabs were renamed keeps its new tabs under a key of its own: the Course level's first tab was Curriculum, the Lesson's Material.)
  const key = level === 'course' ? 'courseTabs' : level === 'lesson' ? 'lessonTabs' : level
  return useTabbedLevel({ storageKey: `${LEARNING_KEY_PREFIX}.${key}`, tabs: list, size: tabs ? size : 'min', defaultOpen: [FIRST_TAB[level]], defaultTab: FIRST_TAB[level] })
}
