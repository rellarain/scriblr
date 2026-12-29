import { useMemo, useState, type DragEvent } from 'react'
import type { CharacterLibrary, CreatorLook } from '../../../../../api/types'
import { ChevronLeftIcon, DiceIcon } from '../../../../icons'
import type { Change } from '../CreatorSection'
import { CreatorArt } from '../creator/CreatorArt'
import { cmOf } from '../creator/figure'
import { bodyOf } from '../creator/look'
import { LOOK_AREAS, OTHER, sameIn, setName, type Area } from './areas'
import { standOf } from './lineupModel'
import { KEEP_SETS, areasOfSet, candidates, steerOf, takeAreas, type KeepSet } from './rolls'

// Brainstorming (R3; the board's section 5): six candidates standing beside the character at their true heights, rolled at once. Keep ticks the general areas a
// roll leaves as the character has them; a few words steer the roll (the ones understood are said back); Roll again makes six more. A whole candidate is taken with
// its button; pressing a candidate lists its areas, and an area is given to the character by pressing it or dragging it onto them. What is placed in the story or
// locked by hand (`held`) is the same in every candidate. Every take is one step of the character's undo.

const DRAG = 'application/x-scriblr-area'
const H = 250, W = H * (5 / 8)
// Everything of a look a candidate brings (the stance and the emotion stay the character's own).
const WHOLE: Area[] = [...LOOK_AREAS.filter(a => a.set !== 'pose-and-emotion'), OTHER]

