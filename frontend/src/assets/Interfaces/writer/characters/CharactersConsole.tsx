import { useEffect, useMemo, useRef, useState } from 'react'
import type { OutlineNode, PlotNode } from '../../../../api/types'
import { SaveCluster } from '../../../../components/SaveCluster'
import { useToolSave } from '../../../../lib/toolSaves'
import { setAutosaveMode, useSettings } from '../../../../settings/settingsStore'
import { autosaveModeOf } from '../../../../theme/types'
import { ExportIcon, ImageIcon, RedoIcon } from '../../../icons'
import { CharacterList } from './CharacterList'
import { WorldLinks } from '../links/WorldLinks'
import { hasPending, usePendingOpen } from '../links/worldNav'
import { ForReadersSection } from './ForReadersSection'
import { useCast } from './castStore'
import { V2_FEATURES } from '../../../../features'
import { exportSheet } from './sheet'
import { RelationshipsSection } from './RelationshipsSection'
import { storyPoints } from './story'
import { useCharacters } from './useCharacters'
import { characterLibraryNow } from './creator/libraryStore'
import { Appearances } from './sheet/Appearances'
import { CharacterSheet } from './sheet/CharacterSheet'
import { sheetWords } from './sheet/texts'
import type { WriterWorkspace } from '../useWriterWorkspace'
import './characters.scss'

// Project > Characters: the cast. A list of characters and, for the open one, their sheet (R3; sheet/CharacterSheet.tsx): the lineup of their forms, a form opened
// (the figure, large, beside an area's editor), brainstorming and readers' versions. What a character is in words (who they are, what they want, their history,
// their belongings) is plotpoints of their plotline, in the areas of the sheet. Edits save the way the Writer's do: the Save button, and autosave when the user has
// turned it on. With `characterId` it is that one character, without the list (the Plot's editor of a character's plotline), and `onOpenCharacter` opens another
// (its plotline) when one is pressed in the cast's lineup. `w` and `line` are the workspace and the character's plotline: with them the sheet shows and writes the
// plotpoints.
export default function CharactersConsole({ projectId, outline = [], plotNodes = [], onOpenPlot, onOpenScene, characterId, onOpenCharacter, w, line }: {
  projectId: string; outline?: OutlineNode[]; plotNodes?: PlotNode[]; onOpenPlot?: (nodeId: string) => void; onOpenScene?: (nodeId: string) => void
  characterId?: string; onOpenCharacter?: (id: string) => void
  w?: WriterWorkspace; line?: PlotNode
}) {
  const c = useCharacters(projectId)
  const { ui } = useSettings()
  const points = useMemo(() => storyPoints(outline), [outline])
  const { doc } = c
  // On the desk the bar's Save saves the character and its Undo acts on it (R0 FX5): there is no Save, Undo or Redo of its own then.
  const page = useRef<HTMLDivElement>(null)
  const hosted = useToolSave({ status: c.saveStatus, countdown: c.saveCountdown, save: c.saveNow, history: { canUndo: c.canUndo, canRedo: c.canRedo, onUndo: c.undo, onRedo: c.redo } }, page)
  const store = useCast(projectId)
  // The whole cast, with the open character as it is being edited.
  const all = useMemo(() => {
    const rest = store.cast.map(d => (doc && d.id === doc.id ? doc : d))
    return doc && !rest.some(d => d.id === doc.id) ? [...rest, doc] : rest
  }, [store.cast, doc])
  const [sheetNote, setSheetNote] = useState('')
  // What readers see comes with publishing, in a later version (features.ts).
  const [readers, setReaders] = useState(false)
  const nodes = w ? w.plotNodes : plotNodes
  const theirs = doc ? line ?? nodes.find(n => n.characterId === doc.id) : undefined

  // The first character opens by itself.
  useEffect(() => {
    if (c.status === 'ready' && characterId && c.openId === null) { void c.open(characterId); return }
    if (c.status === 'ready' && c.openId === null && c.cast.length > 0 && !hasPending('char')) void c.open(c.cast[0].id)
    // Only when the list has loaded (opening is not repeated after a character is closed by deleting it).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.status])

  // A link from another console asked for a character.
  usePendingOpen('char', c.status === 'ready' && !characterId, id => { void c.open(id) })

  if (c.status === 'error') {
    return (
      <div className="charNote" role="alert">
        <p>{c.loadError ?? 'The characters could not be loaded.'}</p>
        <button type="button" className="charIconBtn" aria-label="Try loading again" title="Try loading again" onClick={() => { void c.reload() }}><RedoIcon size={18} /></button>
      </div>
    )
  }
  if (c.status === 'loading') return <p className="charNote" role="status">Loading the cast…</p>

  return (
    <div className="charPage" ref={page}>
        {(!characterId || !hosted || V2_FEATURES) && (
          <div className="charBar">
            {!characterId && <h2 className="charBarTitle">Characters</h2>}
            <div className="charTools" role="toolbar" aria-label="The character’s sheet">
              {V2_FEATURES && doc && <button type="button" className="charIconBtn charToolBtn" aria-pressed={readers} onClick={() => setReaders(v => !v)}><ExportIcon size={18} /><span>For readers</span></button>}
            </div>
            {!hosted && <SaveCluster
              status={c.saveStatus} onSave={() => { void c.saveNow() }} scope=".charPage"
              history={{ canUndo: c.canUndo, canRedo: c.canRedo, onUndo: c.undo, onRedo: c.redo }}
              autosave={{ mode: autosaveModeOf(ui), onChange: setAutosaveMode, nextSaveAt: c.saveCountdown.nextSaveAt, wait: c.saveCountdown.wait }}
            />}
          </div>
        )}
        {c.saveStatus.error && <p className="charNote charNote--error" role="alert">{c.saveStatus.error}</p>}
        {sheetNote && <p className="charNote charNote--error" role="alert">{sheetNote}</p>}
        {c.notice && <p className="charNote charNote--error" role="alert">{c.notice}</p>}
        <div className="charSplit">
          {!characterId && <CharacterList c={c} />}
          {V2_FEATURES && doc && readers && <ForReadersSection projectId={projectId} doc={doc} edit={c.edit} savedAt={c.saveStatus.lastSavedAt} />}
          {doc && !(V2_FEATURES && readers) && (
            <CharacterSheet
              key={doc.id} projectId={projectId} c={c} doc={doc} cast={all} outline={outline} points={points} w={w} line={theirs && w ? theirs : undefined}
              onOpenCharacter={id => { if (onOpenCharacter) onOpenCharacter(id); else void c.open(id) }}
              tools={(
                <button
                  type="button" className="charIconBtn" aria-label="Save the character sheet as an image" title="Save the character sheet as an image (a PNG with what is written of them)"
                  onClick={() => { setSheetNote(''); void exportSheet(doc, 1, sheetWords(characterLibraryNow(), doc, nodes, theirs)).then(r => { if (r === 'unavailable') setSheetNote('The sheet could not be made.') }) }}
                ><ImageIcon size={18} /></button>
              )}
              extras={{
                relationships: <RelationshipsSection projectId={projectId} c={c} doc={doc} points={points} />,
                story: <><Appearances doc={doc} edit={c.edit} points={points} /><WorldLinks projectId={projectId} self={`char:${doc.id}`} plotNodes={nodes} onOpenPlot={onOpenPlot} outline={outline} onOpenScene={onOpenScene} /></>,
              }}
            />
          )}
          {doc ? null : (
            <p className="charNote charEmpty">{c.cast.length === 0 ? 'Make a character to start: they come with a look to change.' : 'Pick a character in the list to open it.'}</p>
          )}
        </div>
    </div>
  )
}
