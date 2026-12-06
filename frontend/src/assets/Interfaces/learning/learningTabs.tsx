import {
  BookFaceIcon, BookOpenIcon, BriefcaseIcon, CalendarIcon, CatalogIcon, CheckIcon, CheckboxIcon, FlagIcon, GearIcon, HelpIcon, HomeIcon, NoteIcon, OutlineIcon, PageIcon, PencilIcon, PlayIcon, PlusIcon, QuestionIcon,
  RevisionIcon, StackIcon, TicketIcon,
} from '../../icons'
import type { TrainingArticle, TrainingCourse, TrainingLesson, TrainingModule } from '../../../api/types'
import ThemeSettingsPanel from '../../../theme/ThemeSettingsPanel'
import RoleSchedule from '../../../schedule/RoleSchedule'
import HelpTile from '../../../components/help/HelpTile'
import Markup from '../../../components/markup/Markup'
import { HELP_TARGETS } from '../../../channels/helpTargets'
import { useTabbedLevel, type LevelTab } from '../writer/levels/LevelTabs'
import { LearningAbout, LearningAssessments, LearningEmpty, LearningList, LearningLocked, LearningMaterial, LearningPage, type DoneAction, type LearningRow } from './LearningPage'
import { CourseHome } from './CourseHome'
import { ExamPanel } from './ExamPanel'
import { LearningExercises, whenText } from './LearningCheck'
import { reviewItems } from './learningSitting'
import {
  STATE_LABEL, continueOrder, courseNeeds, coursePercent, itemNeeds, itemState, lengthText, needsText, nextStep, suggestedCourses, testedOut,
} from './learningPlan'
import { courseProgress, looseCourses, practicesOf, progressText } from './learningContent'
import { describeCheck } from './practiceChecks'
import { LEARNING_PAGES } from './learningPages'
import type { LearningLevel } from './learningPath'
import { levelTabsKey, type LearningState } from './useLearningState'

// Each level's tabs: at Mid one tab at a time, at Max a tile for each (writer/levels/LevelTabs.tsx, the same tabbed level as the Writer's).
// The page behind a tab says what it is and lists what is on it; what there is to open (a module, a lesson) opens the next level, and a thing
// that can be marked complete has a button for it.

const DESK_HELP = 'The Learning desk shows each course you are enrolled in with its next step (Continue); the catalog lists every course, grouped in its curricula, with what each needs. Open a course for its Home (what it is, what it needs, how far you are), its modules, its project and its exam; a module for its lessons and test, a lesson for its introduction, articles and quiz, and an article for its reading, exercises and practice. A module or lesson that needs something first shows a lock and what it needs.'

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`
const and = (words: string[]) => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`)

// The button that marks something complete, and says so (pressed) when it is.
const doneAction = (t: LearningState, id: string, title: string): DoneAction => {
  const done = t.isDone(id)
  return { label: done ? `Mark ${title} not complete` : `Mark ${title} complete`, done, onClick: () => t.toggleDone(id) }
}

// A course in Continue: its next step and how far along it is; Continue goes straight to the step, the title opens its Home.
const continueRow = (t: LearningState, c: TrainingCourse): LearningRow => {
  const complete = t.isDone(c.id)
  const step = complete ? null : nextStep(c, t.progress)
  const pct = coursePercent(c, t.progress)
  const review = reviewItems(c, t.progress).length
  const toReview = review > 0 ? ` · ${review} to review` : ''
  return {
    id: c.id, title: c.title,
    detail: (complete ? 'Complete' : step ? `Next: ${step.words} · ${pct}%` : `Everything in it is done · ${pct}%`) + toReview,
    onOpen: () => t.openCourse(c.id),
    actions: step ? [{ label: `Continue ${c.title}`, title: `Continue: ${step.words}`, Icon: PlayIcon, onClick: () => t.goTo(step) }] : [],
  }
}

