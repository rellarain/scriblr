import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { CharacterDoc, CharacterLibrary, OutlineNode, PlotNode } from '../../../../../api/types'
import { CheckIcon, ChevronLeftIcon, CloseIcon, DiceIcon, PlusIcon, SparkleIcon, TrashIcon } from '../../../../icons'
import { wornAt } from '../../items/itemModel'
import { useItemWorld } from '../../items/useItemWorld'
import { PointSelect } from '../../PointSelect'
import { pointIdOf, whenPatch } from '../../storyTime'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { TextField } from '../CharFields'
import type { Change } from '../CreatorSection'
import { withWorn } from '../creator/look'
import { renderLook } from '../creator/render'
import { describeLook } from '../creator/words'
import type { StoryPoint } from '../story'
import { AreaPanel, isLookSet, otherFields } from './AreaPanel'
import { LOOK_AREAS, SETS, areasIn, fieldId, setId } from './areas'
import { keptParts } from './canon'
import { FIRST_NAME, editForm, formName, formOf, isOutside, lookOfForm, patchForm, removeForm, sourceOf } from './forms'
import { areasOfSet, rollAreas } from './rolls'
import { zoomBoxes } from './zoomBoxes'
import { ZoomFigure } from './ZoomFigure'

// A form opened (R3; the board's section 2): the figure drawn large with its labelled boxes, and beside it the area that is open with its tools and what the story
// has of it. With no area open, beside the figure is the list of the general areas that have no place on it (the pose, the accessories, the inventory, who they
// are in words, the relationships, the other names, and fields of the writer's own). A later form says where it begins (a point of the story, or outside it), has a
// name, and can be deleted; the first form is the character's own look. The dice rolls the area that is open (everything but the body when none is), and leaves
// alone what is placed in the story or locked by hand.

// The general areas with a box on the figure; the rest are listed beside it.
const ON_FIGURE = ['body', 'face', 'hair', 'clothes']
export const EXTRA_SETS = [{ id: 'relationships', name: 'Relationships' }, { id: 'names', name: 'Other names' }]

type Edit = (change: (d: CharacterDoc) => CharacterDoc, group?: string | null) => void

// The other names of a character: the keywords of their plotline (the plot's names recognised in the text are these).
function OtherNames({ w, line, name }: { w?: WriterWorkspace; line?: PlotNode; name: string }) {
  const [text, setText] = useState('')
  if (!w || !line) return <p className="charHint">Other names and titles are kept as the keywords of {name}’s plotline, in the plot.</p>
  const add = () => { if (text.trim()) { w.addPlotKeyword(line.id, text); setText('') } }
  return (
    <section className="shNames" aria-label={`Other names of ${name}`}>
      <p className="charHint">Names and titles {name} also goes by. Each is a keyword of their plotline: the Draft knows them in the text.</p>
      <ul className="shNameList">
        {line.keywords.map(k => (
          <li key={k} className="shNameChip">
            <span>{k}</span>
            <button type="button" className="charIconBtn" aria-label={`Remove the name ${k}`} title={`Remove ${k}`} onClick={() => w.removePlotKeyword(line.id, k)}><CloseIcon size={12} /></button>
          </li>
        ))}
        {line.keywords.length === 0 && <li className="charHint">None yet.</li>}
      </ul>
      <div className="charRow shNameAdd">
        <input className="charInput" aria-label="Another name or title" placeholder="Another name or title" maxLength={80} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
        <button type="button" className="charIconBtn" aria-label="Add the name" title="Add the name" disabled={!text.trim()} onClick={add}><PlusIcon size={16} /></button>
      </div>
    </section>
  )
}

