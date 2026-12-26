import { useState, type CSSProperties, type RefObject } from 'react'
import type { DraftMark } from '../../../../../api/marksApi'
import type { FlagType } from '../../../../../api/types'
import { CheckIcon, CloseIcon, FourHeartIcon, PlusIcon, REACTION_NAME, ReactionHeartIcon, TrashIcon, type Reaction } from '../../../../icons'
import { FLAG_HINT, FLAG_TYPES } from '../../review/flagKinds'
import type { RowPoint } from './DraftRow'
import type { Passage } from './passages'
import { usePopover } from './usePopover'

// The popup of highlighted words: what is pinned and noted there, and what to add: a note, a footnote, or a revision, with words of one's own. A reader's reaction
// can be put on them too.
export interface PoppedWords { key: string; start: number; end: number; text: string; rect: { left: number; right: number; top: number; bottom: number } }
export type AddKind = 'note' | 'footnote' | FlagType
export interface PinHere { mark: DraftMark; title: string; look: CSSProperties }

const KINDS: Array<{ key: AddKind; label: string; hint: string }> = [
  { key: 'note', label: 'Note', hint: 'A note to yourself.' }, { key: 'footnote', label: 'Footnote', hint: 'For the reader: its number follows the sentence, its words are at the foot.' },
  ...FLAG_TYPES.map(t => ({ key: t.key, label: t.label, hint: FLAG_HINT[t.key] })),
]
// The desk (D8): a note is its flag type, Review the plain one, with a message or none; a footnote is not a note but text for the reader.
const DESK_KINDS = KINDS.filter(k => k.key !== 'note' && k.key !== 'footnote').concat(KINDS.filter(k => k.key === 'footnote'))
const HEARTS = [3, 2, 1, -1, -2, -3]
const WIDE = 300