// A course in the Catalog: its length and what it requires; its state (Complete, Enrolled, Locked, Suggested next) and Enrol or Leave. A course that
// needs others complete cannot be enrolled in yet.
const catalogRow = (t: LearningState, c: TrainingCourse, suggested: Set<string>): LearningRow => {
  const enrolled = t.isEnrolled(c.id)
  const required = c.requires.flatMap(id => t.content.courses.filter(x => x.id === id))
  const needs = courseNeeds(t.content, t.progress, c).map(x => x.title)
  const requires = required.length === 0 ? '' : needs.length ? `Needs: ${needsText(needs)}` : `Requires ${and(required.map(r => r.title))} (complete)`
  const badge = t.isDone(c.id) ? 'Complete' : enrolled ? `Enrolled · ${coursePercent(c, t.progress)}%` : needs.length ? 'Locked' : suggested.has(c.id) ? 'Suggested next' : undefined
  return {
    id: c.id, title: c.title,
    about: c.description,
    detail: [lengthText(c), requires].filter(Boolean).join(' · '),
    badge,
    onOpen: () => t.openCourse(c.id),
    actions: [enrolled
      ? { label: `Leave ${c.title}`, Icon: CheckIcon, pressed: true, onClick: () => t.toggleEnrolled(c.id) }
      : { label: `Enrol in ${c.title}`, title: needs.length ? `Needs ${needsText(needs)}` : undefined, Icon: PlusIcon, pressed: false, disabled: needs.length > 0, onClick: () => t.toggleEnrolled(c.id) }],
  }
}

// Something to review: where it is, the check that flagged it and when; it opens its place.
export const reviewRow = (t: LearningState, i: ReturnType<typeof reviewItems>[number]): LearningRow => ({
  id: i.id, title: i.words, detail: `From ${i.from}, ${whenText(new Date(i.at))} (${i.wrong} wrong)`, badge: i.kind === 'refresh' ? 'Refresh' : 'To review', onOpen: () => t.openAt(i.path),
})

