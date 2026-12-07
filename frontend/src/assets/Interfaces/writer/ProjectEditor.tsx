import type { WriterWorkspace } from './useWriterWorkspace'
import TimeSystemEditor from './TimeSystemEditor'
import { DeleteControl } from './shared'

// The Project editor (the Shelf level's Settings tab): the project's time systems, and the one place to delete it. Its name, description and colour are
// the Project console's Summary tile (shelf/ShelfConsoles.tsx, SL1).
export default function ProjectEditor({ w }: { w: WriterWorkspace }) {
  const id = w.activeProjectId
  const title = w.activeProject?.title ?? 'this project'
  return (
    <div className="wrTimeSystems">
      <TimeSystemEditor w={w} />
      {id && (
        <div className="wrCardPanel">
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
