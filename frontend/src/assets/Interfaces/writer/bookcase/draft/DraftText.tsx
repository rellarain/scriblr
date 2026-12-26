import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { createEditor, type Chosen, type EditorHandle, type NodeKey } from './editor/createEditor'
import type { LayerName, TextRange } from './editor/layers'
import { shownBlocks } from './editor/text'
import type { TextAt } from './pages'
import { misspelled, wordsOf } from './spell/words'
import { theSpeller } from './spell/speller'
import type { Drafts } from './useDrafts'
import type { Run } from '../../../../../lib/desk/inlineMarks'

// What is drawn on a text, and the text it was measured in (when that is not what is there now, what was drawn before stays, moved with the words).
export interface Drawn { ranges: TextRange[]; body: string }

// What every text of the page tells the tile. It is one thing for all of them and never another, so a text is drawn again only when something of its own changes.
export interface TextDesk {
  drafts: MutableRefObject<Drafts>
  hold: (key: string, handle: EditorHandle | null) => void
  leave: (key: string, by: -1 | 1) => void
  chosen: (key: string, at: Chosen) => void
  find: () => void
  mark: (key: string, id: string, rect: DOMRect) => void
  smart: () => boolean
  note: () => void
  // The desk: something was typed (in a sitting the tools dim).
  typed?: () => void
  // The desk: a key on the node the text is of (false: not taken).
  key?: (key: string, pressed: NodeKey, offset: number) => boolean
}

const NEAR = '900px 0px'
const SPELL_AFTER = 500

// One text of the page. Until it comes near what is seen it is only its paragraphs; then it is an editor, and stays one. `version` says that the text was changed
// from elsewhere. `own`: the words that are right though no dictionary has them (null: nothing is spelled).
export default function DraftText({ at, name, label, version, awake, desk, marks, found, look, own, names, onHandle, onTyped }: {
  at: TextAt
  // Its key on the page (textKey).
  name: string
  label: string
  version: number
  awake: boolean
  desk: TextDesk
  marks: Drawn
  found: Drawn | null
  look: Drawn | null
  own: ReadonlySet<string> | null
  // The desk: the plot's entries named in a text, to be drawn on it (none: nothing is).
  names?: ((body: string) => TextRange[]) | null
  onHandle: (handle: EditorHandle | null) => void
  onTyped?: () => void
}) {
  const place = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined')
  const on = near || awake
  const [handle, setHandle] = useState<EditorHandle | null>(null)
  const respell = useRef(() => {})
  const live = useRef({ at, label, onHandle, onTyped })
  live.current = { at, label, onHandle, onTyped }

  useEffect(() => {
    const el = place.current
    if (on || !el) return undefined
    const seen = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) setNear(true) }, { root: el.closest('.bkPaper'), rootMargin: NEAR })
    seen.observe(el)
    return () => seen.disconnect()
  }, [on])

  useLayoutEffect(() => {
    if (!on || !place.current) return undefined
    const made = createEditor(place.current, desk.drafts.current.body(live.current.at.momentId), {
      onChange: body => { desk.drafts.current.type(live.current.at, body); live.current.onTyped?.(); desk.typed?.(); respell.current() },
      onSelect: chosen => desk.chosen(name, chosen), onFocus: () => desk.drafts.current.editing(made), onLeave: by => desk.leave(name, by), onFind: desk.find,
      onMark: (id, rect) => desk.mark(name, id, rect), smart: desk.smart, onKey: (pressed, offset) => desk.key?.(name, pressed, offset) ?? false,
    }, () => live.current.label)
    setHandle(made)
    live.current.onHandle(made)
    desk.hold(name, made)
    return () => { desk.drafts.current.editing(null, made); desk.hold(name, null); live.current.onHandle(null); setHandle(null); made.destroy() }
  }, [on, name, desk])
  // Changed from elsewhere (cut, joined, replaced, brought back).
  // (An editor that is gone is left alone: in development each is made twice, and what was drawn for the first may come after it has gone.)
  useLayoutEffect(() => { if (handle && !handle.view.isDestroyed) handle.setBody(desk.drafts.current.body(live.current.at.momentId)) }, [handle, version, desk])

  // What the text is called follows its node (renamed, or moved to another place among the scenes): the editor is told to say it again.
  useEffect(() => { if (handle && !handle.view.isDestroyed) handle.view.setProps({}) }, [handle, label])
  const draw = (layer: LayerName, drawn: Drawn | null) => { if (handle && !handle.view.isDestroyed) handle.draw(layer, drawn?.ranges ?? [], drawn?.ranges.length ? drawn.body : undefined) }
  useEffect(() => draw('marks', marks), [handle, marks]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => draw('find', found), [handle, found]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => draw('look', look), [handle, look]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- spelling: a moment after the typing stops
  const spell = useRef<() => void>(() => {})
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  spell.current = () => {
    if (!handle || handle.view.isDestroyed) return
    if (!own) { handle.draw('spell', []); return }
    const body = handle.body()
    void theSpeller().wrong([...new Set(wordsOf(body).map(w => w.word))]).then(wrong => {
      if (handle.view.isDestroyed) return
      const { start, end } = handle.selection()
      const typing = handle.view.hasFocus() && start === end ? start : null
      handle.draw('spell', misspelled(body, wrong, own, typing).map(w => ({ start: w.start, end: w.end, className: 'bkMisspelled', id: 'spell' })), body)
    })
  }
  // The names of the plot in the text, looked for as the spelling is: a moment after the typing stops.
  const known = useRef<() => void>(() => {})
  known.current = () => { if (!handle || handle.view.isDestroyed) return; const body = handle.body(); handle.draw('known', names ? names(body) : [], body) }
  useEffect(() => { known.current() }, [handle, names, version])
  respell.current = () => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => { spell.current(); known.current() }, SPELL_AFTER) }
  useEffect(() => {
    if (!handle) return undefined
    spell.current()
    // (A word is looked at once the caret has left it, too.)
    const onInput = () => respell.current()
    handle.view.dom.addEventListener('keyup', onInput)
    handle.view.dom.addEventListener('blur', onInput)
    const dom = handle.view.dom
    return () => { dom.removeEventListener('keyup', onInput); dom.removeEventListener('blur', onInput); if (timer.current) clearTimeout(timer.current) }
  }, [handle, own, version])

  return on ? <div key="live" ref={place} className="bkText" /> : <div key="still" ref={place} className="bkText"><StillText body={desk.drafts.current.body(at.momentId)} /></div>
}

const Words = ({ run }: { run: Run }) => { const inner = run.italic ? <em>{run.text}</em> : run.text; return run.bold ? <strong>{inner}</strong> : <>{inner}</> }

// The paragraphs of a text, laid out as the editor lays them out.
export function StillText({ body }: { body: string }) {
  const blocks = useMemo(() => shownBlocks(body), [body])
  return <div className="bkProse">{blocks.map((b, i) => (b ? <p key={i} data-style={b.style === 'body' ? undefined : b.style}>{b.runs.length ? b.runs.map((r, k) => <Words key={k} run={r} />) : <br />}</p> : <hr key={i} />))}</div>
}