export function deskTabs(t: LearningState): LevelTab[] {
  const { content } = t
  const enrolled = continueOrder(content, t.progress)
  const loose = looseCourses(content)
  const suggested = suggestedCourses(content, t.progress)
  return [
    {
      id: 'courses', label: 'Continue', Icon: PlayIcon,
      render: () => (
        <LearningPage page="continue">
          {enrolled.length === 0
            ? <LearningEmpty>You are not enrolled in any course yet. Pick one from the Catalog.</LearningEmpty>
            : <LearningList label="Enrolled courses" openLabel={title => `Open ${title}`} Icon={BookFaceIcon} rows={enrolled.map(c => continueRow(t, c))} />}
        </LearningPage>
      ),
    },
    {
      id: 'review', label: 'To review', Icon: FlagIcon,
      render: () => {
        const courses = enrolled.map(c => ({ c, items: reviewItems(c, t.progress) })).filter(x => x.items.length > 0)
        return (
          <LearningPage page="review">
            {courses.length === 0
              ? <LearningEmpty>Nothing to review: wrong answers flag the articles, lessons and modules they point to here.</LearningEmpty>
              : courses.map(({ c, items }) => (
                <section key={c.id} className="lrGroup" aria-label={`To review in ${c.title}`}>
                  <h4 className="lrGroupTitle">{c.title}</h4>
                  <LearningList label={`To review in ${c.title}`} openLabel={title => `Open ${title}`} Icon={FlagIcon} rows={items.map(i => reviewRow(t, i))} />
                </section>
              ))}
          </LearningPage>
        )
      },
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
                  rows={cur.courseIds.flatMap(id => content.courses.filter(c => c.id === id)).map(c => catalogRow(t, c, suggested))}
                />}
            </section>
          ))}
          {loose.length > 0 && (
            <section className="lrGroup" aria-label="Other courses">
              <h4 className="lrGroupTitle">Other courses</h4>
              <p className="lrGroupDefinition">Courses that are in no curriculum.</p>
              <LearningList label="Other courses" openLabel={title => `Open ${title}`} Icon={BookFaceIcon} rows={loose.map(c => catalogRow(t, c, suggested))} />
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

// A module or lesson in its list: its state in a chip, and, while it needs something first, a lock and what it needs (it does not open).
function itemRow(t: LearningState, course: TrainingCourse, item: { id: string; title: string; description: string }, detail: string, onOpen: () => void): LearningRow {
  const needs = itemNeeds(course, t.progress, item.id)
  const locked = needs.length > 0
  return {
    id: item.id, title: item.title, about: item.description,
    detail: locked ? `Needs: ${needsText(needs)}` : detail,
    badge: STATE_LABEL[itemState(course, t.progress, item.id)],
    locked: locked ? `Locked: needs ${needsText(needs)}` : undefined,
    onOpen,
    done: locked ? undefined : doneAction(t, item.id, item.title),
  }
}

export function courseTabs(t: LearningState, course: TrainingCourse): LevelTab[] {
  return [
    { id: 'home', label: 'Home', Icon: HomeIcon, render: () => <CourseHome t={t} course={course} done={doneAction(t, course.id, course.title)} /> },
    {
      id: 'modules', label: 'Modules', Icon: OutlineIcon,
      render: () => (
        <LearningPage page="module">
          {course.modules.length === 0
            ? <LearningEmpty>No modules yet.</LearningEmpty>
            : <LearningList
              label={`Modules of ${course.title}`} openLabel={title => `Open ${title}`} Icon={StackIcon}
              rows={course.modules.map(m => itemRow(t, course, m, plural(m.lessons.length, 'lesson'), () => t.openModule(m.id)))}
            />}
        </LearningPage>
      ),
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
                rows={placed.map(p => {
                  const needs = itemNeeds(course, t.progress, p.lesson.id)
                  return {
                    id: p.practice.id, title: p.article.title, about: p.practice.text,
                    detail: needs.length ? `Needs: ${needsText(needs)}` : `${p.lesson.title} · ${plural(p.practice.checks.length, 'check')}`,
                    locked: needs.length ? `Locked: needs ${needsText(needs)}` : undefined,
                    onOpen: () => t.openArticleIn(course.id, p.module.id, p.lesson.id, p.article.id),
                    done: needs.length ? undefined : doneAction(t, p.practice.id, `the practice of ${p.article.title}`),
                  }
                })}
              />}
          </LearningPage>
        )
      },
    },
    {
      id: 'exams', label: 'Exam', Icon: TicketIcon,
      render: () => <LearningPage page="exams"><ExamPanel t={t} course={course} /></LearningPage>,
    },
  ]
}

export function moduleTabs(t: LearningState, course: TrainingCourse, mod: TrainingModule): LevelTab[] {
  const needs = itemNeeds(course, t.progress, mod.id)
  const lock = needs.length > 0 ? <LearningLocked needs={needsText(needs)} /> : null
  return [
    {
      id: 'lessons', label: 'Lessons', Icon: NoteIcon,
      render: () => (
        <LearningPage page="lesson" done={lock ? undefined : doneAction(t, mod.id, mod.title)}>
          {lock}
          <LearningAbout text={mod.description} />
          {mod.lessons.length === 0
            ? <LearningEmpty>No lessons yet.</LearningEmpty>
            : <LearningList
              label={`Lessons of ${mod.title}`} openLabel={title => `Open ${title}`} Icon={NoteIcon}
              rows={mod.lessons.map(l => itemRow(t, course, l, plural(l.articles.length, 'article'), () => t.openLesson(l.id)))}
            />}
        </LearningPage>
      ),
    },
    {
      id: 'tests', label: 'Test', Icon: CheckboxIcon,
      render: () => <LearningPage page="tests">{lock ?? <LearningAssessments label={`Tests of ${mod.title}`} items={mod.tests} kind="test" content={t.content} course={course} progress={t.progress} none="No tests yet." />}</LearningPage>,
    },
  ]
}

