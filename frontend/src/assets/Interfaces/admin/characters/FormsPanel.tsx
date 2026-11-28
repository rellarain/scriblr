import { useState } from 'react'
import type { ModelAxis, ModelAxisKind, ModelContent, ModelForm, ModelObject, ModelShape } from '../../../../api/types'
import { CopyIcon, PlusIcon, StarIcon, TrashIcon } from '../../../icons'
import type { Selection } from './designerState'
import { blendMoved, formDrawn } from './engine/blendEdit'
import { overrideState, type LookChange } from './engine/formEdit'
import { blendBase, chosenForm, isBlend } from './engine/forms'
import { LIMITS } from './engine/limits'
import { LookRow } from './FormsTab'
import { FormThumb, formThumbs } from './FormThumbs'
import { NAME_MAX, objectById, objectOfShape, shapeById } from './modelContent'
import type { Choices } from './engine/forms'
import { Stepper } from './Stepper'

// The shape editor's Forms tab (slice 9f-3): an object's axes, each a blend (its forms move the base's points, so they mix and follow the body) or a swap (each form drawn
// freely, one shown at a time, owning shapes of its own: the locks of a hairstyle). A card for each form, with where it is drawn; choosing one shows it on the canvas, and
// the canvas then draws that form (the base as a dashed outline). The chosen form's effect on each shape, its paint, and what a shape shares with other axes.

export interface FormsPanelActions {
  selectObject: (id: string) => void
  choose: (objectId: string, axisId: string, formId: string) => void
  addAxis: (objectId: string, kind: ModelAxisKind) => void
  removeAxis: (objectId: string, axisId: string) => void
  renameAxis: (objectId: string, axisId: string, name: string) => void
  setKind: (objectId: string, axisId: string, kind: ModelAxisKind) => void
  setRoll: (objectId: string, axisId: string, roll: number) => void
  toggleGenre: (objectId: string, axisId: string, genreId: string) => void
  addForm: (objectId: string, axisId: string) => void
  copyForm: (objectId: string, axisId: string, formId: string) => void
  renameForm: (objectId: string, axisId: string, formId: string, name: string) => void
  makeDefault: (objectId: string, axisId: string, formId: string) => void
  removeForm: (objectId: string, axisId: string, formId: string) => void
  // a shape back to the base in a form (a blend form's moves, or a swap form's outline or hiding, taken away)
  backToBase: (objectId: string, axisId: string, formId: string, shapeId: string) => void
  hide: (objectId: string, axisId: string, formId: string, shapeId: string) => void
  setOwn: (objectId: string, axisId: string, formId: string, shapeId: string, on: boolean) => void
  // a shape of a hair object behind the head (the back layer) or over the face (the front)
  setLayer: (shapeId: string, back: boolean) => void
  setLook: (objectId: string, axisId: string, formId: string, shapeId: string, look: LookChange | null) => void
}

export interface FormsPanelProps { content: ModelContent; sel: Selection; choices: Choices; actions: FormsPanelActions }

const label = (name: string, fallback: string) => name.trim() || fallback
// the back layer of hair: drawn behind every part of the body (see the hair part's locks)
export const isBackLayer = (s: ModelShape) => s.z <= 1

