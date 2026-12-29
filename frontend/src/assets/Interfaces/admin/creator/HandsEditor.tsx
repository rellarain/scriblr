import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { CharacterLibrary, CreatorHandShape, CreatorLook } from '../../../../api/types'
import { SaveCluster } from '../../../../components/SaveCluster'
import { setAutosaveMode, useSettings } from '../../../../settings/settingsStore'
import { autosaveModeOf } from '../../../../theme/types'
import { CheckIcon, ChevronDownIcon, ChevronRightIcon, CloseIcon, CopyIcon, ExportIcon, PlusIcon, TrashIcon } from '../../../icons'
import { CreatorArt } from '../../writer/characters/creator/CreatorArt'
import type { Pt } from '../../writer/characters/creator/geometry'
import { drawHand, handJoints } from '../../writer/characters/creator/hand'
import { defaultLook } from '../../writer/characters/creator/look'
import { renderLook, type Box } from '../../writer/characters/creator/render'
import { STATUS_NAMES, changeCount, changedIds, pickOf, statusIn, statusText } from './editorModel'
import {
  CURL, DIGITS, DIGIT_NAMES, FINGER_JOINTS, HAND_BOX, HAND_VIEWS, JOINT_NAMES, REST_ID, THUMB_JOINTS, copyOfHand, curlOf, dragTip, editorView, jointOf, newHand, posesUsing,
  setCup, setCurl, setJoint, setSpread, spreadOf, spreadRange, type Digit, type FingerJoint, type HandViewId, type ThumbJoint,
} from './handModel'
import type { CreatorEditorState } from './useCreatorEditor'
import './creatorEditor.scss'

// AUI > Designer > Hands (FG5): the hand shapes poses choose from. The shapes on the left with each one's state; the stage in the middle, the hand large, seen
// from one of its four sides, with a handle on each fingertip: drag one and the digit curls and spreads to follow it. The shape on the right: its name, the poses
// that use it, and for each digit a Curl and a Spread slider, with every joint's own slider under More; the palm's cup; and the hand on the figure. Saved in
// the Designer's one draft, and published shape by shape. A writer never sets a hand: a pose carries its hands (the Poses tab).

const pct = (n: number) => `${Math.round(n * 100)}%`

