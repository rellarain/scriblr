import { useMemo, useState } from 'react'
import type { CharacterDoc, CharacterLibrary, CreatorLook, OutlineNode, PlotNode } from '../../../../../api/types'
import { ChevronLeftIcon, DiceIcon } from '../../../../icons'
import { PointSelect } from '../../PointSelect'
import { CreatorArt } from '../creator/CreatorArt'
import { cmOf } from '../creator/figure'
import { bodyOf } from '../creator/look'
import type { StoryPoint } from '../story'
import { LOOK_AREAS, hasSomething } from './areas'
import { pinned, readingOf, saidAt } from './canon'
import { lookAt } from './forms'
import { standOf } from './lineupModel'
import { readerLooks } from './rolls'

// Readers' versions (R3; the board's section 6): what a reader might see in their head by a point of the story. Everything the story has told them by then is the
// same in each version; the rest is rolled differently for each. Beside them, how much of the look is pinned down and what is still the reader's to imagine. A lock
// set by hand does not count here. Any version can be taken over as a form outside the story, to work from.

const H = 250, W = H * (5 / 8)
const KEPT = ['build', 'height', 'age']

export function ReadersView({ library, doc, points, outline, nodes, onTake, onBack }: {
  library: CharacterLibrary; doc: CharacterDoc; points: StoryPoint[]; outline: OutlineNode[]
  // The character's plotpoints (what the story says is read from where they are placed).
  nodes: PlotNode[]
  onTake: (look: CreatorLook) => void; onBack: () => void
}) {
  const last = [...points].reverse().find(p => p.kind === 'chapter')?.id ?? ''
  const [chosen, setAt] = useState<string | null>(null)
  const at = chosen ?? last
  const [seed, setSeed] = useState(1)
  const outlineById = useMemo(() => new Map(outline.map(n => [n.id, n])), [outline])
  const reading = useMemo(() => readingOf(outline), [outline])
  const truth = useMemo(() => lookAt(doc, points, at).look, [doc, points, at])
  const said = useMemo(() => saidAt(nodes, outlineById, reading, at || null, true), [nodes, outlineById, reading, at])
  const looks = useMemo(() => readerLooks(library, truth, said, doc, points, seed), [library, truth, said, doc, points, seed])
  const has = LOOK_AREAS.filter(a => hasSomething(truth, a))
  const pin = pinned(said, has)
  // (Their age, height and build are the same in every version, said or not: they are not the reader's to imagine.)
  const open = has.filter(a => !said.has(a.id) && !KEPT.includes(a.id))
  const stand = standOf(Math.max(cmOf(bodyOf(truth)), ...looks.map(l => cmOf(bodyOf(l)))))

  return (
    <div className="shBrain shReaders">
      <header className="shFormHead">
        <button type="button" className="charIconBtn charToolBtn" aria-label="Back to the lineup" title="Back to the lineup" onClick={onBack}><ChevronLeftIcon size={16} /><span>The lineup</span></button>
        <b className="shFormName shFormName--first">Readers’ versions of {doc.name}</b>
      </header>
      <div className="charRow shBrainBar">
        {points.length > 0 && (
          <label className="shFormAt">
            <span className="charLabel">By</span>
            <PointSelect className="charSelect charSelect--auto" label="What the reader has been told by" value={at} points={points} onChange={setAt} />
          </label>
        )}
        <button type="button" className="charChip shBrainRoll" onClick={() => setSeed(n => n + 1)}><DiceIcon size={14} /> Roll again</button>
        <span className="shMeter" role="img" aria-label={`${pin.said} of ${pin.of} areas pinned down`}>
          <span className="shMeterBar"><span style={{ width: `${pin.of > 0 ? Math.round((pin.said / pin.of) * 100) : 0}%` }} /></span>
          <span>{pin.said} of {pin.of} areas pinned down</span>
        </span>
      </div>
      <p className="charHint">The same in every version even when the story has not said it: their age, their height and build; and no beard is given to someone who has none.</p>
      <div className="shBrainRow">
        <div className="shCand shCand--yours" aria-label={`${doc.name}, as you have them`}>
          <span className="shCandFig" style={{ height: H }}><CreatorArt library={library} look={truth} stand={stand} label={`${doc.name}, yours`} className="shCandArt" style={{ width: W, height: H }} /></span>
          <b>Yours</b>
          <span>{Math.round(cmOf(bodyOf(truth)))} cm</span>
        </div>
        {looks.map((l, i) => (
          <div key={i} className="shCand">
            <span className="shCandFig" style={{ height: H }}><CreatorArt library={library} look={l} stand={stand} label={`A reader’s version, ${i + 1}`} className="shCandArt" style={{ width: W, height: H }} /></span>
            <b>Reader {i + 1}</b>
            <button type="button" className="charChip" aria-label={`Take reader ${i + 1}’s version over`} title="Take this one over: a new form outside the story, to work from" onClick={() => onTake(l)}>Take this one over</button>
          </div>
        ))}
      </div>
      <div className="shReadLists">
        <section className="shReadList" aria-label="What the reader has been told">
          <h4 className="charLabel">The reader has been told</h4>
          {said.size === 0 ? <p className="charHint">Nothing yet. A plotpoint of the look counts once it is placed in the outline (its square, in the Plot or on the form) and the reader is told.</p> : (
            <ul>
              {LOOK_AREAS.filter(a => said.has(a.id)).map(a => (
                <li key={a.id}><b>{a.name}</b> {said.get(a.id)!.map(x => x.point.title || 'Untitled').join('; ')}</li>
              ))}
            </ul>
          )}
        </section>
        <section className="shReadList" aria-label="What is the reader’s to imagine">
          <h4 className="charLabel">Theirs to imagine</h4>
          {open.length === 0 ? <p className="charHint">Nothing: every area of the look has been said.</p> : <p className="shReadOpen">{open.map(a => a.name).join(', ')}</p>}
        </section>
      </div>
    </div>
  )
}
