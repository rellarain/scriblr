import { useCallback, useEffect, useMemo, useState } from 'react'
import type { TrainingCourse } from '../api/types'
import { announceProjectsChanged, createProject, shelveProject } from '../api/projectsApi'
import { accountDisplayName, loadAccount, useAccount } from '../account/accountStore'
import { loadLearning, useLearning } from '../assets/Interfaces/learning/learningStore'
import { curriculaOf } from '../assets/Interfaces/learning/learningContent'
import { useStoredState } from '../assets/Interfaces/writer/storage'
import { useSettings } from '../settings/settingsStore'
import { roleVars } from '../schedule/roleCalendar'
import type { NoticeOpen } from '../notifications/notices'
import {
  PLACEMENTS_KEY, ROLE_OF_SERVICE, SERVICE_WORD, assessmentRows, builtRows, certificates, courseRows, freeShelves, weeklyTime,
  type BuiltRow, type Placements,
} from './portfolioRows'
import CourseShelf from './CourseShelf'
import { CertificateSheet, PrintCertificate } from './Certificate'
import { hoursText } from '../assets/Interfaces/learning/learningTime'
import '../feedback/feedback.scss'
import '../schedule/roleSchedule.scss'
import './portfolio.scss'

// UUI Account › Portfolio (U7): learning progress only (the books are on the Writer's shelves). What each course built, the courses and how far
// along each is, the quizzes, tests and exams with their latest scores, a certificate for each course finished, and the work done each week. A
// writing course's project takes an empty shelf when the course is complete; with none free, the course-shelf dialog asks what to do.

const today = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const shortDate = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
const KIND_WORD = { quiz: 'Quiz', test: 'Test', exam: 'Exam' } as const
const open = (detail: NoticeOpen) => window.dispatchEvent(new CustomEvent<NoticeOpen>('scriblr:open-notice', { detail }))

// Course projects being given a shelf now (the effect can run twice before the first answer is back).
const placing = new Set<string>()

function BuiltCard({ row, waiting, onFind }: { row: BuiltRow; waiting: boolean; onFind: () => void }) {
  const writing = row.service === 'writer'
  const chip = row.state === 'placed' ? 'On a shelf' : row.state === 'cleared' ? 'Cleared' : row.state === 'pending' ? 'Waiting for a shelf' : row.completeAt ? 'Complete' : 'In Portfolio'
  const from = <>From <b>{row.course.title}</b> ({SERVICE_WORD[row.service]})</>
  const note = row.state === 'placed' ? <>{from}, complete {shortDate(row.completeAt ?? '')}. Now on a shelf of your Writer.</>
    : row.state === 'cleared' ? <>{from}, complete {shortDate(row.completeAt ?? '')}. Its project was cleared; the course and its scores stay here.</>
    : row.state === 'pending' ? <>{from}, complete {shortDate(row.completeAt ?? '')}. It takes one of your shelves{waiting ? ' when you decide' : ''}.</>
    : writing ? <>{row.courseProjectId ? 'A Writer project' : 'A project shelf'} {from}: {row.done} of {row.total} practice met. When the course is complete it takes one of your shelves.</>
    : row.service === 'reader' ? <>An annotated copy {from}: {row.done} of {row.total} practice met.</>
    : <>{from}: {row.done} of {row.total} practice met.</>
  return (
    <li className="pfBuilt" style={roleVars(ROLE_OF_SERVICE[row.service])}>
      <div className="pfBuiltHead"><b>{row.project.title}</b><span className={`pfChip${row.state === 'placed' ? ' pfChip--on' : ''}`}>{chip}</span></div>
      <span className="pfShelf" aria-hidden="true">
        {Array.from({ length: Math.max(1, row.total) }, (_, i) => <i key={i} className={i < row.done || row.state === 'placed' ? 'pfSpine--done' : undefined} />)}
      </span>
      <span className="fbMuted">{note}</span>
      <span className="pfButtons">
        {(row.state === 'placed' ? row.projectId : row.state !== 'cleared' && writing ? row.courseProjectId : null) && (
          <button type="button" className="fbIconBtn" onClick={() => open({ page: 'writer', target: (row.state === 'placed' ? row.projectId : row.courseProjectId) ?? '', label: row.project.title })}>Open in the Writer</button>
        )}
        {row.state === 'pending' && <button type="button" className="fbIconBtn fbIconBtn--primary" onClick={onFind}>Find it a shelf</button>}
        {(row.state === 'building' || (!writing && row.completeAt)) && (
          <button type="button" className="fbIconBtn" onClick={() => open({ page: 'learning', target: row.course.id, label: row.course.title })}>Open the course</button>
        )}
      </span>
    </li>
  )
}

