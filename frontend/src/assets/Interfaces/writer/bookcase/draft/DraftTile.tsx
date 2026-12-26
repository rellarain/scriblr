import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { arrangeDrafts } from '../../../../../api/draftFetch'
import { analyseDraft, lineHints, tellRanges, type DraftAnalysis } from '../../../../../lib/draftAnalysis'
import type { DraftMark } from '../../../../../api/marksApi'
import type { OutlineNodeKind, PlotNode } from '../../../../../api/types'
import { DESK } from '../../../../../deskSwitch'
import { plain } from '../../../../../lib/desk/inlineMarks'
import { chapterGoal, wordGoals } from '../../../../../lib/wordGoals'
import { BookOpenIcon, ChevronDownIcon, ClockIcon, CloseIcon, DraftIcon, NoteIcon, PinIcon, FourHeartIcon, FocusIcon, HighlighterIcon, MoonIcon, PageIcon, PauseIcon, PlayIcon, PlotIcon, SceneBreakIcon, SearchIcon, SpeakIcon, SplitParagraphIcon, SunIcon, ExportIcon, ListIcon, type Reaction } from '../../../../icons'
import BookScope from '../../BookScope'
import Container, { AddInto, type ContainerActs } from '../../desk/draft/Container'
import { boxesOf, everyBox, isBox, type Box } from '../../desk/draft/containers'
import MenuButton, { Menu, MenuRoot, type MenuItem } from '../../desk/draft/DeskMenu'
import { AssignOffer, SIT_MINUTES, SitClock, secondsLeft, type Sitting } from '../../desk/draft/Sitting'
import StatusLine from '../../desk/draft/StatusLine'
import { headPoint, pointActs } from '../../desk/draft/headPoints'
import { ENTRY_KINDS, ENTRY_NAME, type EntryKind } from '../../desk/plot/addEntry'
import { useDraftView, useFolds, VIEW_PARTS } from '../../desk/draft/useDraftView'
import { useTreeKeys } from '../../desk/draft/useTreeKeys'
import { useBoxDrag, useHeads } from '../../desk/draft/useHeads'
import '../../desk/draft/deskDraft.scss'
import { placementsOf } from '../../plotPlacement'
import { formatVars } from '../../previewFormat'
import { sentenceRanges } from '../../sentences'
import { useStoredState } from '../../storage'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { usedLevels } from '../outline/levels'
import { chaptersOf, lowestOf, relevantLines, takes, takesPlotpoint } from '../plot/assigning'
import { dropClass, placeName, useAssigning } from '../plot/assignTool'
import { nodeLook } from '../plot/plotLook'
import { underPointer } from '../underPointer'
import { cutLevels, cutText, putBack, type Cut, type CutAsk } from './cutText'
import Analysis, { type HintLine, type TellAt } from './Analysis'
import { useDraftsHere, useDraftsHold, useShelfMarks } from './DraftsProvider'
import DraftRow, { type RowDesk, type RowLine, type RowPoint } from './DraftRow'
import type { Chosen, EditorHandle, InlineStyle } from './editor/createEditor'
import type { TextRange } from './editor/layers'
import { exercisePrompts } from '../exercisePrompts'
import { planStore } from '../../schedule/planStore'
import type { ParagraphStyle } from './editor/text'
import FindBar from './FindBar'
import { replaceAll } from './findText'
import { sentencesOf } from './MarkedText'
import NotePop, { type AddKind, type PoppedWords } from './NotePop'
import { READ_LOOKS, type ReadLook } from '../../../../../lib/desk/readPages'
import ExportTool from '../../draft/ExportTool'
import DeskRead, { READ_FACES, type ReadFace, type ReadPlace } from '../../desk/draft/DeskRead'
import { Findings, PageSetupCol, ReadCol, type FoundAt } from '../../desk/draft/ReadCols'
import '../../desk/draft/deskRead.scss'
import { pageFormat } from './pageFormat'
import { useRecordRead } from '../../schedule/useRecordRead'
import { footnoteNumbers, touches, wholeWords, type Passage } from './passages'
import { draftPage, projectText, rowNames, textKey, textOf, type DraftRow as Row } from './pages'
import ReadPage, { type ReadHandle, type ReadRow } from './ReadPage'
import { usePlotBeside } from './usePlotBeside'
import SpellPop, { type Misspelling } from './spell/SpellPop'
import { ownWords, wordAt } from './spell/words'
import Splitter from './Splitter'
import { headingCuts } from './cuts'
import { useAloud } from './useAloud'
import { useFind } from './useFind'
import { useKeepPlace } from './useKeepPlace'
import './draft.scss'

const NO_NAMED: Array<{ id: string; title: string; look: CSSProperties }> = []
const NO_MARKS: DraftMark[] = [], NO_NOTES: Passage[] = [], NO_POINTS: RowPoint[] = [], NO_LINES: RowLine[] = [], NO_PLACES: Array<{ key: string; name: string }> = []
const STYLES: Array<[ParagraphStyle, string]> = [['body', 'Paragraph'], ['heading', 'Heading'], ['quote', 'Quotation']]
const fmt = (n: number) => n.toLocaleString('en-US')
const why = (err: unknown, otherwise: string) => (err instanceof Error && err.message ? err.message : otherwise)
// How the draft shows: to be written, or read as a page of a book, as a manuscript, or aloud.
export type DraftView = 'write' | 'book' | 'manuscript' | 'aloud'
const VIEWS: Array<[DraftView, string, typeof DraftIcon]> = [['write', 'Write', DraftIcon], ['book', 'Book page', BookOpenIcon], ['manuscript', 'Manuscript', PageIcon], ['aloud', 'Read aloud', SpeakIcon]]
// As a desk the Draft is written or read (D9): how the page read looks, and whether it is read aloud, are Read's own.
const DESK_VIEWS: Array<[DraftView, string, typeof DraftIcon]> = [['write', 'Write', DraftIcon], ['book', 'Read', BookOpenIcon]]
type ReadColumn = 'setup' | 'findings' | 'export'
const SPEEDS = [0.75, 1, 1.25, 1.5]
// Words asked for from elsewhere (a revision, the search): the text's key on the page and where in it. `n` goes up with each asking.
export interface ShowWords { key: string; start: number; end: number; n: number }
interface Said { text: string; undo?: { label: string; run: () => void } }

