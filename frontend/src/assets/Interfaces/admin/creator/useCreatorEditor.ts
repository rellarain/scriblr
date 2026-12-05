import { useEffect, useMemo, useRef, useState } from 'react'
import { discardLibraryChanges, getLibraryEditor, publishLibrary, putLibraryDraft } from '../../../../api/characterLibraryApi'
import type { CharacterLibrary, CreatorExpression, CreatorLayer, CreatorPart, CreatorPose, LibraryEditor, LibraryPick } from '../../../../api/types'
import { combineCountdown, combineSaveStatus, useAutosave } from '../../../../lib/useAutosave'
import { useUndoHistory } from '../../../../lib/useUndoHistory'
import { reloadCharacterLibrary } from '../../writer/characters/creator/libraryStore'
import { EMPTY_LAYER, applyLayer, withEntry, withoutEntry, type LayerKind } from './editorModel'

type LoadStatus = 'loading' | 'ready' | 'error'
const message = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)

// The Designer's state, one for all its tabs (parts, poses and expressions), so their edits make one draft: the library as published, the draft (the admin's
// changes not published yet) and the library the editor shows (the draft over the published one). Edits autosave as the other admin pages' do and are undone one
// step at a time (a name typed is one step); Publish and Put back save what is waiting first, and a publish has every open creator read the library again.
export function useCreatorEditor() {
  const [published, setPublished] = useState<CharacterLibrary | null>(null)
  const [draft, setDraft] = useState<CreatorLayer>(EMPTY_LAYER)
  const [publishedAt, setPublishedAt] = useState<string | null>(null)
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [loadError, setLoadError] = useState<string | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | undefined>(undefined)
  const ref = useRef(draft)
  ref.current = draft
  const pubRef = useRef(published)
  pubRef.current = published
  const history = useUndoHistory<CreatorLayer>()

  const save = useAutosave<CreatorLayer>({
    save: async layer => { await putLibraryDraft(layer); history.markSaved() },
  })

  const take = (editor: LibraryEditor) => {
    // Every list of the layer, even one the server left out.
    const layer: CreatorLayer = { ...EMPTY_LAYER, ...editor.draft }
    const library: CharacterLibrary = { ...editor.library, poses: editor.library.poses ?? [], expressions: editor.library.expressions ?? [], items: editor.library.items ?? [] }
    setPublished(library)
    setDraft(layer)
    ref.current = layer
    setPublishedAt(editor.publishedAt ?? null)
    history.reset(layer)
  }

  async function load() {
    setStatus('loading')
    setLoadError(undefined)
    try {
      take(await getLibraryEditor())
      setStatus('ready')
    } catch (err) {
      setLoadError(message(err, 'The library could not be loaded.'))
      setStatus('error')
    }
  }
  // Loaded once, when the page opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load() }, [])

  const apply = (next: CreatorLayer, text: boolean) => {
    if (next === ref.current) return
    ref.current = next
    setDraft(next)
    setActionError(undefined)
    history.record(next, { text })
    save.schedule(next)
  }

  // Change a part, a pose or an expression (a name typed is `text`: a burst of it is one step of undo). One made the same as published again is no change.
  function editEntry<K extends LayerKind>(kind: K, entry: CharacterLibrary[K][number], text = false) {
    if (pubRef.current) apply(withEntry(kind, ref.current, pubRef.current, entry), text)
  }
  function removeEntry(kind: LayerKind, id: string) {
    if (pubRef.current) apply(withoutEntry(kind, ref.current, pubRef.current, id), false)
  }

  const move = (value: CreatorLayer | undefined) => {
    if (!value) return
    ref.current = value
    setDraft(value)
    save.schedule(value)
  }

  async function act(run: () => Promise<LibraryEditor>, publishes = false): Promise<boolean> {
    setBusy(true)
    setActionError(undefined)
    try {
      await save.flush()
      if (save.isPending()) throw new Error('The changes could not be saved first, so nothing was done.')
      take(await run())
      if (publishes) void reloadCharacterLibrary()
      return true
    } catch (err) {
      setActionError(message(err, 'That did not work.'))
      return false
    } finally {
      setBusy(false)
    }
  }

  const library = useMemo(() => (published ? applyLayer(published, draft) : null), [published, draft])

  return {
    published, draft, library, publishedAt, status, loadError, reload: load, busy, actionError,
    editEntry, removeEntry,
    editPart: (part: CreatorPart, text = false) => editEntry('parts', part, text),
    removePart: (id: string) => removeEntry('parts', id),
    editPose: (pose: CreatorPose, text = false) => editEntry('poses', pose, text),
    editExpression: (expression: CreatorExpression, text = false) => editEntry('expressions', expression, text),
    publish: (pick: LibraryPick = {}) => act(() => publishLibrary(pick), true),
    discard: (pick: LibraryPick = {}) => act(() => discardLibraryChanges(pick)),
    history: { canUndo: history.canUndo, canRedo: history.canRedo, onUndo: () => move(history.undo()), onRedo: () => move(history.redo()) },
    saveStatus: combineSaveStatus(save), saveCountdown: combineCountdown(save), saveNow: save.flush,
  }
}

export type CreatorEditorState = ReturnType<typeof useCreatorEditor>
