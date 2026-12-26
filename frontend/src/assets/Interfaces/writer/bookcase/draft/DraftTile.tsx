import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { arrangeDrafts } from '../../../../../api/draftFetch'
import { analyseDraft, lineHints, tellRanges, type DraftAnalysis } from '../../../../../lib/draftAnalysis'
import type { DraftMark } from '../../../../../api/marksApi'
import type { OutlineNodeKind, PlotNode } from '../../../../../api/types'
import { chapterGoal, wordGoals } from '../../../../../lib/wordGoals'
import { BookOpenIcon, CloseIcon, DraftIcon, FocusIcon, HighlighterIcon, MoonIcon, PageIcon, PauseIcon, PlayIcon, PlotIcon, SceneBreakIcon, SearchIcon, SpeakIcon, SplitParagraphIcon, SunIcon } from '../../../../icons'
import BookScope from '../../BookScope'
import { placementsOf } from '../../plotPlacement'
import { formatVars } from '../../previewFormat'
import { sentenceRanges } from '../../sentences'
import { useStoredState } from '../../storage'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { usedLevels } from '../outline/levels'
import { chaptersOf, relevantLines, takes } from '../plot/assigning'
import { placeName, useAssigning } from '../plot/assignTool'
import { nodeLook } from '../plot/plotLook'
import { underPointer } from '../underPointer'
import { cutLevels, cutText, putBack, type Cut, type CutAsk } from './cutText'
import Analysis, { type HintLine, type TellAt } from './Analysis'
import { useDraftsHere, useDraftsHold, useShelfMarks } from './DraftsProvider'
import DraftRow, { type RowDesk, type RowLine, type RowPoint } from './DraftRow'
import type { Chosen, EditorHandle } from './editor/createEditor'
import type { ParagraphStyle } from './editor/text'
import FindBar from './FindBar'
import { replaceAll } from './findText'
import { sentencesOf } from './MarkedText'
import NotePop, { type AddKind, type PoppedWords } from './NotePop'
import { pageFormat } from './pageFormat'
import { useRecordRead } from '../../schedule/useRecordRead'
import { footnoteNumbers, touches, wholeWords, type Passage } from './passages'
import { draftPage, projectText, rowNames, textKey, textOf, type DraftRow as Row } from './pages'
import ReadPage, { type ReadHandle, type ReadRow } from './ReadPage'
import { usePlotBeside } from './usePlotBeside'
import SpellPop, { type Misspelling } from './spell/SpellPop'
import { ownWords, wordAt } from './spell/words'
import Splitter from './Splitter'
import { useAloud } from './useAloud'
import { useFind } from './useFind'
import { useKeepPlace } from './useKeepPlace'
import './draft.scss'

const NO_MARKS: DraftMark[] = [], NO_NOTES: Passage[] = [], NO_POINTS: RowPoint[] = [], NO_LINES: RowLine[] = [], NO_PLACES: Array<{ key: string; name: string }> = []
const STYLES: Array<[ParagraphStyle, string]> = [['body', 'Paragraph'], ['heading', 'Heading'], ['quote', 'Quotation']]
const fmt = (n: number) => n.toLocaleString('en-US')
const why = (err: unknown, otherwise: string) => (err instanceof Error && err.message ? err.message : otherwise)
// How the draft shows: to be written, or read as a page of a book, as a manuscript, or aloud.
export type DraftView = 'write' | 'book' | 'manuscript' | 'aloud'
const VIEWS: Array<[DraftView, string, typeof DraftIcon]> = [['write', 'Write', DraftIcon], ['book', 'Book page', BookOpenIcon], ['manuscript', 'Manuscript', PageIcon], ['aloud', 'Read aloud', SpeakIcon]]
const SPEEDS = [0.75, 1, 1.25, 1.5]
// Words asked for from elsewhere (a revision, the search): the text's key on the page and where in it. `n` goes up with each asking.
export interface ShowWords { key: string; start: number; end: number; n: number }
interface Said { text: string; undo?: { label: string; run: () => void } }

