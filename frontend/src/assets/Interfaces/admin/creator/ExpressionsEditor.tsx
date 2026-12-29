import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { CharacterLibrary, CreatorExpression, CreatorLook } from '../../../../api/types'
import { SaveCluster } from '../../../../components/SaveCluster'
import { setAutosaveMode, useSettings } from '../../../../settings/settingsStore'
import { autosaveModeOf } from '../../../../theme/types'
import { CheckIcon, CloseIcon, CopyIcon, ExportIcon, FlipAcrossIcon, PlusIcon, RestoreIcon, TrashIcon } from '../../../icons'
import { CreatorArt } from '../../writer/characters/creator/CreatorArt'
import type { Pt } from '../../writer/characters/creator/geometry'
import { defaultLook } from '../../writer/characters/creator/look'
import { cropOf, layoutOf, renderLook, type Box } from '../../writer/characters/creator/render'
import { landmarkName } from './drawModel'
import { STATUS_NAMES, changeCount, changedIds, pickOf, statusIn, statusText } from './editorModel'
import { EmotionFields, EmotionList } from './EmotionGroups'
import { entryTitle, plainOf } from './emotionModel'
import { CENTRE, FACE_LANDMARKS, NOD_MAX, TILT_MAX, copyOfExpression, moveAt, movesList, neutralAgain, newExpression, setHead, setMark as bringMark, setMove, type FaceSide } from './expressionModel'
import type { CreatorEditorState } from './useCreatorEditor'
import './creatorEditor.scss'

// AUI > Designer > Expressions (C5b): the expressions writers pick from, made by moving the face's landmarks. The expressions on the left; the stage, the starter
// character's face in the expression with its landmarks as handles: drag one (the brows' ends, the lids, the lids closing, the mouth's corners and lips) and every
// eye, brow and mouth pinned to it follows, each by its weight; with the mirror, both sides alike. The expression on the right: its name, what it moves, Neutral
// again, and the expression on four starter faces. Saved in the Designer's one draft, and published one by one.
// (R2) The list is the plain faces, then the emotions: each opens to its grid of levels and variations (EmotionGroups.tsx), where a face is picked or made.
// A face also has where the eyes look and how far an open mouth covers its teeth (two more handles), the head's own tilt and nod, and the passing marks
// it brings; and its place: an emotion, a level and a variation.

const SIDE_WORD: Record<FaceSide, string> = { R: 'right', L: 'left' }
// The starter faces the expression is checked on.
const FACES: Array<{ name: string; look: () => CreatorLook }> = [
  { name: 'Almond eyes', look: () => defaultLook() },
  { name: 'Round eyes', look: () => { const l = defaultLook(); return { ...l, parts: { ...l.parts, eyes: ['eyes.round'], mouth: ['mouth.full'], brows: ['brows.thick'], head: ['head.round'] }, colours: { ...l.colours, skin: '#8d5a3b' } } } },
  { name: 'Hooded eyes', look: () => { const l = defaultLook(); return { ...l, parts: { ...l.parts, eyes: ['eyes.hooded'], mouth: ['mouth.thin'], brows: ['brows.bushy'], head: ['head.square'], hair: ['hair.sidepart'] }, colours: { ...l.colours, skin: '#efc6a6', hair: '#8a7a6a' } } } },
  { name: 'Large eyes', look: () => { const l = defaultLook(); return { ...l, parts: { ...l.parts, eyes: ['eyes.large'], mouth: ['mouth.small'], brows: ['brows.soft'], head: ['head.round'], hair: ['hair.shortcoily'] }, colours: { ...l.colours, skin: '#5e3b27', hair: '#1b120d' } } } },
]
// The face alone (no clothes or body below the neck), as a tile draws it.
const faceOnly = (look: CreatorLook, expression: string): CreatorLook => ({ ...look, expression, pose: 'standing', parts: { ...look.parts, body: ['body.neck'], top: [], bottom: [], dress: [], outer: [], shoes: [], accessory: [] } })

