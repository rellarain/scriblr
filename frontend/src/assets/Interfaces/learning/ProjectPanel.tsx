import { useEffect } from 'react'
import type { TrainingCourse, TrainingPractice } from '../../../api/types'
import { BookOpenIcon, PencilIcon, PlusIcon, RestoreIcon, TypewriterIcon } from '../../icons'
import { useReader } from '../reader/readerStore'
import { LearningAbout, LearningEmpty, LearningList } from './LearningPage'
import { curriculaOf, practicesOf, projectOf } from './learningContent'
import { itemNeeds, needsText } from './learningPlan'
import { checkPractice, enrol, setBook, useLearning } from './learningStore'
import { describeCheck } from './practiceChecks'
import type { LearningState } from './useLearningState'

// A course's project (LUI L5): every article's practice, checked on the learner's course project. A writing course's project is a Writer project made
// when the learner enrolled (it takes a shelf once the course is complete: UUI U7); a reading course's practice is checked on a book of the
// learner's Reader, the one chosen here. Learning checks the practice when the Project or an article's Practice opens, and again on Check again;
// a practice whose checks are all met is done.

const openPage = (page: 'writer' | 'reader', target: string, label: string) =>
  window.dispatchEvent(new CustomEvent('scriblr:open-notice', { detail: { page, target, label } }))

export const serviceOfCourse = (t: LearningState, course: TrainingCourse) => curriculaOf(t.content, course.id)[0]?.service ?? 'user'

// Check the course's practice when it opens (for a course enrolled in), once a course.
function useChecked(t: LearningState, course: TrainingCourse) {
  const enrolled = t.isEnrolled(course.id)
  useEffect(() => { if (enrolled && practicesOf(course).length > 0) void checkPractice(course.id) }, [course.id, enrolled])  // eslint-disable-line react-hooks/exhaustive-deps
  return useLearning().practice[course.id] ?? null
}

