import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CloseIcon, DraftIcon, GearIcon, NoteIcon, OutlineIcon, PlotIcon, SearchIcon } from '../../../icons'
import { DESK } from '../../../../deskSwitch'
import Desk, { type DeskTab } from '../desk/Desk'
import { TILE_OF, type DeskTabId } from '../desk/deskLayout'
import OutlineTab from '../desk/outline/OutlineTab'
import { useDeskState } from '../desk/useDeskState'
import { useStoppedAt } from '../desk/useStoppedAt'
import type { HistoryScope, WriterWorkspace } from '../useWriterWorkspace'
import type { ShelfTileId } from './arrangements'
import { isShown } from './columns'
import type { CutAsk } from './draft/cutText'
import { DraftsProvider, useDraftsHold } from './draft/DraftsProvider'
import DraftTile, { type DraftView, type ShowWords } from './draft/DraftTile'
import type { Sitting } from '../desk/draft/Sitting'
import { draftPage, projectText, textKey, textOf } from './draft/pages'
import { ownerOf, type Revision } from './scratch/revisions'
import ScratchTile from './scratch/ScratchTile'
import SettingsTile from './settings/SettingsTile'
import type { Found } from './search/searchShelf'
import ShelfSearch from './search/ShelfSearch'
import Meters from './Meters'
import { outlineIndex } from './plot/assigning'
import { AssignProvider } from './plot/assignTool'
import PlotTile from './plot/PlotTile'
import NotesTab, { type NoteAt } from '../desk/notes/NotesTab'
import ProjectTab from '../desk/project/ProjectTab'
import { useDraftView } from '../desk/draft/useDraftView'
import PlotTab from '../desk/plot/PlotTab'
import { makeEntry, type EntryKind } from '../desk/plot/addEntry'
import OutlineTile, { type OutlineTileProps } from './outline/OutlineTile'
import ShelfSave from './ShelfSave'
import ShelfTiles, { type ShelfTile } from './ShelfTiles'
import { plotlineBars, type ShelfBars } from './shelfBars'
import { useArrangement } from './useArrangement'
import { useShelfRequests } from './shelfRequests'

const METERS_H = 46
const BAR_H = 40
const PAD = 8
const WARN_H = 40
const RAIL_W = 32

// What Undo and Redo act on: the document the tile last used edits.
const SCOPE: Partial<Record<ShelfTileId, HistoryScope | 'draft'>> = { settings: 'settings', outline: 'outline', plot: 'plot', draft: 'draft' }

// The Outline beside the texts: a first lower level put under a node that is written in is not added empty, its text is offered to be cut into it.
function OutlineHere({ onCut, ...rest }: Omit<OutlineTileProps, 'onSplit'> & { onCut: (ask: CutAsk) => void }) {
  const drafts = useDraftsHold(), { w } = rest
  // (As a desk, the Outline is its tab: desk/outline/OutlineTab.tsx.)
  const Outline = DESK ? OutlineTab : OutlineTile
  return (
    <Outline
      {...rest}
      onSplit={(parentId, kind, counted, seriesId) => {
        const ix = outlineIndex(w.outlineNodes), node = parentId ? ix.byId.get(parentId) : undefined
        if (parentId && !node) return false
        const at = node ? textOf(ix, node) : projectText(ix), known = drafts.current.status(at.chapterId) === 'ready'
        if (!at.momentId || (known ? drafts.current.words(at.momentId) : counted) === 0) return false
        onCut({ ownerId: parentId, kind, seriesId })
        return true
      }}
    />
  )
}

