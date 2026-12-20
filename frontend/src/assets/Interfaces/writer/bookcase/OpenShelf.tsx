import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { PlanItem } from '../../../../lib/facets'
import { CloseIcon, DraftIcon, GearIcon, NoteIcon, OutlineIcon, PlotIcon, PlusIcon, SearchIcon, TrashIcon } from '../../../icons'
import type { HistoryScope, WriterWorkspace } from '../useWriterWorkspace'
import { ARRANGEMENTS, type ShelfTileId } from './arrangements'
import { isShown, type Arrangement } from './columns'
import type { CutAsk } from './draft/cutText'
import { DraftsProvider, useDraftsHold } from './draft/DraftsProvider'
import DraftTile, { type DraftView, type ShowWords } from './draft/DraftTile'
import { projectText, textOf } from './draft/pages'
import { ownerOf, type Revision } from './scratch/revisions'
import ScratchTile from './scratch/ScratchTile'
import SettingsTile from './settings/SettingsTile'
import type { Found } from './search/searchShelf'
import ShelfSearch from './search/ShelfSearch'
import Meters from './Meters'
import { outlineIndex } from './plot/assigning'
import { AssignProvider } from './plot/assignTool'
import PlotTile from './plot/PlotTile'
import OutlineTile, { type OutlineTileProps } from './outline/OutlineTile'
import ShelfSave from './ShelfSave'
import ShelfTiles, { type ShelfTile } from './ShelfTiles'
import { plotlineBars, type ShelfBars } from './shelfBars'
import { useArrangement } from './useArrangement'

const METERS_H = 46
const BAR_H = 40
// Under this width the bar's tools go on a second line, so the title and Close always show.
const SLIM_UNDER = 700
const SLIM_H = 78
const PAD = 8
const WARN_H = 40
const RAIL_W = 32

// What Undo and Redo act on: the document the tile last used edits.
const SCOPE: Partial<Record<ShelfTileId, HistoryScope | 'draft'>> = { settings: 'settings', outline: 'outline', plot: 'plot', draft: 'draft' }

