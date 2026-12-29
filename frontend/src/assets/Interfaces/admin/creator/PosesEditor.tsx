import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { CharacterLibrary, CreatorHandShape, CreatorLook, CreatorPose } from '../../../../api/types'
import { SaveCluster } from '../../../../components/SaveCluster'
import { setAutosaveMode, useSettings } from '../../../../settings/settingsStore'
import { autosaveModeOf } from '../../../../theme/types'
import { CheckIcon, CloseIcon, CopyIcon, ExportIcon, FlipAcrossIcon, PlusIcon, RestoreIcon, TrashIcon } from '../../../icons'
import { CreatorArt } from '../../writer/characters/creator/CreatorArt'
import { figureOf } from '../../writer/characters/creator/figure'
import type { Pt } from '../../writer/characters/creator/geometry'
import { defaultLook } from '../../writer/characters/creator/look'
import { renderLook, type Box } from '../../writer/characters/creator/render'
import { FITS, PREVIEW_BODIES, STATUS_NAMES, baseIds, changeCount, changedIds, pickOf, stageLook, statusIn, statusText } from './editorModel'
import { EmotionFields, EmotionList } from './EmotionGroups'
import { entryTitle, plainOf } from './emotionModel'
import { HandPic } from './HandsEditor'
import {
  BONES, BONE_INFO, FRONT_LIMBS, HAND_TIP, HAND_TURN, REACH, TRUNK_MOVES, aimBone, bendBone, bendOf, copyOfPose, dragTrunk, handOf, headFollows, inFront, movedText, newPose,
  reachBone, reachOf, setFront, setHand, setTrunk, squareTrunk, standOn, standing, trunkHandles, trunkMove, type Bone, type BoneSide, type TrunkHandle,
} from './poseModel'
import type { CreatorEditorState } from './useCreatorEditor'
import './creatorEditor.scss'

// AUI > Designer > Poses (C5a): the poses writers pick from, made by dragging the base body's joints. The poses on the left with each one's state; the stage in
// the middle, the base body (or the starter character) in the pose with its bones and joints: drag the joint at a bone's end (the elbow turns the upper arm) and
// the bone turns about the joint it starts at, keeping its length, the bones below it turning with it and bending only as far as a body can; with the mirror on,
// both sides at once. The pose on the right: its name, what it moves, the bone picked (its bend, and how long it looks where it comes toward the viewer), standing
// again, and the pose on the starter character with three bodies. Saved in the Designer's one draft, and published pose by pose.
// (FG5) The trunk moves too: by its sliders in the panel, or dragged on the figure by its square handles (a shoulder's end, a hip's end, the pit of the neck,
// the crown); the legs are aimed again so the feet stay on the ground (on both, or with the weight on one leg). A limb can be brought in front of the body, and
// each hand has its shape (picked from the hand shapes' pictures), its turn to the viewer and its tip.
// (R2) The list is the stances, then the emotions: each opens to its grid of levels and variations (EmotionGroups.tsx), where a body is picked or made. A
// body has its place (an emotion, a level, a variation) and what it takes in; the trunk has the shoulders' raise.

const SIDE_WORD: Record<BoneSide, string> = { R: 'right', L: 'left' }
type Picked = { bone: Bone; side: BoneSide }