export function Brainstorm({ library, name, formName, first, look, held, change, onBack }: {
  library: CharacterLibrary
  // The character's name and the form's, whether it is the first form (a later one starts with the body and the face kept), its look and the way to change it.
  name: string; formName: string; first: boolean; look: CreatorLook; held: Map<string, string[]>; change: Change
  onBack: () => void
}) {
  const [keep, setKeep] = useState<KeepSet[]>(first ? [] : ['body', 'face'])
  const [words, setWords] = useState('')
  // The roll: its number, and the look it was made from (so taking an area does not roll the others again).
  const [roll, setRoll] = useState(() => ({ seed: Math.floor(Math.random() * 1e6), from: look }))
  const [picked, setPicked] = useState<number | null>(null)
  const [over, setOver] = useState(false)
  const rolled = useMemo(() => candidates(library, roll.from, { keep, held, words, seed: roll.seed }), [library, roll, keep, held, words])
  // (What is kept, and what the story holds, is as the character has it now: an area taken a moment ago is kept too. The rest stays as it was rolled.)
  const list = useMemo(() => rolled.map(c => {
    let l = c
    for (const s of keep) l = takeAreas(l, look, areasOfSet(s))
    return held.size > 0 ? takeAreas(l, look, LOOK_AREAS, held) : l
  }), [rolled, keep, held, look])
  const known = useMemo(() => (words.trim() ? steerOf(words).known : []), [words])
  const stand = standOf(Math.max(cmOf(bodyOf(look)), ...list.map(l => cmOf(bodyOf(l)))))
  const take = (i: number, areas: readonly Area[], group?: string) => { const from = list[i]; if (from) change(l => takeAreas(l, from, areas), group) }
  const toggle = (s: KeepSet) => setKeep(k => (k.includes(s) ? k.filter(x => x !== s) : [...k, s]))
  const drag = (e: DragEvent, i: number, areas: readonly Area[]) => { e.dataTransfer.setData(DRAG, JSON.stringify({ i, areas: areas.map(a => a.id) })); e.dataTransfer.effectAllowed = 'copy' }
  const drop = (e: DragEvent) => {
    setOver(false)
    const raw = e.dataTransfer.getData(DRAG)
    if (!raw) return
    e.preventDefault()
    try {
      const got = JSON.parse(raw) as { i: number; areas: string[] }
      take(got.i, WHOLE.filter(a => got.areas.includes(a.id)))
    } catch { /* not one of ours */ }
  }
  const from = picked !== null ? list[picked] : null

  return (
    <div className="shBrain">
      <header className="shFormHead">
        <button type="button" className="charIconBtn charToolBtn" aria-label="Back" title="Back" onClick={onBack}><ChevronLeftIcon size={16} /><span>Back</span></button>
        <b className="shFormName shFormName--first">Brainstorming {name}{first ? '' : `: ${formName}`}</b>
      </header>
      <div className="charRow shBrainBar">
        <input
          className="charInput shBrainWords" aria-label="A few words to steer the roll" title="A few words to steer the roll (old, tall, red-haired, a coat ...)" placeholder="A few words: old sailor, tall, weathered"
          maxLength={120} value={words} onChange={e => setWords(e.target.value)}
        />
        <button type="button" className="charChip shBrainRoll" onClick={() => { setPicked(null); setRoll(r => ({ seed: r.seed + 1, from: look })) }}><DiceIcon size={14} /> Roll again</button>
        <span className="charRow" role="group" aria-label="Keep, and roll the rest">
          <span className="charLabel">Keep</span>
          {KEEP_SETS.map(s => <button key={s} type="button" className="charChip" aria-pressed={keep.includes(s)} title={`Keep ${name}’s ${setName(s).toLowerCase()} as it is in every candidate`} onClick={() => toggle(s)}>{setName(s)}</button>)}
        </span>
      </div>
      <p className="charHint" role="status">
        {words.trim() === '' ? 'What is placed in the story or locked by hand is the same in every candidate.'
          : known.length > 0 ? `Understood: ${known.join(', ')}.` : 'None of these words is one the roll knows; it rolls freely.'}
      </p>
      <div className="shBrainRow">
        <div
          className={`shCand shCand--yours${over ? ' shCand--over' : ''}`} aria-label={`${name}, as they are`}
          onDragOver={e => { if (e.dataTransfer.types.includes(DRAG)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setOver(true) } }} onDragLeave={() => setOver(false)} onDrop={drop}
        >
          <span className="shCandFig" style={{ height: H }}><CreatorArt library={library} look={look} stand={stand} label={`${name} now`} className="shCandArt" style={{ width: W, height: H }} /></span>
          <b>{name}</b>
          <span>{Math.round(cmOf(bodyOf(look)))} cm</span>
          <span className="charHint">Drop an area here</span>
        </div>
        {list.map((l, i) => (
          <div key={i} className="shCand">
            <button type="button" className="shCandPick" aria-pressed={picked === i} aria-label={`Candidate ${i + 1}: see its areas`} title="See its areas, to take one" onClick={() => setPicked(p => (p === i ? null : i))}>
              <span className="shCandFig" style={{ height: H }}><CreatorArt library={library} look={l} stand={stand} label="" className="shCandArt" style={{ width: W, height: H }} /></span>
            </button>
            <b>Candidate {i + 1}</b>
            <span>{Math.round(cmOf(bodyOf(l)))} cm</span>
            <button type="button" className="charChip" aria-label={`Take candidate ${i + 1} whole`} title={`Make ${name} look like this candidate`} draggable onDragStart={e => drag(e, i, WHOLE)} onClick={() => take(i, WHOLE)}>Take all</button>
          </div>
        ))}
      </div>
      {from && picked !== null && (
        <section className="shBrainAreas" aria-label={`The areas of candidate ${picked + 1}`}>
          <h4 className="charLabel">From candidate {picked + 1}</h4>
          <p className="charHint">Press an area to give it to {name}, or drag it onto them. Areas that are the same as {name}’s are left out.</p>
          {KEEP_SETS.map(s => {
            const areas = areasOfSet(s), differ = areas.filter(a => !sameIn(from, look, a))
            return (
              <div key={s} className="charRow shBrainSet">
                <button
                  type="button" className="charChip shBrainGen" disabled={differ.length === 0} draggable={differ.length > 0} aria-label={`Take the ${setName(s).toLowerCase()} of candidate ${picked + 1}`}
                  onDragStart={e => drag(e, picked, areas)} onClick={() => take(picked, areas)}
                >{setName(s)}</button>
                {differ.map(a => (
                  <button key={a.id} type="button" className="charChip" draggable aria-label={`Take the ${a.name.toLowerCase()} of candidate ${picked + 1}`} onDragStart={e => drag(e, picked, [a])} onClick={() => take(picked, [a])}>{a.name}</button>
                ))}
                {differ.length === 0 && <span className="charHint">The same as {name}’s.</span>}
              </div>
            )
          })}
        </section>
      )}
    </div>
  )
}