export function FormView({ library, projectId, doc, edit, points, outline, form, nodes, age, onBack, onBrainstorm, w, line, extras, areasOff = [], onAreasOff }: {
  library: CharacterLibrary; projectId: string; doc: CharacterDoc; edit: Edit; points: StoryPoint[]; outline: OutlineNode[]
  // The form that is open ('' is the first), the character's plotpoints (to know what a roll leaves alone), and its age there in words.
  form: string; nodes: PlotNode[]; age: string
  onBack: () => void; onBrainstorm: () => void
  w?: WriterWorkspace; line?: PlotNode
  // What a general area shows beside its plotpoints, by its id (the relationships' editor, the story's links).
  extras?: Record<string, ReactNode>
  // The areas this project does not use (ids of fieldsets and fields), and the way to change them (none: they cannot be changed here).
  areasOff?: string[]; onAreasOff?: (ids: string[]) => void
}) {
  const [set, setSet] = useState<string | null>(null)
  const [area, setArea] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  // The room the figure has across: the whole body of the view when the figure stands above the open area (a narrow page), a little over half of it beside it.
  const body = useRef<HTMLDivElement>(null)
  const [across, setAcross] = useState(0)
  const [stacked, setStacked] = useState(false)
  useEffect(() => {
    const el = body.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const fit = () => { setStacked(el.clientWidth <= 800); setAcross(el.clientWidth <= 800 ? el.clientWidth - 18 : Math.floor(el.clientWidth * 0.56) - 2) }
    const seen = new ResizeObserver(fit)
    seen.observe(el)
    fit()
    return () => seen.disconnect()
  }, [])
  const s = formOf(doc, form)
  const look = useMemo(() => lookOfForm(doc, points, form), [doc, points, form])
  const at = s && !isOutside(s) ? pointIdOf(s) : ''
  // The items worn as parts of the look (the satchel is the shoulder bag): drawn while they have them at this form's point.
  const world = useItemWorld(projectId, outline)
  const worn = useMemo(() => wornAt(world.items, `char:${doc.id}`, points, at), [world.items, doc.id, points, at])
  const drawn = useMemo(() => withWorn(library, look, worn), [library, look, worn])
  const drawing = useMemo(() => renderLook(library, drawn), [library, drawn])
  // (A general area with nothing drawn has no box on the figure: no hair, no clothes. It is opened from the list beside the figure instead.)
  const boxed = useMemo(() => new Set(zoomBoxes(library, drawing).general.map(b => b.id)), [library, drawing])
  const outlineById = useMemo(() => new Map(outline.map(n => [n.id, n])), [outline])
  const held = useMemo(() => keptParts(nodes, outlineById, form, a => sourceOf(doc, points, form, a)), [nodes, outlineById, doc, points, form])
  const change: Change = (f, group) => edit(d => editForm(d, points, form, f), group)
  const name = formName(doc, points, form)
  const off = new Set(areasOff)
  const own = otherFields(w, line)
  const beside = [
    ...SETS.filter(x => (ON_FIGURE.includes(x.id) ? !boxed.has(x.id) : !off.has(setId(x.id)))),
    ...EXTRA_SETS, ...(own.length > 0 ? [{ id: 'own', name: 'More of their own' }] : []),
  ]
  const open = (next: string | null, inner: string | null = null) => { setSet(next); setArea(inner) }
  // (No dice where a roll changes nothing: the stance and the emotion, an area of words, and the age and the limbs, which a roll leaves as they are.)
  const rolls = (set === null || (isLookSet(set) && set !== 'pose-and-emotion')) && (!area || (area !== 'age' && area !== 'limbs' && areasOfSet(set ?? '').some(a => a.id === area)))
  const roll = () => {
    const areas = set === null ? LOOK_AREAS.filter(a => a.set !== 'body' && a.set !== 'pose-and-emotion') : area ? areasOfSet(set).filter(a => a.id === area) : set === 'accessories' ? areasIn('accessories') : set === 'clothes' ? areasIn('clothes').filter(a => a.look) : areasOfSet(set)
    change(l => rollAreas(library, l, areas, held, Math.random))
  }
  const rollWhat = set === null ? 'the face, the hair and the clothes (the body stays)' : area ? `the ${(areasOfSet(set).find(a => a.id === area)?.name ?? 'area').toLowerCase()}` : `the ${(SETS.find(x => x.id === set)?.name ?? 'area').toLowerCase()}`
  const dice = rolls && (
    <button type="button" className="charIconBtn charDice" aria-label={`Roll ${rollWhat}`} title={`Roll ${rollWhat} at random. What is placed in the story or locked by hand is left alone.`} onClick={roll}><DiceIcon size={20} /></button>
  )
  const words = describeLook(library, drawn, doc.name)
  // The areas of words this project hides are left out of a general area's list.
  const hiddenIn = (id: string) => areasIn(id).filter(a => off.has(fieldId(a.id))).map(a => a.id)

  return (
    <div className="shForm">
      <header className="shFormHead">
        <button type="button" className="charIconBtn charToolBtn" aria-label="Back to the lineup" title="Back to the lineup" onClick={onBack}><ChevronLeftIcon size={16} /><span>The lineup</span></button>
        {s ? (
          <input className="charInput shFormName" aria-label="The name of this form" title="The name of this form" maxLength={80} placeholder={name} value={s.name ?? ''} onChange={e => edit(d => patchForm(d, form, { name: e.target.value }), `form.${form}.name`)} />
        ) : <b className="shFormName shFormName--first">{FIRST_NAME}</b>}
        {s && (
          <label className="shFormAt">
            <span className="charLabel">Begins</span>
            <PointSelect
              className="charSelect charSelect--auto" label="Where this form begins" title="Where in the story this form begins. Placing its plotpoints in the outline is what says the story states them."
              value={at} points={points} none="Outside the story"
              onChange={id => edit(d => patchForm(d, form, id ? { ...whenPatch(id), outside: false } : { ...whenPatch(''), outside: true }), `form.${form}.at`)}
            />
          </label>
        )}
        <span className="charHint shFormAge">{age}</span>
        <span className="shGrow" />
        {!set && dice}
        <button type="button" className="charIconBtn" aria-label="Brainstorm this form" title="Brainstorm this form: several candidates to choose from" onClick={onBrainstorm}><SparkleIcon size={18} /></button>
        {s && (confirming ? (
          <span className="charConfirm" role="group" aria-label={`Delete ${name}?`}>
            <button type="button" className="charIconBtn" aria-label="Confirm delete" title="Delete this form (its plotpoints that are placed in the story stay as your own)" onClick={() => { setConfirming(false); edit(d => removeForm(d, form)); onBack() }}><CheckIcon size={16} /></button>
            <button type="button" className="charIconBtn" aria-label="Cancel delete" title="Cancel" onClick={() => setConfirming(false)}><CloseIcon size={16} /></button>
          </span>
        ) : <button type="button" className="charIconBtn" aria-label={`Delete the form ${name}`} title="Delete this form" onClick={() => setConfirming(true)}><TrashIcon size={16} /></button>)}
      </header>
      <div className="shFormBody" ref={body}>
        <div className="shFigCol">
          {set && <button type="button" className="charChip shAllAreas" onClick={() => open(null)}><ChevronLeftIcon size={12} /> All areas</button>}
          <div className="shFigScroll">
            <ZoomFigure library={library} look={drawn} name={`${doc.name}, ${name}`} set={set} area={area} onSet={id => open(id)} onArea={id => setArea(id)} maxWidth={across || undefined} height={stacked ? 360 : 640} drawing={drawing} />
          </div>
        </div>
        {set ? (
          <AreaPanel
            library={library} projectId={projectId} doc={doc} points={points} outline={outline} form={form} set={set} area={area} onArea={setArea} look={look} change={change} ties={worn} w={w} line={line}
            heading={EXTRA_SETS.find(x => x.id === set)?.name} tools={dice || undefined} hidden={hiddenIn(set)}
            extra={set === 'names' ? <OtherNames w={w} line={line} name={doc.name} /> : extras?.[set]}
          />
        ) : (
          <div className="shBeside">
            <section className="shNotOn" aria-label="Areas with no place on the figure">
              <h4 className="charLabel">Not on the figure</h4>
              <div className="shNotOnList">
                {beside.map(x => <button key={x.id} type="button" className="charChip shNotOnBtn" onClick={() => open(x.id)}>{x.name}</button>)}
              </div>
              <p className="charHint">Press an area on the figure, or one of these, to open it.</p>
            </section>
            {s && (
              <details className="shFold">
                <summary>About this form</summary>
                <div className="shFoldIn">
                  <TextField label="How they are" max={120} value={s.mood} onChange={v => edit(d => patchForm(d, form, { mood: v }), `form.${form}.mood`)} />
                  <TextField label="What they want now" max={500} value={s.goal} onChange={v => edit(d => patchForm(d, form, { goal: v }), `form.${form}.goal`)} />
                  <TextField label="Where they are" max={120} value={s.where} onChange={v => edit(d => patchForm(d, form, { where: v }), `form.${form}.where`)} />
                  <TextField label="A note" multiline rows={2} max={2000} value={s.note} onChange={v => edit(d => patchForm(d, form, { note: v }), `form.${form}.note`)} />
                </div>
              </details>
            )}
            <section className="charCreatorWords" aria-label="This form in words">
              <h4 className="charCreatorSecT"><span>In words</span></h4>
              <p className="charCreatorQuote">{words.appearance}</p>
            </section>
            {onAreasOff && (
              <details className="shFold">
                <summary>Areas this project uses</summary>
                <div className="shFoldIn">
                  <p className="charHint">Untick what this project does not use: it is left off every character’s sheet here. Nothing written is lost.</p>
                  {SETS.filter(x => !isLookSet(x.id)).map(x => {
                    const sid = setId(x.id), on = !off.has(sid)
                    const toggle = (id: string) => onAreasOff(off.has(id) ? areasOff.filter(o => o !== id) : [...areasOff, id])
                    return (
                      <div key={x.id} className="shUse">
                        <label className="shUseSet"><input type="checkbox" className="wrAnswerBox" checked={on} onChange={() => toggle(sid)} /> {x.name}</label>
                        {on && areasIn(x.id).length > 1 && (
                          <span className="shUseAreas">
                            {areasIn(x.id).map(a => <label key={a.id}><input type="checkbox" className="wrAnswerBox" checked={!off.has(fieldId(a.id))} onChange={() => toggle(fieldId(a.id))} /> {a.name}</label>)}
                          </span>
                        )}
                      </div>
                    )
                  })}
                </div>
              </details>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
