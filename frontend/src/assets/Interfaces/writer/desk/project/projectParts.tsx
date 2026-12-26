import { useEffect, useState } from 'react'
import HueSlider from '../../HueSlider'
import { AutoTextarea } from '../../shared'
import ShelfAnalytics from '../../shelf/ShelfAnalytics'
import { PROJECT_DESCRIPTION_MAX, PROJECT_NAME_MAX, type WriterWorkspace } from '../../useWriterWorkspace'
import { useDraftsHold } from '../../bookcase/draft/DraftsProvider'
import { useOutlineDesk } from '../../bookcase/outline/useOutlineDesk'
import { useAssigning } from '../../bookcase/plot/assignTool'
import { Section } from '../../bookcase/settings/parts'

// What is folded under the desk's Project tab (ProjectTab.tsx) and was the Project settings tile's: the project's name, description and colour,
// its analytics, and deleting it.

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

const nothing = () => {}
export function Analytics({ w }: { w: WriterWorkspace }) {
  const d = useOutlineDesk(w, useAssigning()!.index, nothing)
  const chapters = d.ix.nodes.filter(n => n.kind === 'chapter').map(n => ({ id: n.id, status: d.status(n).status }))
  return <ShelfAnalytics w={w} known={{ outlined: new Set(chapters.filter(c => c.status !== 'idea').map(c => c.id)), revised: new Set(chapters.filter(c => c.status === 'revised').map(c => c.id)) }} />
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
