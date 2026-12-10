import { useState, type ComponentType, type ReactNode } from 'react'
import { ArcIcon, BarChartIcon, CalendarIcon, ClockIcon, PencilIcon, type IconProps } from '../../../icons'
import { useStoredState } from '../shared'
import { ICON_PX } from '../schedule/IconBtn'
import HueSlider from '../HueSlider'
import HistoryTab from '../history/HistoryTab'
import ProjectConsole from '../plan/ProjectConsole'
import ScheduleConsole from '../schedule/ScheduleConsole'
import ShelfAnalytics from './ShelfAnalytics'
import { nearestOfKind } from '../outlineTree'
import { bookRows } from '../tiles/tileData'
import { PROJECT_DESCRIPTION_MAX, PROJECT_NAME_MAX, type WriterWorkspace } from '../useWriterWorkspace'

// The project's Summary, Plan and Analytics (SL2: ShelfAnalytics.tsx), sections of its Settings column since SC2, and `openNode`. The Outline console
// that was here (Structure, Templates, Timeline, Time systems) is outline/OutlineConsole.tsx since the four consoles' R4: the Timeline is Review's,
// the time systems' links are in Settings and the templates are gone.

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

// Opens the node a task or a change is about: an outline chapter (or a scene or act in one) in the Draft level, a book in its outline, a plot node focused in the plot.
export function openNode(w: WriterWorkspace, tree: 'outline' | 'plot', id: string) {
  if (tree === 'plot') { w.focusPlotNode(id); return }
  const node = w.outlineNodes.find(n => n.id === id)
  if (node?.kind === 'book') { w.openBook(id); return }
  const chapter = nearestOfKind(w.outlineNodes, id, 'chapter')
  if (chapter) w.openChapter(chapter.id)
}

// ---------------------------------------------------------------- the Project console

// The project's name. While it is being typed the text is the field's own: it can be cleared on the way to another name, but only a name is saved (the
// project keeps its last one until there is a new one), and leaving the field puts the saved name back and trims it.
function SummaryTitle({ w }: { w: WriterWorkspace }) {
  const title = w.activeProject?.title ?? ''
  const [text, setText] = useState<string | null>(null)
  const blank = text !== null && text.trim() === ''
  return (
    <div className="wrShelfField">
      <label htmlFor="shelf-summary-title">Title</label>
      <input
        id="shelf-summary-title" className="wrField" value={text ?? title} placeholder="Project name" aria-invalid={blank} maxLength={PROJECT_NAME_MAX}
        onChange={e => { setText(e.target.value); w.renameProject(e.target.value) }}
        onBlur={() => setText(null)}
      />
      {blank && <p className="wrHint" role="status">A project needs a name. It keeps “{title}” until you type another.</p>}
    </div>
  )
}

// The Summary tile: the project's details, its title, what it is about and its colour (the root of the level colours), with what it holds.
export function SummaryTile({ w }: { w: WriterWorkspace }) {
  const description = w.activeProject?.settings.description ?? ''
  const books = bookRows(w.outlineNodes)
  const series = w.outlineNodes.filter(n => n.kind === 'series').length
  const chapters = w.outlineNodes.filter(n => n.kind === 'chapter').length
  return (
    <div className="wrShelfSummary">
      <SummaryTitle w={w} />
      <div className="wrShelfField">
        <label htmlFor="shelf-summary-description">Description</label>
        <textarea
          id="shelf-summary-description" className="wrField" rows={4} value={description} maxLength={PROJECT_DESCRIPTION_MAX}
          placeholder="What the project is about" onChange={e => w.describeProject(e.target.value)}
        />
      </div>
      <HueSlider label="Project colour" className="wrNodeHue" {...w.projectHueSlider()} />
      <p className="wrHint">{[series > 0 ? plural(series, 'series', 'series') : null, plural(books.length, 'book'), plural(chapters, 'chapter')].filter(Boolean).join(' · ')}</p>
    </div>
  )
}

// What the Plan tile shows: the plan (its phases, goals and work: processes, exercises, routines and tasks), the schedule (the agenda, the backlog, the
// revision passes) and the activity log (the project's history), one at a time.
type PlanTab = 'plan' | 'schedule' | 'activity'
const PLAN_TABS: Array<{ id: PlanTab; label: string; Icon: ComponentType<IconProps> }> = [
  { id: 'plan', label: 'Plan: phases, goals, processes, routines and tasks', Icon: ArcIcon },
  { id: 'schedule', label: 'Schedule: the agenda, the backlog and the revision passes', Icon: CalendarIcon },
  { id: 'activity', label: 'Activity log', Icon: ClockIcon },
]

function PlanChoice({ tab, onTab }: { tab: PlanTab; onTab: (t: PlanTab) => void }) {
  return (
    <span className="wrSchedSeg wrShelfPlanTabs" role="group" aria-label="What the plan shows">
      {PLAN_TABS.map(t => (
        <button key={t.id} type="button" className={tab === t.id ? 'on' : ''} aria-pressed={tab === t.id} aria-label={t.label} title={t.label} onClick={() => onTab(t.id)}>
          <t.Icon size={ICON_PX} />
        </button>
      ))}
    </span>
  )
}

function PlanBody({ w, tab, columns }: { w: WriterWorkspace; tab: PlanTab; columns: 'auto' | 'one' }) {
  const id = w.activeProjectId
  if (!id) return <p className="wrMuted">Open a project to plan it.</p>
  const titles = { [id]: w.activeProject?.title ?? 'Project' }
  if (tab === 'schedule') return <ScheduleConsole scope="project" columns={columns} projectIds={[id]} titles={titles} onOpenNode={(tree, node) => openNode(w, tree, node)} />
  if (tab === 'activity') return <HistoryTab w={w} />
  return <ProjectConsole scope="project" columns={columns} projectIds={[id]} titles={titles} />
}

// The Project console's Summary, Plan and Analytics, as sections of the Shelf level's Settings column (the shell's round 3, SC2: shell-v1.md,
// Round 3): the Project tab is gone. Stacked in the column's one scroll, each as its tile was (a step deeper than the column, its title bar a step
// more); the Plan keeps its choice of the plan, the schedule or the activity log, in one column.
function ShelfSection({ title, Icon, extra, className, children }: { title: string; Icon: ComponentType<IconProps>; extra?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={['wrShelfSection', className].filter(Boolean).join(' ')} aria-label={title}>
      <h4 className="wrShelfSectionHead"><Icon size={14} />{title}{extra}</h4>
      {children}
    </section>
  )
}

export function ShelfProjectSections({ w }: { w: WriterWorkspace }) {
  const [tab, setTab] = useStoredState<PlanTab>('scriblr.writer.shelf.plan.tab', 'plan')
  const shown = PLAN_TABS.some(t => t.id === tab) ? tab : 'plan'
  return (
    <>
      <h3 className="wrShelfSettingsDivider">Project</h3>
      <ShelfSection title="Summary" Icon={PencilIcon}><div className="wrShelfSectionBody"><SummaryTile w={w} /></div></ShelfSection>
      <ShelfSection title="Plan" Icon={ArcIcon} extra={<PlanChoice tab={shown} onTab={setTab} />} className="wrShelfSection--plan">
        <div className="wrShelfPlanBody"><PlanBody w={w} tab={shown} columns="one" /></div>
      </ShelfSection>
      <ShelfSection title="Analytics" Icon={BarChartIcon}><div className="wrShelfSectionBody"><ShelfAnalytics w={w} /></div></ShelfSection>
    </>
  )
}
