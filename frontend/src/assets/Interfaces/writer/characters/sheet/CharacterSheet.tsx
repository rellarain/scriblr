import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { CharacterDoc, CreatorLook, OutlineNode, PlotNode } from '../../../../../api/types'
import { EyeIcon, PlusIcon, SparkleIcon } from '../../../../icons'
import { PointSelect } from '../../PointSelect'
import { useStoredState } from '../../storage'
import { storySystems } from '../../storyTime'
import { TimePicker } from '../../TimePicker'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { CommitText } from '../CharFields'
import type { Change } from '../CreatorSection'
import { useCharacterLibrary } from '../creator/libraryStore'
import { bodyOf } from '../creator/look'
import type { StoryPoint } from '../story'
import type { Characters } from '../useCharacters'
import { Brainstorm } from './Brainstorm'
import { keptParts } from './canon'
import { FormView } from './FormView'
import { FIRST, addForm, addFormLooking, editForm, formName, formOf, lookOfForm, normalizeForms, sourceOf } from './forms'
import { CastLineup, Lineup, formAge } from './Lineup'
import { lineupOf } from './lineupModel'
import { ReadersView } from './ReadersView'

// A character's sheet (R3; docs/requirements/characters-maps-items.md, section 13): the lineup of their forms (or of the whole cast at one point), and from it a
// form opened (the zoomed figure beside an area's editor), brainstorming (candidates to take from) and readers' versions. It replaces the Appearance, Look,
// Profile, Relationships, Story and Cast sections: what those held is in the areas, as plotpoints of the character's plotline.

export const SILHOUETTES_KEY = 'scriblr.writer.characters.silhouettes'
type View = 'lineup' | 'form' | 'brainstorm' | 'readers'

// Where a new form begins unless the writer says otherwise: the chapter after the last form's (the last chapter when there is none after it); with no chapters,
// outside the story.
function nextStart(doc: CharacterDoc, points: StoryPoint[], outline: OutlineNode[]): string {
  const chapters = points.filter(p => p.kind === 'chapter')
  if (chapters.length === 0) return ''
  const last = Math.max(0, ...lineupOf(doc, points, outline).chapterOf.values())
  return chapters[Math.min(chapters.length - 1, last + 1)].id
}

