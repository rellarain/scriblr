import { useEffect, useRef, type KeyboardEvent } from 'react'
import { ChevronDownIcon, ChevronUpIcon, CloseIcon, SearchIcon, TextSizeIcon } from '../../../../icons'

// Find and replace in all the page shows. Enter goes to the next one, Shift+Enter back, Escape closes it.
export default function FindBar({ query, by, exact, count, at, onQuery, onBy, onExact, onGo, onReplace, onReplaceAll, onClose }: {
  query: string
  by: string
  exact: boolean
  count: number
  // Which of them is shown (from 0; -1: none).
  at: number
  onQuery: (text: string) => void
  onBy: (text: string) => void
  onExact: (on: boolean) => void
  onGo: (by: -1 | 1) => void
  onReplace: () => void
  onReplaceAll: () => void
  onClose: () => void
}) {
  const find = useRef<HTMLInputElement>(null)
  useEffect(() => { find.current?.select() }, [])
  const keys = (e: KeyboardEvent, enter: () => void) => {
    if (e.key === 'Enter') { e.preventDefault(); enter() } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() }
  }
  return (
    <div className="bkDFind" role="search" aria-label="Find and replace">
      <label className="bkFind"><SearchIcon size={14} /><input ref={find} aria-label="Find" placeholder="Find" value={query} onChange={e => onQuery(e.target.value)} onKeyDown={e => keys(e, () => onGo(e.shiftKey ? -1 : 1))} /></label>
      <span className="bkNum bkDFound" role="status">{!query.trim() ? '' : count === 0 ? 'None' : `${at + 1} of ${count}`}</span>
      <button type="button" className="bkIcon" aria-label="The one before" title="The one before (Shift+Enter)" disabled={count === 0} onClick={() => onGo(-1)}><ChevronUpIcon size={14} /></button>
      <button type="button" className="bkIcon" aria-label="The next one" title="The next one (Enter)" disabled={count === 0} onClick={() => onGo(1)}><ChevronDownIcon size={14} /></button>
      <button type="button" className="bkIcon" aria-pressed={exact} aria-label="Capitals as typed" title="Capitals as typed" onClick={() => onExact(!exact)}><TextSizeIcon size={14} /></button>
      <label className="bkFind"><input aria-label="Replace with" placeholder="Replace with" value={by} onChange={e => onBy(e.target.value)} onKeyDown={e => keys(e, onReplace)} /></label>
      <button type="button" className="bkBtn" disabled={count === 0} onClick={onReplace}>Replace</button>
      <button type="button" className="bkBtn" disabled={count === 0} onClick={onReplaceAll}>Replace all</button>
      <button type="button" className="bkIcon" aria-label="Close find" title="Close" onClick={onClose}><CloseIcon size={14} /></button>
    </div>
  )
}
