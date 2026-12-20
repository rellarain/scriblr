import { useEffect, useMemo, useState } from 'react'
import type { PlanItem } from '../../../../../lib/facets'
import { addDays } from '../../../../../lib/projection'
import type { TileMode } from '../columns'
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
import { usePlanDesk, type PlanDesk, type PlanOwner } from '../schedule/usePlanDesk'
import Levels from './Levels'
import { Later, Section, dayText } from './parts'
import Passes from './Passes'
import { phaseLines } from './phaseLines'
import PlacesToSort from './PlacesToSort'
import { Phases, Routines } from './Plan'
import './settings.scss'

// The Project settings tile (docs/requirements/wui-v1.md, The Writer as a bookcase): everything about the project on one page. At mini, what it is about, its
// phases and what is due next.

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

// What falls due in the plan, the soonest first.
export function nextDates(owner: PlanOwner, today: string): Array<{ key: string; date: string; what: string }> {
  const plan = owner.planner
  return [
    ...plan.items.flatMap(i => (i.dueDate && !i.doneOn ? [{ key: i.id, date: i.dueDate, what: i.label || 'Untitled item' }] : [])),
    ...plan.goals.flatMap(g => (g.deadline ? [{ key: g.id, date: g.deadline, what: 'Goal due' }] : [])),
    ...plan.phases.flatMap(p => (p.end && p.status !== 'done' ? [{ key: p.id, date: p.end, what: `${p.title.trim() || 'Phase'} ends` }] : [])),
    ...(plan.timelineEnd ? [{ key: 'end', date: plan.timelineEnd, what: 'The project is to be finished' }] : []),
  ].filter(d => d.date >= addDays(today, -14)).sort((a, b) => a.date.localeCompare(b.date))
}

function Mini({ w, owner, desk }: { w: WriterWorkspace; owner: PlanOwner; desk: PlanDesk }) {
  const { lines } = phaseLines(owner.planner, desk.today), dates = nextDates(owner, desk.today).slice(0, 5), about = w.activeProject?.settings.description?.trim()
  return (
    <div className="bkSettings bkSettings--mini">
      <section className="bkCard" aria-label="About"><b className="bkSerif bkSettingsName">{w.activeProject?.title}</b>{about ? <p className="bkSerif">{about}</p> : <p className="bkSoft">No description yet. Widen this tile to write one.</p>}</section>
      <section className="bkCard" aria-label="Plan"><h3 className="bkLab">Plan</h3>
        {lines.length === 0 && <p className="bkSoft">No phases yet.</p>}
        {lines.map(l => <div key={l.phase.id}><b>{l.phase.title.trim() || 'Untitled phase'}</b><br /><span className="bkSoft">{l.say}</span></div>)}
      </section>
      <section className="bkCard" aria-label="Next dates"><h3 className="bkLab">Next dates</h3>
        {dates.length === 0 && <p className="bkSoft">Nothing is due.</p>}
        {dates.map(d => <div key={d.key}><b>{d.what}</b><br /><span className={d.date < desk.today ? 'bkWhen bkWhen--late' : 'bkWhen'}>{dayText(d.date, true)}</span></div>)}
      </section>
    </div>
  )
}

export default function SettingsTile({ w, mode, onExercise, onGone }: {
  w: WriterWorkspace
  mode: TileMode
  onExercise?: (item: PlanItem) => void
  // The project is being deleted: its shelf closes.
  onGone: () => void
}) {
  const id = w.activeProjectId!, title = w.activeProject?.title ?? 'Project'
  const projects = useMemo(() => [{ id, title }], [id, title])
  const desk = usePlanDesk(projects, true)
  const drafts = useDraftsHold(), { marks, flags } = useShelfMarks()
  const [made, setMade] = useState<string | null>(null)
  const owner = desk.owners[0]
  if (!owner) return null
  if (mode === 'mini') return <Mini w={w} owner={owner} desk={desk} />
  const hue = w.projectHue
  return (
    <div className="bkSettings bkEdit">
      {desk.error && <p role="alert" className="bkCard">{desk.error}</p>}
      <Details w={w} />
      <Levels w={w} />
      <PlacesToSort w={w} />
      <Phases owner={owner} desk={desk} />
      <div className="bkSched2">
        <div className="bkStack">
          <Section name="Checklists"><OwnerLists owner={owner} desk={desk} hue={null} named={false} made={made} onStart={onExercise && ((_, item) => onExercise(item))} /><ListAdder owners={desk.owners} onAdded={setMade} /></Section>
          <Routines owner={owner} desk={desk} />
        </div>
        <Goals desk={desk} />
      </div>
      <Section name="Schedule"><SessionCalendar desk={desk} hueOf={() => hue} /></Section>
      <Formatting w={w} />
      <Section name="Time systems"><TimeSystemEditor w={w} /></Section>
      <Passes w={w} owner={owner} desk={desk} />
      <Section name="Analytics"><Later>{() => <Analytics w={w} />}</Later></Section>
      <Section name="History"><Later>{() => <HistoryTab w={w} onRestored={() => { void Promise.all([marks.reload(), flags.reload()]); for (const n of w.outlineNodes) if (n.kind === 'chapter' && drafts.current.status(n.id) === 'ready') drafts.current.reload(n.id) }} />}</Later></Section>
      <Exporting w={w} />
      <DeleteProject w={w} onGone={onGone} />
    </div>
  )
}
