import { useMemo, useState, type ReactNode } from 'react'
import type { CharacterDoc, CharacterLibrary, CreatorLook, OutlineNode, PlotCustomFieldDef, PlotNode } from '../../../../../api/types'
import { PlusIcon } from '../../../../icons'
import { outlineIndex, placesOf, type OutlineIndex } from '../../bookcase/plot/assigning'
import { AssignSquare, placeName } from '../../bookcase/plot/assignTool'
import { CarriedItems } from '../../items/CarriedItems'
import { Inventory } from '../../items/Inventory'
import type { Worn } from '../../items/itemModel'
import { PlotValueCard } from '../../PlotValueCard'
import { isScrapField } from '../../plotFields'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { AreaTools, type Change } from '../CreatorSection'
import { areaWords } from '../creator/words'
import type { StoryPoint } from '../story'
import { SETS, areaOf, areaOfField, areasIn, fieldId, setName, type Area } from './areas'
import { FIRST, formName, sourceOf } from './forms'

// The panel beside the zoomed figure (R3; the board's section 2): the area that is open. For an area of the look, its tools (picture tiles, swatches, sliders) and
// then what the story has of it: the plotpoint this form has for it (named and described from the look, with its ticks, its band and its square to place it), or a
// word that the form has it from an earlier one. For an area of words, its plotpoints, written by the writer, for this form and the others. `w` and `line` are the
// workspace and the character's plotline (without them the tools still work, and the words the look gives are shown plainly).

const LOOK_SETS = ['body', 'face', 'hair', 'clothes', 'accessories', 'pose-and-emotion']
export const isLookSet = (set: string): boolean => LOOK_SETS.includes(set)
// The fields a character has beyond the built-in areas: the admin's own on the Character element and what is above the plotline, and the writer's on the plotline.
export function otherFields(w: WriterWorkspace | undefined, line: PlotNode | undefined): PlotCustomFieldDef[] {
  if (!w || !line) return []
  const out: PlotCustomFieldDef[] = []
  for (let n: PlotNode | undefined = line; n; n = n.parentId ? w.plotNodeById.get(n.parentId) : undefined) {
    out.unshift(...n.customFieldDefs.filter(d => !areaOfField(d.id) && !isScrapField(d) && !d.kind))
    if (!n.parentId && n.kind !== 'element') { const el = w.plotNodes.find(x => x.kind === 'element' && x.element === 'character'); if (el && el.id !== n.id) out.unshift(...el.customFieldDefs.filter(d => !areaOfField(d.id) && !d.kind)) }
  }
  return out
}

const whereSay = (ix: OutlineIndex, node: PlotNode): string => {
  const places = placesOf(ix, node)
  return places.length === 0 ? 'Not placed in the story yet' : `${placeName(ix, places[0].node)}${places.length > 1 ? `, and ${places.length - 1} more` : ''}`
}

// The plotpoints of one field of the character, this form's first, with a button to write one for this form.
function Points({ w, line, ix, doc, points, form, field, name, note }: {
  w: WriterWorkspace; line: PlotNode; ix: OutlineIndex; doc: CharacterDoc; points: StoryPoint[]; form: string; field: string; name: string; note?: ReactNode
}) {
  const [fresh, setFresh] = useState<string | null>(null)
  const all = (w.plotChildrenByParentId.get(line.id) ?? []).filter(n => n.kind === 'plotpoint' && n.fieldId === field && !n.refId)
  const mine = all.filter(n => (n.trait?.form ?? FIRST) === form), rest = all.filter(n => (n.trait?.form ?? FIRST) !== form)
  const card = (p: PlotNode) => (
    <PlotValueCard key={p.id} w={w} point={p} fieldName={name} autoFocus={fresh === p.id} assign={{ square: <AssignSquare node={p} title={p.title || 'Untitled'} />, where: whereSay(ix, p) }} />
  )
  return (
    <section className="shPoints" aria-label={`${name}, in the story`}>
      <h5 className="shPointsHead">
        <span>{name}</span>
        <button type="button" className="charIconBtn" aria-label={`Write a plotpoint of ${name} for ${formName(doc, points, form)}`} title={`Write a plotpoint of ${name.toLowerCase()} for this form`} onClick={() => setFresh(w.addSheetPoint(line.id, field, form))}><PlusIcon size={14} /></button>
      </h5>
      {note}
      {mine.map(card)}
      {mine.length === 0 && !note && <p className="charHint">Nothing in this form yet.</p>}
      {rest.length > 0 && (
        <details className="shOther">
          <summary>{rest.length === 1 ? 'One in another form' : `${rest.length} in other forms`}</summary>
          {rest.map(card)}
        </details>
      )}
    </section>
  )
}

