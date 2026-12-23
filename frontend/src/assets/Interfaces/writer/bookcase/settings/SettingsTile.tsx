import { useEffect, useMemo, useState } from 'react'
import { SCHEDULE_V2 } from '../../../../../features'
import type { PlanItem } from '../../../../../lib/facets'
import { requestTimeline } from '../../../../../schedule/global/openRequest'
import { GanttIcon } from '../../../../icons'
import ExportTool from '../../draft/ExportTool'
import HistoryTab from '../../history/HistoryTab'
import HueSlider from '../../HueSlider'
import { FormatFields } from '../../outline/PreviewFormatFields'
import { nodeLabel } from '../../plotTree'
import { AutoTextarea } from '../../shared'
import ShelfAnalytics from '../../shelf/ShelfAnalytics'
import TimeSystemEditor from '../../TimeSystemEditor'
import { PROJECT_DESCRIPTION_MAX, PROJECT_NAME_MAX, type WriterWorkspace } from '../../useWriterWorkspace'
import { useDraftsHold, useShelfMarks } from '../draft/DraftsProvider'
import { PLAIN_FORMAT, pageFormat } from '../draft/pageFormat'
import { useOutlineDesk } from '../outline/useOutlineDesk'
import { chaptersOf } from '../plot/assigning'
import { useAssigning } from '../plot/assignTool'
import { ListAdder, OwnerLists } from '../schedule/Checklists'
import Goals from '../schedule/Goals'
import SessionCalendar from '../schedule/SessionCalendar'
import { usePlanDesk } from '../schedule/usePlanDesk'
import Levels from './Levels'
import { Later, Section } from './parts'
import Passes from './Passes'
import PlacesToSort from './PlacesToSort'
import { Phases, Routines } from './Plan'
import './settings.scss'

// The Project settings tile (docs/requirements/wui-v1.md, The Writer as a bookcase): everything about the project on one page, the same at every width (its
// pairs of sections go one under the other when it is narrow).

function Details({ w }: { w: WriterWorkspace }) {
  const now = w.activeProject?.title ?? ''
  const [title, setTitle] = useState(now)
  // (What is being typed stays as it is typed: a space at its end, or nothing for a moment.)
  useEffect(() => setTitle(t => (t.trim() === now || !t.trim() ? t : now)), [now])
  return (
    <Section name="Details">
      <label className="bkField"><span>Title</span><input value={title} maxLength={PROJECT_NAME_MAX} onChange={e => { setTitle(e.target.value); w.renameProject(e.target.value) }} onBlur={() => setTitle(now)} /></label>
      <div className="bkField"><span>Description</span><AutoTextarea className="bkSerif" rows={2} value={w.activeProject?.settings.description ?? ''} maxLength={PROJECT_DESCRIPTION_MAX} placeholder="What it is about, in a few lines" aria-label="Description of the project" onChange={w.describeProject} /></div>
      <HueSlider label="Project colour" {...w.projectHueSlider()} />
    </Section>
  )
}

function Formatting({ w }: { w: WriterWorkspace }) {
  const settings = w.activeProject?.settings, format = pageFormat(settings, undefined)
  const plain = (Object.keys(PLAIN_FORMAT) as Array<keyof typeof PLAIN_FORMAT>).every(k => format[k] === PLAIN_FORMAT[k])
  return (
    <Section name="Draft formatting">
      <FormatFields name="How the text looks" format={format} custom={!plain} resetSays="Back to the plain page" onChange={draftFormat => w.setDraftSettings({ draftFormat })} onReset={() => w.setDraftSettings({ draftFormat: PLAIN_FORMAT })} />
      <span className="bkSoft">For the Draft, its book page and the exports. A book can have its own, under Page formatting in the Outline.</span>
      <label className="bkCheck"><input type="checkbox" checked={settings?.smartTyping !== false} onChange={e => w.setDraftSettings({ smartTyping: e.target.checked })} /><span>Make quote marks curly, and dashes and dots, as I type</span></label>
      <label className="bkCheck"><input type="checkbox" checked={settings?.spelling !== false} onChange={e => w.setDraftSettings({ spelling: e.target.checked })} /><span>Mark words that may be misspelt (US English)</span></label>
    </Section>
  )
}

const nothing = () => {}
function Analytics({ w }: { w: WriterWorkspace }) {
  const d = useOutlineDesk(w, useAssigning()!.index, nothing)
  const chapters = d.ix.nodes.filter(n => n.kind === 'chapter').map(n => ({ id: n.id, status: d.status(n).status }))
  return <ShelfAnalytics w={w} known={{ outlined: new Set(chapters.filter(c => c.status !== 'idea').map(c => c.id)), revised: new Set(chapters.filter(c => c.status === 'revised').map(c => c.id)) }} />
}

