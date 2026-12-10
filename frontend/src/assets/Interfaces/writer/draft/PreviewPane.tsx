import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { OutlineNode } from '../../../../api/types'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { PAGES_COMPONENTS } from '../consoleDefs'
import { useStoredState } from '../shared'
import { buildChildIndex, descendantsOf, nearestOfKind } from '../outlineTree'
import { nodeLabel } from '../plotTree'
import { sentenceRanges, splitParagraphs, splitSentences } from '../sentences'
import type { useChapterDraft } from '../useChapterDraft'
import { MoonIcon, ReactionHeartIcon, SunIcon } from '../../../icons'
import type { usePublications } from '../usePublications'
import { fullDate, shortDate } from '../chapterDates'
import { formatOf, formatVars } from '../previewFormat'
import { useAuthorNotes } from '../useAuthorNotes'
import { FootnoteTool } from './FootnoteTool'
import { flagLabel } from '../review/flagKinds'
import { FlagPane, type FlagTarget, type PickedSentence } from '../review/FlagPane'
import { openFlag } from '../review/openFlag'
import { peekPendingPassage, subscribePendingPassage, takePendingPassage } from '../review/reviewNav'
import { useDictionary } from '../../../../dictionary/dictionaryStore'
import { choicesAt, nextChoice, wordsOf, type Choice } from '../../../../lib/sentenceParts'
import type { RevisionFlag } from '../schedule/scheduleApi'
import { ExportTool } from './ExportTool'
import { useRevisionFlags } from '../useRevisionFlags'
import type { FlagType } from '../../../../api/types'
import { V2_FEATURES } from '../../../../features'
import { useRecordRead } from '../schedule/useRecordRead'

// Reactions are kept per sentence in this browser (no backend model for them
// yet), keyed by the sentence's position in its moment. Flags are the
// project's revision flags (useRevisionFlags.ts).
interface SentenceMark { like: number; dislike: number }
type Marks = Record<string, SentenceMark>

const cycle = (level: number) => (level + 1) % 4

interface Rect { top: number; height: number }

// The selected sentence with the Flag tool: its words to click (each choosing the word, then its phrase, its clause, the sentence) and the chosen
// part marked.
function chosenParts(s: string, choice: Choice, onWord: (offset: number) => void): ReactNode[] {
  const words = wordsOf(s, null)
  const cuts = [...new Set([0, s.length, choice.start, choice.end, ...words.flatMap(w => [w.start, w.end])])].filter(n => n >= 0 && n <= s.length).sort((a, b) => a - b)
  const out: ReactNode[] = []
  for (let i = 0; i < cuts.length - 1; i += 1) {
    const a = cuts[i], b = cuts[i + 1]
    const text = s.slice(a, b)
    const word = words.find(w => w.start <= a && b <= w.end)
    const inside = a >= choice.start && b <= choice.end
    if (word) {
      out.push(
        <span key={a} className={`wrWord${inside ? ' wrChosen' : ''}`} data-offset={word.start} onClick={e => { e.stopPropagation(); onWord(word.start) }}>{text}</span>,
      )
    } else out.push(inside ? <span key={a} className="wrChosen">{text}</span> : <Fragment key={a}>{text}</Fragment>)
  }
  return out
}