// The Outline beside the texts: a first lower level put under a node that is written in is not added empty, its text is offered to be cut into it.
function OutlineHere({ onCut, ...rest }: Omit<OutlineTileProps, 'onSplit'> & { onCut: (ask: CutAsk) => void }) {
  const drafts = useDraftsHold(), { w } = rest
  return (
    <OutlineTile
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

// The project that is open: its two bars, its title with the arrangements, Save and Close, and its tiles. The ones put away are the square buttons at
// its left.
export default function OpenShelf({ w, width, height, pen, bars, onClose, onQuiet, onExercise, children }: {
  w: WriterWorkspace
  width: number
  height: number
  pen: string
  bars: ShelfBars
  onClose: () => void
  // Only the Draft's page is to be seen: what is around the shelf steps aside.
  onQuiet: (on: boolean) => void
  // A timed exercise of the project's, started from its settings.
  onExercise?: (item: PlanItem) => void
  // What lies over the tiles (a timed exercise).
  children?: ReactNode
}) {
  const title = w.activeProject?.title ?? 'Project'
  const slim = width < SLIM_UNDER
  const [warned, setWarned] = useState(w.warnings.length > 0)
  const room = { width: Math.max(0, width - RAIL_W - 3 * PAD), height: Math.max(0, height - METERS_H - (slim ? SLIM_H : BAR_H) - (warned ? WARN_H : 0) - 2 * PAD) }
  const [last, setLast] = useState<ShelfTileId>('outline')
  const arrange = useArrangement(w.activeProjectId!, room.width, last)
  const [whole, setWhole] = useState<string | null>(null)
  // A text being cut into rows, and the Draft's page alone (with the tile that was whole before it).
  const [ask, setAsk] = useState<CutAsk | null>(null)
  const [quietOver, setQuietOver] = useState<{ whole: string | null } | null>(null)
  const quiet = quietOver !== null && whole === 'draft'
  const setQuiet = useCallback((on: boolean) => {
    onQuiet(on)
    if (on) { setQuietOver({ whole }); setWhole('draft') } else { setWhole(quietOver?.whole ?? null); setQuietOver(null) }
  }, [onQuiet, whole, quietOver])
  // How the draft shows: the arrangements Drafting and Reading say it too.
  const [view, setView] = useState<DraftView>('write')
  const [words, setWords] = useState<ShowWords | null>(null)
  const [jotted, setJotted] = useState<{ tab: 'notes' | 'revisions'; id?: string; n: number } | null>(null)
  const [searching, setSearching] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f') { e.preventDefault(); setSearching(true) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const setWholeTile = (id: string | null) => { if (quiet) setQuiet(false); else setWhole(id) }
  const live = useMemo<ShelfBars>(() => ({ ...bars, plotlines: plotlineBars(w.plotNodes) }), [bars, w.plotNodes])
  const show = (id: ShelfTileId) => { setWhole(null); arrange.open(id) }
  const apply = (value: Arrangement) => { setWhole(null); arrange.set(value) }

  // What the tiles are given: a chapter opened from one of them is chosen, and its draft shows.
  const shelf: WriterWorkspace = { ...w, openChapter: id => { w.pickOutline(id); if (!isShown(arrange.value, 'draft')) show('draft') } }
  const openPlot = (id: string) => {
    if (!isShown(arrange.value, 'plot')) { setWhole(null); arrange.show('plot') }
    const node = w.plotNodeById.get(id)
    if (quiet) setQuiet(false)
    if (node?.kind === 'plotpoint' && node.parentId) { w.focusPlotNode(node.parentId); w.highlightPlotpoint(id) } else w.focusPlotNode(id)
  }

  const reveal = (id: ShelfTileId) => { if (!isShown(arrange.value, id)) show(id); else if (whole && whole !== id) setWhole(null) }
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
  const openFound = (found: Found) => {
    setSearching(false)
    if (found.to === 'plot') openPlot(found.id)
    else if (found.to === 'outline') { w.pickOutline(found.id); reveal('outline') }
    else if (found.to === 'draft') openWords(found)
    else if (found.to === 'revision') openRevision(found.revision)
    else { reveal('scratch'); setJotted(prev => ({ tab: 'notes', id: found.id, n: (prev?.n ?? 0) + 1 })) }
  }

  const tiles: ShelfTile<ShelfTileId>[] = [
    { id: 'settings', title: 'Project settings', Icon: GearIcon, body: mode => <SettingsTile w={shelf} mode={mode} onExercise={onExercise} onGone={onClose} /> },
    { id: 'outline', title: 'Outline', Icon: OutlineIcon, body: mode => <OutlineHere w={shelf} mode={mode} onPlot={openPlot} onCut={next => { setAsk(next); if (!isShown(arrange.value, 'draft')) show('draft') }} /> },
    { id: 'plot', title: 'Plot', Icon: PlotIcon, body: mode => <PlotTile w={shelf} mode={mode} /> },
    { id: 'draft', title: 'Draft', Icon: DraftIcon, body: mode => <DraftTile w={shelf} mode={mode} onPlot={openPlot} ask={ask} onAsk={setAsk} quiet={quiet} onQuiet={setQuiet} view={view} onView={setView} show={words} /> },
    { id: 'scratch', title: 'Scratchpad', Icon: NoteIcon, body: mode => <ScratchTile w={shelf} mode={mode} onOpen={openRevision} show={jotted} /> },
  ]
  const away = tiles.filter(t => !isShown(arrange.value, t.id))

  return (
    <DraftsProvider w={w}>
    <AssignProvider w={w}>
    <div className="bkOpen" data-level="project">
      <Meters bars={live} projectHue={w.projectHue} onDraft={() => show('draft')} onPlot={() => show('plot')} />
      <div className={slim ? 'bkBar bkBar--slim' : 'bkBar'}>
        <button type="button" className="bkBarName" title="Project settings" aria-label={`${title}: project settings`} onClick={() => show('settings')}>{title}</button>
        <span className="bkBarPen">{pen}</span>
        <span className="bkBarSpace" />
        <div className="bkSeg" role="group" aria-label="Arrangements">
          {ARRANGEMENTS.map(a => <button key={a.name} type="button" onClick={() => { apply(a.value); if (a.name === 'Reading') setView('book'); else if (a.name === 'Drafting') setView('write') }}>{a.name}</button>)}
          {arrange.mine.map(a => (
            <span key={a.name} className="bkSegOwn">
              <button type="button" onClick={() => apply(a.value)}>{a.name}</button>
              <button type="button" className="bkSegDrop" aria-label={`Delete the arrangement ${a.name}`} title="Delete this arrangement" onClick={() => arrange.forget(a.name)}><TrashIcon size={12} /></button>
            </span>
          ))}
          <button type="button" aria-label="Save this arrangement" title="Save this arrangement" onClick={arrange.keep}><PlusIcon size={14} /></button>
        </div>
        <button type="button" className="bkIcon" aria-expanded={searching} aria-label="Search the project" title="Search the project (Ctrl+Shift+F)" onClick={() => setSearching(s => !s)}><SearchIcon size={16} /></button>
        <ShelfSave w={w} scope={SCOPE[last]} />
        <button type="button" className="bkIcon bkBarClose" aria-label="Close the project" title="Close the project" onClick={onClose}><CloseIcon size={18} /></button>
      </div>
      {/* A part of the project's file that could not be read (it is kept beside the file): said once, above the tiles. */}
      {warned && <div className="bkWarn" role="alert"><p>{w.warnings.join(' ')}</p><button type="button" className="bkIcon" aria-label="Close this notice" title="Close" onClick={() => setWarned(false)}><CloseIcon size={14} /></button></div>}
      <div className="bkWork">
        <div className="bkRail" role="group" aria-label="Hidden components">
          {away.map(t => <button key={t.id} type="button" className="bkRailBtn" aria-label={`Open ${t.title}`} title={t.title} onClick={() => { setWhole(null); arrange.show(t.id) }}><t.Icon size={18} /></button>)}
        </div>
        <div className="bkStage">
          <ShelfTiles
            tiles={tiles} arrangement={arrange.value} width={room.width} height={room.height} whole={whole && isShown(arrange.value, whole) ? whole : null} onWhole={setWholeTile}
            onChange={arrange.set} onMode={arrange.mode} onHide={id => { setWhole(null); arrange.hide(id) }} onFocusTile={id => setLast(id as ShelfTileId)}
          >
            <p className="bkNote">Every component is put away. Open one from the buttons on the left, or choose an arrangement above.</p>
          </ShelfTiles>
        </div>
        {searching && <ShelfSearch w={shelf} onOpen={openFound} onClose={() => setSearching(false)} />}
        {children}
      </div>
    </div>
    </AssignProvider>
    </DraftsProvider>
  )
}