export function HandsEditor({ editor }: { editor: CreatorEditorState }) {
  const { ui } = useSettings()
  const { library, published, draft } = editor
  const [picked, setPicked] = useState<string>(REST_ID)
  const [digit, setDigit] = useState<Digit | null>(null)
  const [viewId, setViewId] = useState<HandViewId>('back')
  const [tip, setTip] = useState(0)
  const [more, setMore] = useState<Set<Digit>>(new Set())
  const [confirming, setConfirming] = useState(false)
  useEffect(() => { setDigit(null); setConfirming(false) }, [picked])
  if (!library || !published) return null
  const hand = library.hands.find(h => h.id === picked) ?? library.hands[0]
  if (!hand) return <p className="crEdNote">The library has no hand shapes.</p>
  const status = statusIn('hands', draft, published, hand.id)
  const changes = changeCount(draft, ['hands'])
  const edit = (next: CreatorHandShape, text = false) => editor.editHand(next, text)
  const add = (h: CreatorHandShape) => { edit(h); setPicked(h.id) }
  const removed = draft.removedHands.map(id => published.hands.find(h => h.id === id)).filter((h): h is CreatorHandShape => !!h)
  const users = posesUsing(library, hand.id)
  // (R2) The stances by name, and how many of the emotions' bodies.
  const inEmotions = users.filter(p => p.emotion).length
  const usedBy = [...users.filter(p => !p.emotion).map(p => p.name), ...(inEmotions > 0 ? [`${inEmotions} of the emotions\u2019 bodies`] : [])].join(', ')
  const turn = HAND_VIEWS.find(v => v.id === viewId)?.turn ?? 0
  const toggleMore = (d: Digit) => setMore(s => { const n = new Set(s); if (n.has(d)) n.delete(d); else n.add(d); return n })

  return (
    <div className="crEd crEdHands">
      <div className="crEdBar">
        <SaveCluster
          status={editor.saveStatus} onSave={() => { void editor.saveNow() }} scope=".crEd" history={editor.history}
          autosave={{ mode: autosaveModeOf(ui), onChange: setAutosaveMode, nextSaveAt: editor.saveCountdown.nextSaveAt, wait: editor.saveCountdown.wait }}
        />
        <button
          type="button" className="crEdBtn crEdBtn--primary" disabled={editor.busy || status === 'published'}
          title={status === 'published' ? 'Published as it is' : `Publish ${hand.name}: the poses that use it draw it from now on`}
          onClick={() => void editor.publish(pickOf('hands', [hand.id]))}
        ><ExportIcon size={16} />Publish to writers</button>
        <span className="crEdTitle">Character creator · hand shapes</span>
        <span className="crEdMuted">· {hand.name} · {statusText(status)}</span>
      </div>
      {editor.actionError && <p className="crEdFault" role="alert">{editor.actionError}</p>}
      <div className="crEdMain">
        <aside className="crEdTree" aria-label="Hand shapes">
          {changes > 0 && (
            <div className="crEdChanges" role="group" aria-label="Changes not published">
              <span className="crEdMuted">{changes === 1 ? '1 change' : `${changes} changes`} to the hand shapes not published</span>
              <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.publish(pickOf('hands', changedIds('hands', draft)))}>Publish all</button>
              <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.discard(pickOf('hands', changedIds('hands', draft)))}>Put all back</button>
            </div>
          )}
          <section className="crEdGroup" aria-label="Hand shapes list">
            <div className="crEdCat">
              <h3 className="crEdGroupName crEdGap">Hand shapes <span className="crEdCount">{library.hands.length}</span></h3>
              <button type="button" className="crEdIconBtn" aria-label="New hand shape" title="New hand shape, at rest to start from" onClick={() => add(newHand(library))}><PlusIcon size={14} /></button>
            </div>
            <ul className="crEdParts crEdParts--flat">
              {library.hands.map(h => {
                const st = statusIn('hands', draft, published, h.id)
                return (
                  <li key={h.id}>
                    <button type="button" className="crEdPart crEdPart--pic" aria-current={h.id === hand.id ? 'true' : undefined} onClick={() => setPicked(h.id)}>
                      <HandPic shape={h} turn={0} className="crEdHandThumb" />
                      <span className="crEdPartName">{h.name}</span>
                      {st !== 'published' && <span className={`crEdTag crEdTag--${st}`}>{STATUS_NAMES[st]}</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
          {removed.length > 0 && (
            <section className="crEdGroup" aria-label="Taken out">
              <h3 className="crEdGroupName">Taken out, not published</h3>
              <ul className="crEdParts crEdParts--flat">
                {removed.map(h => (
                  <li key={h.id} className="crEdRemoved">
                    <span className="crEdPartName">{h.name}</span>
                    <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.discard(pickOf('hands', [h.id]))}>Put back</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
        <div className="crEdStage">
          <HandStage shape={hand} turn={turn} tip={tip} picked={digit} onPick={setDigit} onChange={h => edit(h)} />
        </div>
        <aside className="crEdPanel" aria-label="Hand shape">
          <div className="crEdPanelBody">
            <section className="crEdSec" aria-label="The hand shape">
              <div className="crEdSecHead">
                <input className="crEdInput crEdName" aria-label="Hand shape name" maxLength={60} value={hand.name} onChange={e => edit({ ...hand, name: e.target.value }, true)} />
                <span className={`crEdTag crEdTag--${status}`}>{STATUS_NAMES[status]}</span>
              </div>
              <p className="crEdMuted">Drag a fingertip on the picture, or use the sliders. A pose names a hand shape for each hand; a writer never sets one.</p>
              <div className="crEdRow"><span className="crEdLabel">Used by</span><span>{users.length === 0 ? 'No pose yet' : usedBy}</span></div>
              <div className="crEdTools">
                <button type="button" className="crEdBtn" onClick={() => add(copyOfHand(library, hand))}><CopyIcon size={14} />Duplicate</button>
                {hand.id !== REST_ID && (confirming ? (
                  <span className="crEdConfirm" role="group" aria-label={`Take out ${hand.name}?`}>
                    <span className="crEdMuted">{users.length > 0 ? 'The poses that use it go back to a hand at rest.' : status === 'new' ? 'Delete this draft?' : 'Writers keep it until you publish.'}</span>
                    <button type="button" className="crEdIconBtn" aria-label="Confirm take out" onClick={() => { setConfirming(false); editor.removeEntry('hands', hand.id); setPicked(REST_ID) }}><CheckIcon size={16} /></button>
                    <button type="button" className="crEdIconBtn" aria-label="Cancel take out" onClick={() => setConfirming(false)}><CloseIcon size={16} /></button>
                  </span>
                ) : <button type="button" className="crEdBtn" onClick={() => setConfirming(true)}><TrashIcon size={14} />Take out</button>)}
                {status === 'changed' && <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.discard(pickOf('hands', [hand.id]))}>Put back</button>}
              </div>
              {hand.id === REST_ID && <p className="crEdMuted">The hand at rest: a pose that names no hand shape has this one, so it cannot be taken out.</p>}
            </section>
            {DIGITS.map(d => (
              <DigitSection key={d} hand={hand} digit={d} on={digit === d} more={more.has(d)} onMore={() => toggleMore(d)} onPick={() => setDigit(d)} edit={edit} />
            ))}
            <section className="crEdSec" aria-label="Palm">
              <h4 className="crEdSecT">Palm</h4>
              <label className="crEdRow"><span className="crEdLabel">Cupped</span>
                <input type="range" aria-label="Palm cupped" min={0} max={1} step={0.01} value={hand.cup ?? 0} onChange={e => edit(setCup(hand, Number(e.target.value)), true)} />
              </label>
              <p className="crEdMuted">{pct(hand.cup ?? 0)}: the ring and little fingers’ knuckles come forward as the palm cups.</p>
            </section>
            <section className="crEdSec" aria-label="On the figure">
              <h4 className="crEdSecT">On the figure</h4>
              <div className="crEdFits crEdFits--two">
                <HandOnFigure library={library} hand={hand} pose="standing" name="At the side" />
                <HandOnFigure library={library} hand={hand} pose="pointing" name="Held out" />
              </div>
            </section>
          </div>
        </aside>
      </div>
      <div className="crEdView" role="toolbar" aria-label="Stage">
        <span className="crEdMuted">Seen from</span>
        {HAND_VIEWS.map(v => (
          <button key={v.id} type="button" className="crEdChip" aria-pressed={viewId === v.id} onClick={() => setViewId(v.id)}>{v.name}</button>
        ))}
        <span className="crEdGap" />
        <label className="crEdMuted crEdField">
          Tipped toward you
          <input type="range" aria-label="Tipped toward you" min={-60} max={60} step={1} value={tip} onChange={e => setTip(Number(e.target.value))} />
        </label>
      </div>
    </div>
  )
}

// ---- one digit: its curl and its spread, and every joint under More ----
function DigitSection({ hand, digit, on, more, onMore, onPick, edit }: {
  hand: CreatorHandShape; digit: Digit; on: boolean; more: boolean; onMore: () => void; onPick: () => void; edit: (h: CreatorHandShape, text?: boolean) => void
}) {
  const name = DIGIT_NAMES[digit], curl = curlOf(hand, digit), spread = spreadOf(hand, digit), [lo, hi] = spreadRange(digit)
  const joints = (digit === 'thumb' ? Object.keys(THUMB_JOINTS) : Object.keys(FINGER_JOINTS)) as Array<FingerJoint | ThumbJoint>
  const range = (j: FingerJoint | ThumbJoint) => (digit === 'thumb' ? THUMB_JOINTS[j as ThumbJoint] : FINGER_JOINTS[j as FingerJoint])
  return (
    <section className={on ? 'crEdSec crEdSec--shape' : 'crEdSec'} aria-label={name} aria-current={on ? 'true' : undefined} onPointerDown={onPick} onFocus={onPick}>
      <div className="crEdSecHead">
        <h4 className="crEdSecT crEdGap">{name}</h4>
        <button type="button" className="crEdChip" aria-expanded={more} aria-label={`${name}: every joint`} title="Every joint of it, each with its own slider" onClick={onMore}>
          {more ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}More
        </button>
      </div>
      <label className="crEdRow"><span className="crEdLabel">Curl</span>
        <input type="range" aria-label={`${name} curl`} min={CURL.min} max={CURL.max} step={0.01} value={curl} onChange={e => edit(setCurl(hand, digit, Number(e.target.value)), true)} />
      </label>
      <label className="crEdRow"><span className="crEdLabel">{digit === 'thumb' ? 'Out' : 'Spread'}</span>
        <input type="range" aria-label={`${name} ${digit === 'thumb' ? 'out' : 'spread'}`} min={lo} max={hi} step={1} value={spread} onChange={e => edit(setSpread(hand, digit, Number(e.target.value)), true)} />
      </label>
      <p className="crEdMuted">Curled {pct(curl)} · {digit === 'thumb' ? `${Math.round(spread)}° out from the first finger` : spread === 0 ? 'not spread' : `spread ${Math.abs(Math.round(spread))}° toward the ${spread > 0 ? 'little finger' : 'thumb'}`}</p>
      {more && joints.map(j => {
        const r = range(j), v = jointOf(hand, digit, j)
        return (
          <label key={j} className="crEdRow"><span className="crEdLabel">{JOINT_NAMES[j]}</span>
            <span className="crEdSlide">
              <input type="range" aria-label={`${name}: ${JOINT_NAMES[j].toLowerCase()}`} min={r[0]} max={r[1]} step={1} value={v} onChange={e => edit(setJoint(hand, digit, j, Number(e.target.value)), true)} />
              <span className="crEdMuted">{Math.round(v)}°</span>
            </span>
          </label>
        )
      })}
    </section>
  )
}

// A hand as flat pieces in the editor's grey (the admin's, not a character's).
function HandPieces({ shape, turn, tip = 0 }: { shape: CreatorHandShape; turn: number; tip?: number }) {
  const pieces = useMemo(() => drawHand(shape, editorView(turn, tip)).pieces, [shape, turn, tip])
  return <>{pieces.map((p, i) => <path key={i} d={p.d} className={p.nail ? 'crEdNail' : p.tone === 'shadow' ? 'crEdBodyShadow' : 'crEdBody'} />)}</>
}
// A small picture of a hand shape (the list, a pose's hand tiles).
export const HandPic = memo(function HandPic({ shape, turn, className, label }: { shape: CreatorHandShape; turn: number; className?: string; label?: string }) {
  return (
    <svg className={className} viewBox={`${HAND_BOX.x} ${HAND_BOX.y} ${HAND_BOX.w} ${HAND_BOX.h}`} preserveAspectRatio="xMidYMid meet" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <HandPieces shape={shape} turn={turn} />
    </svg>
  )
})

// ---- the stage: the hand large, and a handle on each fingertip ----
const HandStage = memo(function HandStage({ shape, turn, tip, picked, onPick, onChange }: {
  shape: CreatorHandShape; turn: number; tip: number; picked: Digit | null; onPick: (d: Digit | null) => void; onChange: (shape: CreatorHandShape) => void
}) {
  const svg = useRef<SVGSVGElement | null>(null)
  const [moving, setMoving] = useState<CreatorHandShape | null>(null)
  const drag = useRef<{ digit: Digit; moved: boolean } | null>(null)
  const shown = moving ?? shape
  const view = useMemo(() => editorView(turn, tip), [turn, tip])
  const joints = useMemo(() => handJoints(shown, view), [shown, view])
  const box = HAND_BOX
  const at = (e: { clientX: number; clientY: number }): Pt => {
    const r = svg.current?.getBoundingClientRect()
    if (!r || r.width === 0 || r.height === 0) return [box.x, box.y]
    const s = Math.min(r.width / box.w, r.height / box.h)
    return [box.x + (e.clientX - r.left - (r.width - box.w * s) / 2) / s, box.y + (e.clientY - r.top - (r.height - box.h * s) / 2) / s]
  }
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current
    if (!d) return
    // (From where the drag has brought it, so the digit follows the pointer without a jump.)
    setMoving(dragTip(moving ?? shape, d.digit, view, at(e)))
    d.moved = true
  }
  const onUp = () => {
    const d = drag.current
    drag.current = null
    if (d?.moved && moving) onChange(moving)
    setMoving(null)
  }
  // The arrow keys curl the digit picked (up and down) and spread it (left and right), a step at a time (Shift: five).
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (!picked) return
    if (e.key === 'Escape') { onPick(null); return }
    const n = e.shiftKey ? 5 : 1
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); onChange(setCurl(shape, picked, curlOf(shape, picked) + (e.key === 'ArrowDown' ? 0.02 : -0.02) * n)) }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); onChange(setSpread(shape, picked, spreadOf(shape, picked) + (e.key === 'ArrowRight' ? 1 : -1) * n)) }
  }
  return (
    <svg
      ref={svg} className="crEdStageSvg" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} preserveAspectRatio="xMidYMid meet" tabIndex={0}
      role="img" aria-label={`${shape.name}, the hand`}
      onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey} onPointerDown={() => onPick(null)}
    >
      <HandPieces shape={shown} turn={turn} tip={tip} />
      <g className="crEdBones" aria-hidden="true">
        {DIGITS.map(d => <polyline key={d} points={joints[d].map(p => `${p[0]},${p[1]}`).join(' ')} strokeWidth={1.2} fill="none" />)}
      </g>
      <g className="crEdJointHandles">
        {DIGITS.map(d => {
          const j = joints[d], t = j[j.length - 1], on = picked === d
          return (
            <circle
              key={d} cx={t[0]} cy={t[1]} r={6} strokeWidth={1.6} role="button" aria-label={`${DIGIT_NAMES[d]}, its tip`} aria-pressed={on}
              className={on ? 'crEdJointHandle crEdJointHandle--on' : 'crEdJointHandle'}
              onPointerDown={e => {
                e.stopPropagation()
                svg.current?.focus({ preventScroll: true })
                onPick(d)
                drag.current = { digit: d, moved: false }
                svg.current?.setPointerCapture?.(e.pointerId)
              }}
            />
          )
        })}
      </g>
    </svg>
  )
})