export function FormsPanel({ content, sel, choices, actions }: FormsPanelProps) {
  const object = sel.kind === 'object' ? objectById(content, sel.id) : sel.kind === 'shape' ? objectOfShape(content, sel.id) : undefined
  if (!object) {
    const withAxes = content.objects.filter(o => !o.mirrorOf && (o.axes ?? []).length > 0)
    return (
      <div className="cmTabBody">
        <h2 className="cmInsTitle">Forms</h2>
        <p className="cmInsText">Forms belong to an object: the shape of the eyes, a nose, a hairstyle. Open an object, or a shape in one, to draw its forms. The Overview chooses them for the test character.</p>
        {withAxes.length > 0 && (
          <ul className="cmPlain cmFormObjects" aria-label="Objects with forms">
            {withAxes.map(o => <li key={o.id}><button type="button" className="cmLink" onClick={() => actions.selectObject(o.id)}>{label(o.name, 'Untitled object')}</button> <small>{(o.axes ?? []).map(a => `${label(a.name, 'Axis')} · ${a.options.length}`).join(', ')}</small></li>)}
          </ul>
        )}
      </div>
    )
  }
  const name = label(object.name, 'Untitled object')
  const original = object.mirrorOf ? objectById(content, object.mirrorOf) : undefined
  const axes = object.axes ?? []
  return (
    <div className="cmTabBody">
      <h2 className="cmInsTitle">Forms of {name}</h2>
      {original ? (
        <>
          <p className="cmInsText">{name} is the twin of {label(original.name, 'another object')}: it follows the forms chosen there.</p>
          <button type="button" className="cmBtn cmBtn--small" onClick={() => actions.selectObject(original.id)}>Go to {label(original.name, 'the original')}</button>
        </>
      ) : (
        <>
          {object.shapes.some(id => shapeById(content, id)?.mirrorOf) && <p className="cmInsText">The twins in {name} follow the forms of their originals.</p>}
          {axes.length === 0 && <p className="cmInsText">No axes yet. An axis is a way {name} can vary, such as the shape of the eyes or a hairstyle. A blend axis's forms move the points of the shapes, so they mix and follow the body; a swap axis's forms are drawn freely, one shown at a time.</p>}
          {axes.map(axis => <AxisCard key={axis.id} content={content} object={object} axis={axis} choices={choices} actions={actions} />)}
          <div className="cmInline">
            <button type="button" className="cmBtn cmBtn--small" disabled={axes.length >= LIMITS.axesMax} title={axes.length >= LIMITS.axesMax ? `An object may have at most ${LIMITS.axesMax} axes` : `Another way ${name} can vary`} onClick={() => actions.addAxis(object.id, 'blend')}><PlusIcon size={12} /> Axis</button>
            <span className="cmCount" title="Axes of the object">{axes.length} of {LIMITS.axesMax}</span>
          </div>
        </>
      )}
    </div>
  )
}

