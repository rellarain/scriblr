import { useEffect, useState } from 'react'
import type { CreatorEmotion, CreatorExpression, CreatorPose } from '../../../../api/types'
import { CheckIcon, CloseIcon, ExportIcon, PlusIcon, TrashIcon } from '../../../icons'
import { AREA_NAMES, LEVELS, VARIATIONS } from '../../writer/characters/creator/emotions'
import { STATUS_NAMES, pickOf, statusIn } from './editorModel'
import { cellOf, countIn, entryAt, gridRows, makeBody, makeFace, moveEntry, newEmotion, rangeText, setArea, setWord, taken, type EmotionKind } from './emotionModel'
import type { CreatorEditorState } from './useCreatorEditor'

// AUI > Designer > Expressions and Poses (R2): the emotions in a tab's list. Each emotion opens to its name, its three words (for its low, middle and high
// levels) and its grid: the variations down, the levels 0 to 9 across. A filled cell is a face (on Expressions) or a body (on Poses) that is made: pressing
// it picks it. A dotted cell is worked out between two made ones and a plus has nothing: pressing either makes one there, starting from what is worked out.
// Variation A is the face only, so the grid of bodies starts at B.

const WORD_LEVELS = ['0 to 2', '3 to 6', '7 to 9']
type Entry = CreatorPose | CreatorExpression

