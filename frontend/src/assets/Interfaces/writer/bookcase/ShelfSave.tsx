import { useContext } from 'react'
import { SaveCluster } from '../../../../components/SaveCluster'
import { ToolSavesContext, useToolSaves } from '../../../../lib/toolSaves'
import { combineCountdown, combineSaveStatus } from '../../../../lib/useAutosave'
import { setAutosaveMode, useSettings } from '../../../../settings/settingsStore'
import { autosaveModeOf } from '../../../../theme/types'
import type { HistoryScope, WriterWorkspace } from '../useWriterWorkspace'
import { useDraftsHere, useNotesHere } from './draft/DraftsProvider'

// Save on the open shelf's bar: everything of the project at once, its texts and notes too, and the waiting edits of every tool that is open (a
// character, an item, a map: R0 FX5, lib/toolSaves.ts). Undo and Redo are of what was last worked in: a tool while the pointer or the focus was
// last in it, else the outline, the plot, the settings, or, in the Draft, the text.
export default function ShelfSave({ w, scope }: { w: WriterWorkspace; scope: HistoryScope | 'draft' | undefined }) {
  const { ui } = useSettings()
  const drafts = useDraftsHere(), notes = useNotesHere()
  const toolSaves = useContext(ToolSavesContext)
  const tools = useToolSaves(toolSaves)
  const status = combineSaveStatus(w.saveStatus, ...[drafts, notes].map(d => ({ dirty: d.dirty, saving: d.saving, error: d.saveError, lastSavedAt: d.lastSavedAt })), ...tools.views.map(t => t.status))
  const countdown = combineCountdown(w.saveCountdown, drafts, notes, ...tools.views.map(t => t.countdown))
  const used = tools.views.find(t => t.key === tools.inUse)
  const history = used && toolSaves ? { canUndo: used.canUndo, canRedo: used.canRedo, onUndo: () => toolSaves.undo(used.key), onRedo: () => toolSaves.redo(used.key) }
    : scope === 'draft' ? drafts.history
    : scope ? { canUndo: w.history.canUndo(scope), canRedo: w.history.canRedo(scope), onUndo: () => w.history.undo(scope), onRedo: () => w.history.redo(scope) } : undefined
  return (
    <SaveCluster
      status={status} onSave={() => { void Promise.all([w.saveNow(), drafts.flush(), notes.flush(), toolSaves?.saveAll()]) }} buttonClassName="wrSmallBtn wrSaveBtn" history={history}
      autosave={{ mode: autosaveModeOf(ui), onChange: setAutosaveMode, nextSaveAt: countdown.nextSaveAt, wait: countdown.wait }}
    />
  )
}