export function PosesEditor({ editor }: { editor: CreatorEditorState }) {
  const { ui } = useSettings()
  const { library, published, draft } = editor
  const [picked, setPicked] = useState<string>('standing')
  const [bone, setBone] = useState<Picked | null>(null)
  const [mirror, setMirror] = useState(true)
  const [on, setOn] = useState<'base' | 'starter'>('base')
  const [bodyId, setBodyId] = useState('average')
  const [confirming, setConfirming] = useState(false)
  useEffect(() => { setBone(null); setConfirming(false) }, [picked])
  if (!library || !published) return null
  const pose = library.poses.find(p => p.id === picked) ?? library.poses[0]
  if (!pose) return <p className="crEdNote">The library has no poses.</p>
  const status = statusIn('poses', draft, published, pose.id)
  const body = (PREVIEW_BODIES.find(b => b.id === bodyId) ?? PREVIEW_BODIES[0]).body
  const changes = changeCount(draft, ['poses', 'emotions'])
  const allChanged = { poses: changedIds('poses', draft), emotions: changedIds('emotions', draft) }
  const title = entryTitle(library, pose)
  const edit = (next: CreatorPose, text = false) => editor.editPose(next, text)
  const add = (p: CreatorPose) => { edit(p); setPicked(p.id) }
  const removed = draft.removedPoses.map(id => published.poses.find(p => p.id === id)).filter((p): p is CreatorPose => !!p)

  return (
    <div className="crEd crEdPoses">
      <div className="crEdBar">
        <SaveCluster
          status={editor.saveStatus} onSave={() => { void editor.saveNow() }} scope=".crEd" history={editor.history}
          autosave={{ mode: autosaveModeOf(ui), onChange: setAutosaveMode, nextSaveAt: editor.saveCountdown.nextSaveAt, wait: editor.saveCountdown.wait }}
        />
        <button
          type="button" className="crEdBtn crEdBtn--primary" disabled={editor.busy || status === 'published'}
          title={status === 'published' ? 'Published as it is' : `Publish ${title}: writers get it in the creator`}
          onClick={() => void editor.publish(pickOf('poses', [pose.id]))}
        ><ExportIcon size={16} />Publish to writers</button>
        <span className="crEdTitle">Character creator · poses</span>
        <span className="crEdMuted">· {title} · {statusText(status)}</span>
      </div>
      {editor.actionError && <p className="crEdFault" role="alert">{editor.actionError}</p>}
      <div className="crEdMain">
        <aside className="crEdTree" aria-label="Poses">
          {changes > 0 && (
            <div className="crEdChanges" role="group" aria-label="Changes not published">
              <span className="crEdMuted">{changes === 1 ? '1 change' : `${changes} changes`} to the poses not published</span>
              <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.publish(allChanged)}>Publish all</button>
              <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.discard(allChanged)}>Put all back</button>
            </div>
          )}
          <section className="crEdGroup" aria-label="Poses list">
            <div className="crEdCat">
              <h3 className="crEdGroupName crEdGap">Stances <span className="crEdCount">{plainOf(library, library.poses).length}</span></h3>
              <button type="button" className="crEdIconBtn" aria-label="New pose" title="New pose, standing to start from" onClick={() => add(newPose(library))}><PlusIcon size={14} /></button>
            </div>
            <ul className="crEdParts crEdParts--flat">
              {plainOf(library, library.poses).map(p => {
                const st = statusIn('poses', draft, published, p.id)
                return (
                  <li key={p.id}>
                    <button type="button" className="crEdPart" aria-current={p.id === pose.id ? 'true' : undefined} onClick={() => setPicked(p.id)}>
                      <span className="crEdPartName">{p.name}</span>
                      {st !== 'published' && <span className={`crEdTag crEdTag--${st}`}>{STATUS_NAMES[st]}</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
          <EmotionList editor={editor} kind="poses" picked={pose.id} onPick={setPicked} />
          {removed.length > 0 && (
            <section className="crEdGroup" aria-label="Taken out">
              <h3 className="crEdGroupName">Taken out, not published</h3>
              <ul className="crEdParts crEdParts--flat">
                {removed.map(p => (
                  <li key={p.id} className="crEdRemoved">
                    <span className="crEdPartName">{p.name}</span>
                    <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.discard(pickOf('poses', [p.id]))}>Put back</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
        <div className="crEdStage">
          <PoseStage library={library} pose={pose} body={body} on={on} mirror={mirror} picked={bone} onPick={setBone} onChange={p => edit(p)} />
        </div>
        <aside className="crEdPanel" aria-label="Pose">
          <div className="crEdPanelBody">
            <section className="crEdSec" aria-label="The pose">
              <div className="crEdSecHead">
                <input className="crEdInput crEdName" aria-label="Pose name" maxLength={60} value={pose.name} onChange={e => edit({ ...pose, name: e.target.value }, true)} />
                <span className={`crEdTag crEdTag--${status}`}>{STATUS_NAMES[status]}</span>
              </div>
              <p className="crEdMuted">Drag a joint to turn the bone above it. The bones keep their lengths, and each joint bends only as far as a body can.</p>
              <div className="crEdRow"><span className="crEdLabel">Moved</span><span>{movedText(pose)}</span></div>
              <div className="crEdRow"><span className="crEdLabel">Mirror</span>
                <button type="button" className="crEdChip" aria-pressed={mirror} onClick={() => setMirror(m => !m)}><FlipAcrossIcon size={12} />Both sides at once</button>
              </div>
              <div className="crEdTools">
                <button type="button" className="crEdBtn" onClick={() => add(copyOfPose(library, pose))}><CopyIcon size={14} />Duplicate</button>
                <button type="button" className="crEdBtn" disabled={pose.id === 'standing'} title="Every bone as it hangs" onClick={() => edit(standing(pose))}><RestoreIcon size={14} />Standing</button>
                {pose.id !== 'standing' && (confirming ? (
                  <span className="crEdConfirm" role="group" aria-label={`Take out ${pose.name}?`}>
                    <span className="crEdMuted">{status === 'new' ? 'Delete this draft?' : 'Writers keep it until you publish.'}</span>
                    <button type="button" className="crEdIconBtn" aria-label="Confirm take out" onClick={() => { setConfirming(false); editor.removeEntry('poses', pose.id); setPicked('standing') }}><CheckIcon size={16} /></button>
                    <button type="button" className="crEdIconBtn" aria-label="Cancel take out" onClick={() => setConfirming(false)}><CloseIcon size={16} /></button>
                  </span>
                ) : <button type="button" className="crEdBtn" onClick={() => setConfirming(true)}><TrashIcon size={14} />Take out</button>)}
                {status === 'changed' && <button type="button" className="crEdBtn" disabled={editor.busy} onClick={() => void editor.discard(pickOf('poses', [pose.id]))}>Put back</button>}
              </div>
            </section>
            <EmotionFields editor={editor} kind="poses" entry={pose} edit={p => edit(p)} />
            {bone && <BoneSection pose={pose} picked={bone} mirror={mirror} edit={edit} onClose={() => setBone(null)} />}
            <TrunkSection pose={pose} library={library} edit={edit} />
            <section className="crEdSec" aria-label="In front of the body">
              <h4 className="crEdSecT">In front of the body</h4>
              <div className="crEdChips" role="group" aria-label="Limbs in front of the body">
                {FRONT_LIMBS.map(l => (
                  <button key={l.id} type="button" className="crEdChip" aria-pressed={inFront(pose, l.id)} onClick={() => edit(setFront(pose, l.id, !inFront(pose, l.id)))}>{l.name}</button>
                ))}
              </div>
              <p className="crEdMuted">An arm is drawn beside the body, behind the torso, and a leg under it. One brought in front is drawn over everything: arms crossed, a knee toward the viewer. (Right and left as the picture shows them.)</p>
            </section>
            <HandsSection pose={pose} hands={library.hands} mirror={mirror} edit={edit} />
            <section className="crEdSec" aria-label="On the starter character">
              <h4 className="crEdSecT">On the starter character</h4>
              <div className="crEdFits">
                {FITS.map(f => (
                  <figure key={f.id} className="crEdFit">
                    <CreatorArt library={library} look={{ ...defaultLook(), body: f.body, pose: pose.id }} crop="figure" label={`${pose.name} on a ${f.name.toLowerCase()} body`} className="crEdFitPic" />
                    <figcaption>{f.name}</figcaption>
                  </figure>
                ))}
              </div>
            </section>
            <section className="crEdSec" aria-label="Writers’ tiles">
              <h4 className="crEdSecT">Writers’ tiles</h4>
              <p className="crEdMuted">Writers pick a stance for each look, then an emotion, its level and its variation: a variation with a body lays what it takes in over the stance. The clothes, the hair and the inventory follow.</p>
            </section>
          </div>
        </aside>
      </div>
      <div className="crEdView" role="toolbar" aria-label="Stage">
        <span className="crEdGap" />
        <label className="crEdMuted crEdField">
          Preview on
          <select className="crEdSelect" value={on} onChange={e => setOn(e.target.value as 'base' | 'starter')}>
            <option value="base">The base body</option>
            <option value="starter">The starter character</option>
          </select>
        </label>
        <label className="crEdMuted crEdField">
          Body
          <select className="crEdSelect" value={bodyId} onChange={e => setBodyId(e.target.value)}>
            {PREVIEW_BODIES.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
      </div>
    </div>
  )
}

// ---- the bone picked: its bend and how long it looks ----
function BoneSection({ pose, picked, mirror, edit, onClose }: { pose: CreatorPose; picked: Picked; mirror: boolean; edit: (p: CreatorPose, text?: boolean) => void; onClose: () => void }) {
  const info = BONE_INFO[picked.bone]
  const bend = Math.round(bendOf(pose, picked.bone, picked.side))
  const reach = reachOf(pose, picked.bone, picked.side)
  const name = `The ${SIDE_WORD[picked.side]} ${info.name}${mirror ? ` (and the ${SIDE_WORD[picked.side === 'R' ? 'L' : 'R']})` : ''}`
  return (
    <section className="crEdSec crEdSec--shape" aria-label="Bone">
      <div className="crEdSecHead">
        <h4 className="crEdSecT crEdGap">{name}</h4>
        <button type="button" className="crEdIconBtn" aria-label="Let the bone go" title="Let the bone go" onClick={onClose}><CloseIcon size={14} /></button>
      </div>
      <label className="crEdRow"><span className="crEdLabel">Bend</span>
        <input
          className="crEdInput" type="number" aria-label="Bend in degrees" min={info.min} max={info.max} step={1} value={bend}
          onChange={e => { const v = Number(e.target.value); if (Number.isFinite(v)) edit(bendBone(pose, picked.bone, picked.side, v, mirror), true) }}
        />
      </label>
      <p className="crEdMuted">{info.parent ? `From the ${BONE_INFO[info.parent].name}` : 'From hanging straight down'}: {info.min}° to {info.max}°, more is away from the middle.</p>
      <label className="crEdRow"><span className="crEdLabel">Seen length</span>
        <input
          type="range" aria-label="Seen length" min={REACH.min} max={REACH.max} step={0.01} value={reach}
          onChange={e => edit(reachBone(pose, picked.bone, picked.side, Number(e.target.value), mirror), true)}
        />
      </label>
      <p className="crEdMuted">{Math.round(reach * 100)}% of its length: less where it comes toward the viewer (a knee when sitting).</p>
    </section>
  )
}

// ---- the trunk: its moves, and the legs aimed again so the feet stay on the ground ----
function TrunkSection({ pose, library, edit }: { pose: CreatorPose; library: CharacterLibrary; edit: (p: CreatorPose, text?: boolean) => void }) {
  // (A pose's angles are set on the average body, so the legs are worked out on it.)
  const average = useMemo(() => figureOf(library.body), [library.body])
  const follows = headFollows(pose)
  return (
    <section className="crEdSec" aria-label="Trunk">
      <h4 className="crEdSecT">Trunk</h4>
      {TRUNK_MOVES.map(m => {
        const v = trunkMove(pose, m.id)
        return (
          <label key={m.id} className="crEdRow" title={m.says}><span className="crEdLabel">{m.name}</span>
            <span className="crEdSlide">
              <input type="range" aria-label={`Trunk: ${m.name.toLowerCase()}`} min={-m.max} max={m.max} step={m.max <= 2 ? 0.1 : 0.5} value={v} onChange={e => edit(setTrunk(pose, m.id, Number(e.target.value)), true)} />
              <span className="crEdMuted">{m.id === 'head' && follows ? 'follows' : `${Math.round(v * 10) / 10}${m.units}`}</span>
            </span>
          </label>
        )
      })}
      <div className="crEdTools">
        <button type="button" className="crEdChip" aria-pressed={follows} title="The head goes with the shoulders and the lean, with no tilt of its own" onClick={() => edit(setTrunk(pose, 'head', follows ? 0 : null))}>The head follows</button>
        <button type="button" className="crEdBtn" title="No tilt, lean or shift: the trunk square again" onClick={() => edit(squareTrunk(pose))}><RestoreIcon size={14} />Square</button>
      </div>
      <p className="crEdMuted">Or drag the square handles on the figure: a shoulder, a hip, the pit of the neck, the crown. Tilted hips lift a foot off the ground: aim the legs again.</p>
      <div className="crEdTools" role="group" aria-label="Feet on the ground">
        <button type="button" className="crEdBtn" title="The weight on the right leg (as the picture shows it): that leg straight under the body, the other loose" onClick={() => edit(standOn(pose, average, 'R'))}>Stand on the right leg</button>
        <button type="button" className="crEdBtn" title="The weight on the left leg (as the picture shows it): that leg straight under the body, the other loose" onClick={() => edit(standOn(pose, average, 'L'))}>Stand on the left leg</button>
        <button type="button" className="crEdBtn" title="Each leg straight from its hip to where its foot stands" onClick={() => edit(standOn(pose, average, 'both'))}>Both feet down</button>
      </div>
    </section>
  )
}

// ---- the hands: for each, its shape (picked from the pictures), its turn to the viewer and its tip ----
function HandsSection({ pose, hands, mirror, edit }: { pose: CreatorPose; hands: CreatorHandShape[]; mirror: boolean; edit: (p: CreatorPose, text?: boolean) => void }) {
  return (
    <section className="crEdSec" aria-label="Hands">
      <h4 className="crEdSecT">Hands</h4>
      {(['R', 'L'] as const).map(side => {
        const h = handOf(pose, side), word = SIDE_WORD[side], auto = h.turn === undefined || h.turn === null
        return (
          <div key={side} className="crEdHand" role="group" aria-label={`The ${word} hand`}>
            <span className="crEdLabel">The {word} hand{mirror ? ' (and the other)' : ''}</span>
            <div className="crEdHandTiles" role="group" aria-label={`The ${word} hand’s shape`}>
              {hands.map(s => (
                <button key={s.id} type="button" className="crEdHandTile" aria-pressed={h.shape === s.id} aria-label={s.name} title={s.name} onClick={() => edit(setHand(pose, side, { shape: s.id }, mirror))}>
                  <HandPic shape={s} turn={0} className="crEdHandTilePic" />
                </button>
              ))}
            </div>
            <label className="crEdRow"><span className="crEdLabel">Turn</span>
              <span className="crEdSlide">
                <input type="range" aria-label={`The ${word} hand’s turn`} min={-HAND_TURN} max={HAND_TURN} step={1} value={h.turn ?? 0} onChange={e => edit(setHand(pose, side, { turn: Number(e.target.value) }, mirror), true)} />
                <span className="crEdMuted">{auto ? 'as the arm' : `${Math.round(h.turn ?? 0)}°`}</span>
              </span>
            </label>
            <label className="crEdRow"><span className="crEdLabel">Tip</span>
              <span className="crEdSlide">
                <input type="range" aria-label={`The ${word} hand’s tip`} min={-HAND_TIP} max={HAND_TIP} step={1} value={h.tip ?? 0} onChange={e => edit(setHand(pose, side, { tip: Number(e.target.value) }, mirror), true)} />
                <span className="crEdMuted">{Math.round(h.tip ?? 0)}°</span>
              </span>
            </label>
            <div className="crEdChips">
              <button type="button" className="crEdChip" aria-pressed={auto} title="It turns as its arm lies: hanging, it is seen from the thumb’s side" onClick={() => edit(setHand(pose, side, { turn: auto ? 0 : null }, mirror))}>Turns as the arm lies</button>
              <button type="button" className="crEdChip" aria-pressed={!!h.under} title="Drawn under the arms the pose brings in front: a hand tucked under the other arm" onClick={() => edit(setHand(pose, side, { under: !h.under }, mirror))}>Tucked under</button>
            </div>
          </div>
        )
      })}
      <p className="crEdMuted">Turn: 0° the back of the hand to the viewer, 90° its thumb’s side, 180° the palm. Tip: the fingertips toward the viewer. The shapes are made on the Hands tab.</p>
    </section>
  )
}

// ---- the stage: the body in the pose, its bones and its joints ----
const PoseStage = memo(function PoseStage({ library, pose, body, on, mirror, picked, onPick, onChange }: {
  library: CharacterLibrary; pose: CreatorPose; body: CreatorLook['body']; on: 'base' | 'starter'; mirror: boolean
  picked: Picked | null; onPick: (p: Picked | null) => void; onChange: (pose: CreatorPose) => void
}) {
  const svg = useRef<SVGSVGElement | null>(null)
  const [moving, setMoving] = useState<CreatorPose | null>(null)
  const drag = useRef<{ bone: Bone; side: BoneSide; moved: boolean } | { trunk: TrunkHandle; moved: boolean } | null>(null)
  const shown = moving ?? pose
  const withPose = (p: CreatorPose) => ({ ...library, poses: library.poses.some(x => x.id === p.id) ? library.poses.map(x => (x.id === p.id ? p : x)) : [...library.poses, p] })
  const look = useMemo<CreatorLook>(() => {
    const base = on === 'starter' ? { ...defaultLook(), body } : stageLook(library, null, body, false)
    return { ...base, pose: pose.id }
  }, [library, body, on, pose.id])
  const lib = useMemo(() => withPose(shown), [library, shown]) // eslint-disable-line react-hooks/exhaustive-deps
  const drawing = useMemo(() => renderLook(lib, look), [lib, look])
  const steady = useMemo(() => renderLook(withPose(pose), look), [library, pose, look]) // eslint-disable-line react-hooks/exhaustive-deps
  const grey = useMemo(() => (on === 'base' ? baseIds(library, look, null) : new Set<string>()), [library, look, on])
  const box: Box = useMemo(() => {
    const b = steady.box
    const pad = Math.max(b.w, b.h) * 0.12
    return { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 }
  }, [steady])
  const unit = box.h / 600
  const sk = drawing.skeleton
  const at = (e: { clientX: number; clientY: number }): Pt => {
    const r = svg.current?.getBoundingClientRect()
    if (!r || r.width === 0 || r.height === 0) return [box.x, box.y]
    const s = Math.min(r.width / box.w, r.height / box.h)
    return [box.x + (e.clientX - r.left - (r.width - box.w * s) / 2) / s, box.y + (e.clientY - r.top - (r.height - box.h * s) / 2) / s]
  }
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current
    if (!d) return
    setMoving('trunk' in d ? dragTrunk(pose, steady.figure, d.trunk, at(e)) : aimBone(pose, steady.skeleton, d.bone, d.side, at(e), mirror))
    d.moved = true
  }
  const onUp = () => {
    const d = drag.current
    drag.current = null
    if (d?.moved && moving) onChange(moving)
    setMoving(null)
  }
  // The arrow keys bend the bone picked a degree at a time (Shift: five).
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (!picked) return
    const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0
    if (step === 0) { if (e.key === 'Escape') onPick(null); return }
    e.preventDefault()
    onChange(bendBone(pose, picked.bone, picked.side, bendOf(pose, picked.bone, picked.side) + step * (e.shiftKey ? 5 : 1), mirror))
  }
  const neck: Pt = [100, drawing.figure.neck.base]
  const line = (a: Pt, b: Pt, k: string) => <line key={k} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} strokeWidth={unit * 2.4} />
  const label = picked ? (() => {
    const j = sk[picked.side][BONE_INFO[picked.bone].to]
    return { at: j, text: `${BONE_INFO[picked.bone].handle} · ${Math.round(bendOf(shown, picked.bone, picked.side))}°` }
  })() : null
  return (
    <svg
      ref={svg} className="crEdStageSvg" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} preserveAspectRatio="xMidYMid meet" tabIndex={0}
      role="img" aria-label={`${pose.name} on ${on === 'base' ? 'the base body' : 'the starter character'}`}
      onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey} onPointerDown={() => onPick(null)}
    >
      {drawing.shapes.map((s, i) => {
        const base = grey.has(s.part)
        return <path key={i} d={s.d} className={base ? (s.tone === 'shadow' ? 'crEdBodyShadow' : 'crEdBody') : undefined} fill={base ? undefined : s.fill} />
      })}
      <g className="crEdBones" aria-hidden="true">
        {(['R', 'L'] as const).flatMap(side => {
          const s = sk[side]
          return [line(neck, s.shoulder, `n${side}`), line(s.shoulder, s.elbow, `a${side}`), line(s.elbow, s.wrist, `f${side}`), line(s.wrist, s.fingertips, `h${side}`),
            line(s.hip, s.knee, `t${side}`), line(s.knee, s.ankle, `s${side}`), line(s.ankle, s.toe, `o${side}`)]
        })}
        {line(sk.R.hip, sk.L.hip, 'hips')}
      </g>
      <g className="crEdTrunkHandles">
        {trunkHandles(shown, drawing.figure).map(h => (
          // (A square: it moves the trunk, where a round handle turns a bone.)
          <rect
            key={h.name} x={h.at[0] - unit * 4.5} y={h.at[1] - unit * 4.5} width={unit * 9} height={unit * 9} strokeWidth={unit * 1.6} role="button" aria-label={h.name}
            className="crEdTrunkHandle"
            onPointerDown={e => {
              e.stopPropagation()
              svg.current?.focus({ preventScroll: true })
              onPick(null)
              drag.current = { trunk: h.handle, moved: false }
              svg.current?.setPointerCapture?.(e.pointerId)
            }}
          ><title>{h.name}</title></rect>
        ))}
      </g>
      <g className="crEdJointHandles">
        {(['R', 'L'] as const).flatMap(side => BONES.map(b => {
          const j = sk[side][BONE_INFO[b].to]
          const on_ = picked?.bone === b && (picked.side === side || mirror)
          return (
            <circle
              key={side + b} cx={j[0]} cy={j[1]} r={unit * 6} strokeWidth={unit * 1.6} role="button"
              aria-label={`${BONE_INFO[b].handle}, the ${SIDE_WORD[side]} (turns the ${BONE_INFO[b].name})`} aria-pressed={on_}
              className={on_ ? 'crEdJointHandle crEdJointHandle--on' : 'crEdJointHandle'}
              onPointerDown={e => {
                e.stopPropagation()
                svg.current?.focus({ preventScroll: true })
                onPick({ bone: b, side })
                drag.current = { bone: b, side, moved: false }
                svg.current?.setPointerCapture?.(e.pointerId)
              }}
            />
          )
        }))}
      </g>
      {label && (
        <g className="crEdJointLabel" aria-hidden="true">
          <rect x={label.at[0] + unit * 9} y={label.at[1] - unit * 22} width={unit * (label.text.length * 7.4 + 12)} height={unit * 16} />
          <text x={label.at[0] + unit * 15} y={label.at[1] - unit * 10} fontSize={unit * 12}>{label.text}</text>
        </g>
      )}
    </svg>
  )
})
