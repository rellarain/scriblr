import type { WriterWorkspace } from './useWriterWorkspace'
import TimeSystemEditor from './TimeSystemEditor'
import { DeleteControl } from './shared'
import { ShelfProjectSections } from './shelf/ShelfConsoles'
import { DraftSettings } from './draft/DraftSettings'

// The Shelf level's Settings (the column on the level's right: the shell's round 3, SC1 and SC2; shell-v1.md, Round 3), in one scroll: the project's
// own settings first (its time systems, on a light card: an editor made for one), then the Draft's (the open chapter's facts, its colour and the
// style aids: the four consoles, R5), then the Project console's Summary, Plan and Analytics (its tab is gone: shelf/ShelfConsoles.tsx), and
// Delete project last, the one place to delete it.
export default function ProjectEditor({ w }: { w: WriterWorkspace }) {
  const id = w.activeProjectId
  const title = w.activeProject?.title ?? 'this project'
  return (
    <div className="wrShelfSettings">
      <section className="wrShelfSettingsCard wrTabPane--surface" aria-label="Time systems">
        <div className="wrTimeSystems"><TimeSystemEditor w={w} /></div>
      </section>
      <h3 className="wrShelfSettingsDivider">Draft</h3>
      <DraftSettings w={w} />
      <ShelfProjectSections w={w} />
      {id && (
        <div className="wrShelfSettingsCard wrTabPane--surface wrCardPanel">
          <div className="wrCardPanelHead"><strong>Delete project</strong></div>
          <p className="wrHint">Takes the project off the shelves, with its books, outline, plot and drafts.</p>
          <div className="wrCardPanelFoot">
            <DeleteControl tone="dark" message={`Delete ${title}?`} onConfirm={() => void w.deleteProject(id)} />
          </div>
        </div>
      )}
    </div>
  )
}