export default function NotePop({ at, root, pins, free, here, numbers, first = 'note', desk = false, hearts = false, onPin, onUnpin, onAdd, onResolve, onDelete, onReact, onClose }: {
  at: PoppedWords
  root: RefObject<HTMLElement>
  pins: PinHere[]
  // The plotpoints of the row that are not pinned here.
  free: RowPoint[]
  here: Passage[]
  numbers: Map<string, number>
  // What is to be added, to start with (the desk's menu asks for a footnote).
  first?: AddKind
  // The desk's popup: the seven flag types and a footnote; what is pinned and how the words are liked are in the menu on the words.
  desk?: boolean
  // In the desk's Read: how the words are liked is said here too, with the desk's four hearts.
  hearts?: boolean
  onPin: (point: RowPoint) => void
  onUnpin: (markId: string) => void
  onAdd: (kind: AddKind, words: string) => void
  onResolve: (p: Passage) => void
  onDelete: (p: Passage) => void
  onReact: (value: number) => void
  onClose: () => void
}) {
  const { box, spot } = usePopover(at.rect, root, WIDE, onClose)
  const [kind, setKind] = useState<AddKind>(first)
  const [words, setWords] = useState('')
  const kinds = desk ? DESK_KINDS : KINDS
  const needs = kind === 'note' || kind === 'footnote'
  const reaction = here.find(p => p.kind === 'reaction')
  const notes = here.filter(p => p.kind !== 'reaction')
  const add = () => { if (needs && !words.trim()) return; onAdd(kind, words.trim()); setWords('') }
  const quoted = at.text.length > 90 ? `${at.text.slice(0, 90).trimEnd()}\u2026` : at.text
  return (
    <div ref={box} className="bkPop bkNotePop" style={spot} role="dialog" aria-label="Notes on these words">
      <div className="bkRow bkRow--top"><q className="bkSerif bkGrow">{quoted}</q><button type="button" className="bkIcon" aria-label="Close" title="Close" onClick={onClose}><CloseIcon size={14} /></button></div>
      {!desk && (pins.length > 0 || free.length > 0) && (
        <div className="bkStack bkStack--close"><span className="bkLab">Pinned here</span>
          {pins.map(p => <div key={p.mark.id} className="bkRow bkHued bkPopPin" style={p.look}><span className="bkGrow">{p.title}</span><button type="button" className="bkIcon" aria-label={`Take the pin of ${p.title} off`} title="Take the pin off" onClick={() => onUnpin(p.mark.id)}><CloseIcon size={12} /></button></div>)}
          {free.length > 0 && <select aria-label="Pin a plotpoint here" value="" onChange={e => { const point = free.find(p => p.point.id === e.target.value); if (point) onPin(point) }}><option value="">Pin a plotpoint{'\u2026'}</option>{free.map(p => <option key={p.point.id} value={p.point.id}>{p.title}</option>)}</select>}
        </div>
      )}
      {notes.length > 0 && (
        <div className="bkStack bkStack--close"><span className="bkLab">Noted here</span>
          {notes.map(p => (
            <div key={p.id} className="bkPlace bkPopNote"><span className="bkGrow"><b>{p.label}{numbers.has(p.id) ? ` ${numbers.get(p.id)}` : ''}</b>{p.text && <> {p.text}</>}</span>
              {p.kind !== 'footnote' && <button type="button" className="bkIcon" aria-label={`Resolve: ${p.text || p.label}`} title="Resolved" onClick={() => onResolve(p)}><CheckIcon size={14} /></button>}
              <button type="button" className="bkIcon" aria-label={`Delete the ${p.label.toLowerCase()}: ${p.text}`} title="Delete" onClick={() => onDelete(p)}><TrashIcon size={13} /></button></div>
          ))}
        </div>
      )}
      {!desk && <div className="bkChips" role="group" aria-label="How these words are">
        {HEARTS.map(v => {
          const level = Math.abs(v) as 1 | 2 | 3, label = `${v > 0 ? 'Like' : 'Dislike'}, ${level} of 3`
          return <button key={v} type="button" className="bkIcon bkHeart" aria-pressed={reaction?.value === v} aria-label={label} title={label} onClick={() => onReact(reaction?.value === v ? 0 : v)}><ReactionHeartIcon kind={v > 0 ? 'like' : 'dislike'} level={level} size={18} /></button>
        })}
      </div>}
      {desk && hearts && <div className="bkChips" role="group" aria-label="How these words are">
        {([1, 2, -1, -2] as Reaction[]).map(v => { const now = reaction ? Math.sign(reaction.value) * Math.min(2, Math.abs(reaction.value)) : 0; return <button key={v} type="button" className="bkIcon bkHeart" aria-pressed={now === v} aria-label={REACTION_NAME[v]} title={REACTION_NAME[v]} onClick={() => onReact(now === v ? 0 : v)}><FourHeartIcon value={v} size={18} /></button> })}
      </div>}
      <form className="bkStack bkStack--close" onSubmit={e => { e.preventDefault(); add() }}>
        <div className="bkChips" role="group" aria-label={desk ? 'The flag type of the note, or a footnote' : 'What to add'}>{kinds.map(k => <button key={k.key} type="button" className="bkBtn" aria-pressed={kind === k.key} title={k.hint} onClick={() => setKind(k.key)}>{k.label}</button>)}</div>
        <textarea
          rows={2} aria-label={desk && !needs ? `${KINDS.find(k => k.key === kind)!.label}: a message, if any` : KINDS.find(k => k.key === kind)!.label} placeholder={desk && !needs ? `${KINDS.find(k => k.key === kind)!.hint} A message, if any.` : KINDS.find(k => k.key === kind)!.hint} maxLength={2000} value={words} onChange={e => setWords(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); add() } }}
        />
        <div><button type="submit" className="bkBtn bkBtn--main" disabled={needs && !words.trim()}><PlusIcon size={13} /> {kind === 'footnote' ? 'Add footnote' : desk || kind === 'note' ? 'Add note' : 'Add revision'}</button></div>
      </form>
    </div>
  )
}
