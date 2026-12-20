import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { PlusIcon } from '../../../../../icons'
import { theSpeller } from './speller'

// A word the dictionary does not have, what it may have been meant to be, and adding it to the writer's own words.
export interface Misspelling { key: string; word: string; start: number; end: number; rect: DOMRect }

const WIDE = 220
export default function SpellPop({ at, root, onPick, onAdd, onClose }: { at: Misspelling; root: RefObject<HTMLElement>; onPick: (word: string) => void; onAdd: (word: string) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [words, setWords] = useState<string[] | null>(null)
  const [spot, setSpot] = useState<CSSProperties>({ visibility: 'hidden', width: WIDE })
  useEffect(() => { let gone = false; setWords(null); void theSpeller().suggest(at.word).then(w => { if (!gone) setWords(w) }); return () => { gone = true } }, [at.word])
  useLayoutEffect(() => {
    const r = root.current?.getBoundingClientRect(), h = box.current?.offsetHeight ?? 0
    if (!r) return
    const under = at.rect.bottom - r.top + 4
    setSpot({ width: WIDE, left: Math.max(4, Math.min(r.width - WIDE - 4, at.rect.left - r.left)), top: under + h > r.height ? Math.max(4, at.rect.top - r.top - h - 4) : under })
  }, [at, root, words])
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close.current() }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close.current() }
      else if (e.key === 'ArrowDown' && !box.current?.contains(document.activeElement)) { e.preventDefault(); box.current?.querySelector('button')?.focus() }
    }
    const t = setTimeout(() => document.addEventListener('pointerdown', away), 0)
    document.addEventListener('keydown', key, true)
    return () => { clearTimeout(t); document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key, true) }
  }, [])
  return (
    <div ref={box} className="bkPop bkSpell" style={spot} role="dialog" aria-label={`Spelling of ${at.word}`}>
      {words === null ? <p role="status">Looking{'\u2026'}</p> : words.length === 0 ? <p>Nothing like it is in the dictionary.</p> : <div className="bkPopList">{words.map(w => <button key={w} type="button" onClick={() => onPick(w)}>{w}</button>)}</div>}
      <button type="button" className="bkBtn" onClick={() => onAdd(at.word)}><PlusIcon size={13} /> Add {`\u201c${at.word}\u201d`}</button>
    </div>
  )
}
