import { useCallback, useState, type ReactNode } from 'react'
import type { TrainingCourse } from '../../../api/types'
import { accountDisplayName } from '../../../account/accountStore'
import { PrintCertificate } from '../../../portfolio/Certificate'
import { FlagIcon, PlayIcon, PlusIcon, PrintIcon } from '../../icons'
import { posttestText, pretestText } from './ExamPanel'
import { LearningAbout, LearningFacts, LearningList, LearningPage, LearningSection, type DoneAction } from './LearningPage'
import { whenText } from './LearningCheck'
import { reviewItems } from './learningSitting'
import { curriculaOf, projectOf } from './learningContent'
import { courseNeeds, coursePercent, homeCounts, lengthText, needsText, nextStep, recertBy } from './learningPlan'
import { courseMinutes, courseTimeText } from './learningTime'
import { rolesText } from '../../../staff/roleGates'
import type { LearningState } from './useLearningState'

const and = (words: string[]) => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`)

// A course's Home (LUI L2-L4): what it is and what it needs, how far the learner is and the next step, what wrong answers point to (To review, each
// opening its place), and the exam both ways, the project and the certificate; the time spent (L6) is with the progress.
export function CourseHome({ t, course, done }: { t: LearningState; course: TrainingCourse; done: DoneAction }) {
  const { content, progress } = t
  const curricula = curriculaOf(content, course.id)
  const required = course.requires.flatMap(id => content.courses.filter(c => c.id === id))
  const needs = courseNeeds(content, progress, course)
  const enrolled = t.isEnrolled(course.id)
  const complete = t.isDone(course.id)

  const requires = required.length === 0
    ? 'Nothing: it can be started at once.'
    : and(required.map(r => `${r.title} (${t.isDone(r.id) ? 'complete' : 'not complete'})`))
  const details: Array<[string, string]> = [
    ...(curricula.length ? [['In', curricula.map(c => c.title).join(', ')] as [string, string]] : []),
    ['Length', lengthText(course)],
    ['Requires', requires],
    ...(rolesText(course) ? [['For staff', rolesText(course)] as [string, string]] : []),
  ]

  return (
    <LearningPage page="home" done={done}>
      <LearningSection title="Details and prerequisites">
        <LearningAbout text={course.description} />
        <LearningFacts label={`Details of ${course.title}`} facts={details} />
      </LearningSection>
      <LearningSection title="Progress and Continue">
        {enrolled ? <Progress t={t} course={course} complete={complete} /> : (
          <div className="lrNext">
            <span className="lrNextText">{needs.length ? `Locked: needs ${needsText(needs.map(n => n.title))}.` : 'Enrol to start; your progress is kept as you go.'}</span>
            <button
              type="button" className="lrRowAction" aria-label={`Enrol in ${course.title}`} title={needs.length ? `Needs ${needsText(needs.map(n => n.title))}` : `Enrol in ${course.title}`}
              disabled={needs.length > 0} onClick={() => t.toggleEnrolled(course.id)}
            ><PlusIcon size={18} /></button>
          </div>
        )}
      </LearningSection>
      <ToReview t={t} course={course} />
      <ExamProjectCertificate t={t} course={course} />
    </LearningPage>
  )
}

// The exam both ways, the project's practice, and the certificate once the course is complete (Save as PDF prints it alone).
function ExamProjectCertificate({ t, course }: { t: LearningState; course: TrainingCourse }) {
  const [printing, setPrinting] = useState(false)
  const endPrint = useCallback(() => setPrinting(false), [])
  const project = projectOf(course)
  const practice = homeCounts(course, t.progress).practice
  const completedAt = t.progress.completed[course.id]
  const facts: Array<[string, ReactNode]> = []
  if (course.exams.length > 0) {
    facts.push(['Pre-test', pretestText(course, t.progress)])
    facts.push(['Post-test', posttestText(course, t.progress)])
  }
  if (project) facts.push(['Project', practice[1] > 0 ? `${project.title}: ${practice[0]} of ${practice[1]} practice met` : project.title])
  // a staff role's course lasts its months: then it is recertified by passing the post-test again (L8)
  const by = recertBy(course, t.progress)
  const recert = !by ? '' : by.getTime() <= Date.now() ? ' · recertification due: retake the post-test' : ` · recertify by ${whenText(by)}`
  facts.push(['Certificate', completedAt ? `Earned ${whenText(new Date(completedAt))}${recert}` : 'When the course is complete'])
  const curricula = curriculaOf(t.content, course.id).map(c => c.title)
  return (
    <LearningSection title="Exam, project and certificate">
      <LearningFacts label={`Exam, project and certificate of ${course.title}`} facts={facts} />
      {completedAt && (
        <div className="lrNext">
          <span className="lrNextText">The certificate of {course.title}, in your Portfolio too.</span>
          <button type="button" className="lrRowAction" aria-label={`Save the certificate for ${course.title} as a PDF`} title="Save as PDF" onClick={() => setPrinting(true)}><PrintIcon size={18} /></button>
        </div>
      )}
      {printing && completedAt && <PrintCertificate name={accountDisplayName()} course={course} at={completedAt} curricula={curricula} onDone={endPrint} />}
    </LearningSection>
  )
}

function ToReview({ t, course }: { t: LearningState; course: TrainingCourse }) {
  const items = reviewItems(course, t.progress)
  if (items.length === 0) return null
  return (
    <LearningSection title="To review">
      <LearningList
        label={`To review in ${course.title}`} openLabel={title => `Open ${title}`} Icon={FlagIcon}
        rows={items.map(i => ({ id: i.id, title: i.words, detail: `From ${i.from}, ${whenText(new Date(i.at))} (${i.wrong} wrong)`, badge: i.kind === 'refresh' ? 'Refresh' : 'To review', onOpen: () => t.openAt(i.path) }))}
      />
      <p className="lrEmpty">Each stays here until the answers that point to it are right again (an article’s, in its exercises). To refresh: an article the pre-test found partly known.</p>
    </LearningSection>
  )
}

function Progress({ t, course, complete }: { t: LearningState; course: TrainingCourse; complete: boolean }) {
  const counts = homeCounts(course, t.progress)
  const step = nextStep(course, t.progress)
  const facts: Array<[string, string]> = []
  const add = (label: string, [got, of]: [number, number], word: string) => { if (of > 0) facts.push([label, `${got} of ${of} ${word}`]) }
  add('Articles', counts.articles, `done${counts.articlesTestedOut ? ` (${counts.articlesTestedOut} tested out)` : ''}`)
  add('Quizzes', counts.quizzes, `passed${counts.lessonsTestedOut ? ` (${counts.lessonsTestedOut} ${counts.lessonsTestedOut === 1 ? 'lesson' : 'lessons'} tested out)` : ''}`)
  add('Tests', counts.tests, 'passed')
  add('Practice', counts.practice, 'met')
  facts.push(['Done', `${coursePercent(course, t.progress)}%`])
  facts.push(['Time', courseTimeText(courseMinutes(t.progress, course.id))])
  return (
    <>
      <LearningFacts label={`Progress in ${course.title}`} facts={facts} />
      {complete
        ? <p className="lrEmpty">The course is complete.</p>
        : step
          ? (
            <div className="lrNext">
              <span className="lrNextText">Next: <b>{step.words}</b></span>
              <button type="button" className="lrRowAction" aria-label={`Continue ${course.title}`} title={`Continue: ${step.words}`} onClick={() => t.goTo(step)}><PlayIcon size={18} /></button>
            </div>
          )
          : <p className="lrEmpty">Everything in it is done: mark the course complete above.</p>}
    </>
  )
}