function AxisCard({ content, object, axis, choices, actions }: { content: ModelContent; object: ModelObject; axis: ModelAxis; choices: Choices; actions: FormsPanelActions }) {
  const [confirm, setConfirm] = useState<'axis' | 'form' | null>(null)
  const o = object.id, a = axis.id, title = label(axis.name, 'Untitled axis'), blend = isBlend(axis)
  const chosen = chosenForm(object, axis, choices)
  const base = blendBase(axis)
  const thumbs = formThumbs(content, object, axis, choices)
  const editing = chosen && (blend ? chosen.id !== base?.id : chosen.id !== axis.initial)
  const status = (f: ModelForm) => {
    if (blend && f.id === base?.id) return f.id === axis.initial ? 'base · default' : 'base'
    const d = formDrawn(content, object, axis, f), where = d.side ? 'front · side' : d.front ? 'front only' : 'not drawn yet'
    return `${f.id === chosen?.id && editing ? 'editing' : where}${f.id === axis.initial ? ' · default' : ''}`
  }
  return (
    <section className="cmAxis" aria-label={`Axis ${title}`}>
      <div className="cmSliderHead">
        <input className="cmSliderName" aria-label={`Name of axis ${title}`} value={axis.name} maxLength={NAME_MAX} placeholder="Name" onChange={e => actions.renameAxis(o, a, e.target.value)} />
        <span className="cmCount" title="Forms of the axis">{axis.options.length} of {LIMITS.formsMax}</span>
        {confirm === 'axis' ? (
          <span className="cmConfirm" role="group" aria-label={`Delete axis ${title}?`}>
            <button type="button" className="cmBtn cmBtn--danger cmBtn--small" onClick={() => { setConfirm(null); actions.removeAxis(o, a) }}>Delete the axis</button>
            <button type="button" className="cmBtn cmBtn--small" onClick={() => setConfirm(null)}>Keep it</button>
          </span>
        ) : <button type="button" className="cmIconBtn cmIconBtn--small" aria-label={`Delete axis ${title}`} title="Delete the axis with all its forms" onClick={() => setConfirm('axis')}><TrashIcon size={12} /></button>}
      </div>
      <div className="cmInline" role="group" aria-label={`Kind of axis ${title}`}>
        <span className="cmStepLabel">Kind</span>
        <span className="cmSeg">
          <button type="button" className={`cmSegBtn${blend ? ' cmSegBtn--on' : ''}`} aria-pressed={blend} onClick={() => actions.setKind(o, a, 'blend')}>Blend</button>
          <button type="button" className={`cmSegBtn${!blend ? ' cmSegBtn--on' : ''}`} aria-pressed={!blend} onClick={() => actions.setKind(o, a, 'swap')}>Swap</button>
        </span>
      </div>
      <p className="cmInsText">{blend
        ? 'Blend: every form moves the points of the base (the first), so forms mix (Hooded at 40 %) and follow the body sliders and the angles.'
        : 'Swap: each form is drawn freely, with shapes of its own, and one shows at a time.'}</p>
      <div className="cmForms" role="group" aria-label={`Forms of ${title}`}>
        {axis.options.map((f, i) => {
          const on = chosen?.id === f.id
          return (
            <button key={f.id} type="button" className={`cmFormCard${on ? ' cmFormCard--on' : ''}`} aria-pressed={on} onClick={() => actions.choose(o, a, f.id)}>
              <FormThumb thumbs={thumbs} index={i} />
              <span className="cmFormName">{label(f.name, 'Untitled form')}</span>
              <small className="cmFormStatus">{status(f)}</small>
            </button>
          )
        })}
      </div>
      <div className="cmInline">
        <button type="button" className="cmBtn cmBtn--small" disabled={axis.options.length >= LIMITS.formsMax} title={blend ? 'A new form that starts at the base' : 'A new form that starts as a copy of the outlines drawn now'} onClick={() => actions.addForm(o, a)}><PlusIcon size={12} /> Form</button>
        {chosen && <button type="button" className="cmBtn cmBtn--small" disabled={chosen.id === axis.initial} title="Show this form unless another is chosen" onClick={() => actions.makeDefault(o, a, chosen.id)}><StarIcon size={12} /> Make default</button>}
        {chosen && <button type="button" className="cmBtn cmBtn--small" disabled={axis.options.length >= LIMITS.formsMax} onClick={() => actions.copyForm(o, a, chosen.id)}><CopyIcon size={12} /> Copy</button>}
        {chosen && (confirm === 'form' ? (
          <span className="cmConfirm" role="group" aria-label={`Delete form ${label(chosen.name, 'Untitled form')}?`}>
            <button type="button" className="cmBtn cmBtn--danger cmBtn--small" onClick={() => { setConfirm(null); actions.removeForm(o, a, chosen.id) }}>Delete the form</button>
            <button type="button" className="cmBtn cmBtn--small" onClick={() => setConfirm(null)}>Keep it</button>
          </span>
        ) : (
          <button type="button" className="cmBtn cmBtn--small" disabled={axis.options.length <= 1 || (blend && chosen.id === base?.id)} title={blend && chosen.id === base?.id ? 'The base of a blend axis stays' : 'Delete this form'} onClick={() => setConfirm('form')}><TrashIcon size={12} /> Delete</button>
        ))}
      </div>
      {chosen && (
        <label className="cmField">
          <span>Name of the form</span>
          <input aria-label={`Name of form ${label(chosen.name, 'Untitled form')}`} value={chosen.name} maxLength={NAME_MAX} placeholder="Name" onChange={e => actions.renameForm(o, a, chosen.id, e.target.value)} />
        </label>
      )}
      <Stepper label="Roll changes it" value={`${axis.roll ?? 100} %`} bigBy={25} lowerOff={(axis.roll ?? 100) <= 0} raiseOff={(axis.roll ?? 100) >= 100}
        onStep={(dir, big) => actions.setRoll(o, a, (axis.roll ?? 100) + dir * (big ? 25 : 5))} />
      {(content.genres ?? []).length > 0 && (
        <div className="cmChips" role="group" aria-label={`Genres ${title} is rolled in`}>
          <span className="cmStepLabel">Genres</span>
          {(content.genres ?? []).map(g => {
            const on = (axis.genres ?? []).includes(g.id)
            return <button key={g.id} type="button" className={`cmChip${on ? ' cmChip--on' : ''}`} aria-pressed={on} title={on ? `Stop rolling ${title} in ${g.name}` : `Roll ${title} in ${g.name} only (none ticked: every genre)`} onClick={() => actions.toggleGenre(o, a, g.id)}>{g.name}</button>
          })}
        </div>
      )}
      {chosen && !(blend && chosen.id === base?.id) && <FormShapes content={content} object={object} axis={axis} form={chosen} actions={actions} />}
    </section>
  )
}

