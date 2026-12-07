import { useEffect, useMemo, useState } from 'react'
import type { OutlineNode, PlotNode } from '../../../../api/types'
import { SaveCluster } from '../../../../components/SaveCluster'
import { setAutosaveMode, useSettings } from '../../../../settings/settingsStore'
import { autosaveModeOf } from '../../../../theme/types'
import { BodyIcon, ClockIcon, ExportIcon, FaceIcon, ImageIcon, LinkIcon, ListIcon, PencilIcon, RedoIcon, TeamIcon } from '../../../icons'
import { CharacterList } from './CharacterList'
import { AppearanceSection } from './AppearanceSection'
import { CastSection } from './CastSection'
import { WorldLinks } from '../links/WorldLinks'
import { CarriedItems } from '../items/CarriedItems'
import { Inventory } from '../items/Inventory'
import { hasPending, usePendingOpen } from '../links/worldNav'
import { ForReadersSection } from './ForReadersSection'
import { useCast } from './castStore'
import { V2_FEATURES } from '../../../../features'
import { exportSheet } from './sheet'
import { CreatorSection } from './CreatorSection'
import { ProfileSection } from './ProfileSection'
import { RelationshipsSection } from './RelationshipsSection'
import { StorySection } from './StorySection'
import { storyPoints } from './story'
import { useCharacters } from './useCharacters'
import './characters.scss'

export type CharacterSection = 'appearance' | 'portrait' | 'profile' | 'relationships' | 'story' | 'cast' | 'readers'
type Section = CharacterSection
const SECTIONS: Array<{ section: Section; label: string; Icon: typeof FaceIcon }> = [
  { section: 'appearance', label: 'Appearance', Icon: PencilIcon },
  { section: 'portrait', label: 'Look', Icon: BodyIcon },
  { section: 'profile', label: 'Profile', Icon: ListIcon },
  { section: 'relationships', label: 'Relationships', Icon: LinkIcon },
  { section: 'story', label: 'Story', Icon: ClockIcon },
  { section: 'cast', label: 'The cast', Icon: TeamIcon },
  // What readers see comes with publishing, in a later version (features.ts).
  ...(V2_FEATURES ? [{ section: 'readers' as const, label: 'For readers', Icon: ExportIcon }] : []),
]
// Project > Characters: the cast. A list of characters and, for the open one, what to work on: its appearance in words, its look (the character creator: the whole figure
// and the portrait cropped from it, made from picture tiles, swatches and a few sliders, with the inventory beside it), its profile, relationships and story, the cast as a
// whole, and what readers see. Edits save the way the Writer's do: the Save button, and autosave when the user has turned it on.
// With `characterId` it is that one character, without the list (the Plot's editor of a character's plotline, SL5a), and `onOpenCharacter` opens another
// (its plotline) when one is chosen in The cast.
export default function CharactersConsole({ projectId, outline = [], plotNodes = [], onOpenPlot, onOpenScene, initialSection = 'appearance', characterId, onOpenCharacter }: {
  projectId: string; outline?: OutlineNode[]; plotNodes?: PlotNode[]; onOpenPlot?: (nodeId: string) => void; onOpenScene?: (nodeId: string) => void; initialSection?: CharacterSection
  characterId?: string; onOpenCharacter?: (id: string) => void
}) {
  const c = useCharacters(projectId)
  const { ui } = useSettings()
  const [section, setSection] = useState<Section>(initialSection)
  const points = useMemo(() => storyPoints(outline), [outline])
  const { doc } = c
  const store = useCast(projectId)
  // The whole cast, with the open character as it is being edited.
  const all = useMemo(() => {
    const rest = store.cast.map(d => (doc && d.id === doc.id ? doc : d))
    return doc && !rest.some(d => d.id === doc.id) ? [...rest, doc] : rest
  }, [store.cast, doc])
  const [sheetNote, setSheetNote] = useState('')
  // The point of the story the Look section shows (empty: from the start); the Story opens a state's look there.
  const [lookAt, setLookAt] = useState('')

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
    <div className="charPage">
        <div className="charBar">
          {!characterId && <h2 className="charBarTitle">Characters</h2>}
          <div className="charTools" role="toolbar" aria-label="What to work on">
            {(doc ? SECTIONS : []).map(({ section: x, label, Icon }) => (
              <button key={x} type="button" className="charIconBtn" aria-pressed={section === x} aria-label={label} title={label} onClick={() => setSection(x)}><Icon size={18} /></button>
            ))}
          </div>
          {doc && (
            <button
              type="button" className="charIconBtn" aria-label="Save the character sheet as an image" title="Save the character sheet as an image (a PNG with the profile in words)"
              onClick={() => { setSheetNote(''); void exportSheet(doc).then(r => { if (r === 'unavailable') setSheetNote('The sheet could not be made.') }) }}
            ><ImageIcon size={18} /></button>
          )}
          <SaveCluster
            status={c.saveStatus} onSave={() => { void c.saveNow() }} scope=".charPage"
            history={{ canUndo: c.canUndo, canRedo: c.canRedo, onUndo: c.undo, onRedo: c.redo }}
            autosave={{ mode: autosaveModeOf(ui), onChange: setAutosaveMode, nextSaveAt: c.saveCountdown.nextSaveAt, wait: c.saveCountdown.wait }}
          />
        </div>
        {c.saveStatus.error && <p className="charNote charNote--error" role="alert">{c.saveStatus.error}</p>}
        {sheetNote && <p className="charNote charNote--error" role="alert">{sheetNote}</p>}
        {c.notice && <p className="charNote charNote--error" role="alert">{c.notice}</p>}
        <div className="charSplit">
          {!characterId && <CharacterList c={c} />}
          {doc && section === 'appearance' && <AppearanceSection doc={doc} edit={c.edit} rename={c.rename} />}
          {doc && section === 'portrait' && <CreatorSection projectId={projectId} doc={doc} edit={c.edit} outline={outline} points={points} at={lookAt} onAt={setLookAt} />}
          {doc && section === 'profile' && <ProfileSection doc={doc} edit={c.edit} />}
          {doc && section === 'relationships' && <RelationshipsSection projectId={projectId} c={c} doc={doc} points={points} />}
          {doc && section === 'cast' && <CastSection c={c} cast={all} doc={doc} onOpen={id => { if (onOpenCharacter) onOpenCharacter(id); else void c.open(id) }} />}
          {V2_FEATURES && doc && section === 'readers' && <ForReadersSection projectId={projectId} doc={doc} edit={c.edit} savedAt={c.saveStatus.lastSavedAt} />}
          {doc && section === 'story' && <StorySection doc={doc} edit={c.edit} points={points} onOpenLook={id => { setLookAt(id); setSection('portrait') }} links={<><Inventory key={doc.id} projectId={projectId} characterId={doc.id} outline={outline} /><CarriedItems projectId={projectId} characterId={doc.id} outline={outline} /><WorldLinks projectId={projectId} self={`char:${doc.id}`} plotNodes={plotNodes} onOpenPlot={onOpenPlot} outline={outline} onOpenScene={onOpenScene} /></>} />}
          {doc ? null : (
            <p className="charNote charEmpty">{c.cast.length === 0 ? 'Make a character to start: a name, a portrait and the words about them.' : 'Pick a character in the list to open it.'}</p>
          )}
        </div>
    </div>
  )
}