export default function Portfolio() {
  const { account } = useAccount()
  const learning = useLearning()
  const settings = useSettings()
  const [placements, setPlacements] = useStoredState<Placements>(PLACEMENTS_KEY, {})
  const [asking, setAsking] = useState<string | null>(null)
  const [later, setLater] = useState<Set<string>>(() => new Set())
  const [viewing, setViewing] = useState<{ course: TrainingCourse; at: string } | null>(null)
  const [printing, setPrinting] = useState<{ course: TrainingCourse; at: string } | null>(null)
  useEffect(() => { void loadLearning() }, [])
  useEffect(() => { void loadAccount() }, [])

  const t = learning.training
  const training = t && t.content && Array.isArray(t.content.courses) && t.progress && t.progress.completed ? t : null
  const built = useMemo(() => (training ? builtRows(training, placements && typeof placements === 'object' ? placements : {}) : []), [training, placements])
  const courses = useMemo(() => (training ? courseRows(training) : []), [training])
  const exams = useMemo(() => (training ? assessmentRows(training) : []), [training])
  const certs = useMemo(() => (training ? certificates(training) : []), [training])
  const now = today()
  const weeks = useMemo(() => (training ? weeklyTime(training, now) : []), [training, now])

  const record = useCallback((projectId: string, to: string | null) => {
    setPlacements(prev => ({ ...(prev && typeof prev === 'object' ? prev : {}), [projectId]: { projectId: to, at: new Date().toISOString() } }))
  }, [setPlacements])

  // A finished writing course's project takes a free shelf at once; with none free (or when the backend refuses), the dialog asks. While the
  // dialog is open it has the say (a step up frees shelves while it is still placing the project).
  const pending = built.filter(r => r.state === 'pending')
  const pendingKey = pending.map(r => r.project.id).join()
  useEffect(() => {
    if (!settings.loaded || !account || pending.length === 0 || asking !== null) return
    let free = freeShelves(account)
    for (const row of pending) {
      const id = row.project.id
      if (placing.has(id)) continue
      if (free > 0) {
        free -= 1
        placing.add(id)
        // the Writer project made at enrolment takes the shelf (a course taken before L5 gets one made now)
        void (row.courseProjectId ? shelveProject(row.courseProjectId) : createProject(row.project.title))
          .then(made => { record(id, made.projectId); announceProjectsChanged(); return loadAccount(true) })
          .catch(() => { if (!later.has(id)) setAsking(a => a ?? id) })
          .finally(() => { placing.delete(id) })
      } else if (!later.has(id)) {
        setAsking(a => a ?? id)
        break
      }
    }
  }, [settings.loaded, account, pendingKey, later, record, asking])  // eslint-disable-line react-hooks/exhaustive-deps

  const endPrint = useCallback(() => setPrinting(null), [])
  useEffect(() => {
    if (!viewing) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setViewing(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [viewing])

  const askingRow = built.find(r => r.project.id === asking && r.state === 'pending') ?? null
  const totalMinutes = weeks.reduce((n, w) => n + w.minutes, 0)
  const most = Math.max(60, ...weeks.map(w => w.minutes))
  const curriculaNames = (course: TrainingCourse) => (training ? curriculaOf(training.content, course.id).map(c => c.title) : [])
  const name = accountDisplayName()

  if (learning.status === 'error' && !training) return <p className="fbError" role="alert">{learning.error ?? 'Learning could not be read.'}</p>
  if (!training) return <p className="fbMuted">Reading your learning…</p>

  return (
    <div className="pfPortfolio fbScope">
      <section className="pfSec" aria-labelledby="pf-built">
        <h3 id="pf-built" className="fbLabel">What your courses built</h3>
        {built.length === 0
          ? <p className="fbMuted">Nothing yet: a course’s project shows here once you enrol in it.</p>
          : <ul className="pfBuiltList">{built.map(row => <BuiltCard key={`${row.course.id}:${row.project.id}`} row={row} waiting={later.has(row.project.id)} onFind={() => setAsking(row.project.id)} />)}</ul>}
      </section>

      <div className="pfGrid">
        <div className="pfCol">
          <section className="pfSec" aria-labelledby="pf-courses">
            <h3 id="pf-courses" className="fbLabel">Courses</h3>
            {courses.length === 0 ? <p className="fbMuted">You are not enrolled in a course.</p> : (
              <table className="pfTable">
                <thead><tr><th scope="col">Course</th><th scope="col">How far</th><th scope="col" className="pfNum">Done</th><th scope="col" className="pfNum">Time</th></tr></thead>
                <tbody>
                  {courses.map(c => (
                    <tr key={c.course.id} style={roleVars(ROLE_OF_SERVICE[c.service])}>
                      <td><span className="pfRole"><span className="rsDot" aria-hidden="true" />{c.course.title}</span></td>
                      <td><span className="rsMeter" role="img" aria-label={`${c.pct}%`}><i style={{ width: `${c.pct}%` }} /></span></td>
                      <td className="pfNum">{c.completeAt ? 'complete' : c.text.replace(/ complete$/, '')}</td>
                      <td className="pfNum">{hoursText(c.minutes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <section className="pfSec" aria-labelledby="pf-exams">
            <h3 id="pf-exams" className="fbLabel">Exams</h3>
            {exams.length === 0 ? <p className="fbMuted">No quiz, test or exam taken yet.</p> : (
              <table className="pfTable">
                <thead><tr><th scope="col">Quiz, test or exam</th><th scope="col">Course</th><th scope="col" className="pfNum">Score</th><th scope="col" className="pfNum">When</th></tr></thead>
                <tbody>
                  {exams.map(x => (
                    <tr key={x.id}>
                      <td>{KIND_WORD[x.kind]}: {x.title}</td>
                      <td>{x.course}</td>
                      <td className="pfNum">{x.score}% · {x.passed ? 'passed' : 'not passed'}</td>
                      <td className="pfNum">{shortDate(x.at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="fbMuted">Each one’s latest attempt.</p>
          </section>
        </div>

        <div className="pfCol">
          <section className="pfSec" aria-labelledby="pf-certs">
            <h3 id="pf-certs" className="fbLabel">Certificates</h3>
            {certs.length === 0 ? <p className="fbMuted">A certificate shows here for each course you finish.</p> : (
              <ul className="pfCerts">
                {certs.map(c => (
                  <li key={c.course.id} className="pfCertRow">
                    <span><b>{c.course.title}</b> · {shortDate(c.at)}</span>
                    <span className="pfButtons">
                      <button type="button" className="fbIconBtn" aria-label={`View the certificate for ${c.course.title}`} onClick={() => setViewing(c)}>View</button>
                      <button type="button" className="fbIconBtn" aria-label={`Save the certificate for ${c.course.title} as a PDF`} onClick={() => setPrinting(c)}>Save as PDF</button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="pfSec" aria-labelledby="pf-weeks">
            <div className="pfSecHead">
              <h3 id="pf-weeks" className="fbLabel">Learning by week</h3>
              <span className="fbMuted">{hoursText(totalMinutes)} over {weeks.length} weeks · {hoursText(weeks[weeks.length - 1]?.minutes ?? 0)} this week</span>
            </div>
            <div className="pfWeeks" style={roleVars('learning')} role="img" aria-label={`Hours learned each week for ${weeks.length} weeks: ${weeks.map(w => Math.round(w.minutes / 6) / 10).join(', ')}`}>
              {weeks.map(w => (
                <div key={w.week} className="pfWeek">
                  <i style={{ height: `${Math.round((w.minutes / most) * 100)}%` }} />
                  <span>{shortDate(w.week)}</span>
                </div>
              ))}
            </div>
            <p className="fbMuted">Time learning, counted in 10-minute blocks with activity: on Learning’s pages and in its checks, and in a course’s project in the Writer.</p>
          </section>
          <p className="fbMuted">Books you write are not here: their progress is on their shelf in the Writer. Learning itself is finished in phase 2; Portfolio reads what Learning keeps today.</p>
        </div>
      </div>

      {askingRow && (
        <CourseShelf
          row={askingRow}
          account={account}
          onPlaced={projectId => { record(askingRow.project.id, projectId); setAsking(null) }}
          onLater={() => { setLater(s => new Set(s).add(askingRow.project.id)); setAsking(null) }}
        />
      )}

      {viewing && (
        <div className="pfScrim" onMouseDown={e => { if (e.target === e.currentTarget) setViewing(null) }}>
          <div className="pfDialog pfDialog--cert" role="dialog" aria-modal="true" aria-label={`The certificate for ${viewing.course.title}`}>
            <CertificateSheet name={name} course={viewing.course} at={viewing.at} curricula={curriculaNames(viewing.course)} />
            <div className="pfDialogFoot">
              <span />
              <span className="pfButtons">
                <button type="button" className="fbIconBtn" onClick={() => setPrinting(viewing)}>Save as PDF</button>
                <button type="button" className="fbIconBtn fbIconBtn--primary" onClick={() => setViewing(null)}>Close</button>
              </span>
            </div>
          </div>
        </div>
      )}
      {printing && (
        <PrintCertificate name={name} course={printing.course} at={printing.at} curricula={curriculaNames(printing.course)} onDone={endPrint} />
      )}
    </div>
  )
}
