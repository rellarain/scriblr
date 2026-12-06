import { useEffect, useRef, useState } from 'react'
import type { AccountView, ProjectOverview } from '../api/types'
import { announceProjectsChanged, createProject, deleteProject, getProjectsOverview, shelveProject } from '../api/projectsApi'
import { exportFile } from '../api/export'
import { loadAccount, setAccountPlan } from '../account/accountStore'
import { limitsOf, planName } from '../lib/plans'
import { moreShelves, type BuiltRow } from './portfolioRows'

// A writing course is complete and its project needs a shelf, but every shelf holds a project (UUI U7, the UUICourseShelf board): clear a shelf
// (its project is deleted; export it first to keep a copy), clear the course project (the course, its scores and its certificate stay), or buy
// another shelf (a Writer step up; no charge in this version). Decide later leaves the project waiting in Portfolio.

type Choice = 'clear' | 'drop' | 'more'
interface Shelf { projectId: string; title: string; words: number; updatedAt: string }

const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
// The projects on a shelf (a course project not shelved yet takes none).
const shelvesOf = (list: ProjectOverview[]): Shelf[] => list.filter(p => p.index.shelved !== false).map(p => ({
  projectId: p.index.projectId,
  title: p.index.title || 'Untitled project',
  words: Object.values(p.progress ?? {}).reduce((sum, b) => sum + (b?.words?.done ?? 0), 0),
  updatedAt: p.index.updatedAt,
}))
const message = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback)

export default function CourseShelf({ row, account, onPlaced, onLater }: {
  row: BuiltRow
  account: AccountView | null
  // The project the course project became (null: it was cleared).
  onPlaced: (projectId: string | null) => void
  onLater: () => void
}) {
  const [shelves, setShelves] = useState<Shelf[] | null>(null)
  const [choice, setChoice] = useState<Choice>('clear')
  const [picked, setPicked] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const first = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let live = true
    getProjectsOverview()
      .then(list => { if (live) { const s = shelvesOf(Array.isArray(list) ? list : []); setShelves(s); setPicked(p => p || s[0]?.projectId || ''); if (!s.length) setChoice('more') } })
      .catch(() => { if (live) { setShelves([]); setChoice('more') } })
    return () => { live = false }
  }, [])
  useEffect(() => { first.current?.focus() }, [shelves])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onLater() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onLater])

  const title = row.project.title
  const next = account ? moreShelves(account.plan) : null
  const target = shelves?.find(s => s.projectId === picked) ?? null
  const shelfCount = account?.limits.shelves ?? shelves?.length ?? 0

  const place = async () => {
    const made = await (row.courseProjectId ? shelveProject(row.courseProjectId) : createProject(title))
    onPlaced(made.projectId)
    announceProjectsChanged()
    await loadAccount(true)
  }
  const go = async () => {
    setBusy(true)
    setError(null)
    try {
      if (choice === 'drop') {
        // the course project is cleared: deleted from the Writer (the course, its scores and its certificate stay)
        if (row.courseProjectId) { await deleteProject(row.courseProjectId).catch(() => undefined); announceProjectsChanged() }
        onPlaced(null)
      }
      else if (choice === 'clear') {
        if (!target) throw new Error('Choose the shelf to clear.')
        await deleteProject(target.projectId)
        announceProjectsChanged()
        await place()
      } else {
        if (!next) throw new Error('Your plan is at the top step.')
        const refused = await setAccountPlan(next)
        if (refused) throw new Error(refused)
        await place()
      }
    } catch (e) {
      setError(message(e, 'That could not be done.'))
      setBusy(false)
    }
  }
  const keepCopy = async () => {
    if (!target) return
    setError(null)
    try {
      await exportFile(target.projectId, { scope: 'project', format: 'json' }, `${target.title}.json`)
    } catch (e) {
      setError(message(e, 'The export could not be made.'))
    }
  }

  const action = choice === 'clear' ? `Clear ${target?.title ?? 'the shelf'}` : choice === 'drop' ? `Clear ${title}` : next ? `Step up to ${planName(next)}` : 'Step up'
  const noShelves = shelves !== null && shelves.length === 0

  return (
    <div className="pfScrim">
      <div className="pfDialog" role="dialog" aria-modal="true" aria-label={`${row.course.title} is complete`}>
        <h3 className="pfDialogHead">{row.course.title} is complete</h3>
        <p>
          Its project, <b>{title}</b>, takes an empty shelf now.{' '}
          {shelfCount ? `All ${shelfCount} of your shelves hold projects, so choose:` : 'Your plan has no project shelves, so choose:'}
        </p>
        <fieldset className="pfChoices">
          <legend className="fbLabel">What to do</legend>
          <div className={`pfChoice${choice === 'clear' ? ' pfChoice--on' : ''}`}>
            <label className="pfChoiceHead">
              <input ref={first} type="radio" name="pfShelf" checked={choice === 'clear'} disabled={noShelves} onChange={() => setChoice('clear')} />
              <b>Clear a shelf</b>
            </label>
            {choice === 'clear' && shelves && shelves.length > 0 && (
              <div className="pfChoiceBody">
                <select className="fbSelect" aria-label="The shelf to clear" value={picked} onChange={e => setPicked(e.target.value)}>
                  {shelves.map(s => (
                    <option key={s.projectId} value={s.projectId}>{`${s.title} · ${s.words.toLocaleString()} words · last written ${shortDate(s.updatedAt)}`}</option>
                  ))}
                </select>
                <span className="fbMuted">
                  The project on it is deleted. <button type="button" className="pfLink" onClick={() => { void keepCopy() }}>Export it first</button> to keep a copy.
                </span>
              </div>
            )}
            {noShelves && <span className="fbMuted pfChoiceBody">No project is on a shelf.</span>}
          </div>
          <div className={`pfChoice${choice === 'drop' ? ' pfChoice--on' : ''}`}>
            <label className="pfChoiceHead">
              <input type="radio" name="pfShelf" checked={choice === 'drop'} onChange={() => setChoice('drop')} />
              <b>Clear the course project</b>
            </label>
            <span className="fbMuted pfChoiceBody">{title} is deleted. The course, its scores and its certificate stay in Portfolio.</span>
          </div>
          <div className={`pfChoice${choice === 'more' ? ' pfChoice--on' : ''}`}>
            <label className="pfChoiceHead">
              <input type="radio" name="pfShelf" checked={choice === 'more'} disabled={!next} onChange={() => setChoice('more')} />
              <b>Buy another shelf</b>
            </label>
            <span className="fbMuted pfChoiceBody">
              {next
                ? <>Step up to <b>{planName(next)}</b>: {limitsOf(next).shelves} shelves, and more maps, characters and items a project. No charge in this version.</>
                : 'Your plan is at the top step.'}
            </span>
          </div>
        </fieldset>
        {error && <p className="fbError" role="alert">{error}</p>}
        <div className="pfDialogFoot">
          <span className="fbMuted">Decide later and the project waits in Portfolio.</span>
          <span className="pfButtons">
            <button type="button" className="fbIconBtn" disabled={busy} onClick={onLater}>Decide later</button>
            <button type="button" className="fbIconBtn fbIconBtn--primary" disabled={busy || shelves === null || (choice === 'clear' && !target) || (choice === 'more' && !next)} onClick={() => { void go() }}>
              {action}
            </button>
          </span>
        </div>
      </div>
    </div>
  )
}
