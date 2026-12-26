import { useEffect, useRef, useState } from 'react'
import { NoteIcon } from '../../../../icons'

// The Draft's status line as a desk (D5): where the caret is, the words there and those written this sitting, the placeholders still to fill, a note to
// self, and the line left for next time. It dims with the tools while typing in a sitting.
const fmt = (n: number) => n.toLocaleString('en-US')

export default function StatusLine({ where, words, total, session, counts, hidden, toFill, onFill, next, onNext, nextAsked, jotAsked, onJot, onBack }: {
  // "Chapter 2, scene 1".
  where: string
  // The words where the caret is, and what the page has in all (said in a tip).
  words: number
  total: string
  session: number
  // The counts show; `hidden` says why not.
  counts: boolean
  hidden: string
  // Placeholders on the page still to fill: a press goes to the next.
  toFill: number
  onFill: () => void
  next: string
  onNext: (text: string) => void
  // Goes up when the line for next time is asked for (the end of a sitting), and when a note to self is (Ctrl+J).
  nextAsked: number
  jotAsked: number
  onJot: (text: string) => void
  // Done with a line here by the keys (Enter, Escape): back to the text.
  onBack: () => void
}) {
  const nextBox = useRef<HTMLInputElement>(null)
  const [jotting, setJotting] = useState(false)
  const [jot, setJot] = useState('')
  useEffect(() => { if (nextAsked) nextBox.current?.focus() }, [nextAsked])
  useEffect(() => { if (jotAsked) setJotting(true) }, [jotAsked])
  const keep = () => { if (jot.trim()) onJot(jot.trim()); setJot(''); setJotting(false); onBack() }
  return (
    <footer className="bkDFoot dkFoot">
      <b className="bkClip">{where}</b>
      {counts
        ? <><span className="bkNum" title={total}>{fmt(words)} {words === 1 ? 'word' : 'words'}</span><span className="bkNum" title="Words written since the project was opened">{session < 0 ? '\u2212' : '+'}{fmt(Math.abs(session))} this sitting</span></>
        : <span className="bkSoft">{hidden}</span>}
      {toFill > 0 && <button type="button" className="dkFootBtn" title="Go to the next placeholder" onClick={onFill}>{toFill} to fill</button>}
      <span className="bkGrow" />
      <button type="button" className="bkIcon dkFootIcon" aria-expanded={jotting} aria-label="A note to self" title="A note to self (Ctrl+J)" onClick={() => setJotting(x => !x)}><NoteIcon size={13} /></button>
      <label className="dkNext"><span>Next</span>
        <input ref={nextBox} value={next} maxLength={500} placeholder="what comes next, for when you are back" aria-label="Next: a line for when you are back" onChange={e => onNext(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); e.currentTarget.blur(); onBack() } }} />
      </label>
      {jotting && (
        <form className="bkPop dkJot" role="dialog" aria-label="A note to self" onSubmit={e => { e.preventDefault(); keep() }} onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setJotting(false); onBack() } }}>
          <input autoFocus value={jot} maxLength={300} placeholder="A note to self: it is kept in Notes" aria-label="A note to self" onChange={e => setJot(e.target.value)} />
          <button type="submit" className="bkBtn bkBtn--main" disabled={!jot.trim()}>Keep</button>
        </form>
      )}
    </footer>
  )
}