function Paragraph({ paragraphKey, sentences, marks, selected, mergeKey, onSelect, onCycle, markers, flagged, choice, onWord, reacting }: {
  paragraphKey: string
  sentences: string[]
  // The author's footnotes and flagged passages by sentence key, shown as small markers.
  markers: Record<string, string>
  // The sentences an open revision flag is on, by key, with what to say of them.
  flagged: Record<string, string>
  marks: Marks
  selected: string | null
  // The sentence picked to merge the selected one with (a Merge flag being made).
  mergeKey: string | null
  onSelect: (key: string) => void
  onCycle: (key: string, kind: 'like' | 'dislike') => void
  // With the Flag tool: the chosen part of the selected sentence (offsets in it), and a click on one of its words.
  choice: Choice | null
  onWord: (key: string, offset: number) => void
  // With the Reaction tool: the selected sentence shows its empty hearts to click (with another tool only the reactions given show).
  reacting: boolean
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const spanRefs = useRef<Map<string, HTMLSpanElement>>(new Map())
  const [rects, setRects] = useState<Record<string, Rect>>({})

  // Each sentence's reaction bars sit in the margin at that sentence's own
  // vertical position, so measure where the sentences actually wrapped.
  useLayoutEffect(() => {
    const measure = () => {
      const container = containerRef.current
      if (!container) return
      const base = container.getBoundingClientRect().top
      const next: Record<string, Rect> = {}
      spanRefs.current.forEach((el, key) => {
        const box = el.getBoundingClientRect()
        next[key] = { top: box.top - base, height: box.height }
      })
      setRects(next)
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (containerRef.current) observer.observe(containerRef.current)
    return () => observer.disconnect()
  }, [sentences])

  const keyOf = (i: number) => `${paragraphKey}:${i}`

  return (
    <div className="wrPreviewPara" ref={containerRef}>
      <div className="wrReactGutter" aria-hidden={false}>
        {sentences.map((_, i) => {
          const key = keyOf(i)
          const rect = rects[key]
          if (!rect) return null
          const mark = marks[key] ?? { like: 0, dislike: 0 }
          const isSelected = selected === key
          const cell = (kind: 'like' | 'dislike') => {
            const level = mark[kind]
            if (level === 0 && !(isSelected && reacting)) return null
            return (
              <button
                key={kind} type="button"
                className={`wrReactBar wrReactBar--${kind} wrReactBar--level${level}`}
                style={{ top: rect.top, height: Math.max(rect.height, 22), left: kind === 'like' ? 0 : 22 }}
                aria-label={`${kind === 'like' ? 'Like' : 'Dislike'}, level ${level}. Click to change.`}
                title={kind === 'like' ? 'Like: click to raise the level (three levels, then off)' : 'Dislike: click to raise the level (three levels, then off)'}
                onClick={() => onCycle(key, kind)}
              >
                {level > 0 && <ReactionHeartIcon kind={kind} level={level as 1 | 2 | 3} size={16} />}
                {level === 0 && <span className="wrReactPlus">{kind === 'like' ? '+' : '−'}</span>}
              </button>
            )
          }
          return <span key={key}>{cell('like')}{cell('dislike')}</span>
        })}
      </div>
      <p className="wrPreviewText">
        {sentences.map((s, i) => {
          const key = keyOf(i)
          return (
            <span
              key={key} data-sentence={key}
              ref={el => { if (el) spanRefs.current.set(key, el); else spanRefs.current.delete(key) }}
              className={`wrSentence${selected === key ? (choice ? ' wrSentence--picked' : ' wrSentence--selected') : ''}${mergeKey === key ? ' wrSentence--merge' : ''}${flagged[key] ? ' wrSentence--flagged' : ''}`}
              title={flagged[key]}
              onClick={() => onSelect(key)}
            >
              {selected === key && choice ? chosenParts(s, choice, offset => onWord(key, offset)) : s}
              {markers[key] && <sup className="wrFn" title="Footnote or flagged passage">{markers[key]}</sup>}
            </span>
          )
        })}
      </p>
    </div>
  )
}

// The preview as the right page of the open book (it takes the place of the draft cards): the
// chapter's draft laid out as a reader sees it, a toolbar above it for the version, the page
// tone and the Reaction / Flag / Export tools.
export function PreviewPane({ w, chapter, draft, pubs, component, onComponent }: {
  w: WriterWorkspace
  chapter: OutlineNode
  draft: ReturnType<typeof useChapterDraft>
  pubs: ReturnType<typeof usePublications>
  component: string
  onComponent: (key: string) => void
}) {
  const [marks, setMarks] = useStoredState<Marks>(`scriblr.writer.marks.${w.activeProjectId}.${chapter.id}`, {})
  // Opened, the chapter counts as read for a revision pass that has a reading goal and is running.
  useRecordRead(w.activeProjectId, chapter.id)
  const [selected, setSelected] = useState<string | null>(null)
  // The chapter's own book and its chapters (Review picks its own chapter, not always the one open in the Draft).
  const book = useMemo(() => nearestOfKind(w.outlineNodes, chapter.id, 'book') ?? null, [w.outlineNodes, chapter.id])
  const bookChapters = useMemo(
    () => (book ? descendantsOf(buildChildIndex(w.outlineNodes), book.id).filter(n => n.kind === 'chapter') : []),
    [w.outlineNodes, book],
  )
  const authorNotes = useAuthorNotes(w.activeProjectId, chapter.id, book?.id ?? null)
  // Day: a white page with black text; night: a dark page with light text.
  const [tone, setTone] = useStoredState<'day' | 'night'>('scriblr.writer.previewTone', 'day')
  // The current draft, or one of the chapter's kept publications (read-only; publishing is held back for a later version, V2_FEATURES).
  const [version, setVersion] = useState<string>('current')
  const published = !V2_FEATURES || version === 'current' ? undefined : pubs.publications.find(p => p.id === version)

  const index = useMemo(() => buildChildIndex(w.outlineNodes), [w.outlineNodes])
  const moments = useMemo(() => descendantsOf(index, chapter.id).filter(n => n.kind === 'moment'), [index, chapter.id])
  const chapterNumber = bookChapters.findIndex(c => c.id === chapter.id) + 1

  const paragraphs = moments.flatMap(m =>
    splitParagraphs(draft.bodies[m.id] ?? '').map((text, pi) => ({ key: `${m.id}:${pi}`, sentences: splitSentences(text) })))

  function cycleMark(key: string, kind: 'like' | 'dislike') {
    setSelected(key)
    setMarks(prev => {
      const current = prev[key] ?? { like: 0, dislike: 0 }
      return { ...prev, [key]: { ...current, [kind]: cycle(current[kind]) } }
    })
  }

  const publishedParagraphs = published
    ? published.sections.flatMap(sec => splitParagraphs(sec.body).map((text, pi) => ({ key: `${sec.momentId}:${pi}`, text })))
    : []

  // The revision flags (the four consoles, R8): the page marks the open flags on this chapter's text; the flag pane lists those on the sentence clicked
  // (the text [start, end) of its moment) and on what holds it. What is done to them here, Review's Undo takes back (review/flagHistory.ts).
  const revision = useRevisionFlags(w.activeProjectId, component === 'flag', { undoable: true })
  const { dictionary } = useDictionary()
  const momentIds = new Set(moments.map(m => m.id))
  const chapterFlags = revision.flags.filter(f => f.scope === 'passage' && f.chapterId === chapter.id && f.momentId !== null && momentIds.has(f.momentId))
  const keyOfRange = (momentId: string, r: { paragraph: number; sentence: number }) => `${momentId}:${r.paragraph}:${r.sentence}`
  const sentenceAt = (key: string | null) => {
    if (!key) return null
    const sentence = Number(key.slice(key.lastIndexOf(':') + 1))
    const rest = key.slice(0, key.lastIndexOf(':'))
    const paragraph = Number(rest.slice(rest.lastIndexOf(':') + 1))
    const momentId = rest.slice(0, rest.lastIndexOf(':'))
    const range = sentenceRanges(draft.bodies[momentId] ?? '').find(r => r.paragraph === paragraph && r.sentence === sentence)
    return range ? { momentId, ...range } : null
  }
  const flagged: Record<string, string> = {}
  const markRange = (momentId: string, start: number, end: number, what: string) => {
    for (const r of sentenceRanges(draft.bodies[momentId] ?? '')) {
      if (r.start < end && r.end > start) flagged[keyOfRange(momentId, r)] = what
    }
  }
  if (component === 'flag') {
    for (const f of chapterFlags) {
      if (f.resolvedAt !== null) continue
      const what = `${flagLabel(f.type)}${f.note ? `: ${f.note}` : ''}`
      if (!f.stale && f.momentId) markRange(f.momentId, f.start, f.end, what)
      if (f.mergeWith && !f.mergeWith.stale) markRange(f.mergeWith.momentId, f.mergeWith.start, f.mergeWith.end, `${what} (the passage to merge with)`)
    }
  }
  // The kind being flagged, and for a Merge the second sentence: `picking` makes the next click on the page pick it instead of selecting.
  const [flagType, setFlagType] = useState<FlagType>('review')
  const [mergeKey, setMergeKey] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  // The chosen part of the selected sentence (offsets in it: a word, its phrase, its clause, the sentence), and the word last clicked there.
  const [choice, setChoice] = useState<Choice | null>(null)
  const [anchor, setAnchor] = useState<number | null>(null)
  const chooseType = (type: FlagType) => {
    setFlagType(type)
    if (type !== 'merge') { setMergeKey(null); setPicking(false) }
  }
  const select = (key: string | null) => {
    setSelected(key)
    setChoice(null)
    setAnchor(null)
    if (key !== null && key === mergeKey) setMergeKey(null)
  }
  const clickSentence = (key: string) => {
    if (component === 'flag' && picking) {
      if (key !== selected) setMergeKey(key)
      setPicking(false)
      return
    }
    if (component === 'flag' && key === selected) return
    select(key)
  }
  const sentenceText = (r: { momentId: string; start: number; end: number }) => (draft.bodies[r.momentId] ?? '').slice(r.start, r.end)
  const range = component === 'flag' ? sentenceAt(selected) : null
  const picked: PickedSentence | null = range && selected ? { key: selected, ...range, text: sentenceText(range) } : null
  const pickedChoice = picked ? (choice ?? choicesAt(picked.text, -1, dictionary)[0]) : null
  const clickWord = (key: string, offset: number) => {
    if (picking) { setPicking(false); return }
    const r = sentenceAt(key)
    if (!r) return
    const fresh = key !== selected
    if (fresh) select(key)
    setChoice(nextChoice(sentenceText(r), offset, fresh ? null : pickedChoice, dictionary))
    setAnchor(offset)
  }
  const mergeTarget = flagType === 'merge' ? sentenceAt(mergeKey) : null
  function addFlag(target: FlagTarget, note: string) {
    if (target.kind === 'node') { void revision.add({ scope: 'node', type: flagType, note, tree: target.tree, nodeId: target.nodeId }); return }
    if (!picked || !pickedChoice) return
    const mergeWith = flagType === 'merge' && mergeTarget ? { momentId: mergeTarget.momentId, start: mergeTarget.start, end: mergeTarget.end } : undefined
    void revision.add({
      scope: 'passage', type: flagType, note, chapterId: chapter.id, momentId: picked.momentId,
      start: picked.start + pickedChoice.start, end: picked.start + pickedChoice.end, mergeWith,
    })
    setMergeKey(null)
    setPicking(false)
  }
  // A passage shown on the page: its sentence selected, the passage chosen in it.
  function showPassage(at: { momentId: string | null; start: number; end: number }) {
    if (!at.momentId) return
    const hit = sentenceRanges(draft.bodies[at.momentId] ?? '').find(r => at.start >= r.start && at.start < r.end + 1)
    if (!hit) return
    const key = keyOfRange(at.momentId, hit)
    select(key)
    const text = (draft.bodies[at.momentId] ?? '').slice(hit.start, hit.end)
    const start = Math.max(0, at.start - hit.start), end = Math.min(text.length, at.end - hit.start)
    const exact = choicesAt(text, start, dictionary).find(c => c.start === start && c.end === end)
    if (exact) setChoice(exact)
    else if (end > start && (start > 0 || end < text.trimEnd().length)) setChoice({ level: 'phrase', label: 'Flagged passage', start, end })
    document.querySelector(`[data-sentence="${key}"]`)?.scrollIntoView?.({ block: 'center' })
  }
  const openHere = (f: RevisionFlag) => {
    if (f.scope === 'passage' && f.chapterId === chapter.id) showPassage(f)
    else openFlag(w, f)
  }
  // A passage sent here from Review's notes (reviewNav.reviewPassage): shown once its moment's text is in, with the Flag tool on.
  const loading = draft.status === 'loading'
  const showRef = useRef(showPassage)
  showRef.current = showPassage
  useEffect(() => {
    const take = () => {
      const waiting = peekPendingPassage(chapter.id)
      if (!waiting || loading || draft.bodies[waiting.momentId] === undefined) return
      const target = takePendingPassage(chapter.id)
      if (!target) return
      onComponent('flag')
      showRef.current(target)
    }
    take()
    return subscribePendingPassage(take)
  }, [chapter.id, loading, draft.bodies, onComponent])

  // The selected sentence as the paragraph and sentence numbers the author's notes use (counted from 0 across the whole chapter), and the markers.
  const paragraphAt = (key: string) => paragraphs.findIndex(p => key.startsWith(`${p.key}:`))
  const at = selected && paragraphAt(selected) >= 0 ? { paragraph: paragraphAt(selected), sentence: Number(selected.slice(selected.lastIndexOf(':') + 1)) } : null
  const markers: Record<string, string> = {}
  authorNotes.notes.footnotes.forEach((f, i) => { const p = paragraphs[f.paragraph]; if (p) markers[`${p.key}:${f.sentence}`] = String(i + 1) })
  if (V2_FEATURES) authorNotes.notes.flags.forEach(f => { const p = paragraphs[f.paragraph]; if (p) markers[`${p.key}:${f.sentence}`] = markers[`${p.key}:${f.sentence}`] ?? '⚑' })

  return (
    <div className={`wrPreviewPane wrPage--${tone}`} style={formatVars(formatOf(book ?? undefined))}>
      <div className="wrPreviewToolbar">
        <div className="wrSegmented" role="group" aria-label="Pages editor">
          {PAGES_COMPONENTS.map(c => (
            <button
              key={c.key} type="button" title={c.label} aria-label={c.label} aria-pressed={c.key === component}
              className={c.key === component ? 'wrSegBtn wrSegBtn--active' : 'wrSegBtn'} onClick={() => onComponent(c.key)}
            >
              <c.Icon size={16} />
              <span className="wrSegLabel">{c.label}</span>
            </button>
          ))}
        </div>
        {V2_FEATURES && (
          <div className="wrToolGroup">
            <span className="wrLabel">Version</span>
            <select className="wrPreviewSelect" aria-label="Version" value={published ? version : 'current'} onChange={e => setVersion(e.target.value)}>
              <option value="current">Current draft</option>
              {pubs.publications.map(p => (
                <option key={p.id} value={p.id}>Published {fullDate(p.publishedAt)} · {p.wordCount.toLocaleString()} words</option>
              ))}
            </select>
          </div>
        )}
        <div className="wrToolGroup" role="group" aria-label="Page tone">
          {(['day', 'night'] as const).map(t => (
            <button
              key={t} type="button" aria-pressed={tone === t} aria-label={t === 'day' ? 'Day mode' : 'Night mode'} title={t === 'day' ? 'Day mode' : 'Night mode'}
              className={tone === t ? 'wrSmallBtn wrSmallBtn--accent' : 'wrSmallBtn'} onClick={() => setTone(t)}
            >
              {t === 'day' ? <SunIcon size={14} /> : <MoonIcon size={14} />}
            </button>
          ))}
        </div>
        {component === 'flag' && (
          <span className="wrHint">Click a sentence to flag it, then a word in it: the word, its phrase, its clause, the sentence.</span>
        )}
        {component === 'export' && w.activeProjectId && (
          <ExportTool
            projectId={w.activeProjectId} projectTitle={w.activeProject?.title ?? ''} bookCount={w.books.length}
            book={book ? {
              id: book.id, title: nodeLabel(book), number: w.books.findIndex(b => b.id === book.id) + 1,
              chapterCount: bookChapters.length,
            } : null}
            chapter={{ id: chapter.id, title: nodeLabel(chapter), number: chapterNumber }}
          />
        )}
        {component === 'footnote' && (
          <FootnoteTool at={at} notes={authorNotes.notes} flags={authorNotes.flags} error={authorNotes.error} onSave={next => void authorNotes.save(next)} />
        )}
        {component === 'reaction' && (
          <span className="wrHint">Click a sentence, then click the hearts in the left margin. Each click raises the reaction one level; a fourth click clears it.</span>
        )}
      </div>
      <div className="wrPreviewBody">
      <div className="wrPreviewScroll">
        <div className="wrPreviewHead">
          <span className="wrPageKicker">Chapter {chapterNumber}</span>
          <span className="wrPreviewTitle">{published ? published.title || nodeLabel(chapter) : nodeLabel(chapter)}</span>
          {published && <span className="wrPageMuted" title={fullDate(published.publishedAt)}>Published {shortDate(published.publishedAt)}, a saved copy (read-only)</span>}
        </div>
        {draft.error && <p className="wrPageError">{draft.error}</p>}
        {!published && draft.status === 'loading' && <p className="wrPageMuted">Loading…</p>}
        {!published && draft.status === 'idle' && paragraphs.length === 0 && <p className="wrPageMuted wrPreviewIndent">Nothing drafted in this chapter yet.</p>}
        {published && publishedParagraphs.length === 0 && <p className="wrPageMuted wrPreviewIndent">This publication has no text.</p>}
        {publishedParagraphs.map(p => (
          <div key={p.key} className="wrPreviewPara"><p className="wrPreviewText">{p.text}</p></div>
        ))}
        {!published && paragraphs.map(p => (
          <Paragraph
            key={p.key} paragraphKey={p.key} sentences={p.sentences} marks={marks} markers={markers}
            selected={selected} mergeKey={component === 'flag' ? mergeKey : null} onSelect={clickSentence} onCycle={cycleMark} flagged={flagged}
            choice={picked ? pickedChoice : null} onWord={clickWord} reacting={component === 'reaction'}
          />
        ))}
      </div>
      {picked && pickedChoice && !published && (
        <FlagPane
          key={picked.key} w={w} chapter={chapter} sentence={picked} choice={pickedChoice} anchor={anchor} dictionary={dictionary}
          onChoose={setChoice} onWord={offset => clickWord(picked.key, offset)}
          flags={revision.flags} onOpen={openHere} error={revision.error}
          actions={{
            update: (id, body) => void revision.update(id, body), resolve: (id, outcome) => void revision.resolve(id, outcome),
            reopen: id => void revision.reopen(id), remove: id => void revision.remove(id),
          }}
          kind={flagType} onKind={chooseType}
          merge={{
            text: mergeTarget ? sentenceText(mergeTarget) : null, picking, onPicking: setPicking, onClear: () => setMergeKey(null),
          }}
          onFlag={addFlag} onClose={() => select(null)}
        />
      )}
      </div>
    </div>
  )
}

export default PreviewPane
