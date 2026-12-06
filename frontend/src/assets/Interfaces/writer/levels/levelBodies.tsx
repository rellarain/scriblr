import { useState, type CSSProperties } from 'react'
import { fillColorCss } from '../../../../theme/bookColors'
import { emptyPlanner } from '../../../../lib/facets'
import { copyIntoPlanner, isEmptyPlan, selectAll } from '../../../../lib/template'
import { PROJECT_NAME_MAX, type WriterWorkspace } from '../useWriterWorkspace'
import { shelfGroups } from '../outlineTree'
import { useStoredState } from '../shared'
import { ProjectSummary } from '../plan/ProjectSummary'
import { useTemplate } from '../plan/useTemplate'
import { newId } from '../schedule/ids'
import { planStore } from '../schedule/planStore'
import { localToday } from '../schedule/useSchedule'
import { Shelf } from '../Shelf'
import { PlusIcon } from '../../../icons'

// The Project level at Min: the open project's book spines, with their progress bars, and under them the phase it is in and the next milestone.
export function ProjectMin({ w }: { w: WriterWorkspace }) {
  const groups = shelfGroups(w.outlineNodes)
  const id = w.activeProjectId
  return (
    <div className="wrLevelMinBody">
      <Shelf
        label="Books" meta={`${w.books.length} ${w.books.length === 1 ? 'book' : 'books'}`}
        groups={groups} activeBookId={w.activeBookId} onOpenBook={w.openBook} projectHue={w.projectHue} progress={id ? w.projectProgress[id] : undefined}
      />
      {id && <ProjectSummary projectIds={[id]} titles={{ [id]: w.activeProject?.title ?? 'Project' }} />}
    </div>
  )
}

// One tile per project (its books on a shelf), stacked, with the way to start a new project beneath them: beside the Dash while it has
// the focus, and under the collapsed Dash's facts while the Project level is the editor. A project is deleted from its own Settings, not here.
export function ProjectTiles({ w }: { w: WriterWorkspace }) {
  const [newTitle, setNewTitle] = useState('')
  const { template } = useTemplate()
  const [fromTemplate, setFromTemplate] = useStoredState<boolean>('scriblr.writer.newProject.fromTemplate', true)
  const seeded = fromTemplate && !isEmptyPlan(template)
  function createProject() {
    if (!newTitle.trim()) return
    // A project from the template takes copies of all of it, dated from today.
    void w.createProject(newTitle.trim(), seeded ? id => planStore.set(id, copyIntoPlanner(template, selectAll(template), emptyPlanner(), localToday(), newId).planner) : undefined)
    setNewTitle('')
  }
  return (
    <div className="wrProjectTiles">
      {w.projectsStatus === 'loading' && <p className="wrMuted">Loading projects…</p>}
      {w.projectsStatus === 'error' && (
        <p className="wrMuted">
          {w.projectsError ?? 'Failed to load projects.'}{' '}
          <button type="button" className="wrSmallBtn" onClick={() => void w.loadProjects()}>Retry</button>
        </p>
      )}
      {w.projects.map(p => {
        const groups = shelfGroups(w.projectOutlines[p.projectId] ?? [])
        const bookCount = groups.reduce((n, g) => n + g.books.length, 0)
        const open = w.activeProjectId === p.projectId
        return (
          // Each shelf is its own project's colour (not the open project's, which is the one this column's panel is tinted with).
          <div key={p.projectId} className="wrProjectTile" data-project={p.projectId} style={{ '--wr-fill': fillColorCss(w.projectHueOf(p)) } as CSSProperties}>
            <Shelf
              label={p.title}
              meta={`${p.courseId && p.shelved === false ? 'Course project, on no shelf until the course is complete · ' : ''}${bookCount} ${bookCount === 1 ? 'book' : 'books'}`}
              groups={groups}
              projectHue={w.projectHueOf(p)}
              progress={w.projectProgress[p.projectId]}
              activeBookId={open ? w.activeBookId : null}
              selected={open}
              // The open project is not opened again: that would reload it and clear its undo history.
              onOpenBook={bookId => (open ? w.openBook(bookId) : void w.openProject(p.projectId, bookId))}
              onOpen={() => (open ? w.showProject() : void w.openProject(p.projectId))}
            />
          </div>
        )
      })}
      {w.projectsStatus === 'idle' && w.projects.length === 0 && <p className="wrMuted">No projects yet. Create one below.</p>}
      <div className="wrNewProject">
        <input
          value={newTitle} placeholder="New project title…" maxLength={PROJECT_NAME_MAX}
          onChange={e => setNewTitle(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') createProject() }}
        />
        {!isEmptyPlan(template) && (
          <label className="wrShowAssigned" title="Give the new project a copy of the template, from today"><input type="checkbox" role="switch" checked={fromTemplate} onChange={e => setFromTemplate(e.target.checked)} /><span>From the template</span></label>
        )}
        <button type="button" className="wrSmallBtn" disabled={!newTitle.trim()} onClick={createProject}>
          <PlusIcon size={14} /> New project
        </button>
      </div>
    </div>
  )
}
