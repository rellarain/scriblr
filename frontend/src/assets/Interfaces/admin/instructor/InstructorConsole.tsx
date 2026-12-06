import { useEffect, useState } from 'react'
import { BarChartIcon, PencilIcon, RedoIcon } from '../../../icons'
import { SaveCluster } from '../../../../components/SaveCluster'
import { setAutosaveMode, useSettings } from '../../../../settings/settingsStore'
import { autosaveModeOf } from '../../../../theme/types'
import { useStaff } from '../../../../feedback/staffStore'
import { loadRoster, useRoster } from '../../../../staff/rosterStore'
import { useLearning } from '../../learning/learningStore'
import { CourseFigures } from './CourseFigures'
import { find } from './instructorModel'
import { InstructorEditor } from './InstructorEditor'
import { InstructorTree } from './InstructorTree'
import { useInstructor } from './useInstructor'
import './instructor.scss'

// AUI > Instructor: where the Learning courses are written. The courses as a tree (each curriculum with its courses, then the courses that are in none,
// and under a course its modules, lessons, exercises, quizzes, tests, projects and exams) and, beside it, the open item to edit. Edits save the way the
// Writer's do: the Save button, and autosave when the user has turned it on. Learning shows what is saved. Write is the editor; Figures (LUI L7) the
// open course's question statistics, progress and qualified helpers. Only an instructor (the Office roster) writes courses: acting as someone who
// is not one, the console says so (the server refuses their saves too).
function InstructorConsole() {
  const ins = useInstructor()
  const { ui } = useSettings()
  const { adminId } = useStaff()
  const roster = useRoster()
  const { training } = useLearning()
  useEffect(() => { if (roster.status === 'idle') void loadRoster() }, [roster.status])
  const [view, setView] = useState<'write' | 'figures'>('write')
  const [selected, setSelected] = useState<string | null>(null)
  // The item that was just made: its title takes the cursor.
  const [fresh, setFresh] = useState<string | null>(null)
  const { draft } = ins

  // acting as someone on the roster who is not an active instructor (an unreadable or empty roster leaves it to the server)
  const me = roster.view?.people.find(p => p.id === adminId)
  if (roster.view && roster.view.people.length > 0 && !(me?.active && me.instructor)) {
    return (
      <div className="instNote" role="note">
        <p>Only an instructor writes Learning’s courses. Act as one (the Acting as chip), or make someone an instructor on the roster (Office › Admin/Helper › Promote).</p>
      </div>
    )
  }

  if (ins.status === 'error') {
    return (
      <div className="instNote" role="alert">
        <p>{ins.loadError ?? 'The courses could not be loaded.'}</p>
        <button type="button" className="instIconBtn" aria-label="Try loading again" title="Try loading again" onClick={ins.reload}><RedoIcon size={18} /></button>
      </div>
    )
  }

  if (ins.status === 'loading' || !draft) return <p className="instNote" role="status">Loading the courses…</p>

  const first = draft.curricula[0]?.id ?? draft.courses[0]?.id ?? null
  const current = selected && find(draft, selected) ? selected : first
  // the course the open item is in (as saved: Figures read what Learning keeps)
  const courseId = current ? draft.courses.find(c => c.id === current || JSON.stringify(c).includes(`"id":"${current}"`))?.id ?? null : null
  const savedCourse = courseId ? training?.content.courses.find(c => c.id === courseId) ?? null : null

  function pick(id: string) {
    setSelected(id)
    setFresh(null)
  }
  function added(id: string) {
    setSelected(id)
    setFresh(id)
  }
  // After a delete: the item it was in, or the first of what is left.
  function removed(parentId: string | null) {
    setSelected(parentId)
    setFresh(null)
  }

  return (
    <div className="instPage">
      <div className="instBar">
        <h2 className="instBarTitle">Instructor</h2>
        <div className="instTools" role="group" aria-label="Instructor views">
          <button type="button" className="instIconBtn" aria-pressed={view === 'write'} aria-label="Write" title="Write the courses" onClick={() => setView('write')}><PencilIcon size={18} /></button>
          <button type="button" className="instIconBtn" aria-pressed={view === 'figures'} aria-label="Figures" title="The open course’s figures" onClick={() => setView('figures')}><BarChartIcon size={18} /></button>
        </div>
        <SaveCluster
          status={ins.saveStatus} onSave={() => { void ins.saveNow() }} scope=".instPage"
          autosave={{ mode: autosaveModeOf(ui), onChange: setAutosaveMode, nextSaveAt: ins.saveCountdown.nextSaveAt, wait: ins.saveCountdown.wait }}
        />
      </div>
      {ins.saveStatus.error && <p className="instNote instNote--error" role="alert">{ins.saveStatus.error}</p>}
      <div className="instSplit">
        <InstructorTree draft={draft} ins={ins} selectedId={current} onSelect={pick} onAdded={added} />
        {view === 'figures'
          ? savedCourse && training
            ? <CourseFigures training={training} course={savedCourse} />
            : <p className="instNote">{courseId ? 'Save the course to see its figures.' : 'Pick a course (or anything in one) in the tree to see its figures.'}</p>
          : current
            ? <InstructorEditor draft={draft} ins={ins} id={current} focusTitle={fresh === current} onAdded={added} onRemoved={removed} />
            : <p className="instNote">Pick something in the tree to edit it, or add a curriculum or a course.</p>}
      </div>
    </div>
  )
}

export default InstructorConsole