// Where the practice is checked: the Writer project (Open it in the Writer) or the book chosen in the Reader.
function Workplace({ t, course }: { t: LearningState; course: TrainingCourse }) {
  const service = serviceOfCourse(t, course)
  const project = projectOf(course)
  const projectId = t.progress.projects[course.id]
  const reader = useReader()
  if (!t.isEnrolled(course.id)) return <p className="lrEmpty">Enrol to get the course project: its practice is checked on it.</p>
  if (service === 'writer' && project) {
    if (!projectId) {
      return (
        <div className="lrNext">
          <span className="lrNextText">{project.title}: the Writer project for this course’s practice. It takes no shelf until the course is complete.</span>
          <button type="button" className="lrRowAction" aria-label={`Make ${project.title}`} title="Make the project" onClick={() => { void enrol(course.id) }}><PlusIcon size={18} /></button>
        </div>
      )
    }
    return (
      <div className="lrNext">
        <span className="lrNextText"><b>{project.title}</b>: a Writer project made when you enrolled; it takes a shelf when the course is complete.</span>
        <button type="button" className="lrRowAction" aria-label={`Open ${project.title} in the Writer`} title="Open the project in the Writer" onClick={() => openPage('writer', projectId, project.title)}><TypewriterIcon size={18} /></button>
      </div>
    )
  }
  if (service === 'reader') {
    const held = (reader.reader?.holdings ?? []).filter(h => h.status === 'active')
    const books = [...new Map(held.map(h => [h.bookId, reader.bookById(h.bookId)?.title ?? h.bookId])).entries()]
    const bookId = t.progress.books[course.id] ?? ''
    return (
      <div className="lrNext">
        <label className="lrNextText">
          The book your practice is checked on (its notes and highlights){' '}
          <select className="lrSelect" aria-label="The book your practice is on" value={bookId} onChange={e => { if (e.target.value) void setBook(course.id, e.target.value) }}>
            <option value="">{books.length ? 'Choose a book…' : 'No book in your Reader yet'}</option>
            {books.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
          </select>
        </label>
        <button type="button" className="lrRowAction" aria-label="Open the Reader" title="Open the book in the Reader" onClick={() => openPage('reader', bookId, 'Open the Reader')}><BookOpenIcon size={18} /></button>
      </div>
    )
  }
  return null
}

export function ProjectPanel({ t, course }: { t: LearningState; course: TrainingCourse }) {
  const results = useChecked(t, course)
  const placed = practicesOf(course)
  const enrolled = t.isEnrolled(course.id)
  useReaderLoaded(serviceOfCourse(t, course) === 'reader')
  return (
    <>
      {course.projects[0] && <LearningAbout text={course.projects[0].description} />}
      <Workplace t={t} course={course} />
      {placed.length === 0
        ? <LearningEmpty>No practice yet.</LearningEmpty>
        : <LearningList
          label={`Practice of ${course.title}`} openLabel={title => `Open ${title}`} Icon={PencilIcon}
          rows={placed.map(p => {
            const needs = itemNeeds(course, t.progress, p.lesson.id)
            const result = results?.[p.practice.id]
            const met = result ? result.checks.filter(c => c.met).length : 0
            const checks = p.practice.checks.length
            const state = t.isDone(p.practice.id) ? 'Met' : result ? 'Not yet' : undefined
            return {
              id: p.practice.id, title: p.article.title, about: p.practice.text,
              detail: needs.length ? `Needs: ${needsText(needs)}` : `${p.lesson.title} · ${result ? `${met} of ${checks} ${checks === 1 ? 'check' : 'checks'} met` : `${checks} ${checks === 1 ? 'check' : 'checks'}`}`,
              badge: enrolled ? state : undefined,
              locked: needs.length ? `Locked: needs ${needsText(needs)}` : undefined,
              onOpen: () => t.openArticleIn(course.id, p.module.id, p.lesson.id, p.article.id),
            }
          })}
        />}
      {enrolled && placed.length > 0 && (
        <div className="lrCheckBar">
          <button type="button" className="lrRowAction" aria-label="Check the practice again" title="Check the practice on the project again" onClick={() => { void checkPractice(course.id) }}><RestoreIcon size={18} /></button>
          <span className="lrCheckAbout">Checked on the project as you work; a practice whose checks are all met is done.</span>
        </div>
      )}
    </>
  )
}

// The Reader's library is read for a reading course's book list.
function useReaderLoaded(on: boolean) {
  const reader = useReader()
  useEffect(() => { if (on && reader.status === 'idle') void reader.reload() }, [on, reader.status])  // eslint-disable-line react-hooks/exhaustive-deps
}

// An article's practice: the task's checks, each with how much the project has of what it needs and whether that is met, and where to work on it.
export function PracticeChecks({ t, course, practice, articleTitle }: { t: LearningState; course: TrainingCourse; practice: TrainingPractice; articleTitle: string }) {
  const results = useChecked(t, course)
  const result = results?.[practice.id]
  useReaderLoaded(serviceOfCourse(t, course) === 'reader')
  return (
    <>
      <ul className="lrList" aria-label={`Checks of the practice of ${articleTitle}`}>
        {practice.checks.map(c => {
          const r = result?.checks.find(x => x.id === c.id)
          return (
            <li key={c.id} className="lrRow lrRow--static">
              <span className="lrRowText lrRowText--static lrRowText--grow">
                <span className="lrRowTitle">{describeCheck(c)}</span>
                {r && <span className="lrRowDetail">{r.have} of {r.need} on the project</span>}
              </span>
              {r && <span className="lrBadge">{r.met ? 'Met' : 'Not yet'}</span>}
            </li>
          )
        })}
      </ul>
      <Workplace t={t} course={course} />
      {t.isEnrolled(course.id) && (
        <div className="lrCheckBar">
          <button type="button" className="lrRowAction" aria-label="Check the practice again" title="Check the practice on the project again" onClick={() => { void checkPractice(course.id) }}><RestoreIcon size={18} /></button>
          <span className="lrCheckAbout">{t.isDone(practice.id) ? 'Every check is met: the practice is done.' : 'Checked on the project as you work.'}</span>
        </div>
      )}
    </>
  )
}

