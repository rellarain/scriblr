import { useMemo, useState } from 'react'
import type { FlagType, OutlineNode, PlotNode } from '../../../../api/types'
import type { Dictionary } from '../../../../api/dictionaryApi'
import type { WriterWorkspace } from '../useWriterWorkspace'
import type { RevisionFlag } from '../schedule/scheduleApi'
import { choicesAt, partNames, sentenceParts, type Choice, type ChoiceLevel } from '../../../../lib/sentenceParts'
import { CloseIcon, FlagIcon } from '../../../icons'
import { nodeLabel } from '../plotTree'
import { placementsOf } from '../plotPlacement'
import { nearestOfKind } from '../outlineTree'
import { chapterPlotlines } from '../draft/PlotPane'
import { FLAG_HINT, FLAG_TYPES } from './flagKinds'
import { FlagList, type FlagActions } from './FlagList'
import { NOTES_LABEL, type NotesKind } from './flagModel'
import { canOpen } from './openFlag'

// The formatted copy's flag pane, in the margin (the four consoles, R8: wui-v1.md, Review): opened by a click on a sentence with the Flag tool. A click
// on a word of that sentence chooses the word, the next its phrase, then its clause, then the sentence (lib/sentenceParts.ts, by the AUI's dictionary);
// the pane shows the sentence's words with their parts of speech, and what to flag:
// - the chosen text itself (a passage flag, which then follows the text as it is edited);
// - the plot linked there: the plotpoints placed on its moment or its scene, or pinned to this sentence, and the chapter's plotlines;
// - the outline holding it: its moment, scene, act, chapter, arc, book and series.
// Then the kind of flag (a Merge on the text can name a second sentence, picked on the page), a note, and Flag it. At its foot, the flags already on
// this sentence and on what holds it.

export interface PickedSentence { key: string; momentId: string; paragraph: number; sentence: number; start: number; end: number; text: string }
export type FlagTarget = { kind: 'draft' } | { kind: 'node'; tree: 'plot' | 'outline'; nodeId: string }

const LEVELS: Array<{ level: ChoiceLevel; label: string }> = [
  { level: 'word', label: 'Word' }, { level: 'phrase', label: 'Phrase' }, { level: 'clause', label: 'Clause' }, { level: 'sentence', label: 'Sentence' },
]
const quote = (text: string) => `“${text.length > 80 ? `${text.slice(0, 80)}…` : text}”`

interface Option { value: string; label: string; target: FlagTarget }

// The plot linked to the sentence: the plotpoints placed on its moment (not pinned to another sentence) or its scene, or pinned to it; then the
// chapter's plotlines and those of the points.
export function plotLinkedHere(w: WriterWorkspace, chapter: OutlineNode, s: PickedSentence): Option[] {
  const scene = nearestOfKind(w.outlineNodes, s.momentId, 'scene')
  const points: Array<{ point: PlotNode; how: string }> = []
  for (const point of w.plotNodes) {
    if (point.kind !== 'plotpoint') continue
    let how: string | null = null
    for (const p of placementsOf(point)) {
      if (p.targetId === s.momentId) {
        const pinned = p.paragraphIndex != null
        if (pinned && p.paragraphIndex === s.paragraph && (p.sentenceIndex ?? 0) === s.sentence) { how = 'pinned here'; break }
        if (!pinned) how = 'on the moment'
      } else if (scene && p.targetId === scene.id && !how) how = 'on the scene'
    }
    if (how) points.push({ point, how })
  }
  const lines = new Map<string, PlotNode>()
  for (const { line } of chapterPlotlines(w, chapter)) lines.set(line.id, line)
  for (const { point } of points) {
    const line = point.parentId ? w.plotNodeById.get(point.parentId) : undefined
    if (line?.kind === 'plotline') lines.set(line.id, line)
  }
  return [
    ...points.map(({ point, how }) => ({ value: `plot:${point.id}`, label: `Plotpoint · ${nodeLabel(point)} (${how})`, target: { kind: 'node' as const, tree: 'plot' as const, nodeId: point.id } })),
    ...[...lines.values()].map(line => ({ value: `plot:${line.id}`, label: `Plotline · ${nodeLabel(line)}`, target: { kind: 'node' as const, tree: 'plot' as const, nodeId: line.id } })),
  ]
}

