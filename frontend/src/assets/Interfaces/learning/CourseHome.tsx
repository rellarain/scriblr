import type { TrainingCourse } from '../../../api/types'
import { FlagIcon, PlayIcon, PlusIcon } from '../../icons'
import { LearningAbout, LearningFacts, LearningList, LearningPage, LearningSection, type DoneAction } from './LearningPage'
import { whenText } from './LearningCheck'
import { reviewItems } from './learningSitting'
import { curriculaOf } from './learningContent'
import { courseNeeds, coursePercent, homeCounts, lengthText, needsText, nextStep } from './learningPlan'
import type { LearningState } from './useLearningState'

const and = (words: string[]) => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`)

// A course's Home (LUI L2, L3): what it is and what it needs, how far the learner is and the next step, and what wrong answers point to (To review,
// each opening its place). The exam's and project's results and the certificate, and the time spent, join it in their slices (L4 to L6).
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
    </LearningPage>
  )
}

function ToReview({ t, course }: { t: LearningState; course: TrainingCourse }) {
  const items = reviewItems(course, t.progress)
  if (items.length === 0) return null
  return (
    <LearningSection title="To review">
      <LearningList
        label={`To review in ${course.title}`} openLabel={title => `Open ${title}`} Icon={FlagIcon}
        rows={items.map(i => ({ id: i.id, title: i.words, detail: `From ${i.from}, ${whenText(new Date(i.at))} (${i.wrong} wrong)`, onOpen: () => t.openAt(i.path) }))}
      />
      <p className="lrEmpty">Each stays here until the answers that point to it are right again (an article’s, in its exercises).</p>
    </LearningSection>
  )
}

function Progress({ t, course, complete }: { t: LearningState; course: TrainingCourse; complete: boolean }) {
  const counts = homeCounts(course, t.progress)
  const step = nextStep(course, t.progress)
  const facts: Array<[string, string]> = []
  const add = (label: string, [got, of]: [number, number], word: string) => { if (of > 0) facts.push([label, `${got} of ${of} ${word}`]) }
  add('Articles', counts.articles, 'done')
  add('Quizzes', counts.quizzes, 'passed')
  add('Tests', counts.tests, 'passed')
  add('Practice', counts.practice, 'met')
  facts.push(['Done', `${coursePercent(course, t.progress)}%`])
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