// The hand on the starter character, close up: in a pose, both hands in this shape.
function HandOnFigure({ library, hand, pose, name }: { library: CharacterLibrary; hand: CreatorHandShape; pose: string; name: string }) {
  const { lib, look, box } = useMemo(() => {
    const from = library.poses.find(p => p.id === pose) ?? library.poses[0]
    const shown = { ...from, id: 'hand.preview', hands: { R: { ...(from?.hands?.R ?? {}), shape: hand.id }, L: { ...(from?.hands?.L ?? {}), shape: hand.id } } }
    const lib_: CharacterLibrary = { ...library, poses: [...library.poses, shown] }
    const look_: CreatorLook = { ...defaultLook(), pose: 'hand.preview' }
    const sk = renderLook(lib_, look_).skeleton.R
    const cx = (sk.wrist[0] + sk.fingertips[0]) / 2, cy = (sk.wrist[1] + sk.fingertips[1]) / 2, s = 64
    const b: Box = { x: cx - s / 2, y: cy - s / 2, w: s, h: s }
    return { lib: lib_, look: look_, box: b }
  }, [library, hand, pose])
  return (
    <figure className="crEdFit">
      <CreatorArt library={lib} look={look} box={box} label={`${hand.name}: ${name.toLowerCase()}`} className="crEdFitPic" />
      <figcaption>{name}</figcaption>
    </figure>
  )
}
