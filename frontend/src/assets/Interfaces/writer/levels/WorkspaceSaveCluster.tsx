import { SaveCluster } from '../../../../components/SaveCluster'
import { setAutosaveMode, useSettings } from '../../../../settings/settingsStore'
import { autosaveModeOf } from '../../../../theme/types'
import { combineCountdown, combineSaveStatus } from '../../../../lib/useAutosave'
import type { HistoryScope, WriterWorkspace } from '../useWriterWorkspace'
import { useOpenChapter } from '../draft/openChapter'
import { useFlagHistory } from '../review/flagHistory'

// The Save component of a level that edits the open project: Save and autosave are level-wide (the outline, plot and project settings),
// Undo and Redo act on one document, `scope` (the one the focused tile edits; none = no Undo here).
export function WorkspaceSaveCluster({ w, scope }: { w: WriterWorkspace; scope?: HistoryScope }) {
  const { ui } = useSettings()
  return (
    <SaveCluster
      status={w.saveStatus} onSave={() => { void w.saveNow() }} buttonClassName="wrSmallBtn wrSaveBtn"
      history={scope ? {
        canUndo: w.history.canUndo(scope), canRedo: w.history.canRedo(scope),
        onUndo: () => w.history.undo(scope), onRedo: () => w.history.redo(scope),
      } : undefined}
      autosave={{ mode: autosaveModeOf(ui), onChange: setAutosaveMode, nextSaveAt: w.saveCountdown.nextSaveAt, wait: w.saveCountdown.wait }}
    />
  )
}

// The project level's (the four consoles, R5): Save and autosave also cover the open chapter's draft and the Draft console's free draft
// (draft/openChapter.tsx); with the Draft the console last used (`scope` 'draft'), Undo and Redo act on the text on its page; with Review
// ('flags'), on the revision flags made and changed there.
export function ProjectSaveCluster({ w, scope }: { w: WriterWorkspace; scope?: HistoryScope | 'draft' | 'flags' }) {
  const { ui } = useSettings()
  const open = useOpenChapter()
  const flags = useFlagHistory(w.activeProjectId)
  const drafts = open ? [open.draft, open.free] : []
  const status = combineSaveStatus(w.saveStatus, ...drafts.map(d => ({ dirty: d.dirty, saving: d.saving, error: d.saveError, lastSavedAt: d.lastSavedAt })))
  const countdown = combineCountdown(w.saveCountdown, ...drafts.map(d => ({ nextSaveAt: d.nextSaveAt, wait: d.wait })))
  // The text on the Draft's page: the free draft it shows, else the open chapter's.
  const text = open ? (open.freeKey ? open.free : open.draft) : null
  const history = scope === 'draft'
    ? (text ? { canUndo: text.canUndo, canRedo: text.canRedo, onUndo: () => text.undo(), onRedo: () => text.redo() } : undefined)
    : scope === 'flags' ? { canUndo: flags.canUndo, canRedo: flags.canRedo, onUndo: flags.undo, onRedo: flags.redo }
    : scope ? {
      canUndo: w.history.canUndo(scope), canRedo: w.history.canRedo(scope),
      onUndo: () => w.history.undo(scope), onRedo: () => w.history.redo(scope),
    } : undefined
  return (
    <SaveCluster
      status={status} onSave={() => { void Promise.all([w.saveNow(), ...drafts.map(d => d.flush())]) }} buttonClassName="wrSmallBtn wrSaveBtn" history={history}
      autosave={{ mode: autosaveModeOf(ui), onChange: setAutosaveMode, nextSaveAt: countdown.nextSaveAt, wait: countdown.wait }}
    />
  )
}

export default WorkspaceSaveCluster