export function CharacterSheet({ projectId, c, doc, cast, outline, points, w, line, onOpenCharacter, extras, tools }: {
  projectId: string; c: Characters; doc: CharacterDoc
  // The whole cast (the open character as it is being edited), for the cast's lineup.
  cast: CharacterDoc[]
  outline: OutlineNode[]; points: StoryPoint[]
  // The workspace and the character's plotline: with them the plotpoints are shown and written; without them the look's tools still work.
  w?: WriterWorkspace; line?: PlotNode
  onOpenCharacter: (id: string) => void
  // What a general area shows beside its plotpoints, by its id (the relationships' editor, the story's links).
  extras?: Record<string, ReactNode>
  // What stands at the end of the lineup's top row (the sheet saved as a picture).
  tools?: ReactNode
}) {
  const library = useCharacterLibrary()
  const [view, setView] = useState<View>('lineup')
  const [form, setForm] = useState<string>(FIRST)
  const [backTo, setBackTo] = useState<View>('lineup')
  const [who, setWho] = useState<'forms' | 'cast'>('forms')
  const [castAt, setCastAt] = useState('')
  const [silhouettes, setSilhouettes] = useStoredState<boolean>(SILHOUETTES_KEY, false)
  const systems = storySystems()
  const edit = c.edit
  // A form from before the sheet may still hold a whole copy of the look: it is made changes once, as the character is opened.
  useEffect(() => { edit(d => normalizeForms(d, points), 'forms.normalize') }, [doc.id, edit, points])
  const nodes = useMemo(() => (w && line ? (w.plotChildrenByParentId.get(line.id) ?? []).filter(n => n.kind === 'plotpoint') : []), [w, line])
  const outlineById = useMemo(() => new Map(outline.map(n => [n.id, n])), [outline])
  // (A form that is gone, by Undo or from another place: back to the lineup.)
  const here = form === FIRST || formOf(doc, form) ? form : FIRST
  const shown: View = here !== form && view !== 'readers' ? 'lineup' : view
  const look = useMemo(() => lookOfForm(doc, points, here), [doc, points, here])
  const held = useMemo(() => keptParts(nodes, outlineById, here, a => sourceOf(doc, points, here, a)), [nodes, outlineById, doc, points, here])

  if (!library) return <p className="charNote" role="status">Loading the character creator…</p>

  const openForm = (id: string) => { setForm(id); setView('form') }
  const brainstorm = (id: string, from: View) => { setForm(id); setBackTo(from); setView('brainstorm') }
  const add = () => {
    let made: string | null = null
    const at = nextStart(doc, points, outline)
    edit(d => { const next = addForm(d, at ? { at } : { outside: true }); made = next.id; return next.doc })
    if (made) openForm(made)
  }
  const takeOver = (taken: CreatorLook) => {
    let made: string | null = null
    edit(d => { const next = addFormLooking(d, points, 'A reader\u2019s version', taken); made = next.id; return next.doc })
    if (made) openForm(made)
  }
  const change: Change = (f, group) => edit(d => editForm(d, points, here, f), group)
  const areasOff = w?.activeProject?.settings.characterAreasOff ?? []

  if (shown === 'form') {
    return (
      <FormView
        key={here} library={library} projectId={projectId} doc={doc} edit={edit} points={points} outline={outline} form={here} nodes={nodes}
        age={formAge(systems, doc, points, here, bodyOf(look).age)} onBack={() => setView('lineup')} onBrainstorm={() => brainstorm(here, 'form')} w={w} line={line}
        extras={extras} areasOff={areasOff} onAreasOff={w ? ids => { void w.setCharacterAreasOff(ids) } : undefined}
      />
    )
  }
  if (shown === 'brainstorm') {
    return <Brainstorm key={here} library={library} name={doc.name} formName={formName(doc, points, here)} first={here === FIRST} look={look} held={held} change={change} onBack={() => setView(backTo)} />
  }
  if (shown === 'readers') return <ReadersView library={library} doc={doc} points={points} outline={outline} nodes={nodes} onTake={takeOver} onBack={() => setView('lineup')} />

  return (
    <div className="shSheet">
      <div className="charRow shTop">
        <span className="shNameField" title="Their name"><CommitText label="Name of the character" value={doc.name} max={120} onCommit={c.rename} /></span>
        <span className="charRow" role="group" aria-label="Who stands in the lineup">
          <button type="button" className="charChip" aria-pressed={who === 'forms'} onClick={() => setWho('forms')}>Their forms</button>
          <button type="button" className="charChip" aria-pressed={who === 'cast'} onClick={() => setWho('cast')}>The cast</button>
        </span>
        {who === 'cast' && points.length > 0 && <PointSelect className="charSelect charSelect--auto" label="The cast at" value={castAt} points={points} none="From the start" prefix="At " onChange={setCastAt} />}
        <button type="button" className="charChip" aria-pressed={silhouettes} title="Every figure in one flat colour, to see whether they can be told apart by shape alone" onClick={() => setSilhouettes(v => !v)}>Silhouettes</button>
        <span className="shGrow" />
        <label className="shBorn" title="When they were born: their age at each form is worked out from it and the story’s time there">
          <span className="charLabel">Born</span>
          <TimePicker systems={systems} value={doc.born ?? null} label={`When ${doc.name} was born`} placeholder="Not set" onChange={next => edit(d => ({ ...d, born: next }), 'born')} />
        </label>
        <button type="button" className="charIconBtn charToolBtn" title="A form: how they look later in the story (a new outfit, a scar, ten years on), or outside it" onClick={add}><PlusIcon size={16} /><span>A form</span></button>
        <button type="button" className="charIconBtn charToolBtn" title="Brainstorm: several candidates to choose from" onClick={() => brainstorm(FIRST, 'lineup')}><SparkleIcon size={16} /><span>Brainstorm</span></button>
        <button type="button" className="charIconBtn charToolBtn" title="Readers’ versions: what a reader might imagine from what the story has said" onClick={() => setView('readers')}><EyeIcon size={16} /><span>Readers’ versions</span></button>
        {tools}
      </div>
      {who === 'forms'
        ? <Lineup library={library} doc={doc} points={points} outline={outline} nodes={nodes} systems={systems} silhouettes={silhouettes} onOpen={openForm} />
        : <CastLineup library={library} cast={cast} points={points} at={castAt} systems={systems} silhouettes={silhouettes} openId={doc.id} onOpen={id => (id === doc.id ? openForm(FIRST) : onOpenCharacter(id))} />}
      <p className="charHint">
        {who === 'cast' ? 'Everyone as they are at this point of the story. Press someone to open them.'
          : doc.states.length === 0 ? 'One form so far. Press it to open it: the figure, large, with its areas. A form adds how they look later in the story, or outside it.'
            : 'Press a form to open it. Under the floor, each area that changes across the chapters: filled where the story says it.'}
      </p>
    </div>
  )
}