export function lessonTabs(t: LearningState, course: TrainingCourse, lesson: TrainingLesson): LevelTab[] {
  const needs = itemNeeds(course, t.progress, lesson.id)
  const lock = needs.length > 0 ? <LearningLocked needs={needsText(needs)} /> : null
  const reason = `Locked: needs ${needsText(needs)}`
  return [
    {
      id: 'articles', label: 'Articles', Icon: PageIcon,
      render: () => (
        <LearningPage page="lesson" done={lock ? undefined : doneAction(t, lesson.id, lesson.title)}>
          {lock}
          <LearningAbout text={lesson.description} />
          {lesson.intro.trim() !== '' && <LearningMaterial source={lesson.intro} title={`${lesson.title}: introduction`} />}
          {lesson.articles.length === 0
            ? <LearningEmpty>No articles yet.</LearningEmpty>
            : <LearningList
              label={`Articles of ${lesson.title}`} openLabel={title => `Open ${title}`} Icon={PageIcon}
              rows={lesson.articles.map(a => ({
                id: a.id, title: a.title, about: a.description, onOpen: () => t.openArticle(a.id),
                ...(lock ? { locked: reason } : { badge: testedOut(course, t.progress, a.id) ? 'Tested out' : t.isDone(a.id) ? 'Done' : undefined, done: doneAction(t, a.id, a.title) }),
              }))}
            />}
        </LearningPage>
      ),
    },
    {
      id: 'quizzes', label: 'Quiz', Icon: QuestionIcon,
      render: () => <LearningPage page="quizzes">{lock ?? <LearningAssessments label={`Quiz of ${lesson.title}`} items={lesson.quizzes} kind="quiz" content={t.content} course={course} progress={t.progress} none="No quiz yet." />}</LearningPage>,
    },
  ]
}

export function articleTabs(t: LearningState, course: TrainingCourse, lessonId: string, article: TrainingArticle): LevelTab[] {
  const needs = itemNeeds(course, t.progress, lessonId)
  const lock = needs.length > 0 ? <LearningLocked needs={needsText(needs)} /> : null
  return [
    {
      id: 'reading', label: 'Reading', Icon: BookOpenIcon,
      render: () => (
        <LearningPage page="article" done={lock ? undefined : doneAction(t, article.id, article.title)}>
          {lock}
          <LearningAbout text={article.description} />
          {!lock && (article.body.trim() === '' ? <LearningEmpty>No reading yet.</LearningEmpty> : <LearningMaterial source={article.body} title={article.title} />)}
        </LearningPage>
      ),
    },
    {
      id: 'exercises', label: 'Exercises', Icon: RevisionIcon,
      render: () => (
        <LearningPage page="exercises">
          {lock ?? <LearningExercises content={t.content} course={course} progress={t.progress} exercisesId={article.exercises.id} text={article.exercises.text} title={`Exercises of ${article.title}`} />}
        </LearningPage>
      ),
    },
    {
      id: 'practice', label: 'Practice', Icon: PencilIcon,
      render: () => {
        const practice = article.practice
        return (
          <LearningPage page="practice" done={practice && !lock ? doneAction(t, practice.id, `the practice of ${article.title}`) : undefined}>
            {lock ?? (!practice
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
              ))}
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
const FIRST_TAB: Record<LearningLevel, string> = { desk: 'courses', course: 'home', module: 'lessons', lesson: 'articles', article: 'reading' }

// A level's tabs and the tiles they open. `tabs` is null for a level that is not on the path (folded to Min).
export function useLearningTabs(level: LearningLevel, tabs: LevelTab[] | null, size: 'min' | 'mid' | 'max') {
  const list = tabs ?? [{ id: FIRST_TAB[level], label: '', Icon: PageIcon, render: () => null }]
  return useTabbedLevel({ storageKey: levelTabsKey(level), tabs: list, size: tabs ? size : 'min', defaultOpen: [FIRST_TAB[level]], defaultTab: FIRST_TAB[level] })
}
