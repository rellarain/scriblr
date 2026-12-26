import { useEffect, useState } from 'react'
import { accountDisplayName, setAccountProfile, useAccount } from '../../../../account/accountStore'
import { TEMPLATE_PARTS, type TemplatePart, type TemplateSummary } from '../../../../api/templatesApi'
import { V2_FEATURES } from '../../../../features'
import { CalendarIcon, CheckIcon, CloseIcon, PencilIcon, PlusIcon, RestoreIcon, TrashIcon } from '../../../icons'
import ReadersPanel from '../ReadersPanel'
import type { TemplatesTool } from './useTemplates'
import WriterSchedule from './WriterSchedule'
import GuideEditor from '../desk/guides/GuideEditor'
import { saveWriterGuides, useGuides } from '../desk/guides/useGuides'
import { DESK } from '../../../../deskSwitch'
import { requestSchedule } from '../../../../schedule/global/openRequest'

const label = (id: TemplatePart) => TEMPLATE_PARTS.find(p => p.id === id)!.label

function PenName() {
  const { account } = useAccount()
  const now = account?.penName ?? ''
  const [draft, setDraft] = useState(now)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => setDraft(now), [now])
  const save = () => {
    if (!account || draft.trim() === now) return
    void setAccountProfile({ name: account.name, email: account.email, penName: draft.trim(), bio: account.bio, links: account.links }).then(setError)
  }
  return (
    <section className="bkCard">
      <label className="bkField"><span>Pen name</span><input value={draft} maxLength={80} disabled={!account} placeholder={accountDisplayName()} onChange={e => setDraft(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') save() }} /></label>
      <span className="bkSoft">Printed on title pages and headers when you export, and shown on every shelf. It is the pen name in your User panel.</span>
      {error && <p role="alert">{error}</p>}
    </section>
  )
}

// The parts of a project a template takes, each a box to tick.
function Parts({ value, onChange, only }: { value: TemplatePart[]; onChange: (next: TemplatePart[]) => void; only?: TemplatePart[] }) {
  return (
    <div className="bkField" role="group" aria-label="What it keeps"><span>What it keeps</span>
      {TEMPLATE_PARTS.filter(p => !only || only.includes(p.id)).map(p => (
        <label key={p.id} className="bkCheck" title={p.says}><input type="checkbox" checked={value.includes(p.id)} onChange={e => onChange(e.target.checked ? [...value, p.id] : value.filter(x => x !== p.id))} /><span>{p.label}</span></label>
      ))}
    </div>
  )
}

type Projects = Array<{ id: string; title: string }>
function TemplateCard({ template, tool, projects }: { template: TemplateSummary; tool: TemplatesTool; projects: Projects }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(template.name)
  const [from, setFrom] = useState('')
  const [sure, setSure] = useState(false)
  const close = () => { setOpen(false); setSure(false); setFrom(''); setName(template.name) }
  const rename = () => { if (name.trim() && name.trim() !== template.name) void tool.update(template.id, { name: name.trim() }) }
  return (
    <div className="bkDetails" onKeyDown={e => { if (open && e.key === 'Escape') { e.stopPropagation(); close() } }}>
      <div className="bkRow"><b className="bkGrow bkClip" title={template.name}>{template.name}</b>
        <button type="button" className="bkIcon" aria-label={open ? `Close ${template.name}` : `Change the template ${template.name}`} title={open ? 'Close' : 'Change'} aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>{open ? <CloseIcon size={14} /> : <PencilIcon size={14} />}</button></div>
      {!open && <div className="bkRow bkRow--wrap">{template.parts.map(p => <span key={p} className="bkChip">{label(p)}</span>)}</div>}
      {open && (
        <>
          <label className="bkField"><span>Name</span><input value={name} maxLength={120} autoFocus onChange={e => setName(e.target.value)} onBlur={rename} onKeyDown={e => { if (e.key === 'Enter') rename() }} /></label>
          <Parts value={template.parts} only={template.parts} onChange={parts => { if (parts.length) void tool.update(template.id, { parts }) }} />
          {projects.length > 0 && (
            <label className="bkField"><span>Make it again from</span>
              <span className="bkRow"><select value={from} onChange={e => setFrom(e.target.value)}><option value="">Choose a project</option>{projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
                <button type="button" className="bkIcon" aria-label="Make the template again from this project" title="Make it again" disabled={!from} onClick={() => { void tool.update(template.id, { projectId: from }); setFrom('') }}><RestoreIcon size={16} /></button></span>
            </label>
          )}
          <div><button type="button" className="bkBtn" onClick={() => (sure ? void tool.remove(template.id) : setSure(true))}><TrashIcon size={14} /> {sure ? 'Delete the template' : 'Delete'}</button></div>
        </>
      )}
    </div>
  )
}

function NewTemplate({ tool, projects, start, onClose }: { tool: TemplatesTool; projects: Projects; start: string | null; onClose: () => void }) {
  const [from, setFrom] = useState(start ?? projects[0]?.id ?? '')
  const [name, setName] = useState('')
  const [parts, setParts] = useState<TemplatePart[]>(TEMPLATE_PARTS.map(p => p.id))
  const title = projects.find(p => p.id === from)?.title ?? ''
  return (
    <form className="bkDetails" aria-label="New template" onSubmit={e => { e.preventDefault(); void tool.save(from, name.trim() || title, parts).then(ok => { if (ok) onClose() }) }} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}>
      <label className="bkField"><span>Project</span><select value={from} onChange={e => setFrom(e.target.value)}>{projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
      <label className="bkField"><span>Name</span><input value={name} maxLength={120} placeholder={title} onChange={e => setName(e.target.value)} /></label>
      <Parts value={parts} onChange={setParts} />
      <div className="bkRow"><button type="submit" className="bkBtn bkBtn--main" disabled={!from || parts.length === 0}><CheckIcon size={14} /> Save</button><button type="button" className="bkBtn" onClick={onClose}><CloseIcon size={14} /> Cancel</button></div>
    </form>
  )
}

// The writer's own structure guides (the desk, D11): a project chooses one in its Outline, beside the built-in set and the admin's.
function YourGuides() {
  const guides = useGuides()
  return (
    <section className="bkCard" aria-label="Your structure guides">
      <h3 className="bkLab">Your structure guides</h3>
      <span className="bkSoft">A guide lays its beats over a book&rsquo;s chapters as markers, by share of the book&rsquo;s words. It is only to look at: nothing is made from it. A project chooses its guide in the Outline.</span>
      <GuideEditor guides={guides.writer} source="writer" copyFrom={[...guides.builtIn, ...guides.admin]} none="None of your own yet. Start one, or start from one there is and change it." onChange={list => void saveWriterGuides(list)} />
    </section>
  )
}

// The writer's own settings, from the rail at the far right: the pen name, the pledge and the library (the global Schedule's; roadmap GS9), and the
// templates a project can start from.
export default function WriterSettings({ tool, projects, open }: { tool: TemplatesTool; projects: Array<{ id: string; title: string }>; open: string | null }) {
  const [making, setMaking] = useState(false)
  return (
    <div className="bkScroll bkCaseBody">
      <PenName />
      {/* (As a desk the pledge and the library are the Schedule's own settings, in the top bar.) */}
      {DESK ? (
        <section className="bkCard" aria-label="Your pledge and library">
          <h3 className="bkLab">Your pledge and library</h3>
          <span className="bkSoft">They are in the Schedule&rsquo;s settings now: open the Schedule from the top bar, then its gear.</span>
          <div><button type="button" className="bkBtn" onClick={requestSchedule}><CalendarIcon size={14} /> Open the Schedule</button></div>
        </section>
      ) : <WriterSchedule projects={projects} open={open} />}
      {DESK && <YourGuides />}
      <section className="bkCard" aria-label="Project templates">
        <h3 className="bkLab">Project templates</h3>
        {tool.list.length === 0 && !making && <p className="bkSoft">None yet. Save a project as one, and start the next from it: its plan, plot tree, outline shape, formatting and settings, without its story.</p>}
        {tool.list.map(t => <TemplateCard key={t.id} template={t} tool={tool} projects={projects} />)}
        {making ? <NewTemplate tool={tool} projects={projects} start={open} onClose={() => setMaking(false)} />
          : projects.length > 0 && <div><button type="button" className="bkBtn" onClick={() => setMaking(true)}><PlusIcon size={14} /> Save a project as a template</button></div>}
        {tool.error && <p role="alert">{tool.error}</p>}
      </section>
      {V2_FEATURES && <ReadersPanel />}
    </div>
  )
}