// The Draft tile: the text of what the Outline has chosen, on one page. A book has its chapters as headings, a chapter its acts, scenes and moments as rows, and
// the words are in the lowest of them; before there is a book it is the project's own text. Beside the rows are their plotlines and plotpoints. `ask`: a text to
// be cut into rows (asked for here, or by the Outline when a level is added to a node already written in).
export default function DraftTile({ w, onPlot, ask, onAsk, quiet, onQuiet, view: chosenView, onView, show, onPlace }: {
  w: WriterWorkspace
  onPlot: (id: string) => void
  ask: CutAsk | null
  onAsk: (ask: CutAsk | null) => void
  // Only the page: the tile has the whole shelf, and nothing is beside the text.
  quiet: boolean
  onQuiet: (on: boolean) => void
  view: DraftView
  onView: (view: DraftView) => void
  show: ShowWords | null
  // The desk (D2): told where the caret is (the text's key and how far into it), so that the project opens where the writing stopped.
  onPlace?: (key: string, offset: number) => void
}) {
  const assign = useAssigning()!, ix = assign.index
  const drafts = useDraftsHere(), hold = useDraftsHold()
  const root = useRef<HTMLDivElement>(null)
  const settings = w.activeProject?.settings
  const { marks, flags, byText } = useShelfMarks()
  const view = chosenView, reading = view !== 'write'
  const [plotColumn, setPlotColumn] = useStoredState('scriblr.writer.bookcase.plotColumn', true)
  const side = plotColumn && !quiet && !reading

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

  // ---- spelling: what the writer made up is right
  const [added, setAdded] = useStoredState<string[]>('scriblr.writer.dictionary', [])
  const titles = useMemo(() => w.plotNodes.filter(n => n.kind === 'plotline' || n.kind === 'place').map(n => n.title).join('\n'), [w.plotNodes])
  const spells = settings?.spelling !== false
  const own = useMemo(() => (spells ? ownWords(titles.split('\n'), added) : null), [spells, titles, added])
  const [wrong, setWrong] = useState<Misspelling | null>(null)

  // ---- the editors
  const handles = useRef(new Map<string, EditorHandle>())
  const [awake, setAwake] = useState<ReadonlySet<string>>(new Set())
  const wanted = useRef<{ key: string; run: (h: EditorHandle) => void } | null>(null)
  const last = useRef<{ key: string; at: Chosen } | null>(null)
  const [style, setStyle] = useState<ParagraphStyle | null>(null)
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
  const bring = (key: string, from: number, to?: number) => reading ? reader.current?.show(key, from) : withEditor(key, h => {
    // (A place kept from before the text was changed elsewhere may be past its end.)
    const size = h.body().length, start = Math.min(from, size), end = to === undefined ? undefined : Math.min(to, size)
    const paper = h.view.dom.closest<HTMLElement>('.bkPaper'), top = h.topOf(start)
    if (paper && top !== null) paper.scrollTop += top - paper.getBoundingClientRect().top - paper.clientHeight * 0.35
    if (end !== undefined) h.select(start, end)
  })
  const rowOf = (key: string) => texts.find(r => textKey(r.text!) === key)

  const [said, setSaid] = useState<Said | null>(null)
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
  const popAt = pop && rowOf(pop.key)
  const popMoment = popAt?.text?.momentId ?? null
  const popPins = pop && popMoment ? (marksOf.get(popMoment) ?? []).filter(m => m.kind === 'pin' && !m.stale && touches(m, pop.start, pop.end)) : []
  const popPoints = (popAt?.node && !popAt.loose && points.get(popAt.node.id)) || NO_POINTS
  const popNotes = pop && popMoment ? (byText.get(popMoment) ?? []).filter(p => touches(p, pop.start, pop.end)) : []
  // (What is typed is saved first, so the words are counted in what the server has.)
  const onWords = async (run: (at: { chapterId: string; momentId: string; start: number; end: number }) => Promise<unknown>) => {
    if (!pop) return
    await Promise.all([hold.current.flush(), w.saveNow()])
    const at = now.current.rowOf(pop.key)?.text
    if (at?.momentId) await run({ chapterId: at.chapterId || at.momentId, momentId: at.momentId, start: pop.start, end: pop.end })
  }
  const addNote = (kind: AddKind, words: string) => {
    void onWords(at => (kind === 'note' || kind === 'footnote' ? marks.add({ kind, ...at, text: words }) : flags.add({ scope: 'passage', type: kind, note: words, ...at })))
    setPop(null)
    setSaid({ text: kind === 'footnote' ? 'Footnote added. Its words are at the foot when the page is read, and in exports.' : 'Added. It is in the Scratchpad too.' })
  }
  const react = (value: number) => {
    const old = popNotes.find(p => p.kind === 'reaction')
    void (async () => { if (value === 0) { if (old) await marks.remove(old.id) } else if (old) await marks.patch(old.id, { value }); else await onWords(at => marks.add({ kind: 'reaction', ...at, value })) })()
  }
  const resolve = (p: Passage) => { void (p.kind === 'flag' ? flags.resolve(p.id, '') : marks.patch(p.id, { resolved: true })) }
  const erase = (p: Passage) => { void (p.kind === 'flag' ? flags.remove(p.id) : marks.remove(p.id)) }
  // Highlighted with the pointer, the popup opens when it is let go; with the keys, by the button or Ctrl+M.
  const letGo = () => setTimeout(() => { const at = last.current; if (!at || reading) return; const s = handles.current.get(at.key)?.selection(); if (s && s.end > s.start) popHere() }, 0)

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
  const [speed, setSpeed] = useStoredState('scriblr.writer.bookcase.aloudSpeed', 1)
  const readRows = useMemo<ReadRow[]>(() => (reading ? rows : []).flatMap(r => {
    const head = r.loose ? null : r.node?.kind === 'chapter' ? 'chapter' as const : r.node?.kind === 'act' ? 'act' as const : null
    return head || r.text ? [{ key: `${r.node?.id ?? 'project'}${r.loose ? ':loose' : ''}`, head, name: r.node ? names.get(r.node.id) ?? '' : '', title: r.node?.title.trim() ?? '', text: r.text ? { name: textKey(r.text), body: drafts.body(r.text.momentId) } : null }] : []
  }), [reading, rows, names, drafts])
  const spokenList = useMemo(() => (view === 'aloud' ? readRows : []).flatMap(r => (r.text ? sentencesOf(r.text.body).map(s => ({ key: r.text!.name, start: s.start, text: r.text!.body.slice(s.start, s.end) })) : [])), [view, readRows])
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
  const fresh = { w, ix, rowOf, texts, pinAt, joinLoose, onPlot, onPlace, bring, marks, smart: settings?.smartTyping !== false, onAsk, used, popHere, notesOn: (key: string, id: string) => (byText.get(rowOf(key)?.text?.momentId ?? '') ?? []).find(p => p.id === id) }
  const now = useRef(fresh)
  now.current = fresh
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
      const list = now.current.texts, to = list[list.findIndex(r => textKey(r.text!) === key) + by]
      if (to) withEditor(textKey(to.text!), h => h.focus(by > 0 ? 'start' : 'end'))
    },
    chosen: (key, at) => { last.current = { key, at }; setStyle(handles.current.get(key)?.style() ?? null); setWrong(null); setPop(null); looked(); now.current.onPlace?.(key, at.start) },
    find: () => setFinding(true),
    mark: (key, id, rect) => {
      const h = handles.current.get(key), at = h && wordAt(h.body(), h.selection().start)
      if (id === 'spell') { if (at) setWrong({ key, ...at, rect }); return }
      const p = now.current.notesOn(key, id), here = h?.drawn('marks').find(r => r.id === id) ?? p
      // (After the click has moved the caret.)
      if (h && p && here) setTimeout(() => setPop({ key, start: here.start, end: here.end, text: h.body().slice(here.start, here.end), rect }), 0)
    },
    smart: () => now.current.smart,
    note: () => now.current.popHere(),
    openPlot: id => now.current.onPlot(id),
    eye: (pointId, placementId) => now.current.w.cyclePlotAwareness(pointId, placementId),
    pin: (point, key) => { void now.current.pinAt(point, key, last.current?.key === key ? last.current.at.start : 0) },
    unpin: id => { void now.current.marks.remove(id) },
    // (Where it is now, which typing may have moved.)
    show: (key, mark) => { const at = handles.current.get(key)?.drawn('marks').find(r => r.id === mark.id) ?? mark; now.current.bring(key, at.start, at.end) },
    cut: ownerId => now.current.onAsk({ ownerId, kind: cutLevels(now.current.ix, ownerId, now.current.used)[0] }),
    join: (ownerId, to) => { void now.current.joinLoose(ownerId, to) },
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
  const focusHere = useCallback((e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'm' && root.current?.contains(document.activeElement)) { e.preventDefault(); now.current.popHere() } }, [])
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

  return (
    <div ref={root} className={quiet ? 'bkDraft bkDraft--quiet' : 'bkDraft'}>
      {!ask && page.kind !== 'none' && (
        <div className="bkDTools bkTools" role="group" aria-label="The draft">
          <div className="bkSeg" role="group" aria-label="How the draft shows">{VIEWS.map(([id, label, Icon]) => <button key={id} type="button" aria-pressed={view === id} aria-label={label} title={label} onClick={() => onView(id)}><Icon size={14} /></button>)}</div>
          {view === 'aloud' && (
            <>
              <button type="button" className="bkBtn bkBtn--main" disabled={!aloud.can || spokenList.length === 0} title={aloud.can ? undefined : 'This computer has no voice to read with'} onClick={aloud.toggle}>{aloud.on ? <PauseIcon size={14} /> : <PlayIcon size={14} />} {aloud.on ? 'Pause' : aloud.at !== null ? 'Go on' : 'Read from the start'}</button>
              <select aria-label="How fast" title="How fast" value={speed} onChange={e => setSpeed(Number(e.target.value))}>{SPEEDS.map(s => <option key={s} value={s}>{s === 1 ? 'Normal speed' : `${s} times`}</option>)}</select>
            </>
          )}
          {reading && <><span className="bkGrow" /><button type="button" className="bkIcon" aria-pressed={nightPage} aria-label="Night page" title={nightPage ? 'Use the day page' : 'Use the night page'} onClick={() => setNightPage(!nightPage)}>{nightPage ? <MoonIcon size={14} /> : <SunIcon size={14} />}</button></>}
          {!reading && <><select aria-label="What this paragraph is" title="What this paragraph is" value={style ?? 'body'} disabled={style === null} onChange={e => editor()?.setStyle(e.target.value as ParagraphStyle)}>{STYLES.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select>
          <button type="button" className="bkIcon" aria-label="Add a scene break" title="Add a scene break (or type ***)" disabled={style === null} onMouseDown={e => e.preventDefault()} onClick={() => editor()?.addBreak()}><SceneBreakIcon size={14} /></button>
          <button type="button" className="bkIcon" aria-label="Notes on these words" title="Notes on these words (Ctrl+M)" disabled={style === null} onMouseDown={e => e.preventDefault()} onClick={popHere}><HighlighterIcon size={14} /></button>
          <span className="bkGrow" /></>}
          {alone && !reading && <button type="button" className="bkIcon" aria-label="Cut this text into rows" title={blank ? 'Write something first, then it can be cut into rows' : 'Cut this text into rows'} disabled={blank} onClick={() => desk.current!.cut(alone.ownerId)}><SplitParagraphIcon size={14} /></button>}
          {!quiet && !reading && <button type="button" className="bkIcon" aria-pressed={plotColumn} aria-label="Plotlines and plotpoints beside the text" title="Plotlines and plotpoints beside the text" onClick={() => setPlotColumn(!plotColumn)}><PlotIcon size={14} /></button>}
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
        <div ref={paper} className={`bkPaper${reading && !ask ? (nightPage ? ' bkPaper--night' : ' bkPaper--day') : ''}`} style={formatVars(pageFormat(settings, book)) as CSSProperties} onScroll={() => { setWrong(null); setPop(null); looked() }} onPointerUp={letGo}>
          {ask && cutReady && cutAt && (
            <Splitter
              key={ask.ownerId ?? 'project'} title={cutOf ? placeName(ix, cutOf) : 'The project\u2019s draft'} body={drafts.body(cutAt.momentId)} kinds={cutLevels(ix, ask.ownerId, used)} first={ask.kind}
              busy={busy} error={problem} onCut={(kind, cuts) => void cutIt(kind, cuts)} onClose={() => { setProblem(null); onAsk(null) }}
            />
          )}
          {ask && !(cutReady && cutAt) && <div className="bkSheet"><p role="status">{drafts.error ?? 'Reading the text\u2026'}</p><div><button type="button" className="bkBtn" onClick={() => onAsk(null)}><CloseIcon size={14} /> Not now</button></div></div>}
          {!ask && reading && (page.kind === 'none' ? <div className="bkSheet">{choose}</div> : (
            <ReadPage
              ref={reader} rows={readRows} look={view as 'book' | 'manuscript' | 'aloud'} notes={key => byText.get(keyMoment(key)) ?? NO_NOTES} numbers={numbers} found={key => find.drawn(key)?.ranges} spoken={spoken}
              onWords={at => { if (view === 'aloud' && aloud.on) return; const body = drafts.body(rowOf(at.key)?.text?.momentId ?? null), s = wholeWords(body, at.start, at.end); setPop({ ...at, ...s, text: body.slice(s.start, s.end) }) }} onResolve={resolve}
            />
          ))}
          {!ask && !reading && (
            <div className={side ? 'bkSheet bkSheet--side' : 'bkSheet'}>
              {page.kind === 'none' && choose}
              {drafts.error && <div role="alert"><p>{drafts.error}</p><button type="button" className="bkBtn" onClick={() => needs.split(' ').forEach(id => drafts.reload(id))}>Try again</button></div>}
              {rows.map(r => {
                const key = r.text ? textKey(r.text) : null, id = r.text?.momentId ?? null, node = r.loose ? null : r.node
                return (
                  <DraftRow
                    key={`${r.node?.id ?? 'project'}${r.loose ? ':loose' : ''}`} row={r} name={r.node ? names.get(r.node.id) ?? '' : ''} title={r.node?.title.trim() ?? ''} textName={key} status={!r.text ? undefined : id === null ? 'ready' : drafts.status(r.text.chapterId) ?? 'loading'}
                    saved={drafts.saved(id)} empty={!drafts.body(id).trim()} version={drafts.version(id)} awake={key !== null && awake.has(key)} desk={desk.current!} marks={(id && marksOf.get(id)) || NO_MARKS} notes={(id && byText.get(id)) || NO_NOTES} feet={(id && feetOf.get(id)) || ''}
                    points={(node && points.get(node.id)) || NO_POINTS} lines={(node && lines.get(node.id)) || NO_LINES} side={side && node !== null}
                    found={key ? find.drawn(key) : null} look={key ? lookOf(key, drafts.body(id)) : null} own={own} chosen={inside && node?.id === pickedId} places={r.loose ? places : NO_PLACES}
                  />
                )
              })}
              {!quiet && page.kind !== 'none' && words > 0 && (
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
      {!ask && page.kind !== 'none' && (
        <footer className="bkDFoot"><b className="bkClip">{page.of ? placeName(ix, page.of) : 'The project\u2019s draft'}</b>
          <span className="bkNum">{goal ? `${fmt(words)} of ${fmt(goal)} words` : `${fmt(words)} ${words === 1 ? 'word' : 'words'}`}</span>
          <span className="bkNum" title="Words written since the project was opened">{drafts.session < 0 ? '\u2212' : '+'}{fmt(Math.abs(drafts.session))} this sitting</span>
          <span className="bkDHint">{reading ? 'Press a sentence, or highlight words, to note something on them.' : 'Tab: the next row. Enter: a new paragraph. Highlight words to note something on them.'}</span>
        </footer>
      )}
      {pop && popMoment && (
        <NotePop
          key={`${pop.key}:${pop.start}:${pop.end}`} at={pop} root={root} numbers={numbers} here={popNotes} onAdd={addNote} onReact={react} onResolve={resolve} onDelete={erase} onClose={() => setPop(null)}
          pins={popPins.map(m => { const p = popPoints.find(x => x.point.id === m.plotpointId); return { mark: m, title: p?.title ?? 'A plotpoint not assigned here', look: p?.look ?? {} } })}
          free={popPoints.filter(p => !popPins.some(m => m.plotpointId === p.point.id))} onPin={p => void pinAt(p.point, pop.key, pop.start)} onUnpin={id => void marks.remove(id)}
        />
      )}
      {wrong && (
        <SpellPop
          at={wrong} root={root} onClose={() => setWrong(null)} onAdd={word => { setAdded(prev => [...prev, word]); setWrong(null) }}
          onPick={word => { const h = handles.current.get(wrong.key); if (h && h.body().slice(wrong.start, wrong.end) === wrong.word) { h.replace(wrong.start, wrong.end, word); h.focus(wrong.start + word.length) } setWrong(null) }}
        />
      )}
    </div>
  )
}