export function EmotionList({ editor, kind, picked, onPick }: { editor: CreatorEditorState; kind: EmotionKind; picked: string; onPick: (id: string) => void }) {
  const { library, published, draft } = editor
  const pickedEmotion = (library?.[kind] as Entry[] | undefined)?.find(e => e.id === picked)?.emotion ?? null
  const [open, setOpen] = useState<string | null>(pickedEmotion)
  const [confirming, setConfirming] = useState(false)
  // The emotion of the entry picked is the one open.
  useEffect(() => { if (pickedEmotion) setOpen(pickedEmotion) }, [pickedEmotion])
  useEffect(() => { setConfirming(false) }, [open])
  if (!library || !published) return null
  const emotions = library.emotions ?? []
  const what = kind === 'poses' ? 'body' : 'face'
  const make = (emotion: string, level: number, variation: string) => {
    const made = kind === 'poses' ? makeBody(library, emotion, level, variation) : makeFace(library, emotion, level, variation)
    editor.editEntry(kind, made)
    onPick(made.id)
  }
  const add = () => { const e = newEmotion(library); editor.editEmotion(e); setOpen(e.id) }
  return (
    <section className="crEdGroup" aria-label="Emotions">
      <div className="crEdCat">
        <h3 className="crEdGroupName crEdGap">Emotions <span className="crEdCount">{emotions.length}</span></h3>
        <button type="button" className="crEdIconBtn" aria-label="New emotion" title="New emotion: name it, then make its faces and bodies" onClick={add}><PlusIcon size={14} /></button>
      </div>
      <ul className="crEdParts crEdParts--flat">
        {emotions.map(e => {
          const st = statusIn('emotions', draft, published, e.id)
          const isOpen = open === e.id
          return (
            <li key={e.id}>
              <button type="button" className="crEdPart" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : e.id)}>
                <span className="crEdPartName">{e.name}</span>
                {st !== 'published' && <span className={`crEdTag crEdTag--${st}`}>{STATUS_NAMES[st]}</span>}
              </button>
              {isOpen && (
                <div className="crEdEmotion" role="group" aria-label={e.name}>
                  <input className="crEdInput" aria-label="Emotion name" maxLength={60} value={e.name} onChange={ev => editor.editEmotion({ ...e, name: ev.target.value }, true)} />
                  <div className="crEdWords" role="group" aria-label="Its words, low to high">
                    {WORD_LEVELS.map((levels, i) => (
                      <input key={levels} className="crEdInput" aria-label={`Word for levels ${levels}`} title={`What ${e.name.toLowerCase()} is called at levels ${levels}`} placeholder={levels} maxLength={40} value={e.words?.[i] ?? ''} onChange={ev => editor.editEmotion(setWord(e, i, ev.target.value), true)} />
                    ))}
                  </div>
                  <table className="crEdGrid" aria-label={`${e.name}: ${what === 'body' ? 'bodies' : 'faces'} by level and variation`}>
                    <thead><tr><th scope="col" aria-label="Variation" />{LEVELS.map(l => <th key={l} scope="col">{l}</th>)}</tr></thead>
                    <tbody>
                      {gridRows(library, e.id).filter(v => kind !== 'poses' || v !== 'A' || rangeText(library, e.id, 'A') !== '').map(v => (
                        <tr key={v}>
                          <th scope="row" title={kind === 'poses' ? rangeText(library, e.id, v) || (v === 'A' ? 'The face only' : 'No body yet') : undefined}>{v}</th>
                          {LEVELS.map(l => {
                            const cell = cellOf(library, kind, e.id, v, l)
                            const entry = cell === 'made' ? entryAt<Entry>(library[kind], e.id, l, v) : undefined
                            const says = cell === 'made' ? 'made' : cell === 'between' ? `worked out: make this ${what}` : `make this ${what}`
                            return (
                              <td key={l}>
                                <button
                                  type="button" className={`crEdCell crEdCell--${cell}`} aria-label={`${e.name} ${l}${v}: ${says}`} title={`${e.name} ${l}${v}: ${says}`}
                                  aria-pressed={!!entry && entry.id === picked} onClick={() => (entry ? onPick(entry.id) : make(e.id, l, v))}
                                >{cell === 'made' ? '●' : cell === 'between' ? '·' : '+'}</button>
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="crEdTools">
                    {st !== 'published' && st !== 'removed' && (
                      <button type="button" className="crEdIconBtn" aria-label={`Publish ${e.name}’s name and words`} title="Publish the emotion’s name and words: writers get it once it has a face published too" disabled={editor.busy} onClick={() => void editor.publish(pickOf('emotions', [e.id]))}><ExportIcon size={14} /></button>
                    )}
                    {confirming ? (
                      <span className="crEdConfirm" role="group" aria-label={`Take out ${e.name}?`}>
                        <span className="crEdMuted">{countIn(library, e.id) > 0 ? `Its ${countIn(library, e.id)} faces and bodies stay, in no emotion.` : 'Take it out?'}</span>
                        <button type="button" className="crEdIconBtn" aria-label="Confirm take out" onClick={() => { setConfirming(false); editor.removeEntry('emotions', e.id); setOpen(null) }}><CheckIcon size={16} /></button>
                        <button type="button" className="crEdIconBtn" aria-label="Cancel take out" onClick={() => setConfirming(false)}><CloseIcon size={16} /></button>
                      </span>
                    ) : <button type="button" className="crEdIconBtn" aria-label={`Take out ${e.name}`} title="Take the emotion out" onClick={() => setConfirming(true)}><TrashIcon size={14} /></button>}
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {emotions.length === 0 && <p className="crEdMuted">No emotions yet.</p>}
    </section>
  )
}

// Where an entry is: its emotion, its level and its variation (or none: a stance, a plain face); and, for a body, what it takes in.
export function EmotionFields<T extends Entry>({ editor, kind, entry, edit }: { editor: CreatorEditorState; kind: EmotionKind; entry: T; edit: (next: T) => void }) {
  const library = editor.library
  if (!library) return null
  const emotions: CreatorEmotion[] = library.emotions ?? []
  const list = library[kind] as Entry[]
  const emotion = emotions.find(e => e.id === entry.emotion)
  const level = entry.level ?? 5, variation = entry.variation ?? 'A'
  const to = (next: { emotion?: string; level?: number; variation?: string }) => {
    const id = next.emotion ?? emotion?.id
    if (id) edit(moveEntry(list, entry, { emotion: id, level: next.level ?? level, variation: next.variation ?? variation }) as T)
  }
  const none = kind === 'poses' ? 'None: a stance' : 'None: a plain face'
  const pose = kind === 'poses' ? (entry as CreatorPose) : null
  return (
    <section className="crEdSec" aria-label="Its emotion">
      <h4 className="crEdSecT">Its emotion</h4>
      <label className="crEdRow"><span className="crEdLabel">Emotion</span>
        <select className="crEdSelect" aria-label="Emotion" value={emotion?.id ?? ''} onChange={ev => (ev.target.value ? to({ emotion: ev.target.value }) : edit(moveEntry(list, entry, null) as T))}>
          <option value="">{none}</option>
          {emotions.map(e => <option key={e.id} value={e.id} disabled={taken(list, entry, e.id, level, variation)}>{e.name}</option>)}
        </select>
      </label>
      {emotion && (
        <>
          <label className="crEdRow"><span className="crEdLabel">Level</span>
            <select className="crEdSelect" aria-label="Level" value={level} onChange={ev => to({ level: Number(ev.target.value) })}>
              {LEVELS.map(l => <option key={l} value={l} disabled={taken(list, entry, emotion.id, l, variation)}>{l}</option>)}
            </select>
          </label>
          <label className="crEdRow"><span className="crEdLabel">Variation</span>
            <select className="crEdSelect" aria-label="Variation" value={variation} onChange={ev => to({ variation: ev.target.value })}>
              {VARIATIONS.map(v => <option key={v} value={v} disabled={taken(list, entry, emotion.id, level, v)}>{v}</option>)}
            </select>
          </label>
          {pose && (
            <div className="crEdRow"><span className="crEdLabel">Takes in</span>
              <span className="crEdChips" role="group" aria-label="What it takes in">
                {(Object.keys(AREA_NAMES) as Array<keyof typeof AREA_NAMES>).map(a => (
                  <button key={a} type="button" className="crEdChip" aria-pressed={(pose.areas ?? []).includes(a)} onClick={() => edit(setArea(pose, a, !(pose.areas ?? []).includes(a)) as T)}>{AREA_NAMES[a]}</button>
                ))}
              </span>
            </div>
          )}
          <p className="crEdMuted">
            {pose
              ? 'What it takes in is drawn as posed here; the rest of the body stays as the look’s stance has it. The shoulders and the lean go with the arms, the hips and the shift with the legs. It is offered from its lowest made level to its highest.'
              : 'A face is worked out at every level between the made ones: under its lowest it is that much of it, so level 0 is its faintest trace. A variation with no face of its own has variation A’s.'}
          </p>
        </>
      )}
    </section>
  )
}
