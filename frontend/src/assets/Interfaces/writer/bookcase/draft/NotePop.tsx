import { useState, type RefObject } from 'react'
import type { FlagType } from '../../../../../api/types'
import { CheckIcon, CloseIcon, FourHeartIcon, PlusIcon, REACTION_NAME, TrashIcon, type Reaction } from '../../../../icons'
import { FLAG_HINT, FLAG_TYPES } from '../../review/flagKinds'
import type { Passage } from './passages'
import { usePopover } from './usePopover'

// The popup of highlighted words: what is noted there, and what to add. A note is its flag type (Review the plain one) with a message or none; a footnote
// is not a note but text for the reader. What is pinned there, and how the words are liked while writing, are in the menu on the words (desk/draft/DeskMenu.tsx);
// read, a reaction is put on them here.
export interface PoppedWords { key: string; start: number; end: number; text: string; rect: { left: number; right: number; top: number; bottom: number } }
export type AddKind = 'footnote' | FlagType

const KINDS: Array<{ key: AddKind; label: string; hint: string }> = [
  ...FLAG_TYPES.map(t => ({ key: t.key as AddKind, label: t.label, hint: FLAG_HINT[t.key] })),
  { key: 'footnote', label: 'Footnote', hint: 'For the reader: its number follows the sentence, its words are at the foot.' },
]
const WIDE = 300

export default function NotePop({ at, root, here, numbers, first = 'review', hearts = false, onAdd, onResolve, onDelete, onReact, onClose }: {
  at: PoppedWords
  root: RefObject<HTMLElement>
  here: Passage[]
  numbers: Map<string, number>
  // What is to be added, to start with (the menu on the words asks for a footnote).
  first?: AddKind
  // In Read: how the words are liked is said here too, with the four hearts.
  hearts?: boolean
  onAdd: (kind: AddKind, words: string) => void
  onResolve: (p: Passage) => void
  onDelete: (p: Passage) => void
  onReact: (value: number) => void
  onClose: () => void
}) {
  const { box, spot } = usePopover(at.rect, root, WIDE, onClose)
  const [kind, setKind] = useState<AddKind>(first)
  const [words, setWords] = useState('')
  // (A footnote is its words; a note's message can be left out.)
  const needs = kind === 'footnote'
  const chosen = KINDS.find(k => k.key === kind)!
  const reaction = here.find(p => p.kind === 'reaction')
  const notes = here.filter(p => p.kind !== 'reaction')
  const add = () => { if (needs && !words.trim()) return; onAdd(kind, words.trim()); setWords('') }
  const quoted = at.text.length > 90 ? `${at.text.slice(0, 90).trimEnd()}\u2026` : at.text
  return (
    <div ref={box} className="bkPop bkNotePop" style={spot} role="dialog" aria-label="Notes on these words">
      <div className="bkRow bkRow--top"><q className="bkSerif bkGrow">{quoted}</q><button type="button" className="bkIcon" aria-label="Close" title="Close" onClick={onClose}><CloseIcon size={14} /></button></div>
      {notes.length > 0 && (
        <div className="bkStack bkStack--close"><span className="bkLab">Noted here</span>
          {notes.map(p => (
            <div key={p.id} className="bkPlace bkPopNote"><span className="bkGrow"><b>{p.label}{numbers.has(p.id) ? ` ${numbers.get(p.id)}` : ''}</b>{p.text && <> {p.text}</>}</span>
              {p.kind !== 'footnote' && <button type="button" className="bkIcon" aria-label={`Resolve: ${p.text || p.label}`} title="Resolved" onClick={() => onResolve(p)}><CheckIcon size={14} /></button>}
              <button type="button" className="bkIcon" aria-label={`Delete the ${p.label.toLowerCase()}: ${p.text}`} title="Delete" onClick={() => onDelete(p)}><TrashIcon size={13} /></button></div>
          ))}
        </div>
      )}
      {hearts && <div className="bkChips" role="group" aria-label="How these words are">
        {([1, 2, -1, -2] as Reaction[]).map(v => { const now = reaction ? Math.sign(reaction.value) * Math.min(2, Math.abs(reaction.value)) : 0; return <button key={v} type="button" className="bkIcon bkHeart" aria-pressed={now === v} aria-label={REACTION_NAME[v]} title={REACTION_NAME[v]} onClick={() => onReact(now === v ? 0 : v)}><FourHeartIcon value={v} size={18} /></button> })}
      </div>}
      <form className="bkStack bkStack--close" onSubmit={e => { e.preventDefault(); add() }}>
        <div className="bkChips" role="group" aria-label="The flag type of the note, or a footnote">{KINDS.map(k => <button key={k.key} type="button" className="bkBtn" aria-pressed={kind === k.key} title={k.hint} onClick={() => setKind(k.key)}>{k.label}</button>)}</div>
        <textarea
          rows={2} aria-label={needs ? chosen.label : `${chosen.label}: a message, if any`} placeholder={needs ? chosen.hint : `${chosen.hint} A message, if any.`} maxLength={2000} value={words} onChange={e => setWords(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); add() } }}
        />
        <div><button type="submit" className="bkBtn bkBtn--main" disabled={needs && !words.trim()}><PlusIcon size={13} /> {needs ? 'Add footnote' : 'Add note'}</button></div>
      </form>
    </div>
  )
}