// The Draft tile: the text of what the Outline has chosen, on one page. A book has its chapters as headings, a chapter its acts, scenes and moments as rows, and
// the words are in the lowest of them; before there is a book it is the project's own text. Beside the rows are their plotlines and plotpoints. `ask`: a text to
// be cut into rows (asked for here, or by the Outline when a level is added to a node already written in).
export default function DraftTile({ w, onPlot, ask, onAsk, quiet, onQuiet, view: chosenView, onView, pen, show, onPlace, onEdit, next, onNext, sitAsk, onSitTaken, onSat, onMake }: {
  w: WriterWorkspace
  onPlot: (id: string) => void
  ask: CutAsk | null
  onAsk: (ask: CutAsk | null) => void
  // Only the page: the tile has the whole shelf, and nothing is beside the text.
  quiet: boolean
  onQuiet: (on: boolean) => void
  view: DraftView
  onView: (view: DraftView) => void
  // The writer's pen name: the author at the head of a page, as a desk.
  pen?: string
  show: ShowWords | null
  // The desk (D2): told where the caret is (the text's key and how far into it), so that the project opens where the writing stopped.
  onPlace?: (key: string, offset: number) => void
  // The desk (D4): a node's editor is asked for (it opens in the Outline).
  onEdit?: (id: string) => void
  // The desk (D5): the line left for next time, kept with the project; and a timed sitting asked for from elsewhere (a writing exercise of the Schedule:
  // `n` goes up with each asking), with what became of it (`kept`: something was written).
  next?: string
  onNext?: (text: string) => void
  sitAsk?: { prompt: string; minutes: number; item: NonNullable<Sitting['item']>; n: number } | null
  onSitTaken?: () => void
  onSat?: (item: NonNullable<Sitting['item']>, kept: boolean) => void
  // The desk (D6): an entry of the plot made from words of the text, named by them (`chapterId`: the chapter they are in, to which it is assigned).
  onMake?: (kind: EntryKind, title: string, chapterId: string | null) => Promise<string | null>
}) {
  const assign = useAssigning()!, ix = assign.index
  const drafts = useDraftsHere(), hold = useDraftsHold()
  const root = useRef<HTMLDivElement>(null)
  const settings = w.activeProject?.settings
  const { marks, flags, byText } = useShelfMarks()
  const view = chosenView, reading = view !== 'write'
  const [plotColumn, setPlotColumn] = useStoredState('scriblr.writer.bookcase.plotColumn', true)
  // (As a desk the plot is not beside the text: a container's head has its plotpoints.)
  const side = plotColumn && !quiet && !reading && !DESK

  // ---- the page
  const page = useMemo(() => draftPage(ix, w.pickedId), [ix, w.pickedId])
  const book = ix.chain(w.pickedId).find(n => n.kind === 'book'), chapter = page.kind === 'chapter' ? page.of : null
  const loose = page.kind !== 'chapter' ? page.loose : null
  const needs = [...page.chapterIds, ...(loose ? [loose.chapterId] : [])].join(' ')
  const { need } = drafts
  useEffect(() => { if (needs) need(needs.split(' ')) }, [needs, need])
  const every = useMemo<Row[]>(() => [...(loose ? [{ node: null, depth: 0, text: loose, loose: true }] : []), ...page.rows], [page, loose])
  // (A loose text shows only while there are words in it.)
  const worded = every.filter(r => r.loose && drafts.words(r.text!.momentId) > 0).map(r => textKey(r.text!)).join(' ')
  const rows = useMemo(() => { const has = new Set(worded.split(' ')); return every.filter(r => !r.loose || has.has(textKey(r.text!))) }, [every, worded])
  const texts = useMemo(() => rows.filter(r => r.text), [rows])
  const names = useMemo(() => rowNames(ix, rows), [ix, rows])
  const places = useMemo(() => texts.filter(r => !r.loose && r.node).map(r => ({ key: textKey(r.text!), name: placeName(ix, r.node!) })), [ix, texts])
  const { points, lines } = usePlotBeside(w, ix, rows)
  const numbers = useMemo(() => footnoteNumbers(texts, byText), [texts, byText])
  const feetOf = useMemo(() => { const out = new Map<string, string>(); for (const [id, list] of byText) { const feet = list.flatMap(p => (p.kind === 'footnote' ? [numbers.get(p.id) ?? 0] : [])); if (feet.length) out.set(id, feet.join(' ')) } return out }, [byText, numbers])
  const marksOf = useMemo(() => { const out = new Map<string, DraftMark[]>(); for (const m of marks.list) { const l = out.get(m.momentId); if (l) l.push(m); else out.set(m.momentId, [m]) } return out }, [marks.list])

  // ---- the desk: the page as nested containers (desk/draft/), what the View menu shows of them, and which are folded
  const [dview, setDview] = useDraftView()
  const folds = useFolds(w.activeProjectId ?? '')
  const tops = useMemo(() => (DESK ? boxesOf(rows) : []), [rows])
  const boxes = useMemo(() => everyBox(tops), [tops])
  const inner = useMemo(() => { const roots = new Set(tops.filter(isBox).map(b => b.node.id)); return boxes.filter(b => !roots.has(b.node.id)).map(b => b.node.id) }, [tops, boxes])
  // The texts that are not on the page as it shows: in a folded container, or all of them when only the heads show.
  const unseen = useMemo(() => {
    const out = new Set<string>()
    const walk = (b: Box, shut: boolean, top: boolean) => {
      const off = shut || (!top && folds.has(b.node.id))
      if (b.row.text && (off || !dview.text)) out.add(textKey(b.row.text))
      if (b.loose?.text && off) out.add(textKey(b.loose.text))
      for (const k of b.kids) walk(k, off, false)
    }
    for (const t of tops) if (isBox(t)) walk(t, false, true)
    return out
  }, [tops, folds, dview.text])

  // ---- spelling: what the writer made up is right
  const [added, setAdded] = useStoredState<string[]>('scriblr.writer.dictionary', [])
  const titles = useMemo(() => w.plotNodes.filter(n => n.kind === 'plotline' || n.kind === 'place').map(n => n.title).join('\n'), [w.plotNodes])
  // (Draft only, as a desk: nothing is marked on the words, a word not known included.)
  const spells = settings?.spelling !== false && !(DESK && dview.plain)
  // (As a desk, TK is a word: it is what a placeholder with nothing highlighted puts in.)
  const own = useMemo(() => (spells ? ownWords(DESK ? [...titles.split('\n'), 'TK'] : titles.split('\n'), added) : null), [spells, titles, added])
  const [wrong, setWrong] = useState<Misspelling | null>(null)

  // ---- the editors
  const handles = useRef(new Map<string, EditorHandle>())
  const [awake, setAwake] = useState<ReadonlySet<string>>(new Set())
  const wanted = useRef<{ key: string; run: (h: EditorHandle) => void } | null>(null)
  const last = useRef<{ key: string; at: Chosen } | null>(null)
  const [style, setStyle] = useState<ParagraphStyle | null>(null)
  const [inline, setInline] = useState<Record<InlineStyle, boolean> | null>(null)
  const paper = useRef<HTMLDivElement>(null)
  const looked = useKeepPlace(paper, handles, last)
  const withEditor = (key: string, run: (h: EditorHandle) => void) => {
    const h = handles.current.get(key)
    if (h) { run(h); return }
    wanted.current = { key, run }
    setAwake(prev => (prev.has(key) ? prev : new Set(prev).add(key)))
  }
  // Words of a text, brought to where they are read.
  const reader = useRef<ReadHandle>(null)
  const bring = (key: string, from: number, to?: number) => reading ? reader.current?.show(key, from) : (uncover(key), withEditor(key, h => {
    // (A place kept from before the text was changed elsewhere may be past its end.)
    const size = h.body().length, start = Math.min(from, size), end = to === undefined ? undefined : Math.min(to, size)
    const paper = h.view.dom.closest<HTMLElement>('.bkPaper'), top = h.topOf(start)
    if (paper && top !== null) paper.scrollTop += top - paper.getBoundingClientRect().top - paper.clientHeight * 0.35
    if (end !== undefined) h.select(start, end)
  }))
  // (The desk: what the words are in is unfolded, and the texts show.)
  const uncover = (key: string) => { if (!DESK) return; folds.open(ix.chain(key).map(n => n.id)); if (!dview.text) setDview({ text: true }) }
  const rowOf = (key: string) => texts.find(r => textKey(r.text!) === key)

  const [said, setSaid] = useState<Said | null>(null)
  // The desk: the text the caret is in; and what the status line is asked for (the line for next time, a note to self).
  const [here, setHere] = useState<string | null>(null)
  const [nextAsked, setNextAsked] = useState(0)
  const [jotAsked, setJotAsked] = useState(0)
  // (As a desk a note is a flag type: Review is the plain one.)
  const FIRST: AddKind = DESK ? 'review' : 'note'
  const [popFirst, setPopFirst] = useState<AddKind>(FIRST)
  useEffect(() => { if (!said) return undefined; const t = setTimeout(() => setSaid(null), said.undo ? 20_000 : 6000); return () => clearTimeout(t) }, [said])

  // ---- find and replace
  const [finding, setFinding] = useState(false)
  const find = useFind(finding, finding ? texts.map(r => ({ key: textKey(r.text!), body: drafts.body(r.text!.momentId) })) : [])
  const goFind = (by: -1 | 1) => { const to = find.go(by); if (to) bring(to.key, to.match.start) }
  useEffect(() => { if (finding && find.here) bring(find.here.key, find.here.match.start) }, [find.query, find.exact]) // eslint-disable-line react-hooks/exhaustive-deps
  const closeFind = () => { setFinding(false); const { here } = find; if (here) withEditor(here.key, h => h.select(here.match.start, here.match.end)) }
  const replaceEvery = () => {
    const changes = texts.flatMap(r => { const m = find.matches(textKey(r.text!)), was = drafts.body(r.text!.momentId); return m.length ? [{ at: r.text!, was, next: replaceAll(was, m, find.by) }] : [] })
    const n = find.count
    for (const c of changes) drafts.put(c.at, c.next)
    setSaid({ text: `Replaced ${fmt(n)} ${n === 1 ? 'place' : 'places'}.`, undo: { label: 'Put them back', run: () => { for (const c of changes) if (hold.current.body(c.at.momentId) === c.next) hold.current.put(c.at, c.was) } } })
  }

  // ---- what is noted on words: the popup on those highlighted (with none, on the sentence the caret is in)
  const [pop, setPop] = useState<PoppedWords | null>(null)
  const popHere = () => {
    const key = last.current?.key, h = key ? handles.current.get(key) : undefined
    if (!key || !h) return
    const at = h.selection(), body = h.body(), s = at.end > at.start ? wholeWords(body, at.start, at.end) : sentenceAt(body, at.start)
    if (!s) { setSaid({ text: 'Write something first: a note is put on words.' }); return }
    const top = h.topOf(s.start) ?? 0, box = h.view.dom.getBoundingClientRect(), rect = last.current!.at.rect
    setPop({ key, start: s.start, end: s.end, text: body.slice(s.start, s.end), rect: at.end > at.start && rect ? rect : { left: box.left + 40, right: box.right, top, bottom: top + 26 } })
  }
  // The desk: the words the menu, or a key, is for: those highlighted, or with none the sentence the caret is in (`offset`: the caret itself).
  type Words = PoppedWords & { caret: boolean; offset: number }
  const wordsAt = (key: string): Words | null => {
    const h = handles.current.get(key)
    if (!h) return null
    const at = h.selection(), body = h.body(), caret = at.end === at.start, s = caret ? sentenceAt(body, at.start) ?? { start: at.start, end: at.start } : wholeWords(body, at.start, at.end)
    const top = h.topOf(at.start) ?? 0, box = h.view.dom.getBoundingClientRect(), rect = last.current?.key === key ? last.current.at.rect : null
    return { key, start: s.start, end: s.end, text: body.slice(s.start, s.end), rect: rect ?? { left: box.left + 40, right: box.right, top, bottom: top + 26 }, caret, offset: at.start }
  }
  const [menu, setMenu] = useState<Words | null>(null)
  const menuHere = (at?: { left: number; top: number; bottom: number }) => { const key = last.current?.key, m = key ? wordsAt(key) : null; if (m) setMenu(at ? { ...m, rect: { ...at, right: at.left } } : m) }
  const popAt = pop && rowOf(pop.key)
  const popMoment = popAt?.text?.momentId ?? null
  const popPins = pop && popMoment ? (marksOf.get(popMoment) ?? []).filter(m => m.kind === 'pin' && !m.stale && touches(m, pop.start, pop.end)) : []
  const popPoints = (popAt?.node && !popAt.loose && points.get(popAt.node.id)) || NO_POINTS
  const popNotes = pop && popMoment ? (byText.get(popMoment) ?? []).filter(p => touches(p, pop.start, pop.end)) : []
  // (What is typed is saved first, so the words are counted in what the server has.)
  const onWordsAt = async (of: { key: string; start: number; end: number }, run: (at: { chapterId: string; momentId: string; start: number; end: number }) => Promise<unknown>) => {
    await Promise.all([hold.current.flush(), w.saveNow()])
    const at = now.current.rowOf(of.key)?.text
    if (at?.momentId) await run({ chapterId: at.chapterId || at.momentId, momentId: at.momentId, start: of.start, end: of.end })
  }
  const onWords = async (run: (at: { chapterId: string; momentId: string; start: number; end: number }) => Promise<unknown>) => { if (pop) await onWordsAt(pop, run) }
  const addNote = (kind: AddKind, words: string) => {
    void onWords(at => (kind === 'note' || kind === 'footnote' ? marks.add({ kind, ...at, text: words }) : flags.add({ scope: 'passage', type: kind, note: words, ...at })))
    setPop(null)
    setSaid({ text: kind === 'footnote' ? 'Footnote added. Its words are at the foot when the page is read, and in exports.' : DESK ? 'Added. It is in Notes.' : 'Added. It is in the Scratchpad too.' })
  }
  const react = (value: number) => {
    const old = popNotes.find(p => p.kind === 'reaction')
    void (async () => { if (value === 0) { if (old) await marks.remove(old.id) } else if (old) await marks.patch(old.id, { value }); else await onWords(at => marks.add({ kind: 'reaction', ...at, value })) })()
  }
  const resolve = (p: Passage) => { void (p.kind === 'flag' ? flags.resolve(p.id, '') : marks.patch(p.id, { resolved: true })) }
  const erase = (p: Passage) => { void (p.kind === 'flag' ? flags.remove(p.id) : marks.remove(p.id)) }
  // ---- the desk: a placeholder, a set-up or a payoff on words; a reaction; bold and italic; what the menu on the words holds
  const tagsAt = (of: { key: string; start: number; end: number }) => { const id = rowOf(of.key)?.text?.momentId; return id ? (marksOf.get(id) ?? []).filter(x => !x.stale && x.kind !== 'pin' && touches(x, of.start, of.end)) : [] }
  const tagWords = (m: Words, kind: 'placeholder' | 'setup' | 'payoff') => {
    const had = tagsAt(m.caret ? { key: m.key, start: m.offset, end: m.offset } : m).find(x => x.kind === kind)
    if (had) { void marks.remove(had.id); return }
    // A placeholder with nothing highlighted is TK, put in at the caret: the writing goes on.
    if (kind === 'placeholder' && m.caret) { const h = handles.current.get(m.key); if (!h) return; h.focus(m.offset); h.insert('TK'); void onWordsAt({ key: m.key, start: m.offset, end: m.offset + 2 }, at => marks.add({ kind, ...at })); return }
    if (m.end <= m.start) { setSaid({ text: 'Write something first: it is put on words.' }); return }
    void onWordsAt(m, at => marks.add({ kind, ...at }))
  }
  const reactAt = (m: Words, value: number) => {
    const id = rowOf(m.key)?.text?.momentId, old = id ? (byText.get(id) ?? []).find(p => p.kind === 'reaction' && touches(p, m.start, m.end)) : undefined
    if (!old && m.end <= m.start) { setSaid({ text: 'Write something first: it is put on words.' }); return }
    void (async () => { if (old && old.value === value) await marks.remove(old.id); else if (old) await marks.patch(old.id, { value }); else await onWordsAt(m, at => marks.add({ kind: 'reaction', ...at, value })) })()
  }
  const placeholderHere = () => { const key = last.current?.key, m = key ? wordsAt(key) : null; if (m) tagWords(m, 'placeholder') }
  // A name of the plot at the caret: found by its title, or by a keyword where its plotline matters.
  const nameAt = (m: Words) => {
    const row = rowOf(m.key), node = row?.node, root = node && !row.loose ? ix.chain(node.id).find(n => n.kind === 'chapter' || n.loose) : undefined
    const f = root && row?.text ? heads.finder(root.id)(drafts.body(row.text.momentId)).find(x => m.offset >= x.start && m.offset <= x.end) : undefined
    const entry = f ? w.plotNodeById.get(f.id) : undefined
    return f && entry && root ? { id: f.id, title: entry.title.trim(), assigned: f.assigned || root.kind !== 'chapter', root } : null
  }
  // A name found where its plotline is not assigned: what is offered on it.
  const [offer, setOffer] = useState<{ key: string; id: string; rect: DOMRect } | null>(null)
  // Highlighted with the pointer, the popup opens when it is let go; with the keys, by the button or Ctrl+M. (As a desk nothing opens by itself: the menu is asked for.)
  const letGo = () => setTimeout(() => { const at = last.current; if (!at || reading || DESK) return; const s = handles.current.get(at.key)?.selection(); if (s && s.end > s.start) popHere() }, 0)

  // ---- pinning a plotpoint to a sentence
  const sentenceAt = (body: string, offset: number) => { const all = sentenceRanges(body); return all.find(s => offset <= s.end) ?? all[all.length - 1] }
  const pinAt = async (point: PlotNode, key: string, offset: number) => {
    const s = sentenceAt(handles.current.get(key)?.body() ?? '', offset), row = rowOf(key)
    if (!s || !row?.node) { setSaid({ text: 'Write something first: a plotpoint is pinned to a sentence.' }); return }
    if (!placementsOf(point).some(p => p.targetId === row.node!.id)) w.assignPlot(point.id, row.node.id)
    await Promise.all([hold.current.flush(), w.saveNow()])
    const at = now.current.rowOf(key)?.text
    if (!at?.momentId) return
    const before = marks.list.filter(m => m.kind === 'pin' && m.plotpointId === point.id && m.momentId === at.momentId)
    const made = await marks.add({ kind: 'pin', chapterId: at.chapterId, momentId: at.momentId, start: s.start, end: s.end, plotpointId: point.id })
    if (made) for (const m of before) if (m.id !== made.id) await marks.remove(m.id)
  }

  // ---- cutting, and loose texts
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const cutOf = ask?.ownerId ? ix.byId.get(ask.ownerId) : undefined
  const cutAt = !ask ? null : ask.ownerId ? (cutOf ? textOf(ix, cutOf) : null) : projectText(ix)
  const cutChapter = cutAt?.chapterId ?? ''
  useEffect(() => { if (cutChapter) need([cutChapter]) }, [cutChapter, need])
  const cutReady = !!cutAt?.momentId && drafts.status(cutAt.chapterId) === 'ready'
  const used = useMemo(() => usedLevels(settings?.outlineLevels, w.outlineNodes), [settings?.outlineLevels, w.outlineNodes])
  // The plotpoints go where the sentences they are pinned to went.
  const followPins = async (cut: Cut) => {
    const list = await marks.reload(), at = now.current.w, first = cut.rows[0].id
    const pinned = new Map<string, Set<string>>()
    for (const m of list) {
      const row = cut.rows.find(r => r.momentId === m.momentId)
      if (m.kind === 'pin' && m.plotpointId && row) pinned.set(m.plotpointId, (pinned.get(m.plotpointId) ?? new Set()).add(row.id))
    }
    for (const [pointId, ids] of pinned) {
      const point = at.plotNodeById.get(pointId)
      if (!point) continue
      const on = placementsOf(point).map(p => p.targetId)
      for (const id of ids) if (!on.includes(id)) at.assignPlot(pointId, id)
      if (on.includes(first) && !ids.has(first)) at.unassignPlot(pointId, first)
    }
  }
  const undoCut = async (cut: Cut) => {
    try {
      const ok = await putBack(now.current.w, hold.current, now.current.ix, cut)
      setSaid({ text: ok ? 'The text is in one piece again.' : 'There is more in these rows now, so they stay as they are.' })
      if (!ok) return
      if (cut.bookId) now.current.w.pickOutline(null)
      await marks.reload()
    } catch (err) { setSaid({ text: why(err, 'It could not be put back. It is as it was.') }) }
  }
  const cutIt = async (kind: OutlineNodeKind, cuts: number[]) => {
    if (!ask || !cutAt) return
    setBusy(true)
    setProblem(null)
    try {
      const cut = await cutText(w, hold.current, ix, { ...ask, kind }, cutAt, cuts)
      onAsk(null)
      w.pickOutline(cut.bookId ?? ask.ownerId)
      setSaid({ text: cut.rows.length === 1 ? `The text is in one ${kind} now.` : `Cut into ${cut.rows.length} ${kind}s.`, undo: { label: 'Put it back', run: () => void undoCut(cut) } })
      await followPins(cut)
    } catch (err) { setProblem(why(err, 'The text could not be cut. It is as it was.')) } finally { setBusy(false) }
  }
  const joinLoose = async (ownerId: string | null, toKey: string) => {
    const from = rowOf(ownerId ?? 'project')?.text, to = rowOf(toKey)?.text, id = w.activeProjectId
    if (!from?.momentId || !to || !id) return
    try {
      await hold.current.flush()
      const momentId = to.momentId ?? w.addFreeDraft(to.ownerId), chapterId = to.chapterId || momentId
      const whole = (c: string, m: string) => { const end = hold.current.body(m).length; return end ? [{ chapterId: c, momentId: m, start: 0, end }] : [] }
      const changed = await arrangeDrafts(id, [{ chapterId, momentId, pieces: [...whole(chapterId, momentId), ...whole(from.chapterId, from.momentId)] }])
      w.addCut(ownerId, 'chapter', [], from.momentId)
      hold.current.take(changed)
      await Promise.all([w.saveNow(), marks.reload()])
      setSaid({ text: 'The loose text has its place.' })
    } catch (err) { setSaid({ text: why(err, 'It could not be moved. It is as it was.') }) }
  }

  // ---- reading: the page as it is, aloud if asked
  const [nightPage, setNightPage] = useStoredState('scriblr.writer.bookcase.nightPage', false)
  // The desk's Read (D9): its look and its typeface, kept for the writer; the column open beside the page; and where the reading stopped, kept
  // for each project and apart from where the writing did.
  const [readLook, setReadLook] = useStoredState<ReadLook>('scriblr.writer.desk.read.look', 'book')
  const [readFace, setReadFace] = useStoredState<ReadFace>('scriblr.writer.desk.read.face', 'own')
  const [readCol, setReadCol] = useState<ReadColumn | null>(null)
  const [readAt, setReadAt] = useStoredState<Record<string, ReadPlace>>(`scriblr.writer.desk.read.place.${w.activeProjectId ?? ''}`, {})
  const readKey = w.pickedId ?? 'project'
  const [speed, setSpeed] = useStoredState('scriblr.writer.bookcase.aloudSpeed', 1)
  const readRows = useMemo<ReadRow[]>(() => (reading ? rows : []).flatMap(r => {
    const head = r.loose ? null : r.node?.kind === 'chapter' ? 'chapter' as const : r.node?.kind === 'act' ? 'act' as const : null
    return head || r.text ? [{ key: `${r.node?.id ?? 'project'}${r.loose ? ':loose' : ''}`, head, name: r.node ? names.get(r.node.id) ?? '' : '', title: r.node?.title.trim() ?? '', text: r.text ? { name: textKey(r.text), body: drafts.body(r.text.momentId) } : null }] : []
  }), [reading, rows, names, drafts])
  const spokenList = useMemo(() => (view === 'aloud' ? readRows : []).flatMap(r => (r.text ? sentencesOf(r.text.body).map(s => ({ key: r.text!.name, start: s.start, text: DESK ? plain(r.text!.body.slice(s.start, s.end)) : r.text!.body.slice(s.start, s.end) })) : [])), [view, readRows])
  const aloud = useAloud(useMemo(() => spokenList.map(s => s.text), [spokenList]), speed)
  const spokenAt = aloud.at !== null ? spokenList[aloud.at] : undefined
  const spoken = useMemo(() => (spokenAt ? { key: spokenAt.key, start: spokenAt.start } : null), [spokenAt?.key, spokenAt?.start]) // eslint-disable-line react-hooks/exhaustive-deps
  const { stop: hush } = aloud
  useEffect(() => { hush(); setPop(null) }, [view, page, hush])
  // A chapter opened to be read counts for a revision pass that asks for it.
  useRecordRead(reading && page.kind === 'chapter' ? w.activeProjectId : null, page.of?.id ?? '')
  const keyMoment = (key: string) => rowOf(key)?.text?.momentId ?? ''

  // ---- the analysis
  const [analysis, setAnalysis] = useState<{ of: typeof page; bodies: string[]; found: DraftAnalysis } | null>(null)
  const [tell, setTell] = useState<TellAt | null>(null)
  const analysed = analysis?.of === page ? analysis : null
  const bodies = () => texts.map(r => drafts.body(r.text!.momentId))
  const analyse = () => { const all = bodies(); setAnalysis({ of: page, bodies: all, found: analyseDraft(all, ownWords(titles.split('\n'), [])) }); setTell(null) }
  const [notThese, setNotThese] = useStoredState<string[]>(`scriblr.writer.bookcase.notLines.${w.activeProjectId ?? ''}`, [])
  // The desk's Read: a finding made a note on its sentence; and what the export form is told of (the book and the chapter chosen).
  const noteFound = (at: FoundAt, message: string) => { void onWordsAt(at, a => flags.add({ scope: 'passage', type: 'review', note: message.slice(0, 1000), ...a })); setSaid({ text: 'Noted. It is in Notes.' }) }
  const exportOf = useMemo(() => {
    const books = ix.nodes.filter(n => n.kind === 'book'), chain = ix.chain(w.pickedId), b = chain.find(n => n.kind === 'book'), c = chain.find(n => n.kind === 'chapter'), all = b ? chaptersOf(ix, b.id) : []
    return {
      books: books.length,
      book: b ? { id: b.id, title: b.title.trim() || 'Untitled book', number: books.findIndex(n => n.id === b.id) + 1, chapterCount: all.length } : null,
      chapter: c ? { id: c.id, title: c.title.trim() || 'Untitled chapter', number: all.findIndex(n => n.id === c.id) + 1 } : null,
    }
  }, [ix, w.pickedId])
  const hints = useMemo<HintLine[]>(() => {
    if (!analysed || !chapter) return []
    const have = new Set(relevantLines(ix, chapter.id))
    const open = w.plotNodes.filter(n => (n.kind === 'plotline' || n.kind === 'place') && n.title.trim() && !have.has(n.id) && !notThese.includes(`${chapter.id}:${n.id}`))
    return lineHints(analysed.bodies.join('\n\n'), open).flatMap(h => { const n = w.plotNodeById.get(h.id); return n ? [{ id: n.id, title: n.title.trim(), look: nodeLook(n, w.plotNodeById, w.projectHue), words: h.words }] : [] })
  }, [analysed, chapter, ix, w.plotNodes, w.plotNodeById, w.projectHue, notThese])
  const looks = useRef(new Map<string, { body: string; tell: TellAt; drawn: { body: string; ranges: Array<{ start: number; end: number; className: string }> } }>())
  const lookOf = (key: string, body: string) => {
    if (!tell || !analysed) return null
    const was = looks.current.get(key)
    if (was && was.body === body && was.tell === tell) return was.drawn
    const drawn = { body, ranges: tellRanges(body, tell.kind, tell.key).map(r => ({ ...r, className: 'bkFound' })) }
    looks.current.set(key, { body, tell, drawn })
    return drawn
  }

  // ---- what the rows ask for: one thing that never changes, reading what is there now
  const fresh = { w, ix, rowOf, texts, unseen, dview, quiet, menuHere, placeholderHere, pinAt, joinLoose, onPlot, onPlace, onEdit, bring, marks, smart: settings?.smartTyping !== false, onAsk, used, popHere, notesOn: (key: string, id: string) => (byText.get(rowOf(key)?.text?.momentId ?? '') ?? []).find(p => p.id === id) }
  const now = useRef(fresh)
  now.current = fresh
  const dimming = useRef<ReturnType<typeof setTimeout>>()
  const desk = useRef<RowDesk | null>(null)
  desk.current ??= {
    drafts: hold,
    hold: (key, handle) => {
      if (!handle) { handles.current.delete(key); return }
      handles.current.set(key, handle)
      looked()
      const want = wanted.current
      if (want?.key === key) { wanted.current = null; setTimeout(() => { if (handles.current.get(key) === handle) want.run(handle) }, 0) }
    },
    leave: (key, by) => {
      const all = now.current.texts, hidden = now.current.unseen, list = all.filter(r => textKey(r.text!) === key || !hidden.has(textKey(r.text!))), to = list[list.findIndex(r => textKey(r.text!) === key) + by]
      if (to) withEditor(textKey(to.text!), h => h.focus(by > 0 ? 'start' : 'end'))
    },
    chosen: (key, at) => { last.current = { key, at }; if (DESK) setHere(prev => (prev === key ? prev : key)); setStyle(handles.current.get(key)?.style() ?? null); if (DESK) { const next = handles.current.get(key)?.inline() ?? null; setInline(prev => (prev && next && prev.bold === next.bold && prev.italic === next.italic ? prev : next)) } setWrong(null); setPop(null); looked(); now.current.onPlace?.(key, at.start) },
    find: () => setFinding(true),
    mark: (key, id, rect) => {
      // Draft only: nothing on the words is shown, so nothing opens.
      if (DESK && now.current.dview.plain) return
      const h = handles.current.get(key), at = h && wordAt(h.body(), h.selection().start)
      if (id === 'spell') { if (at) setWrong({ key, ...at, rect }); return }
      if (DESK) {
        // A name not assigned here: the offer. A placeholder, a set-up, a payoff: the menu, on its words.
        if (id.startsWith('name:')) { setOffer({ key, id: id.slice(5), rect }); return }
        // A name that is known here: its entry is shown in the Plot (not in a sitting: the sides are away).
        if (id.startsWith('plot:')) { if (!now.current.quiet) now.current.onPlot(id.slice(5)); return }
        const tag = now.current.marks.list.find(m => m.id === id && (m.kind === 'placeholder' || m.kind === 'setup' || m.kind === 'payoff'))
        if (h && tag) { setTimeout(() => { const here = h.drawn('marks').find(r => r.id === id) ?? tag; setMenu({ key, start: here.start, end: here.end, text: h.body().slice(here.start, here.end), rect, caret: false, offset: here.start }) }, 0); return }
      }
      const p = now.current.notesOn(key, id), here = h?.drawn('marks').find(r => r.id === id) ?? p
      // (After the click has moved the caret.)
      if (h && p && here) setTimeout(() => setPop({ key, start: here.start, end: here.end, text: h.body().slice(here.start, here.end), rect }), 0)
    },
    smart: () => now.current.smart,
    // In a sitting the tools dim while the typing goes on (and come back at the pointer, or a moment after it stops).
    typed: () => { const el = root.current; if (!DESK || !now.current.quiet || !el) return; el.classList.add('bkDraft--typing'); clearTimeout(dimming.current); dimming.current = setTimeout(() => el.classList.remove('bkDraft--typing'), 2500) },
    note: () => now.current.popHere(),
    openPlot: id => now.current.onPlot(id),
    eye: (pointId, placementId) => now.current.w.cyclePlotAwareness(pointId, placementId),
    pin: (point, key) => { void now.current.pinAt(point, key, last.current?.key === key ? last.current.at.start : 0) },
    unpin: id => { void now.current.marks.remove(id) },
    // (Where it is now, which typing may have moved.)
    show: (key, mark) => { const at = handles.current.get(key)?.drawn('marks').find(r => r.id === mark.id) ?? mark; now.current.bring(key, at.start, at.end) },
    cut: ownerId => now.current.onAsk({ ownerId, kind: cutLevels(now.current.ix, ownerId, now.current.used)[0] }),
    join: (ownerId, to) => { void now.current.joinLoose(ownerId, to) },
    // (The desk's keys are for a container's own text: not the project's, nor a loose text beside a lower level.)
    key: (name, pressed, offset) => { const r = DESK ? now.current.rowOf(name) : undefined; return !!r?.node && !r.loose && keys.key(name, pressed, offset) },
  }

  // ---- the desk: the keys on a text's node, the containers' heads, and moving one by its grip
  const focusHead = (id: string) => { const el = root.current?.querySelector<HTMLInputElement>(`[data-row="${id.replace(/["\\]/g, '\\$&')}"] > .dkcHead .dkcTitle`); el?.focus(); el?.select() }
  // (After the page is drawn again: the node may be new, or may have moved.)
  const focusText = (id: string, at: 'start' | 'end' | number) => setTimeout(() => {
    folds.open(now.current.ix.chain(id).map(n => n.id))
    if (!now.current.dview.text) focusHead(id)
    else withEditor(id, h => h.focus(at))
  }, 0)
  const keys = useTreeKeys({
    w, ix, used, points: id => (points.get(id) ?? NO_POINTS).map(p => p.point.id), caretIn: id => (last.current?.key === id ? last.current.at.start : null),
    focus: focusText, head: id => { folds.open(ix.chain(id).map(n => n.id)); setTimeout(() => focusHead(id), 0) }, say: (text, undo) => setSaid({ text, undo }), hush: () => setSaid(null),
  })
  // While a step is on its way nothing is typed (it would be typed into a text that is being parted).
  useEffect(() => {
    const el = root.current
    if (!DESK || !el) return undefined
    const hold1 = (e: Event) => { if (keys.busy.current) { e.preventDefault(); e.stopPropagation() } }
    el.addEventListener('keydown', hold1, true)
    el.addEventListener('beforeinput', hold1, true)
    return () => { el.removeEventListener('keydown', hold1, true); el.removeEventListener('beforeinput', hold1, true) }
  }, [keys])
  const drag = useBoxDrag(ix, keys, '.bkDraft')
  const acts = useRef<ContainerActs | null>(null)
  // (What the heads read from the work is made further down: the heads' own actions reach it here.)
  const headsNow = useRef<ReturnType<typeof useHeads> | null>(null)
  const live = { drag, keys, folds, focusText }
  const liveNow = useRef(live)
  liveNow.current = live
  acts.current ??= {
    patch: (id, change) => now.current.w.updateOutlineNode(id, change),
    fold: id => liveNow.current.folds.toggle(id),
    key: (id, pressed) => { liveNow.current.keys.key(id, pressed) },
    add: (parentId, kind) => liveNow.current.keys.add(parentId, kind),
    down: id => { const n = now.current.ix.byId.get(id); if (n && now.current.dview.text) liveNow.current.focusText(lowestOf(now.current.ix, n).id, 'start') },
    edit: id => now.current.onEdit?.(id),
    openPlot: id => now.current.onPlot(id),
    pin: (pointId, nodeId) => { const point = now.current.w.plotNodeById.get(pointId); if (point) void now.current.pinAt(point, nodeId, last.current?.key === nodeId ? last.current.at.start : 0) },
    unpin: id => { void now.current.marks.remove(id) },
    showPin: (nodeId, mark) => { const at = handles.current.get(nodeId)?.drawn('marks').find(r => r.id === mark.id) ?? mark; now.current.bring(nodeId, at.start, at.end) },
    grip: (e, id) => liveNow.current.drag.start(e, id),
    dragged: () => liveNow.current.drag.dragged(),
    hint: id => liveNow.current.drag.hint(id),
    ...pointActs(() => ({ w: now.current.w, ix: now.current.ix, onEdit: now.current.onEdit, named: nodeId => { const { ix: at } = now.current, n = at.byId.get(nodeId), root = n && at.chain(n.id).find(x => x.kind === 'chapter' || x.loose); return n && root ? headsNow.current?.named(n, root.id) ?? [] : [] } })),
  }

  // ---- a plotpoint held over a sentence
  const textPlace = assign.text
  useEffect(() => {
    let lit: EditorHandle | null = null
    const at = (node: PlotNode, x: number, y: number) => {
      const key = root.current ? underPointer(root.current, '[data-text]', x, y)[0]?.dataset.text : undefined
      const row = key ? now.current.rowOf(key) : undefined, h = key ? handles.current.get(key) : undefined, prose = h?.view.dom.getBoundingClientRect()
      if (!key || !h || !row?.node || row.loose || !prose || x < prose.left - 4 || x > prose.right + 4 || !takes(now.current.ix, node, row.node.id)) return null
      const offset = h.offsetAt(x, y), s = offset === null ? undefined : sentenceAt(h.body(), offset)
      return s ? { key, h, s } : null
    }
    textPlace.current = {
      over: (node, x, y) => {
        const to = node && at(node, x, y)
        if (lit && lit !== to?.h && !lit.view.isDestroyed) lit.draw('drop', [])
        lit = to ? to.h : null
        to?.h.draw('drop', [{ start: to.s.start, end: to.s.end, className: 'bkDropSentence' }])
        return !!to
      },
      drop: (node, x, y) => {
        const to = at(node, x, y)
        if (to) void now.current.pinAt(now.current.w.plotNodeById.get(node.id) ?? node, to.key, to.s.start)
        return !!to
      },
    }
    return () => { textPlace.current = null }
  }, [textPlace])

  // ---- what the Outline chose inside the page is brought to its top; only the page: Escape leaves it
  const { pickedId } = w, inside = page.kind === 'chapter' && page.of?.id !== pickedId
  useEffect(() => { if (inside && pickedId) root.current?.querySelector(`[data-row="${pickedId.replace(/["\\]/g, '\\$&')}"]`)?.scrollIntoView?.({ block: 'start' }) }, [inside, pickedId])
  const leaveQuiet = useCallback((e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) onQuiet(false) }, [onQuiet])
  useEffect(() => {
    if (!quiet) return undefined
    window.addEventListener('keydown', leaveQuiet)
    return () => window.removeEventListener('keydown', leaveQuiet)
  }, [quiet, leaveQuiet])

  // ---- words asked for from elsewhere, once their text is on the page
  const asked = show && rowOf(show.key) && drafts.status(rowOf(show.key)!.text!.chapterId) === 'ready' ? show.n : 0
  const answered = useRef(0)
  useEffect(() => { if (!show || asked === 0 || answered.current === asked) return; answered.current = asked; now.current.bring(show.key, show.start, show.end) }, [asked, show])
  const focusHere = useCallback((e: KeyboardEvent) => {
    if (!root.current?.contains(document.activeElement)) return
    const mod = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey, key = e.key.toLowerCase()
    if (mod && key === 'm') { e.preventDefault(); now.current.popHere() }
    if (!DESK) return
    // The desk: a placeholder at the caret, a note to self, and the menu on the words (the Menu key, or Shift+F10).
    const writing = !!(document.activeElement as HTMLElement | null)?.closest('.ProseMirror')
    if (mod && key === 'k' && writing) { e.preventDefault(); now.current.placeholderHere() }
    else if (mod && key === 'j') { e.preventDefault(); setJotAsked(n => n + 1) }
    else if (writing && (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey && !e.ctrlKey && !e.altKey))) { e.preventDefault(); now.current.menuHere() }
  }, [])
  useEffect(() => { window.addEventListener('keydown', focusHere); return () => window.removeEventListener('keydown', focusHere) }, [focusHere])

  // ---- the words
  const words = texts.reduce((a, r) => a + drafts.words(r.text!.momentId), 0)
  const goals = book ? wordGoals(book, chaptersOf(ix, book.id)) : null
  const goal = !goals ? 0 : chapter ? chapterGoal(chapter, goals) : page.of?.kind === 'book' ? goals.total : page.of ? chaptersOf(ix, page.of.id).reduce((a, c) => a + chapterGoal(c, goals), 0) : 0
  // What can be cut from here: the text of the page when it is one text.
  const own1 = texts.filter(r => !r.loose), alone = page.kind !== 'none' && own1.length === 1 && own1[0].node === page.of && own1[0].node?.kind !== 'moment' ? own1[0].text! : null
  const blank = alone !== null && drafts.words(alone.momentId) === 0
  // With nothing chosen, the books to choose from (the Outline may be put away).
  const choose = (
    <><p>Choose a book or a chapter in the Outline, or a book here.</p>
      <div className="bkChips">{ix.nodes.filter(n => n.kind === 'book').sort((a, b) => placeName(ix, a).localeCompare(placeName(ix, b))).map(b => <button key={b.id} type="button" className="bkBtn" onClick={() => w.pickOutline(b.id)}>{b.title.trim() || 'Untitled book'}</button>)}</div></>
  )
  const editor = () => (last.current ? handles.current.get(last.current.key) : undefined)

  // ---- one row of the page: its text, and (not as a desk) its heading and the plot beside it. `bare`: the text of a container, which has its head.
  const rowEl = (r: Row, bare = false) => {
    const key = r.text ? textKey(r.text) : null, id = r.text?.momentId ?? null, node = r.loose ? null : r.node
    return (
      <DraftRow
        key={`${r.node?.id ?? 'project'}${r.loose ? ':loose' : ''}`} row={r} name={r.node ? names.get(r.node.id) ?? '' : ''} title={r.node?.title.trim() ?? ''} textName={key} status={!r.text ? undefined : id === null ? 'ready' : drafts.status(r.text.chapterId) ?? 'loading'}
        saved={drafts.saved(id)} empty={!drafts.body(id).trim()} version={drafts.version(id)} awake={key !== null && awake.has(key)} desk={desk.current!} marks={(id && marksOf.get(id)) || NO_MARKS} notes={(id && byText.get(id)) || NO_NOTES} feet={(id && feetOf.get(id)) || ''}
        points={(node && points.get(node.id)) || NO_POINTS} lines={(node && lines.get(node.id)) || NO_LINES} side={side && node !== null}
        found={key ? find.drawn(key) : null} look={key ? lookOf(key, drafts.body(id)) : null} own={own} names={DESK && node && key && !dview.plain ? namesFor(node.id) : null} chosen={!bare && inside && node?.id === pickedId} places={r.loose ? places : NO_PLACES} bare={bare}
      />
    )
  }

  // ---- the desk: a container, with what is in it
  const heads = useHeads(w, ix, rows, points, DESK)
  headsNow.current = heads
  const box = (b: Box, top: boolean, rootId = b.node.id): ReactNode => {
    const n = b.node, leaf = b.kids.length === 0, at = leaf ? b.row.text : null, momentId = at?.momentId ?? null
    const pins = (momentId && marksOf.get(momentId)?.filter(m => m.kind === 'pin' && !m.stale)) || NO_MARKS
    const st = heads.status(n), parent = n.parentId ? ix.byId.get(n.parentId) : undefined
    return (
      <Container
        key={n.id} node={n} name={names.get(n.id) ?? ''} root={top} leaf={leaf} into={top ? null : parent?.kind ?? null} status={st.status} byHand={st.byHand} words={heads.words(n.id)}
        folded={!top && folds.has(n.id)} chosen={inside && n.id === pickedId} view={dview} drop={dropClass(assign, n.id)} acts={acts.current!}
        points={(points.get(n.id) ?? NO_POINTS).map(p => headPoint(p, pins.find(m => m.plotpointId === p.point.id) ?? null))} takesPoints={takesPlotpoint(ix, n)}
        named={at ? heads.named(n, rootId) : NO_NAMED} where={heads.where(n)}
      >
        {b.loose && rowEl(b.loose, true)}
        {at && dview.text && rowEl(b.row, true)}
        {b.kids.map(k => box(k, false, rootId))}
        {top && <AddInto parentId={n.id} kinds={n.kind === 'chapter' ? ['act', 'scene', 'moment'] : n.kind === 'scene' ? ['moment'] : []} acts={acts.current!} />}
      </Container>
    )
  }
  const allFolded = inner.length > 0 && inner.every(id => folds.has(id))
  const viewMenu: MenuItem[] = [
    { head: true, label: 'The head of a container' },
    ...VIEW_PARTS.map(([part, label]): MenuItem => ({ label, checked: dview[part], onPick: () => setDview({ [part]: !dview[part] }) })),
    { rule: true }, { head: true, label: 'The page' },
    { label: 'The text', checked: dview.text, onPick: () => setDview({ text: !dview.text }) },
    { label: 'Fold every container', checked: allFolded, disabled: inner.length === 0, onPick: () => folds.all(inner, !allFolded) },
    { rule: true }, { head: true, label: 'While writing' },
    { label: 'Draft only: nothing marked on the words', checked: dview.plain, onPick: () => setDview({ plain: !dview.plain }) },
    { label: 'Spelling', checked: settings?.spelling !== false, onPick: () => w.setDraftSettings({ spelling: settings?.spelling === false }) },
    { label: 'Smart typing', checked: settings?.smartTyping !== false, onPick: () => w.setDraftSettings({ smartTyping: settings?.smartTyping === false }) },
    { label: 'Hide the counts', checked: !dview.counts, onPick: () => setDview({ counts: !dview.counts }) },
  ]

  // ---- the desk: a timed sitting. With a prompt it is written in a loose scene of its own, the prompt as its summary.
  const [sit, setSit] = useState<Sitting | null>(null)
  // (`turn`: how many were given a prompt, so the next one is given the next prompt.)
  const [sitOpts, setSitOpts] = useStoredState('scriblr.writer.desk.sitting', { prompt: false, hide: true, turn: 0 })
  const anyBook = book ?? ix.nodes.find(n => n.kind === 'book')
  const startSit = (minutes: number, over?: { prompt: string; item: NonNullable<Sitting['item']> }) => {
    const made = !over && sitOpts.prompt && anyBook ? exercisePrompts(planStore.get(w.activeProjectId ?? '')?.items ?? [], w.plotNodes, w.outlineNodes) : []
    const prompt = anyBook ? over?.prompt.trim() || (made.length ? made[(sitOpts.turn ?? 0) % made.length] : null) : null
    if (made.length) setSitOpts({ ...sitOpts, turn: (sitOpts.turn ?? 0) + 1 })
    else if (!over && sitOpts.prompt) setSaid({ text: 'There is no prompt to give yet: one is made from a plotpoint not placed anywhere, or written as a writing exercise in the Schedule.' })
    if (prompt && anyBook) {
      if (!(settings?.outlineLevels ?? []).includes('scene')) void w.switchLevel('scene', true).catch(() => {})
      const id = w.addOutlineNode(anyBook.id, 'scene', { loose: true, synopsis: prompt.slice(0, 500) })
      w.pickOutline(id)
      focusText(id, 'start')
    }
    setSit({ minutes, until: Date.now() + minutes * 60_000, left: null, from: hold.current.session, alone: quiet, prompt, hide: sitOpts.hide, item: over?.item })
    onQuiet(true)
  }
  const sitNow = useRef(sit)
  sitNow.current = sit
  const endSit = () => {
    const s = sitNow.current
    if (!s) return
    const written = Math.max(0, hold.current.session - s.from), mins = Math.max(1, Math.round((s.minutes * 60 - secondsLeft(s)) / 60))
    setSit(null)
    if (!s.alone) onQuiet(false)
    setSaid({ text: `The sitting is over: ${fmt(written)} ${written === 1 ? 'word' : 'words'} in ${mins} ${mins === 1 ? 'minute' : 'minutes'}.`, undo: { label: 'Leave a line for next time', run: () => setNextAsked(n => n + 1) } })
    if (s.item) onSat?.(s.item, written > 0)
  }
  const sitMenu: MenuItem[] = sit
    ? [{ label: sit.left === null ? 'Pause' : 'Go on', onPick: () => setSit(s => s && (s.left === null ? { ...s, left: secondsLeft(s) } : { ...s, until: Date.now() + s.left * 1000, left: null })) }, { label: 'Stop now', onPick: endSit }]
    : [
      { head: true, label: 'A timed sitting' }, ...SIT_MINUTES.map((n): MenuItem => ({ label: `${n} minutes`, onPick: () => startSit(n) })), { rule: true },
      { label: 'With a prompt, in a loose scene', checked: sitOpts.prompt && !!anyBook, disabled: !anyBook, onPick: () => setSitOpts({ ...sitOpts, prompt: !sitOpts.prompt }) },
      { label: 'Hide the counts until it ends', checked: sitOpts.hide, onPick: () => setSitOpts({ ...sitOpts, hide: !sitOpts.hide }) },
    ]
  // One asked for from the Schedule (a writing exercise there): it starts here, with its prompt.
  const satFor = useRef(0)
  useEffect(() => { if (DESK && sitAsk && sitAsk.n !== satFor.current) { satFor.current = sitAsk.n; startSit(sitAsk.minutes, { prompt: sitAsk.prompt, item: sitAsk.item }); onSitTaken?.() } }, [sitAsk]) // eslint-disable-line react-hooks/exhaustive-deps
  const counted = dview.counts && !sit?.hide

  // ---- the desk: the status line. Where the caret is, the placeholders of the page still to fill, a note to self, the line for next time.
  const hereNode = here && rowOf(here) ? ix.byId.get(here) : undefined
  const whereNow = hereNode ? ix.chain(hereNode.id).filter(n => names.has(n.id)).reverse().map((n, i) => (i ? names.get(n.id)!.toLowerCase() : names.get(n.id)!)).join(', ') : page.of ? placeName(ix, page.of) : 'The project\u2019s draft'
  const toFill = DESK ? texts.flatMap(r => ((r.text!.momentId && marksOf.get(r.text!.momentId)) || NO_MARKS).filter(m => m.kind === 'placeholder' && !m.stale).map(m => ({ key: textKey(r.text!), m }))) : []
  const fillAt = useRef(-1)
  const nextFill = () => { if (!toFill.length) return; fillAt.current = (fillAt.current + 1) % toFill.length; const { key, m } = toFill[fillAt.current]; bring(key, m.start, m.end) }

  // ---- the desk (D7): a set-up and its payoff. On a mark of one kind the menu has the unpaired marks of the other, anywhere in the project; paired,
  // it goes to the other and can take the pair apart.
  const markPlace = (m: DraftMark) => { const n = ix.byId.get(m.momentId), owner = n?.freeDraft ? ix.byId.get(n.parentId ?? '') : n; return owner ? { owner, name: placeName(ix, owner) } : null }
  const goToMark = (m: DraftMark) => {
    const row = texts.find(r => r.text!.momentId === m.momentId)
    if (row) { const key = textKey(row.text!), at = handles.current.get(key)?.drawn('marks').find(r => r.id === m.id) ?? m; bring(key, at.start, at.end); return }
    const at = markPlace(m)
    if (at) { w.pickOutline(ix.chain(at.owner.id).find(n => n.kind === 'chapter')?.id ?? at.owner.id); setSaid({ text: `It is in ${at.name}: \u201c${m.snippet.slice(0, 60)}\u201d.` }) }
  }
  const pairItems = (mine: DraftMark | undefined): MenuItem[] => {
    if (!mine) return []
    const other = mine.kind === 'setup' ? 'payoff' : 'setup', its = mine.kind === 'setup' ? 'Its payoff' : 'Its set-up'
    const partner = mine.pairId ? marks.list.find(x => x.id === mine.pairId) : undefined
    const say = (x: DraftMark) => `\u201c${x.snippet.slice(0, 40)}${x.snippet.length > 40 ? '\u2026' : ''}\u201d${markPlace(x) ? `, ${markPlace(x)!.name}` : ''}`
    if (partner) return [{ rule: true }, { head: true, label: its }, { label: `Go to ${say(partner)}`, onPick: () => goToMark(partner) }, { label: 'Take the pair apart', onPick: () => { void marks.pair(mine.id, '') } }]
    const free = marks.list.filter(x => x.kind === other && !x.stale && !x.pairId)
    return [
      { rule: true }, { head: true, label: `${its}: none yet` },
      ...(free.length ? free.slice(0, 8).map((x): MenuItem => ({ label: say(x), onPick: () => { void marks.pair(mine.id, x.id) } }))
        : [{ label: other === 'payoff' ? 'Mark the payoff\u2019s words as Payoff: it is listed here then' : 'Mark the set-up\u2019s words as Set-up: it is listed here then', disabled: true }]),
    ]
  }

  // ---- the desk: the menu on the words
  const wordsMenu = (m: Words): MenuItem[] => {
    const h = handles.current.get(m.key), row = rowOf(m.key), momentId = row?.text?.momentId ?? null, set = h?.inline(), any = m.end > m.start
    const tags = tagsAt(m.caret ? { key: m.key, start: m.offset, end: m.offset } : m), tag = (kind: string) => tags.some(x => x.kind === kind)
    const mine = (row?.node && !row.loose && points.get(row.node.id)) || NO_POINTS, pinned = (momentId && marksOf.get(momentId)?.filter(x => x.kind === 'pin' && !x.stale && touches(x, m.start, m.end))) || NO_MARKS
    const was = momentId ? (byText.get(momentId) ?? []).find(p => p.kind === 'reaction' && touches(p, m.start, m.end))?.value ?? 0 : 0
    // (The desk's reactions are four: one of the bookcase's strongest reads as the stronger of its two.)
    const felt = Math.sign(was) * Math.min(2, Math.abs(was))
    const name = nameAt(m)
    const heart = (label: string, value: number): MenuItem => ({ label, checked: felt === value, icon: <FourHeartIcon value={value as Reaction} size={15} />, disabled: !any, onPick: () => reactAt(m, value) })
    return [
      { label: 'Bold', keys: 'Ctrl+B', checked: !!set?.bold, onPick: () => h?.toggle('bold') }, { label: 'Italic', keys: 'Ctrl+I', checked: !!set?.italic, onPick: () => h?.toggle('italic') },
      { rule: true }, { label: 'Note\u2026', keys: 'Ctrl+M', icon: <NoteIcon size={13} />, disabled: !any, onPick: () => setPop(m) },
      ...(mine.length ? [{ head: true, label: 'Pin a plotpoint' }, ...mine.map((p): MenuItem => { const pin = pinned.find(x => x.plotpointId === p.point.id); return { label: p.title, checked: !!pin, icon: <PinIcon size={12} />, disabled: !any, onPick: () => { if (pin) void marks.remove(pin.id); else void pinAt(p.point, m.key, m.start) } } })] : []),
      { rule: true }, { head: true, label: 'Mark as' },
      { label: tag('placeholder') ? 'A placeholder: it is filled' : m.caret ? 'Placeholder: TK here' : 'Placeholder', keys: 'Ctrl+K', checked: tag('placeholder'), onPick: () => tagWords(m, 'placeholder') },
      { label: 'Set-up', checked: tag('setup'), disabled: !any && !tag('setup'), onPick: () => tagWords(m, 'setup') }, { label: 'Payoff', checked: tag('payoff'), disabled: !any && !tag('payoff'), onPick: () => tagWords(m, 'payoff') },
      { label: 'Footnote\u2026', disabled: !any, onPick: () => { setPopFirst('footnote'); setPop(m) } },
      { head: true, label: 'A reaction' }, { row: [heart('Like', 1), heart('Love', 2), heart('Dislike', -1), heart('Hate', -2)] },
      ...pairItems(tags.find(x => x.kind === 'setup' || x.kind === 'payoff')),
      // (Words highlighted that are not an entry's name already, and short enough to be one.)
      ...(onMake && !m.caret && !name && m.text.trim().length > 0 && m.text.length <= 80 && !m.text.includes('\n') ? [{ rule: true }, { head: true, label: 'Make from these words' }, ...ENTRY_KINDS.map((kind): MenuItem => ({ label: ENTRY_NAME[kind], onPick: () => makeFrom(m, kind) }))] : []),
      ...(name ? [{ rule: true }, { label: `Show ${name.title} in the Plot`, onPick: () => onPlot(name.id) }, ...(name.assigned ? [] : [{ label: `Assign ${name.title} to ${(names.get(name.root.id) ?? 'this chapter').toLowerCase()}`, onPick: () => w.assignPlot(name.id, name.root.id) }])] : []),
    ]
  }
  // Words made an entry of the plot: named by them (without their bold or italic), filed at the first open spot, assigned to the chapter they are in.
  const makeFrom = (m: Words, kind: EntryKind) => {
    const title = plain(m.text).replace(/\s+/g, ' ').trim(), row = rowOf(m.key), chapter = row?.node && !row.loose ? ix.chain(row.node.id).find(n => n.kind === 'chapter') : undefined
    const failed = () => setSaid({ text: 'It could not be made. Try again.' })
    if (!title || !onMake) return
    void onMake(kind, title, chapter?.id ?? null).then(id => { if (id) setSaid({ text: `${title} is ${kind === 'item' ? 'an' : 'a'} ${ENTRY_NAME[kind].toLowerCase()} now${chapter ? `, assigned to ${(names.get(chapter.id) ?? 'this chapter').toLowerCase()}` : ''}. It is in the Plot.` }); else failed() }, failed)
  }
  // Right-clicked: the menu, for what is highlighted, or for where the press was.
  const onContext = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement, key = target.closest<HTMLElement>('[data-text]')?.dataset.text, h = key ? handles.current.get(key) : undefined
    if (!DESK || reading || !key || !h || !target.closest('.ProseMirror')) return
    e.preventDefault()
    const sel = h.selection(), at = h.offsetAt(e.clientX, e.clientY)
    if (at !== null && (sel.end === sel.start || at < sel.start || at > sel.end)) h.focus(at); else h.view.focus()
    const m = wordsAt(key)
    if (m) setMenu({ ...m, rect: { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY } })
  }
  // What the texts of a page have drawn on the plot's names in them: known, or (in a chapter the plotline is not assigned to) offered.
  const nameFns = useRef(new Map<string, { find: unknown; skip: unknown; fn: (body: string) => TextRange[] }>())
  const namesFor = (nodeId: string): ((body: string) => TextRange[]) | null => {
    const root = ix.chain(nodeId).find(n => n.kind === 'chapter' || n.loose)
    if (!root) return null
    const find = heads.finder(root.id), had = nameFns.current.get(root.id)
    if (had && had.find === find && had.skip === notThese) return had.fn
    const offers = root.kind === 'chapter'
    const fn = (body: string) => find(body).flatMap((f): TextRange[] => (f.assigned || !offers ? [{ start: f.start, end: f.end, className: 'bkKnown', id: `plot:${f.id}` }] : notThese.includes(`${root.id}:${f.id}`) ? [] : [{ start: f.start, end: f.end, className: 'bkUnassigned', id: `name:${f.id}`, title: 'In the plot, and not assigned to this chapter' }]))
    nameFns.current.set(root.id, { find, skip: notThese, fn })
    return fn
  }
  const offered = offer ? { entry: w.plotNodeById.get(offer.id), root: (() => { const n = rowOf(offer.key)?.node; return n ? ix.chain(n.id).find(x => x.kind === 'chapter') : undefined })() } : null

  return (
    <MenuRoot.Provider value={root}>
    <div ref={root} className={`bkDraft${quiet ? ' bkDraft--quiet' : ''}${DESK && dview.plain ? ' bkDraft--plain' : ''}${DESK && !counted ? ' bkDraft--nocounts' : ''}`} onPointerMove={DESK ? e => { const el = e.currentTarget; if (el.classList.contains('bkDraft--typing')) el.classList.remove('bkDraft--typing') } : undefined}>
      {!ask && page.kind !== 'none' && (
        <div className="bkDTools bkTools" role="group" aria-label="The draft">
          <div className="bkSeg" role="group" aria-label="How the draft shows">{(DESK ? DESK_VIEWS : VIEWS).map(([id, label, Icon]) => <button key={id} type="button" aria-pressed={DESK ? (id === 'write') === !reading : view === id} aria-label={label} title={label} onClick={() => onView(id)}><Icon size={14} /></button>)}</div>
          {DESK && reading && (
            <>
              <div className="bkSeg" role="group" aria-label="How the page looks">{READ_LOOKS.map(l => <button key={l.key} type="button" aria-pressed={readLook === l.key} title={l.hint} onClick={() => setReadLook(l.key)}>{l.label}</button>)}</div>
              <select className="dkReadFace" aria-label="Typeface" title="Read it in another typeface" value={readFace} onChange={e => setReadFace(e.target.value as ReadFace)}>{READ_FACES.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}</select>
              <button type="button" className="bkIcon" aria-pressed={view === 'aloud'} aria-label="Read aloud" title="Read aloud" onClick={() => onView(view === 'aloud' ? 'book' : 'aloud')}><SpeakIcon size={14} /></button>
            </>
          )}
          {view === 'aloud' && (
            <>
              <button type="button" className="bkBtn bkBtn--main" disabled={!aloud.can || spokenList.length === 0} title={aloud.can ? undefined : 'This computer has no voice to read with'} onClick={aloud.toggle}>{aloud.on ? <PauseIcon size={14} /> : <PlayIcon size={14} />} {aloud.on ? 'Pause' : aloud.at !== null ? 'Go on' : 'Read from the start'}</button>
              <select aria-label="How fast" title="How fast" value={speed} onChange={e => setSpeed(Number(e.target.value))}>{SPEEDS.map(s => <option key={s} value={s}>{s === 1 ? 'Normal speed' : `${s} times`}</option>)}</select>
            </>
          )}
          {reading && <><span className="bkGrow" />
            {DESK && (
              <>
                <button type="button" className="bkIcon" aria-pressed={readCol === 'setup'} aria-label="The page’s set-up" title={'The page: its size, how a chapter opens, running heads, front and back pages'} onClick={() => setReadCol(readCol === 'setup' ? null : 'setup')}><PageIcon size={14} /></button>
                <button type="button" className="bkIcon" aria-pressed={readCol === 'findings'} aria-label="Findings" title="Findings: read this text over" onClick={() => setReadCol(readCol === 'findings' ? null : 'findings')}><ListIcon size={14} /></button>
                <button type="button" className="bkIcon" aria-pressed={readCol === 'export'} aria-label="Export" title="Export: a PDF, an EPUB or JSON" onClick={() => setReadCol(readCol === 'export' ? null : 'export')}><ExportIcon size={14} /></button>
              </>
            )}
            <button type="button" className="bkIcon" aria-pressed={nightPage} aria-label="Night page" title={nightPage ? 'Use the day page' : 'Use the night page'} onClick={() => setNightPage(!nightPage)}>{nightPage ? <MoonIcon size={14} /> : <SunIcon size={14} />}</button></>}
          {!reading && <><select aria-label="What this paragraph is" title="What this paragraph is" value={style ?? 'body'} disabled={style === null} onChange={e => editor()?.setStyle(e.target.value as ParagraphStyle)}>{STYLES.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select>
          {DESK && <><button type="button" className="bkIcon dkStyle" aria-pressed={!!inline?.bold} aria-label="Bold" title="Bold (Ctrl+B)" disabled={style === null} onMouseDown={e => e.preventDefault()} onClick={() => { editor()?.toggle('bold'); setInline(editor()?.inline() ?? null) }}><b>B</b></button>
          <button type="button" className="bkIcon dkStyle" aria-pressed={!!inline?.italic} aria-label="Italic" title="Italic (Ctrl+I)" disabled={style === null} onMouseDown={e => e.preventDefault()} onClick={() => { editor()?.toggle('italic'); setInline(editor()?.inline() ?? null) }}><i>I</i></button></>}
          <button type="button" className="bkIcon" aria-label="Add a scene break" title="Add a scene break (or type ***)" disabled={style === null} onMouseDown={e => e.preventDefault()} onClick={() => editor()?.addBreak()}><SceneBreakIcon size={14} /></button>
          {DESK
            ? <button type="button" className="bkIcon" aria-label="The menu for these words" title="The menu for these words (right-click, or the Menu key)" aria-haspopup="menu" aria-expanded={menu !== null} disabled={style === null} onMouseDown={e => e.preventDefault()} onClick={() => menuHere()}><HighlighterIcon size={14} /></button>
            : <button type="button" className="bkIcon" aria-label="Notes on these words" title="Notes on these words (Ctrl+M)" disabled={style === null} onMouseDown={e => e.preventDefault()} onClick={popHere}><HighlighterIcon size={14} /></button>}
          {DESK && <MenuButton className="bkBtn" label="View" title="What the page shows" items={viewMenu} wide={250}>View <ChevronDownIcon size={12} /></MenuButton>}
          <span className="bkGrow" /></>}
          {alone && !reading && <button type="button" className="bkIcon" aria-label="Cut this text into rows" title={blank ? 'Write something first, then it can be cut into rows' : 'Cut this text into rows'} disabled={blank} onClick={() => desk.current!.cut(alone.ownerId)}><SplitParagraphIcon size={14} /></button>}
          {!quiet && !reading && !DESK && <button type="button" className="bkIcon" aria-pressed={plotColumn} aria-label="Plotlines and plotpoints beside the text" title="Plotlines and plotpoints beside the text" onClick={() => setPlotColumn(!plotColumn)}><PlotIcon size={14} /></button>}
          {DESK && sit && <MenuButton className="bkBtn bkBtn--main dkKeep" label="The sitting" title="The sitting: pause it, or stop" items={sitMenu} wide={170}><ClockIcon size={14} /> <SitClock sit={sit} onDone={endSit} /></MenuButton>}
          {DESK && dview.plain && !reading && <span className="bkChip dkKeep" title="Nothing is marked on the words: the View menu brings it back">Draft only</span>}
          {DESK && !sit && !reading && <MenuButton className="bkIcon" label="A timed sitting" items={sitMenu} wide={250}><ClockIcon size={14} /></MenuButton>}
          <button type="button" className="bkIcon" aria-pressed={finding} aria-label="Find and replace" title="Find and replace (Ctrl+F)" onClick={() => setFinding(f => !f)}><SearchIcon size={14} /></button>
          <button type="button" className="bkIcon" aria-pressed={quiet} aria-label="Only the page" title={quiet ? 'Show the rest again (Escape)' : 'Only the page'} onClick={() => onQuiet(!quiet)}><FocusIcon size={14} /></button>
        </div>
      )}
      {finding && !ask && (
        <FindBar
          query={find.query} by={find.by} exact={find.exact} count={find.count} at={find.at} onQuery={find.setQuery} onBy={find.setBy} onExact={find.setExact} onGo={goFind} onClose={closeFind} onReplaceAll={replaceEvery}
          onReplace={() => { const h = find.here; if (h) withEditor(h.key, e => e.replace(h.match.start, h.match.end, find.by)) }}
        />
      )}
      <BookScope book={book} flow>
        <div ref={paper} className={`bkPaper${reading && !ask ? (nightPage ? ' bkPaper--night' : ' bkPaper--day') : ''}`} style={formatVars(pageFormat(settings, book)) as CSSProperties} onScroll={() => { setWrong(null); setPop(null); setOffer(null); looked() }} onPointerUp={letGo} onContextMenu={onContext}>
          {ask && cutReady && cutAt && (
            <Splitter
              key={ask.ownerId ?? 'project'} title={cutOf ? placeName(ix, cutOf) : 'The project\u2019s draft'} body={drafts.body(cutAt.momentId)} kinds={cutLevels(ix, ask.ownerId, used)} first={ask.kind} start={ask.headings ? headingCuts(drafts.body(cutAt.momentId)) : undefined}
              busy={busy} error={problem} onCut={(kind, cuts) => void cutIt(kind, cuts)} onClose={() => { setProblem(null); onAsk(null) }}
            />
          )}
          {ask && !(cutReady && cutAt) && <div className="bkSheet"><p role="status">{drafts.error ?? 'Reading the text\u2026'}</p><div><button type="button" className="bkBtn" onClick={() => onAsk(null)}><CloseIcon size={14} /> Not now</button></div></div>}
          {!ask && reading && DESK && page.kind !== 'none' && (
            <div className="dkReadWrap">
              <DeskRead
                key={readKey} ref={reader} rows={readRows} look={readLook} face={readFace} format={pageFormat(settings, book)} title={(book?.title.trim() || w.activeProject?.title.trim()) ?? ''} author={pen ?? ''}
                place={readAt[readKey] ?? null} onPlace={at => setReadAt(prev => (prev[readKey]?.key === at.key && prev[readKey]?.start === at.start ? prev : { ...prev, [readKey]: at }))}
                notes={key => byText.get(keyMoment(key)) ?? NO_NOTES} numbers={numbers} found={key => find.drawn(key)?.ranges} spoken={spoken}
                onWords={at => { if (view === 'aloud' && aloud.on) return; const body = drafts.body(rowOf(at.key)?.text?.momentId ?? null), s = wholeWords(body, at.start, at.end); setPop({ ...at, ...s, text: body.slice(s.start, s.end) }) }} onResolve={resolve}
              />
              {readCol === 'setup' && <PageSetupCol format={pageFormat(settings, undefined)} onChange={draftFormat => w.setDraftSettings({ draftFormat })} onClose={() => setReadCol(null)} />}
              {readCol === 'findings' && (
                <Findings
                  texts={texts.map(r => ({ key: textKey(r.text!), body: drafts.body(r.text!.momentId) }))} found={analysed?.found ?? null} stale={!!analysed && analysed.bodies.some((b, i) => b !== drafts.body(texts[i]?.text?.momentId ?? null))} hints={hints}
                  where={chapter ? 'in this chapter' : 'in this text'} onRun={analyse} onGo={at => reader.current?.show(at.key, at.start)} onNote={noteFound}
                  onHint={id => chapter && w.assignPlot(id, chapter.id)} onDismiss={id => chapter && setNotThese(prev => [...prev, `${chapter.id}:${id}`])} onClose={() => setReadCol(null)}
                />
              )}
              {readCol === 'export' && w.activeProjectId && (
                <ReadCol name="Export" onClose={() => setReadCol(null)}>
                  <ExportTool projectId={w.activeProjectId} projectTitle={w.activeProject?.title ?? ''} bookCount={exportOf.books} book={exportOf.book} chapter={exportOf.chapter} />
                  {exportOf.books > 0 && !exportOf.book && <span className="bkSoft">Choose a book or a chapter in the Outline to export it by itself.</span>}
                </ReadCol>
              )}
            </div>
          )}
          {!ask && reading && !(DESK && page.kind !== 'none') && (page.kind === 'none' ? <div className="bkSheet">{choose}</div> : (
            <ReadPage
              ref={reader} rows={readRows} look={view as 'book' | 'manuscript' | 'aloud'} notes={key => byText.get(keyMoment(key)) ?? NO_NOTES} numbers={numbers} found={key => find.drawn(key)?.ranges} spoken={spoken}
              onWords={at => { if (view === 'aloud' && aloud.on) return; const body = drafts.body(rowOf(at.key)?.text?.momentId ?? null), s = wholeWords(body, at.start, at.end); setPop({ ...at, ...s, text: body.slice(s.start, s.end) }) }} onResolve={resolve}
            />
          ))}
          {!ask && !reading && (
            <div className={side ? 'bkSheet bkSheet--side' : 'bkSheet'}>
              {page.kind === 'none' && choose}
              {drafts.error && <div role="alert"><p>{drafts.error}</p><button type="button" className="bkBtn" onClick={() => needs.split(' ').forEach(id => drafts.reload(id))}>Try again</button></div>}
              {DESK ? tops.map(t => (isBox(t) ? box(t, true) : rowEl(t))) : rows.map(r => rowEl(r))}
              {!DESK && !quiet && page.kind !== 'none' && words > 0 && (
                <Analysis
                  found={analysed?.found ?? null} stale={!!analysed && analysed.bodies.some((b, i) => b !== drafts.body(texts[i]?.text?.momentId ?? null))} shown={tell} hints={hints} where={chapter ? 'this chapter' : 'this text'} onRun={analyse} onShow={setTell}
                  onHint={id => chapter && w.assignPlot(id, chapter.id)} onDismiss={id => chapter && setNotThese(prev => [...prev, `${chapter.id}:${id}`])}
                />
              )}
            </div>
          )}
        </div>
      </BookScope>
      {marks.error && <p className="bkDSaid" role="alert">{marks.error}</p>}
      {said && <p className="bkDSaid" role="status"><span className="bkGrow">{said.text}</span>{said.undo && <button type="button" className="bkBtn" onClick={() => { const { undo } = said; setSaid(null); undo!.run() }}>{said.undo.label}</button>}</p>}
      {DESK && !ask && !reading && page.kind !== 'none' && (
        <StatusLine
          where={whereNow} words={hereNode ? heads.words(hereNode.id) : words} total={goal ? `${fmt(words)} of ${fmt(goal)} words on this page` : `${fmt(words)} ${words === 1 ? 'word' : 'words'} on this page`} session={drafts.session}
          counts={counted} hidden={sit?.hide ? 'Counts hidden until the sitting ends' : 'Counts hidden'} toFill={toFill.length} onFill={nextFill}
          next={next ?? ''} onNext={text => onNext?.(text)} nextAsked={nextAsked} jotAsked={jotAsked} onJot={text => { void flags.add({ scope: 'project', type: 'review', note: text }); setSaid({ text: 'Kept. It is in Notes.' }) }}
          onBack={() => { const key = last.current?.key, h = key ? handles.current.get(key) : undefined; if (h && !h.view.isDestroyed) h.view.focus() }}
        />
      )}
      {!(DESK && !reading) && !ask && page.kind !== 'none' && (
        <footer className="bkDFoot"><b className="bkClip">{page.of ? placeName(ix, page.of) : 'The project\u2019s draft'}</b>
          <span className="bkNum">{goal ? `${fmt(words)} of ${fmt(goal)} words` : `${fmt(words)} ${words === 1 ? 'word' : 'words'}`}</span>
          <span className="bkNum" title="Words written since the project was opened">{drafts.session < 0 ? '\u2212' : '+'}{fmt(Math.abs(drafts.session))} this sitting</span>
          <span className="bkDHint">{reading ? 'Press a sentence, or highlight words, to note something on them.' : DESK && tops.some(isBox) ? 'Shift+Enter: a new one after this. Ctrl+Enter: a new one above. Tab: the next. More in a grip\u2019s menu.' : 'Tab: the next row. Enter: a new paragraph. Highlight words to note something on them.'}</span>
        </footer>
      )}
      {pop && popMoment && (
        <NotePop
          key={`${pop.key}:${pop.start}:${pop.end}:${popFirst}`} at={pop} root={root} numbers={numbers} here={popNotes} first={popFirst} desk={DESK} hearts={DESK && reading} onAdd={addNote} onReact={react} onResolve={resolve} onDelete={erase} onClose={() => { setPop(null); setPopFirst(FIRST) }}
          pins={popPins.map(m => { const p = popPoints.find(x => x.point.id === m.plotpointId); return { mark: m, title: p?.title ?? 'A plotpoint not assigned here', look: p?.look ?? {} } })}
          free={popPoints.filter(p => !popPins.some(m => m.plotpointId === p.point.id))} onPin={p => void pinAt(p.point, pop.key, pop.start)} onUnpin={id => void marks.remove(id)}
        />
      )}
      {menu && <Menu at={menu.rect} root={root} items={wordsMenu(menu)} wide={250} label="These words" sticky={false} onClose={() => setMenu(null)} />}
      {offer && offered?.entry && offered.root && (
        <AssignOffer
          at={offer.rect} root={root} title={offered.entry.title.trim()} where={names.get(offered.root.id) ?? 'this chapter'} onClose={() => setOffer(null)}
          onAssign={() => { w.assignPlot(offer.id, offered.root!.id); setOffer(null) }} onNot={() => { setNotThese(prev => [...prev, `${offered.root!.id}:${offer.id}`]); setOffer(null) }}
        />
      )}
      {wrong && (
        <SpellPop
          at={wrong} root={root} onClose={() => setWrong(null)} onAdd={word => { setAdded(prev => [...prev, word]); setWrong(null) }}
          onPick={word => { const h = handles.current.get(wrong.key); if (h && h.body().slice(wrong.start, wrong.end) === wrong.word) { h.replace(wrong.start, wrong.end, word); h.focus(wrong.start + word.length) } setWrong(null) }}
        />
      )}
    </div>
    </MenuRoot.Provider>
  )
}