// What the chosen form does to each shape of the object (the originals: a twin follows its own), with a way back to the base; on a swap axis, which shapes the form owns
// and (for hair) the layer each is on; and the paint the form gives a shape.
function FormShapes({ content, object, axis, form, actions }: { content: ModelContent; object: ModelObject; axis: ModelAxis; form: ModelForm; actions: FormsPanelActions }) {
  const o = object.id, a = axis.id, f = form.id, blend = isBlend(axis), title = label(form.name, 'Untitled form')
  const shapes = object.shapes.map(id => shapeById(content, id)).filter((s): s is ModelShape => !!s && !s.mirrorOf)
  const hair = object.layer === 'hair'
  // blend axes of the object besides this one that move a shape too (their moves add up)
  const others = (s: ModelShape) => (object.axes ?? []).filter(x => x.id !== a && isBlend(x) && x.options.some(y => blendMoved(content, o, x.id, y.id, s.id).moved > 0))
  return (
    <div className="cmFormDetail">
      <h3 className="cmInsSub">In {title}</h3>
      <ul className="cmPlain cmFormShapes" aria-label={`What ${title} does to each shape`}>
        {shapes.map(s => {
          const sName = label(s.name, 'Untitled shape')
          if (blend) {
            const m = blendMoved(content, o, a, f, s.id), adds = others(s)
            return (
              <li key={s.id}>
                <span className="cmFormShapeName">{sName}</span>{' '}
                <small>{m.moved ? `${m.moved} of ${m.of} points moved` : 'base'}{adds.length ? ` · adds to ${adds.map(x => label(x.name, 'another axis')).join(', ')}` : ''}</small>
                {m.moved > 0 && <button type="button" className="cmBtn cmBtn--small" aria-label={`${sName} back to base in ${title}`} onClick={() => actions.backToBase(o, a, f, s.id)}>Back to base</button>}
                <LookRow content={content} form={form} shape={s} name={sName} onChange={look => actions.setLook(o, a, f, s.id, look)} />
              </li>
            )
          }
          const state = overrideState(form, s.id), owned = (form.own ?? []).includes(s.id)
          const elsewhere = !owned && axis.options.some(x => (x.own ?? []).includes(s.id))
          return (
            <li key={s.id}>
              <span className="cmFormShapeName">{sName}</span>{' '}
              <small>{owned ? 'only in this form' : elsewhere ? 'only in other forms' : state === 'own' ? 'own outline' : state === 'hidden' ? 'hidden in this form' : 'base'}{hair ? ` · ${isBackLayer(s) ? 'back layer' : 'front layer'}` : ''}</small>
              <span className="cmInline">
                <label className="cmFormOwn"><input type="checkbox" checked={owned} onChange={e => actions.setOwn(o, a, f, s.id, e.target.checked)} /> Only in {title}</label>
                {state === 'base' && !elsewhere && <button type="button" className="cmBtn cmBtn--small" aria-label={`Hide ${sName} in ${title}`} onClick={() => actions.hide(o, a, f, s.id)}>Hide</button>}
                {state !== 'base' && <button type="button" className="cmBtn cmBtn--small" aria-label={`${sName} back to base in ${title}`} onClick={() => actions.backToBase(o, a, f, s.id)}>Back to base</button>}
                {hair && (
                  <span className="cmSeg" role="group" aria-label={`Layer of ${sName}`}>
                    <button type="button" className={`cmSegBtn${isBackLayer(s) ? ' cmSegBtn--on' : ''}`} aria-pressed={isBackLayer(s)} onClick={() => actions.setLayer(s.id, true)}>Back</button>
                    <button type="button" className={`cmSegBtn${!isBackLayer(s) ? ' cmSegBtn--on' : ''}`} aria-pressed={!isBackLayer(s)} onClick={() => actions.setLayer(s.id, false)}>Front</button>
                  </span>
                )}
              </span>
              <LookRow content={content} form={form} shape={s} name={sName} onChange={look => actions.setLook(o, a, f, s.id, look)} />
            </li>
          )
        })}
      </ul>
      <p className="cmInsText">{blend
        ? `Choose a shape and move its points: the moves are kept in ${title}, and the base's points stay as they are. A shape only one form shows can lie flat along the base, so it grows in as the form blends in.`
        : `Choose a shape and move its points to give it an outline of its own in ${title}. A shape that is only in some forms shows while one of them is chosen: the locks of a hairstyle. A shape is in one swap axis at most.`}</p>
    </div>
  )
}