// The outline holding the sentence, from its moment up.
export function outlineHolding(w: WriterWorkspace, momentId: string): Option[] {
  const byId = new Map(w.outlineNodes.map(n => [n.id, n]))
  const out: Option[] = []
  for (let at = byId.get(momentId), guard = 0; at && guard < 20; at = at.parentId ? byId.get(at.parentId) : undefined, guard += 1) {
    const label = at.kind === 'moment' && at.freeDraft ? 'Free draft' : `${NOTES_LABEL[at.kind as NotesKind] ?? 'Outline'} · ${nodeLabel(at)}`
    out.push({ value: `outline:${at.id}`, label, target: { kind: 'node', tree: 'outline', nodeId: at.id } })
  }
  return out
}

export function FlagPane({ w, chapter, sentence, choice, anchor, dictionary, onChoose, onWord, flags, actions, onOpen, kind, onKind, merge, onFlag, onClose, error }: {
  w: WriterWorkspace
  chapter: OutlineNode
  sentence: PickedSentence
  choice: Choice
  // Where in the sentence the word last clicked is (null: none yet), for the level buttons.
  anchor: number | null
  dictionary: Dictionary | null
  onChoose: (c: Choice) => void
  onWord: (offset: number) => void
  flags: RevisionFlag[]
  actions: FlagActions
  onOpen: (f: RevisionFlag) => void
  kind: FlagType
  onKind: (kind: FlagType) => void
  // A Merge's second sentence: its text once picked, and whether the next click on the page picks it.
  merge: { text: string | null; picking: boolean; onPicking: (on: boolean) => void; onClear: () => void }
  onFlag: (target: FlagTarget, note: string) => void
  onClose: () => void
  error?: string
}) {
  const [target, setTarget] = useState('draft')
  const [note, setNote] = useState('')
  const parts = useMemo(() => sentenceParts(sentence.text, dictionary), [sentence.text, dictionary])
  const available = useMemo(() => choicesAt(sentence.text, anchor ?? -1, dictionary), [sentence.text, anchor, dictionary])
  const plot = useMemo(() => plotLinkedHere(w, chapter, sentence), [w, chapter, sentence])
  const outline = useMemo(() => outlineHolding(w, sentence.momentId), [w, sentence.momentId])
  const draftLabel = `This ${choice.level}${choice.level === 'phrase' ? ` (${choice.label})` : ''}`
  const options: Option[] = [{ value: 'draft', label: draftLabel, target: { kind: 'draft' } }, ...plot, ...outline]
  const chosen = options.find(o => o.value === target) ?? options[0]
  const onText = chosen.target.kind === 'draft'

  // The flags already here: those on this sentence's text, and those on the plot and the outline listed.
  const nodeIds = new Set(options.flatMap(o => (o.target.kind === 'node' ? [o.target.nodeId] : [])))
  const here = flags.filter(f => (f.scope === 'passage' && !f.stale && f.momentId === sentence.momentId && f.start < sentence.end && f.end > sentence.start)
    || (f.scope === 'node' && !!f.nodeId && nodeIds.has(f.nodeId)))

  const group = (title: string, list: Option[]) => list.length > 0 && (
    <div className="wrFlagPaneGroup" role="group" aria-label={title}>
      <span className="wrFlagPaneLabel">{title}</span>
      {list.map(o => (
        <label key={o.value} className={`wrFlagPaneTarget${o.value === chosen.value ? ' wrFlagPaneTarget--on' : ''}`}>
          <input type="radio" name="wrFlagTarget" value={o.value} checked={o.value === chosen.value} onChange={() => setTarget(o.value)} />
          <span>{o.label}</span>
        </label>
      ))}
    </div>
  )

  const flagIt = () => {
    onFlag(chosen.target, note.trim())
    setNote('')
  }

  return (
    <aside className="wrFlagPane" aria-label="Flag what is chosen">
      <h4 className="wrFlagPaneHead">
        <FlagIcon size={14} />
        <span>Flag</span>
        <button type="button" className="wrFlagPaneClose" aria-label="Close the flag pane" title="Close" onClick={onClose}><CloseIcon size={14} /></button>
      </h4>
      <div className="wrFlagPaneCycle" role="group" aria-label="What a click chooses">
        {LEVELS.map(l => {
          const c = available.find(a => a.level === l.level)
          return (
            <button
              key={l.level} type="button" aria-pressed={choice.level === l.level} disabled={!c}
              title={c ? `${c.label}: ${quote(sentence.text.slice(c.start, c.end))}` : anchor === null ? 'Click a word in the sentence first' : `No ${l.label.toLowerCase()} here bigger than the one before`}
              onClick={() => c && onChoose(c)}
            >{l.label}</button>
          )
        })}
      </div>
      <div className="wrFlagPaneWords" role="group" aria-label="The sentence's words and their parts of speech">
        {parts.words.map(word => {
          const inside = word.start >= choice.start && word.end <= choice.end
          return (
            <button
              key={word.start} type="button" className={`wrFlagPaneWord${inside ? ' wrFlagPaneWord--in' : ''}`}
              title={word.parts.length > 0 ? partNames(word.parts, dictionary) : 'Not in the dictionary'} onClick={() => onWord(word.start)}
            >
              <span>{word.text}</span>
              <small>{word.parts.length > 0 ? partNames(word.parts.slice(0, 1), dictionary) : '—'}</small>
            </button>
          )
        })}
      </div>
      <p className="wrFlagPaneChosen"><b>{choice.label}</b> {quote(sentence.text.slice(choice.start, choice.end))}</p>
      <div className="wrFlagPaneTargets" role="radiogroup" aria-label="What to flag">
        {group('Draft', options.slice(0, 1))}
        {group('Plot linked here', plot)}
        {group('Outline holding it', outline)}
      </div>
      <div className="wrFlagPaneKinds" role="group" aria-label="Kind of flag">
        {FLAG_TYPES.map(t => (
          <button key={t.key} type="button" aria-pressed={kind === t.key} title={FLAG_HINT[t.key]} onClick={() => onKind(t.key)}>{t.label}</button>
        ))}
      </div>
      <span className="wrFlagPaneHint">{FLAG_HINT[kind]}</span>
      {kind === 'merge' && onText && (
        <div className="wrFlagPaneMerge" role="group" aria-label="Merge with">
          {merge.text
            ? <span className="wrFlagPaneQuote" title={merge.text}>With {quote(merge.text)}</span>
            : <span className="wrFlagPaneHint">{merge.picking ? 'Click the second sentence on the page.' : 'Optional: a second sentence to merge this with.'}</span>}
          <button type="button" className="wrFlagPaneBtn" aria-pressed={merge.picking} onClick={() => merge.onPicking(!merge.picking)}>{merge.picking ? 'Picking…' : 'Pick it'}</button>
          {merge.text && <button type="button" className="wrFlagPaneBtn" aria-label="Clear the sentence to merge with" title="Clear" onClick={merge.onClear}><CloseIcon size={12} /></button>}
        </div>
      )}
      <textarea className="wrFlagPaneNote" rows={3} aria-label="Note" placeholder="What to come back to" maxLength={1000} value={note} onChange={e => setNote(e.target.value)} />
      {error && <p className="wrFlagPaneError" role="alert">{error}</p>}
      <div className="wrFlagPaneFoot">
        <button type="button" className="wrFlagPaneBtn wrFlagPaneBtn--main" onClick={flagIt}><FlagIcon size={14} /><span>Flag it</span></button>
      </div>
      <div className="wrFlagPaneHere">
        <span className="wrFlagPaneLabel">Flags here · {here.length}</span>
        <FlagList flags={here} trees={w} actions={actions} onOpen={onOpen} openable={canOpen} empty="No flags on this sentence or on what holds it yet." label="Flags here" />
      </div>
    </aside>
  )
}

export default FlagPane