// A text brought in (the desk, D10): it becomes the project's own text, and the splitter is asked for.
function BroughtIn({ w, text, onDone }: { w: WriterWorkspace; text: string; onDone: () => void }) {
  const drafts = useDraftsHold(), done = useRef(false)
  useEffect(() => {
    if (done.current) return
    done.current = true
    drafts.current.type(projectText(outlineIndex(w.outlineNodes)), text)
    void drafts.current.flush().then(onDone, onDone)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

// The project that is open: its title with search, Save and Close, under it its two bars, and its tiles (each project's arrangement of them kept as it was left). The ones put away are the square buttons at
// its left. As a desk (deskSwitch.ts; the Writer as a desk, D2) the same five are three sections that do not move: Project and Outline at the left, the
// Draft in the centre, Plot and Notes at the right (desk/Desk.tsx), and the project opens where the writing stopped (`resume`).
export default function OpenShelf({ w, width, height, pen, bars, onClose, onQuiet, resume = false, sitAsk, onSitTaken, onSat, bringIn = null, onBrought, children }: {
  w: WriterWorkspace
  width: number
  height: number
  pen: string
  bars: ShelfBars
  onClose: () => void
  // Only the Draft's page is to be seen: what is around the shelf steps aside.
  onQuiet: (on: boolean) => void
  // The desk: the caret is put back where the writing stopped (an opening that names a book or another part does not ask for it).
  resume?: boolean
  // The desk: a writing exercise of the Schedule is a timed sitting of the Draft (asked for here, taken by the Draft, and told of when it ends).
  sitAsk?: { prompt: string; minutes: number; item: NonNullable<Sitting['item']>; n: number } | null
  onSitTaken?: () => void
  onSat?: (item: NonNullable<Sitting['item']>, kept: boolean) => void
  // The desk: a text brought in as this new project (it is put in, and opens in the splitter).
  bringIn?: string | null
  onBrought?: () => void
  // What lies over the tiles (a timed exercise).
  children?: ReactNode
}) {
  const title = w.activeProject?.title ?? 'Project'
  const [warned, setWarned] = useState(w.warnings.length > 0)
  const room = { width: Math.max(0, width - RAIL_W - 3 * PAD), height: Math.max(0, height - METERS_H - BAR_H - (warned ? WARN_H : 0) - 2 * PAD) }
  const [last, setLast] = useState<ShelfTileId>('outline')
  const arrange = useArrangement(w.activeProjectId!, last)
  // A text being cut into rows, and the Draft's page alone (it then has the whole shelf).
  const [ask, setAsk] = useState<CutAsk | null>(null)
  const [quietOn, setQuietOn] = useState(false)
  const quiet = quietOn && (DESK || isShown(arrange.value, 'draft'))
  // The desk: its sections have the shelf's whole width under the bars; only the page folds its sides.
  const deskRoom = { width: Math.max(0, width), height: Math.max(0, height - METERS_H - BAR_H - (warned ? WARN_H : 0)) }
  const desk = useDeskState(w.activeProjectId!, deskRoom.width, quiet)
  // The desk: where the caret is is kept as it moves, and the project opens there (on the page already chosen when the text is on it, else on the text's own).
  const place = useStoppedAt(w.activeProjectId!, DESK)
  const resumed = useRef(false)
  // The caret put back where the writing stopped (false: nowhere to go back to).
  const goStopped = (): boolean => {
    const at = place.stoppedAt
    if (!at) return false
    const ix = outlineIndex(w.outlineNodes), key = at.nodeId ?? 'project'
    if (at.nodeId && !ix.byId.has(at.nodeId)) return false
    const page = draftPage(ix, w.pickedId)
    const onPage = at.nodeId ? page.rows.some(r => r.text && textKey(r.text) === key) : page.kind === 'project' || page.loose !== null
    if (!onPage) { if (!at.nodeId) return false; w.pickOutline(at.nodeId) }
    setWords(prev => ({ key, start: at.offset, end: at.offset, n: (prev?.n ?? 0) + 1 }))
    return true
  }
  useEffect(() => {
    if (!DESK || !resume || resumed.current || !place.loaded) return
    resumed.current = true
    goStopped()
  }, [place.loaded]) // eslint-disable-line react-hooks/exhaustive-deps
  // The counts hidden (the Project tab's switch, the Draft's View menu): the Outline's and the bars' go with them.
  const [dview] = useDraftView()
  const setQuiet = useCallback((on: boolean) => { onQuiet(on); setQuietOn(on) }, [onQuiet])
  // How the draft shows.
  const [view, setView] = useState<DraftView>('write')
  const [words, setWords] = useState<ShowWords | null>(null)
  const [jotted, setJotted] = useState<{ tab: 'notes' | 'revisions'; id?: string; n: number } | null>(null)
  // The desk: a node's editor asked for from the Draft (a container's menu): it opens in the Outline.
  const [editing, setEditing] = useState<{ id: string; n: number } | null>(null)
  const [searching, setSearching] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f') { e.preventDefault(); setSearching(true) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const live = useMemo<ShelfBars>(() => ({ ...bars, plotlines: plotlineBars(w.plotNodes) }), [bars, w.plotNodes])
  // A tile shown (and, while the Draft's page is alone, the rest come back for it).
  const show = (id: ShelfTileId) => {
    if (DESK) { desk.show(id); return }
    if (quiet && id !== 'draft') setQuiet(false)
    arrange.show(id)
  }
  const draftShown = DESK || isShown(arrange.value, 'draft')

  // What the tiles are given: a chapter opened from one of them is chosen, and its draft shows.
  const shelf: WriterWorkspace = { ...w, openChapter: id => { w.pickOutline(id); if (DESK || !draftShown) show('draft') } }
  const openPlot = (id: string) => {
    show('plot')
    const node = w.plotNodeById.get(id)
    if (node?.kind === 'plotpoint' && node.parentId) { w.focusPlotNode(node.parentId); w.highlightPlotpoint(id) } else w.focusPlotNode(id)
  }

  const reveal = show
  // (A tile asking for another, ST10: the Timeline and the Outline's Timeline.)
  useShelfRequests(r => { if ('plot' in r) openPlot(r.plot); else show(r.tile) })
  // Words of the draft, in their row, wherever it is.
  const openWords = (at: { momentId: string; start: number; end: number }) => {
    const owner = ownerOf(outlineIndex(w.outlineNodes), at.momentId)
    if (owner !== w.pickedId) w.pickOutline(owner)
    reveal('draft')
    setWords(prev => ({ key: owner ?? 'project', start: at.start, end: at.end, n: (prev?.n ?? 0) + 1 }))
  }
  const openRevision = (r: Revision) => {
    if (r.words) openWords(r.words)
    else if (r.plotId) openPlot(r.plotId)
    else if (r.outlineId) { w.pickOutline(r.outlineId); reveal(r.on === 'text' ? 'draft' : 'outline') }
  }
  // A note of the desk, opened where it is.
  const openNote = (n: NoteAt) => {
    if (n.words) openWords(n.words)
    else if (n.plotId) openPlot(n.plotId)
    else if (n.outlineId) { w.pickOutline(n.outlineId); reveal(n.phase === 'draft' ? 'draft' : 'outline') }
  }
  const openFound = (found: Found) => {
    setSearching(false)
    if (found.to === 'plot') openPlot(found.id)
    else if (found.to === 'outline') { w.pickOutline(found.id); reveal('outline') }
    else if (found.to === 'draft') openWords(found)
    else if (found.to === 'revision') openRevision(found.revision)
    else { reveal('scratch'); setJotted(prev => ({ tab: 'notes', id: found.id, n: (prev?.n ?? 0) + 1 })) }
  }

  // The desk (D7), assigning by checkboxes: the plotline whose editor is open in the Plot, and the book, arc or chapter whose editor is open in
  // the Outline. Each side has a tick on its rows for what the other is editing.
  const [ticking, setTicking] = useState<{ line: string | null; node: string | null }>({ line: null, node: null })
  const tickLine = useCallback((line: string | null) => setTicking(t => (t.line === line ? t : { ...t, line })), [])
  const tickNode = useCallback((node: string | null) => setTicking(t => (t.node === node ? t : { ...t, node })), [])
  // The desk: an entry of the plot made from words of the text (the Draft's menu): it goes to the first open spot, is assigned to the chapter the
  // words are in, and is shown in the Plot.
  const makeFromWords = async (kind: EntryKind, title: string, chapterId: string | null): Promise<string | null> => {
    const id = await makeEntry(shelf, kind, title)
    if (!id) return null
    if (chapterId) shelf.assignPlot(id, chapterId)
    openPlot(id)
    return id
  }

  const tiles: ShelfTile<ShelfTileId>[] = [
    { id: 'settings', title: 'Project settings', Icon: GearIcon, body: () => (DESK
      ? <ProjectTab w={shelf} stoppedAt={place.stoppedAt} next={place.next} onNext={place.setNext} onContinue={() => { if (goStopped()) show('draft') }} onNotes={() => show('scratch')} onOutline={() => show('outline')} onWords={openWords} onGone={onClose} />
      : <SettingsTile w={shelf} onGone={onClose} onPlot={openPlot} />) },
    { id: 'outline', title: 'Outline', Icon: OutlineIcon, body: () => <OutlineHere w={shelf} onPlot={openPlot} edit={editing} tickLine={ticking.line} onEditing={tickNode} onCut={next => { setAsk(next); if (DESK || !draftShown) show('draft') }} /> },
    { id: 'plot', title: 'Plot', Icon: PlotIcon, body: () => (DESK ? <PlotTab w={shelf} tickNode={ticking.node} onLine={tickLine} /> : <PlotTile w={shelf} />) },
    { id: 'draft', title: 'Draft', Icon: DraftIcon, body: () => <DraftTile w={shelf} onPlot={openPlot} ask={ask} onAsk={setAsk} quiet={quiet} onQuiet={setQuiet} view={view} onView={setView} pen={pen} show={words} onPlace={DESK ? (key, offset) => place.note(key === 'project' ? null : key, offset) : undefined} onEdit={DESK ? id => { show('outline'); setEditing(prev => ({ id, n: (prev?.n ?? 0) + 1 })) } : undefined} next={place.next} onNext={place.setNext} sitAsk={sitAsk} onSitTaken={onSitTaken} onSat={onSat} onMake={DESK ? makeFromWords : undefined} /> },
    { id: 'scratch', title: 'Scratchpad', Icon: NoteIcon, body: () => (DESK ? <NotesTab w={shelf} onOpen={openNote} show={jotted} /> : <ScratchTile w={shelf} onOpen={openRevision} show={jotted} />) },
  ]
  const away = tiles.filter(t => !isShown(arrange.value, t.id))
  // The desk's tabs are the same tiles under the desk's names.
  const tileOf = (id: ShelfTileId) => tiles.find(t => t.id === id)!
  const tab = (id: DeskTabId, title: string): DeskTab => ({ id, title, Icon: tileOf(TILE_OF[id]).Icon, body: tileOf(TILE_OF[id]).body })

  return (
    <DraftsProvider w={w}>
    <AssignProvider w={w}>
    <div className={DESK && !dview.counts ? 'bkOpen bkOpen--nocounts' : 'bkOpen'} data-level="project">
      {DESK && bringIn && <BroughtIn w={w} text={bringIn} onDone={() => { onBrought?.(); setAsk({ ownerId: null, kind: 'chapter', headings: true }); show('draft') }} />}
      <div className="bkBar">
        <button type="button" className="bkBarName" title="Project settings" aria-label={`${title}: project settings`} onClick={() => show('settings')}>{title}</button>
        <span className="bkBarPen">{pen}</span>
        <span className="bkBarSpace" />
        <button type="button" className="bkIcon" aria-expanded={searching} aria-label="Search the project" title="Search the project (Ctrl+Shift+F)" onClick={() => setSearching(s => !s)}><SearchIcon size={16} /></button>
        <ShelfSave w={w} scope={SCOPE[last]} />
        <button type="button" className="bkIcon bkBarClose" aria-label="Close the project" title="Close the project" onClick={onClose}><CloseIcon size={18} /></button>
      </div>
      {/* Under the title line: the draft's progress and the plot's plotlines. */}
      <Meters bars={live} projectHue={w.projectHue} onDraft={() => show('draft')} onPlot={() => show('plot')} />
      {/* A part of the project's file that could not be read (it is kept beside the file): said once, above the tiles. */}
      {warned && <div className="bkWarn" role="alert"><p>{w.warnings.join(' ')}</p><button type="button" className="bkIcon" aria-label="Close this notice" title="Close" onClick={() => setWarned(false)}><CloseIcon size={14} /></button></div>}
      {DESK ? (
        <div className="bkWork bkWork--desk">
          <Desk
            width={deskRoom.width} height={deskRoom.height} fold={quiet}
            tabs={{ left: [tab('project', 'Project'), tab('outline', 'Outline')], right: [tab('plot', 'Plot'), tab('notes', 'Notes')] }}
            active={{ left: desk.layout.left, right: desk.layout.right }} lw={desk.layout.lw} rw={desk.layout.rw} wide={desk.wide} drawer={desk.drawer}
            draft={tileOf('draft').body} onTab={desk.setTab} onWidth={desk.setWidth} onWide={desk.setWide} onDrawer={desk.setDrawer}
            onUse={part => setLast(part === 'draft' ? 'draft' : TILE_OF[part as DeskTabId])}
          />
          {searching && <ShelfSearch w={shelf} onOpen={openFound} onClose={() => setSearching(false)} />}
          {children}
        </div>
      ) : (
      <div className="bkWork">
        <div className="bkRail" role="group" aria-label="Hidden components">
          {away.map(t => <button key={t.id} type="button" className="bkRailBtn" aria-label={`Open ${t.title}`} title={t.title} onClick={() => show(t.id)}><t.Icon size={18} /></button>)}
        </div>
        <div className="bkStage">
          <ShelfTiles
            tiles={tiles} arrangement={arrange.value} width={room.width} height={room.height} whole={quiet ? 'draft' : null}
            onChange={arrange.set} onHide={id => { if (quiet) setQuiet(false); arrange.hide(id) }} onFocusTile={id => setLast(id as ShelfTileId)}
          >
            <p className="bkNote">Every component is put away. Open one from the buttons on the left.</p>
          </ShelfTiles>
        </div>
        {searching && <ShelfSearch w={shelf} onOpen={openFound} onClose={() => setSearching(false)} />}
        {children}
      </div>
      )}
    </div>
    </AssignProvider>
    </DraftsProvider>
  )
}
