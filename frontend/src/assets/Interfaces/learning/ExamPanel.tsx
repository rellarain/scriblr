import { useState } from 'react'
import type { TrainingCourse, TrainingProgress } from '../../../api/types'
import { ChevronLeftIcon, ForwardIcon, PlayIcon } from '../../icons'
import { LearningAbout, LearningEmpty, RowDetail } from './LearningPage'
import { LearningCheck, whenText } from './LearningCheck'
import { assessmentResult, resultText } from './learningContent'
import { postOpen, pretestDue, restLeft, restLeftText } from './learningPlan'
import { recordPretest } from './learningStore'
import { nextTryAt } from './learningSitting'
import type { LearningState } from './useLearningState'

// The course's exam, taken both ways (LUI L4): the pre-test, once, before the first article (or skipped), and the post-test, once the rest of the
// course is complete. Each sitting is drawn from the test bank, at least one question an article.

// What the pre-test did, or that it is due or past.
export function pretestText(course: TrainingCourse, progress: TrainingProgress): string {
  const pre = progress.pretests[course.id]
  if (pre?.skipped) return `Skipped, ${whenText(new Date(pre.at))}.`
  if (pre) {
    const refreshed = pre.refresh.filter(id => progress.review[id]?.kind !== 'refresh').length
    const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
    return `${whenText(new Date(pre.at))}: ${n(pre.testedOut.length, 'article', 'articles')} tested out, ${pre.refresh.length} to refresh${refreshed ? ` (${refreshed} refreshed since)` : ''}.`
  }
  if (pretestDue(course, progress)) return 'Answer what you know before the first article, and test out of those articles.'
  return 'Not taken: it comes before the first article.'
}

// How the post-test stands: when it opens, how it went, or when the next try opens.
export function posttestText(course: TrainingCourse, progress: TrainingProgress): string {
  const exam = course.exams[0]
  if (!exam) return ''
  const result = assessmentResult(progress, exam.id)
  if (result.passed) return `Passed: ${resultText(result).replace(', passed', '')}.`
  if (!postOpen(course, progress)) return `Opens when the rest is complete: ${restLeftText(restLeft(course, progress))}.`
  const next = nextTryAt(course, progress, exam.id)
  if (next) return `${resultText(result)}. The next try opens ${whenText(next)}.`
  return result.attempts > 0 ? `Open: ${resultText(result)}.` : 'Open: everything else is complete.'
}

export function ExamPanel({ t, course }: { t: LearningState; course: TrainingCourse }) {
  const [taking, setTaking] = useState<'pretest' | 'posttest' | null>(null)
  const exam = course.exams[0]
  if (!exam) return <LearningEmpty>No exam yet.</LearningEmpty>
  const { content, progress } = t
  if (taking) {
    const title = taking === 'pretest' ? 'The pre-test' : 'The post-test'
    return (
      <section className="lrQuiz" aria-label={title}>
        <div className="lrQuizHead">
          <button type="button" className="lrRowAction" aria-label="Back" title="Back" onClick={() => setTaking(null)}><ChevronLeftIcon size={18} /></button>
          <h4 className="lrQuizTitle">{title}: {exam.title}</h4>
        </div>
        <LearningAbout text={exam.description} />
        <LearningCheck key={taking} content={content} course={course} progress={progress} assessment={exam} kind="exam" mode={taking} />
      </section>
    )
  }
  const due = pretestDue(course, progress) && t.isEnrolled(course.id)
  const open = postOpen(course, progress)
  const next = nextTryAt(course, progress, exam.id)
  const result = assessmentResult(progress, exam.id)
  return (
    <>
      <LearningAbout text={exam.description} />
      <ul className="lrList" aria-label={`The exam of ${course.title}`}>
        <li className="lrRow">
          <span className="lrRowText lrRowText--static lrRowText--grow">
            <span className="lrRowTitle">The pre-test</span>
            <RowDetail detail={pretestText(course, progress)} />
          </span>
          {due && (
            <>
              <button type="button" className="lrRowAction" aria-label="Take the pre-test" title="Take the pre-test" onClick={() => setTaking('pretest')}><PlayIcon size={18} /></button>
              <button type="button" className="lrRowAction" aria-label="Skip the pre-test" title="Skip the pre-test: learn every article" onClick={() => { void recordPretest(course.id, { skip: true }) }}><ForwardIcon size={18} /></button>
            </>
          )}
        </li>
        <li className="lrRow">
          <span className="lrRowText lrRowText--static lrRowText--grow">
            <span className="lrRowTitle">The post-test</span>
            <RowDetail detail={`Pass mark ${exam.passMark}% · ${posttestText(course, progress)}`} />
          </span>
          {!result.passed && (
            <button
              type="button" className="lrRowAction" aria-label="Take the post-test"
              title={!open ? 'Opens when the rest of the course is complete' : next ? `The next try opens ${whenText(next)}` : 'Take the post-test'}
              disabled={!open || !!next || !t.isEnrolled(course.id)} onClick={() => setTaking('posttest')}
            ><PlayIcon size={18} /></button>
          )}
        </li>
      </ul>
    </>
  )
}