function Exporting({ w }: { w: WriterWorkspace }) {
  const ix = useAssigning()!.index, id = w.activeProjectId
  const books = ix.nodes.filter(n => n.kind === 'book')
  const { book, chapter } = useMemo(() => {
    const chain = ix.chain(w.pickedId), b = chain.find(n => n.kind === 'book'), c = chain.find(n => n.kind === 'chapter'), all = b ? chaptersOf(ix, b.id) : []
    return {
      book: b ? { id: b.id, title: nodeLabel(b), number: ix.nodes.filter(n => n.kind === 'book').findIndex(n => n.id === b.id) + 1, chapterCount: all.length } : null,
      chapter: c ? { id: c.id, title: nodeLabel(c), number: all.findIndex(n => n.id === c.id) + 1 } : null,
    }
  }, [ix, w.pickedId])
  if (!id) return null
  return (
    <Section name="Export">
      <ExportTool projectId={id} projectTitle={w.activeProject?.title ?? ''} bookCount={books.length} book={book} chapter={chapter} />
      {books.length > 0 && !book && <span className="bkSoft">Choose a book or a chapter in the Outline to export it by itself.</span>}
    </Section>
  )
}

function DeleteProject({ w, onGone }: { w: WriterWorkspace; onGone: () => void }) {
  const [sure, setSure] = useState(false)
  const drafts = useDraftsHold()
  const title = w.activeProject?.title ?? 'this project'
  return (
    <Section name="Delete">
      {sure ? (
        <div className="bkDetails" role="alertdialog" aria-label="Delete the project?" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setSure(false) } }}>
          <b>Delete {title}?</b><span>Its books, outline, plot, texts and plan all go with it.</span>
          <div className="bkRow bkRow--wrap"><button type="button" className="bkBtn bkBtn--main" onClick={() => { const id = w.activeProjectId; if (id) void Promise.all([w.saveNow(), drafts.current.flush()]).then(() => w.deleteProject(id)).then(onGone) }}>Delete the project</button><button type="button" className="bkBtn" autoFocus onClick={() => setSure(false)}>Keep it</button></div>
        </div>
      ) : <div><button type="button" className="bkBtn" onClick={() => setSure(true)}>{'Delete the project\u2026'}</button></div>}
    </Section>
  )
}

// The plan is set up on the Schedule's timeline (docs/requirements/schedule-v1.md; roadmap GS9): here, where it is and a way to it.
function PlanPointer() {
  return (
    <Section name="Plan">
      <span className="bkSoft">The plan is set up on the Schedule&rsquo;s timeline: phases and their milestones, word goals and pace, measured goals, lanes and repeats. Open a phase there to change it. Your library and your pledge are in the Writer&rsquo;s settings.</span>
      <div><button type="button" className="bkBtn" onClick={requestTimeline}><GanttIcon size={14} /> Show the plan</button></div>
    </Section>
  )
}

// The plan as it was before the global Schedule, while the switch is off (features.ts SCHEDULE_V2).
function OldPlan({ w, onExercise }: { w: WriterWorkspace; onExercise?: (item: PlanItem) => void }) {
  const id = w.activeProjectId!, title = w.activeProject?.title ?? 'Project'
  const projects = useMemo(() => [{ id, title }], [id, title])
  const desk = usePlanDesk(projects, true)
  const [made, setMade] = useState<string | null>(null)
  const owner = desk.owners[0]
  if (!owner) return null
  const hue = w.projectHue
  return (
    <>
      {desk.error && <p role="alert" className="bkCard">{desk.error}</p>}
      <Phases owner={owner} desk={desk} />
      <div className="bkSched2">
        <div className="bkStack">
          <Section name="Checklists"><OwnerLists owner={owner} desk={desk} hue={null} named={false} made={made} onStart={onExercise && ((_, item) => onExercise(item))} /><ListAdder owners={desk.owners} onAdded={setMade} /></Section>
          <Routines owner={owner} desk={desk} />
        </div>
        <Goals desk={desk} />
      </div>
      <Section name="Schedule"><SessionCalendar desk={desk} hueOf={() => hue} /></Section>
      <Passes w={w} owner={owner} desk={desk} />
    </>
  )
}

export default function SettingsTile({ w, onExercise, onGone }: {
  w: WriterWorkspace
  onExercise?: (item: PlanItem) => void
  // The project is being deleted: its shelf closes.
  onGone: () => void
}) {
  const drafts = useDraftsHold(), { marks, flags } = useShelfMarks()
  if (!w.activeProjectId) return null
  return (
    <div className="bkSettings bkEdit">
      <Details w={w} />
      <Levels w={w} />
      <PlacesToSort w={w} />
      {SCHEDULE_V2 ? <PlanPointer /> : <OldPlan w={w} onExercise={onExercise} />}
      <Formatting w={w} />
      <Section name="Time systems"><TimeSystemEditor w={w} /></Section>
      <Section name="Analytics"><Later>{() => <Analytics w={w} />}</Later></Section>
      <Section name="History"><Later>{() => <HistoryTab w={w} onRestored={() => { void Promise.all([marks.reload(), flags.reload()]); for (const n of w.outlineNodes) if (n.kind === 'chapter' && drafts.current.status(n.id) === 'ready') drafts.current.reload(n.id) }} />}</Later></Section>
      <Exporting w={w} />
      <DeleteProject w={w} onGone={onGone} />
    </div>
  )
}