export function AreaPanel({ library, projectId, doc, points, outline, form, set, area, onArea, look, change, ties, w, line, extra, heading, tools, hidden = [] }: {
  library: CharacterLibrary; projectId: string; doc: CharacterDoc; points: StoryPoint[]; outline: OutlineNode[]
  form: string
  // The general area open (an id of SETS, or 'own' for the other fields), and the specific one in it (a built-in area's id, or a field's id for 'own').
  set: string; area: string | null; onArea: (area: string | null) => void
  // The look this form shows, and the way to change it.
  look: CreatorLook; change: Change; ties: Worn[]
  w?: WriterWorkspace; line?: PlotNode
  // What a general area shows beside its plotpoints (the relationships, the other names).
  extra?: ReactNode
  // The title of a general area that is not one of the built-in ones (the relationships, the other names), and what stands at the right of the title (the dice).
  heading?: string; tools?: ReactNode
  // The areas of this general area the project does not use.
  hidden?: string[]
}) {
  const ix = useMemo(() => outlineIndex(outline), [outline])
  const others = useMemo(() => otherFields(w, line), [w, line])
  const built = SETS.some(s => s.id === set)
  const inSet: Array<{ id: string; name: string; area?: Area }> = built ? areasIn(set).filter(a => !hidden.includes(a.id)).map(a => ({ id: a.id, name: a.name, area: a })) : set === 'own' ? others.map(d => ({ id: d.id, name: d.name })) : []
  const shown = area ? inSet.filter(a => a.id === area) : inSet
  const title = built ? setName(set) : set === 'own' ? 'More of their own' : heading ?? ''
  return (
    <section className="charPanel shPanel" aria-label={area ? shown[0]?.name ?? title : title}>
      <header className="shPanelHead">
        <div className="shPanelTop"><h4 className="shPanelTitle">{title}{area && shown[0] ? <span> › {shown[0].name}</span> : null}</h4>{tools}</div>
        {inSet.length > 1 && (
          <div className="charRow" role="group" aria-label={`The areas of ${title}`}>
            <button type="button" className="charChip" aria-pressed={!area} onClick={() => onArea(null)}>All</button>
            {inSet.map(a => <button key={a.id} type="button" className="charChip" aria-pressed={area === a.id} onClick={() => onArea(a.id)}>{a.name}</button>)}
          </div>
        )}
      </header>
      <div className="shPanelScroll">
        {isLookSet(set) && (!area || areaOf(area)?.look) && <div className="charCreator shTools"><div className="shToolsIn"><AreaTools library={library} look={look} change={change} set={set} area={area} ties={ties} /></div></div>}
        {set === 'inventory' && (
          <>
            <Inventory key={`${doc.id}:${form}`} projectId={projectId} characterId={doc.id} outline={outline} />
            <CarriedItems projectId={projectId} characterId={doc.id} outline={outline} />
          </>
        )}
        {extra}
        {shown.length > 0 && <h5 className="shStoryHead">In the story</h5>}
        {shown.map(a => {
          const field = a.area ? fieldId(a.area.id) : a.id
          // (A look's area this form does not change: it has it from an earlier form, whose plotpoint is the one that says it.)
          const from = a.area?.look ? sourceOf(doc, points, form, a.area) : form
          const note = a.area?.look && from !== form
            ? <p className="charHint">As in {formName(doc, points, from)}: this form does not change {a.area.name.toLowerCase()}. Change it above to give this form its own.</p>
            : undefined
          if (w && line) return <Points key={a.id} w={w} line={line} ix={ix} doc={doc} points={points} form={a.area?.look ? from : form} field={field} name={a.name} note={note} />
          const words = a.area?.look ? areaWords(library, look, a.area.id) : null
          return (
            <section key={a.id} className="shPoints" aria-label={`${a.name}, in words`}>
              <h5 className="shPointsHead"><span>{a.name}</span></h5>
              {words?.title ? <div className="shPlain"><b>{words.title}</b>{words.body && <span>{words.body}</span>}</div> : <p className="charHint">Its plotpoints are with the plot.</p>}
            </section>
          )
        })}
      </div>
    </section>
  )
}
