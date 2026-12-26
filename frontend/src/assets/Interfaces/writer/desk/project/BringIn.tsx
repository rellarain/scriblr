import { useMemo, useRef, useState } from 'react'
import { BRING_MAX, TEXT_FILES, bringIn, titleOfFile } from '../../../../../lib/desk/bringIn'
import { CloseIcon, ImportIcon } from '../../../../icons'
import { PROJECT_NAME_MAX } from '../../useWriterWorkspace'
import './projectTab.scss'

// Bring in a text (the Writer as a desk, D10): a new project made from words written elsewhere, pasted or read from a plain text file. The text is
// made ready (lib/desk/bringIn.ts) and opens in the splitter, cut at its chapter headings: the writer sees the cuts and changes them there, then
// cuts a chapter into scenes the same way.
export default function BringIn({ title: start, onBring, onClose }: {
  // What the new-project row has as a title already.
  title: string
  onBring: (title: string, text: string) => void
  onClose: () => void
}) {
  const [title, setTitle] = useState(start)
  const [raw, setRaw] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const ready = useMemo(() => bringIn(raw), [raw])
  const read = (f: File | undefined) => {
    if (!f) return
    if (f.size > BRING_MAX) { setProblem('That file is too long to bring in at once. Bring in a part of it, and paste the rest into the Draft.'); return }
    void f.text().then(text => {
      // (A file that is not text reads as noise: mostly characters that are not letters.)
      if (text.includes('\u0000')) { setProblem('That file is not plain text. Save it as a text file (.txt) where it was written, and open that.'); return }
      setProblem(null)
      setRaw(text)
      if (!title.trim()) setTitle(titleOfFile(f.name).slice(0, PROJECT_NAME_MAX))
    }, () => setProblem('That file could not be read.'))
  }
  const says = !ready.words ? 'Paste the text here, or open a text file. A line like Chapter 3 starts a chapter; a line of stars is a scene break.'
    : `${ready.words.toLocaleString('en-US')} words. ${ready.chapters ? `${ready.chapters} ${ready.chapters === 1 ? 'chapter heading' : 'chapter headings'} found` : 'No chapter headings found: you choose where to cut'}${ready.breaks ? `, and ${ready.breaks} ${ready.breaks === 1 ? 'scene break' : 'scene breaks'}` : ''}.`
  return (
    <form className="dkLook bkEdit" aria-label="Bring in a text" onSubmit={e => { e.preventDefault(); if (title.trim() && ready.words) onBring(title.trim(), ready.text) }} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}>
      <header className="dkLookHead">
        <div className="bkRow"><h2 className="bkGrow">Bring in a text</h2><button type="button" className="bkIcon" aria-label="Close" title="Close" onClick={onClose}><CloseIcon size={16} /></button></div>
        <span className="bkSoft">A new project from words written elsewhere. It opens in the splitter, where you see and change the cuts into chapters before anything is made.</span>
      </header>
      <section className="bkCard bkSec dkBring">
        <label className="bkField"><span>Title of the project</span><input autoFocus value={title} maxLength={PROJECT_NAME_MAX} onChange={e => setTitle(e.target.value)} /></label>
        <div className="bkRow bkRow--wrap">
          <button type="button" className="bkBtn" onClick={() => file.current?.click()}><ImportIcon size={14} /> Open a text file{'\u2026'}</button>
          <input ref={file} className="dkBringFile" type="file" accept={TEXT_FILES} aria-label="A text file to bring in" tabIndex={-1} onChange={e => { read(e.target.files?.[0]); e.target.value = '' }} />
          <span className="bkSoft bkGrow">Plain text (.txt) or Markdown (.md).</span>
        </div>
        <textarea className="bkSerif" aria-label="The text to bring in" placeholder="Or paste the text here" value={raw} maxLength={BRING_MAX} onChange={e => { setRaw(e.target.value); setProblem(null) }} />
        <span className="bkSoft" role="status">{says}</span>
        {problem && <p role="alert">{problem}</p>}
        <div className="bkRow bkRow--wrap">
          <button type="submit" className="bkBtn bkBtn--main" disabled={!title.trim() || !ready.words}><ImportIcon size={14} /> Make the project</button>
          <button type="button" className="bkBtn" onClick={onClose}>Not now</button>
        </div>
      </section>
    </form>
  )
}
