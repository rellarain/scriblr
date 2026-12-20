import { SaveCluster } from '../../../../components/SaveCluster'
import { combineCountdown, combineSaveStatus } from '../../../../lib/useAutosave'
import { setAutosaveMode, useSettings } from '../../../../settings/settingsStore'
import { autosaveModeOf } from '../../../../theme/types'
import type { HistoryScope, WriterWorkspace } from '../useWriterWorkspace'
import { useDraftsHere } from './draft/DraftsProvider'

// Save on the open shelf's bar: everything of the project at once, its texts too. Undo and Redo are of what was last worked in: the outline, the plot, the settings,
// or, in the Draft, the text.
export default function ShelfSave({ w, scope }: { w: WriterWorkspace; scope: HistoryScope | 'draft' | undefined }) {
  const { ui } = useSettings()
  const drafts = useDraftsHere()
  const status = combineSaveStatus(w.saveStatus, { dirty: drafts.dirty, saving: drafts.saving, error: drafts.saveError, lastSavedAt: drafts.lastSavedAt })
  const countdown = combineCountdown(w.saveCountdown, drafts)
  const history = scope === 'draft' ? drafts.history
    : scope ? { canUndo: w.history.canUndo(scope), canRedo: w.history.canRedo(scope), onUndo: () => w.history.undo(scope), onRedo: () => w.history.redo(scope) } : undefined
  return (
    <SaveCluster
      status={status} onSave={() => { void Promise.all([w.saveNow(), drafts.flush()]) }} buttonClassName="wrSmallBtn wrSaveBtn" history={history}
      autosave={{ mode: autosaveModeOf(ui), onChange: setAutosaveMode, nextSaveAt: countdown.nextSaveAt, wait: countdown.wait }}
    />
  )
}
