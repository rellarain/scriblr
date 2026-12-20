import { SaveCluster } from '../../../../components/SaveCluster'
import { combineCountdown, combineSaveStatus } from '../../../../lib/useAutosave'
import { setAutosaveMode, useSettings } from '../../../../settings/settingsStore'
import { autosaveModeOf } from '../../../../theme/types'
import type { HistoryScope, WriterWorkspace } from '../useWriterWorkspace'
import { useDraftsHere, useNotesHere } from './draft/DraftsProvider'

// Save on the open shelf's bar: everything of the project at once, its texts and notes too. Undo and Redo are of what was last worked in: the outline, the plot, the settings,
// or, in the Draft, the text.
export default function ShelfSave({ w, scope }: { w: WriterWorkspace; scope: HistoryScope | 'draft' | undefined }) {
  const { ui } = useSettings()
  const drafts = useDraftsHere(), notes = useNotesHere()
  const status = combineSaveStatus(w.saveStatus, ...[drafts, notes].map(d => ({ dirty: d.dirty, saving: d.saving, error: d.saveError, lastSavedAt: d.lastSavedAt })))
  const countdown = combineCountdown(w.saveCountdown, drafts, notes)
  const history = scope === 'draft' ? drafts.history
    : scope ? { canUndo: w.history.canUndo(scope), canRedo: w.history.canRedo(scope), onUndo: () => w.history.undo(scope), onRedo: () => w.history.redo(scope) } : undefined
  return (
    <SaveCluster
      status={status} onSave={() => { void Promise.all([w.saveNow(), drafts.flush(), notes.flush()]) }} buttonClassName="wrSmallBtn wrSaveBtn" history={history}
      autosave={{ mode: autosaveModeOf(ui), onChange: setAutosaveMode, nextSaveAt: countdown.nextSaveAt, wait: countdown.wait }}
    />
  )
}
