import { useEffect, useMemo, useState } from 'react'
import { DESK } from '../../../../../deskSwitch'
import { requestTimeline } from '../../../../../schedule/global/openRequest'
import { CalendarIcon, GanttIcon } from '../../../../icons'
import { elementNodeId } from '../../plotElements'
import { setKv } from '../../../../../settings/settingsStore'
import { TIMELINE_TAB } from '../plot/NodePane'
import ExportTool from '../../draft/ExportTool'
import HistoryTab from '../../history/HistoryTab'
import HueSlider from '../../HueSlider'
import { FormatFields } from '../../outline/PreviewFormatFields'
import { nodeLabel } from '../../plotTree'
import { AutoTextarea } from '../../shared'
import ShelfAnalytics from '../../shelf/ShelfAnalytics'
import { PROJECT_DESCRIPTION_MAX, PROJECT_NAME_MAX, type WriterWorkspace } from '../../useWriterWorkspace'
import { useDraftsHold, useShelfMarks } from '../draft/DraftsProvider'
import { PLAIN_FORMAT, pageFormat } from '../draft/pageFormat'
import { useOutlineDesk } from '../outline/useOutlineDesk'
import { chaptersOf } from '../plot/assigning'
import { useAssigning } from '../plot/assignTool'
import Levels from './Levels'
import { Later, Section } from './parts'
import SettingLevels from './SettingLevels'
import './settings.scss'

// The Project settings tile (docs/requirements/wui-v1.md, The Writer as a bookcase): everything about the project on one page, the same at every width (its
// pairs of sections go one under the other when it is narrow).

export function Details({ w }: { w: WriterWorkspace }) {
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
export function Analytics({ w }: { w: WriterWorkspace }) {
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

export function DeleteProject({ w, onGone }: { w: WriterWorkspace; onGone: () => void }) {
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

// The time systems moved to the Timeline element (ST9): where they are, and a button to them.
function TimePointer({ onPlot }: { onPlot?: (id: string) => void }) {
  return (
    <Section name="Time systems">
      <p className="bkSoft">The project&rsquo;s calendars are set up on the Timeline element now, in the Plot tile: its Time systems tab.</p>
      {onPlot && <div><button type="button" className="bkBtn" onClick={() => { setKv(TIMELINE_TAB, 'tools'); onPlot(elementNodeId('timeline')) }}><CalendarIcon size={14} /> Open the time systems</button></div>}
    </Section>
  )
}

export default function SettingsTile({ w, onGone, onPlot }: {
  w: WriterWorkspace
  // The project is being deleted: its shelf closes.
  onGone: () => void
  // A plot node opened in the Plot tile (the Timeline element, for its time systems).
  onPlot?: (id: string) => void
}) {
  const drafts = useDraftsHold(), { marks, flags } = useShelfMarks()
  if (!w.activeProjectId) return null
  return (
    <div className="bkSettings bkEdit">
      <Details w={w} />
      <Levels w={w} />
      {/* (As a desk the Setting levels are the Setting element's, in the Plot tab.) */}
      {!DESK && <SettingLevels w={w} />}
      <PlanPointer />
      {!DESK && <Formatting w={w} />}
      <TimePointer onPlot={onPlot} />
      <Section name="Analytics"><Later>{() => <Analytics w={w} />}</Later></Section>
      <Section name="History"><Later>{() => <HistoryTab w={w} onRestored={() => { void Promise.all([marks.reload(), flags.reload()]); for (const n of w.outlineNodes) if (n.kind === 'chapter' && drafts.current.status(n.id) === 'ready') drafts.current.reload(n.id) }} />}</Later></Section>
      {!DESK && <Exporting w={w} />}
      <DeleteProject w={w} onGone={onGone} />
    </div>
  )
}