type Picked = { id: string; side: FaceSide }

export function ExpressionsEditor({ editor }: { editor: CreatorEditorState }) {
  const { ui } = useSettings()
  const { library, published, draft } = editor
  const [picked, setPicked] = useState('neutral')
  const [mark, setMark] = useState<Picked | null>(null)
  const [mirror, setMirror] = useState(true)
  const [confirming, setConfirming] = useState(false)
  useEffect(() => { setMark(null); setConfirming(false) }, [picked])
  if (!library || !published) return null
  const ex = library.expressions.find(e => e.id === picked) ?? library.expressions[0]
  if (!ex) return <p className="crEdNote">The library has no expressions.</p>
  const status = statusIn('expressions', draft, published, ex.id)
  const changes = changeCount(draft, ['expressions', 'emotions'])
  const allChanged = { expressions: changedIds('expressions', draft), emotions: changedIds('emotions', draft) }
  const title = entryTitle(library, ex)
  const marks = library.parts.filter(p => p.category === 'marks')
  const edit = (next: CreatorExpression, text = false) => editor.editExpression(next, text)
  const add = (e: CreatorExpression) => { edit(e); setPicked(e.id) }
  const removed = draft.removedExpressions.map(id => published.expressions.find(e => e.id === id)).filter((e): e is CreatorExpression => !!e)
  const moved = movesList(ex)

  return (
    <div className="crEd crEdExpressions">
      <div className="crEdBar">
        <SaveCluster
          status={editor.saveStatus} onSave={() => { void editor.saveNow() }} scope=".crEd" history={editor.history}
          autosave={{ mode: autosaveModeOf(ui), onChange: setAutosaveMode, nextSaveAt: editor.saveCountdown.nextSaveAt, wait: editor.saveCountdown.wait }}
        />
        <button
          type="button" className="crEdBtn crEdBtn--primary" disabled={editor.busy || status === 'published'}
          title={status === 'published' ? 'Published as it is' : `Publish ${title}: writers get it in the creator`}
          onClick={() => void editor.publish(pickOf('expressions', [ex.id]))}
        ><ExportIcon size={16} />Publish to writers</button>
        <span className="crEdTitle">Character creator · expressions</span>
        <span className="crEdMuted">· {title} · {statusText(status)}</span>
      </div>
      {editor.actionError && <p className="crEdFault" role="alert">{editor.actionError}</p>}
      <div className="crEdMain">
        <aside className="crEdTree" aria-label="Expressions">
          {changes > 0 && (
            <div className="crEdChanges" role="group" aria-label="Changes not published">
              <span className="crEdMuted">{changes === 1 ? '1 change' : `${changes} changes`} to the expressions not published</span>
              <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.publish(allChanged)}>Publish all</button>
              <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.discard(allChanged)}>Put all back</button>
            </div>
          )}
          <section className="crEdGroup" aria-label="Expressions list">
            <div className="crEdCat">
              <h3 className="crEdGroupName crEdGap">Plain faces <span className="crEdCount">{plainOf(library, library.expressions).length}</span></h3>
              <button type="button" className="crEdIconBtn" aria-label="New expression" title="New expression, neutral to start from" onClick={() => add(newExpression(library))}><PlusIcon size={14} /></button>
            </div>
            <ul className="crEdParts crEdParts--flat">
              {plainOf(library, library.expressions).map(e => {
                const st = statusIn('expressions', draft, published, e.id)
                return (
                  <li key={e.id}>
                    <button type="button" className="crEdPart" aria-current={e.id === ex.id ? 'true' : undefined} onClick={() => setPicked(e.id)}>
                      <span className="crEdPartName">{e.name}</span>
                      {st !== 'published' && <span className={`crEdTag crEdTag--${st}`}>{STATUS_NAMES[st]}</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
          <EmotionList editor={editor} kind="expressions" picked={ex.id} onPick={setPicked} />
          {removed.length > 0 && (
            <section className="crEdGroup" aria-label="Taken out">
              <h3 className="crEdGroupName">Taken out, not published</h3>
              <ul className="crEdParts crEdParts--flat">
                {removed.map(e => (
                  <li key={e.id} className="crEdRemoved">
                    <span className="crEdPartName">{e.name}</span>
                    <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.discard(pickOf('expressions', [e.id]))}>Put back</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
        <div className="crEdStage">
          <FaceStage library={library} ex={ex} mirror={mirror} picked={mark} onPick={setMark} onChange={e => edit(e)} />
        </div>
        <aside className="crEdPanel" aria-label="Expression">
          <div className="crEdPanelBody">
            <section className="crEdSec" aria-label="The expression">
              <div className="crEdSecHead">
                <input className="crEdInput crEdName" aria-label="Expression name" maxLength={60} value={ex.name} onChange={e => edit({ ...ex, name: e.target.value }, true)} />
                <span className={`crEdTag crEdTag--${status}`}>{STATUS_NAMES[status]}</span>
              </div>
              <p className="crEdMuted">Move the landmarks: the brows’ ends, the lids, the lids closing, the mouth’s corners and lips. Every eye, brow and mouth is pinned to them, so it follows.</p>
              <div className="crEdRow"><span className="crEdLabel">Mirror</span>
                <button type="button" className="crEdChip" aria-pressed={mirror} onClick={() => setMirror(m => !m)}><FlipAcrossIcon size={12} />Both sides alike</button>
              </div>
              {moved.length === 0 ? <p className="crEdMuted">Nothing moves: it is neutral.</p> : moved.map(m => (
                <div key={m.key} className="crEdCard"><span>{m.name}</span><span className="crEdMuted">{m.text}</span></div>
              ))}
              <div className="crEdTools">
                <button type="button" className="crEdBtn" onClick={() => add(copyOfExpression(library, ex))}><CopyIcon size={14} />Duplicate</button>
                <button type="button" className="crEdBtn" disabled={ex.id === 'neutral' || moved.length === 0} title="Nothing moved" onClick={() => edit(neutralAgain(ex))}><RestoreIcon size={14} />Neutral</button>
                {ex.id !== 'neutral' && (confirming ? (
                  <span className="crEdConfirm" role="group" aria-label={`Take out ${ex.name}?`}>
                    <span className="crEdMuted">{status === 'new' ? 'Delete this draft?' : 'Writers keep it until you publish.'}</span>
                    <button type="button" className="crEdIconBtn" aria-label="Confirm take out" onClick={() => { setConfirming(false); editor.removeEntry('expressions', ex.id); setPicked('neutral') }}><CheckIcon size={16} /></button>
                    <button type="button" className="crEdIconBtn" aria-label="Cancel take out" onClick={() => setConfirming(false)}><CloseIcon size={16} /></button>
                  </span>
                ) : <button type="button" className="crEdBtn" onClick={() => setConfirming(true)}><TrashIcon size={14} />Take out</button>)}
                {status === 'changed' && <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.discard(pickOf('expressions', [ex.id]))}>Put back</button>}
              </div>
            </section>
            <EmotionFields editor={editor} kind="expressions" entry={ex} edit={e => edit(e)} />
            <section className="crEdSec" aria-label="The head">
              <h4 className="crEdSecT">The head</h4>
              <label className="crEdRow" title="The head's own tilt to a side, added to the pose's"><span className="crEdLabel">Tilt</span>
                <span className="crEdSlide">
                  <input type="range" aria-label="Head: tilt" min={-TILT_MAX} max={TILT_MAX} step={0.5} value={ex.tilt ?? 0} onChange={e => edit(setHead(ex, { tilt: Number(e.target.value) }), true)} />
                  <span className="crEdMuted">{`${ex.tilt ?? 0}\u00b0`}</span>
                </span>
              </label>
              <label className="crEdRow" title="The chin down (more) or up (less): the features move down or up the head"><span className="crEdLabel">Nod</span>
                <span className="crEdSlide">
                  <input type="range" aria-label="Head: nod" min={-NOD_MAX} max={NOD_MAX} step={0.005} value={ex.nod ?? 0} onChange={e => edit(setHead(ex, { nod: Number(e.target.value) }), true)} />
                  <span className="crEdMuted">{Math.round((ex.nod ?? 0) * 1000) / 10}</span>
                </span>
              </label>
              <div className="crEdRow"><span className="crEdLabel">Brings</span>
                <span className="crEdChips" role="group" aria-label="Marks it brings">
                  {marks.map(p => <button key={p.id} type="button" className="crEdChip" aria-pressed={(ex.marks ?? []).includes(p.id)} onClick={() => edit(bringMark(ex, p.id, !(ex.marks ?? []).includes(p.id)))}>{p.name}</button>)}
                </span>
              </div>
            </section>
            {mark && (
              <section className="crEdSec crEdSec--shape" aria-label="Landmark">
                <div className="crEdSecHead">
                  <h4 className="crEdSecT crEdGap">{landmarkName(mark.id)}{CENTRE.has(mark.id) ? '' : mirror ? ', both sides' : `, the ${SIDE_WORD[mark.side]}`}</h4>
                  <button type="button" className="crEdIconBtn" aria-label="Let the landmark go" onClick={() => setMark(null)}><CloseIcon size={14} /></button>
                </div>
                <p className="crEdMuted">Moved {Math.round(moveAt(ex, mark.id, mark.side)[1] * -100)} up and {Math.round(moveAt(ex, mark.id, mark.side)[0] * 100)} out, in hundredths of the head’s height. The arrow keys move it a little (Shift: more).</p>
              </section>
            )}
            <section className="crEdSec" aria-label="On the starter faces">
              <h4 className="crEdSecT">On the starter faces</h4>
              <div className="crEdFits crEdFits--four">
                {FACES.map(f => (
                  <figure key={f.name} className="crEdFit">
                    <CreatorArt library={library} look={faceOnly(f.look(), ex.id)} crop="face" label={`${ex.name} on a face with ${f.name.toLowerCase()}`} className="crEdFaceTile" />
                    <figcaption>{f.name}</figcaption>
                  </figure>
                ))}
              </div>
            </section>
            <section className="crEdSec" aria-label="Writers’ tiles">
              <h4 className="crEdSecT">Writers’ tiles</h4>
              <p className="crEdMuted">Writers pick an emotion, then its level and its variation, on their own character: the faces published here are what they see. A plain face is offered too, under Other faces.</p>
            </section>
          </div>
        </aside>
      </div>
    </div>
  )
}

// ---- the stage: the face in the expression, its landmarks as handles ----
const FaceStage = memo(function FaceStage({ library, ex, mirror, picked, onPick, onChange }: {
  library: CharacterLibrary; ex: CreatorExpression; mirror: boolean; picked: Picked | null; onPick: (p: Picked | null) => void; onChange: (ex: CreatorExpression) => void
}) {
  const svg = useRef<SVGSVGElement | null>(null)
  const [moving, setMoving] = useState<CreatorExpression | null>(null)
  const drag = useRef<{ id: string; side: FaceSide; moved: boolean } | null>(null)
  const shown = moving ?? ex
  const lib = useMemo(() => ({ ...library, expressions: library.expressions.some(e => e.id === shown.id) ? library.expressions.map(e => (e.id === shown.id ? shown : e)) : [...library.expressions, shown] }), [library, shown])
  const look = useMemo(() => faceOnly(defaultLook(), ex.id), [ex.id])
  const drawing = useMemo(() => renderLook(lib, look), [lib, look])
  const layout = useMemo(() => layoutOf(lib, look), [lib, look])
  const steady = useMemo(() => renderLook(library, faceOnly(defaultLook(), 'neutral')), [library])
  const box: Box = useMemo(() => cropOf(steady, 'face'), [steady])
  const unit = box.h / 200
  const F = drawing.figure
  const at = (e: { clientX: number; clientY: number }): Pt => {
    const r = svg.current?.getBoundingClientRect()
    if (!r || r.width === 0 || r.height === 0) return [box.x, box.y]
    const s = Math.min(r.width / box.w, r.height / box.h)
    return [box.x + (e.clientX - r.left - (r.width - box.w * s) / 2) / s, box.y + (e.clientY - r.top - (r.height - box.h * s) / 2) / s]
  }
  // A closing lid's handle sits a little inside the eye from its lid's, so both can be grabbed.
  const nudge = (id: string) => (id === 'lidShut' ? 0.02 : id === 'lidLoShut' ? -0.02 : 0)
  const handles = FACE_LANDMARKS.flatMap(id => {
    if (!F.landmarks[id]) return []
    return (CENTRE.has(id) ? (['R'] as FaceSide[]) : (['R', 'L'] as FaceSide[])).map(side => {
      const k = side === 'R' ? 1 : -1
      const base = F.landmarks[id], m = moveAt(shown, id, side)
      const p = layout.frame('head', k)(base[0] + m[0], base[1] + m[1] + nudge(id))
      return { id, side, at: p }
    })
  })
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current
    if (!d) return
    const k = d.side === 'R' ? 1 : -1
    const p = at(e)
    const [u, v] = layout.unframe('head', k)(p[0], p[1])
    const base = F.landmarks[d.id]
    setMoving(setMove(ex, d.id, d.side, [u - base[0], v - nudge(d.id) - base[1]], mirror))
    d.moved = true
  }
  const onUp = () => {
    const d = drag.current
    drag.current = null
    if (d?.moved && moving) onChange(moving)
    setMoving(null)
  }
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (!picked) return
    const step = e.shiftKey ? 0.01 : 0.002
    const d: [number, number] = e.key === 'ArrowUp' ? [0, -step] : e.key === 'ArrowDown' ? [0, step] : e.key === 'ArrowLeft' ? [picked.side === 'R' ? -step : step, 0] : e.key === 'ArrowRight' ? [picked.side === 'R' ? step : -step, 0] : [0, 0]
    if (d[0] === 0 && d[1] === 0) { if (e.key === 'Escape') onPick(null); return }
    e.preventDefault()
    const m = moveAt(ex, picked.id, picked.side)
    onChange(setMove(ex, picked.id, picked.side, [m[0] + d[0], m[1] + d[1]], mirror))
  }
  return (
    <svg
      ref={svg} className="crEdStageSvg" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} preserveAspectRatio="xMidYMid meet" tabIndex={0}
      role="img" aria-label={`${ex.name} on the starter face`}
      onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey} onPointerDown={() => onPick(null)}
    >
      {drawing.shapes.map((s, i) => <path key={i} d={s.d} fill={s.fill} />)}
      <g className="crEdLandmarks">
        {handles.map(h => {
          const on = picked?.id === h.id && (picked.side === h.side || mirror || CENTRE.has(h.id))
          const closing = h.id === 'lidShut' || h.id === 'lidLoShut'
          return (
            <circle
              key={h.id + h.side} cx={h.at[0]} cy={h.at[1]} r={unit * (closing ? 1.6 : 2.2)} strokeWidth={unit * 0.7} role="button"
              aria-label={`${landmarkName(h.id)}${CENTRE.has(h.id) ? '' : `, the ${SIDE_WORD[h.side]}`}`} aria-pressed={on}
              className={`crEdLandmark${closing ? ' crEdLandmark--closing' : ''}${on ? ' crEdLandmark--on' : ''}`}
              onPointerDown={e => {
                e.stopPropagation()
                svg.current?.focus({ preventScroll: true })
                onPick({ id: h.id, side: h.side })
                drag.current = { id: h.id, side: h.side, moved: false }
                svg.current?.setPointerCapture?.(e.pointerId)
              }}
            />
          )
        })}
      </g>
    </svg>
  )
})
