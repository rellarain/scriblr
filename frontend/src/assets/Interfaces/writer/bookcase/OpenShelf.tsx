import { useMemo, useState, type ReactNode } from 'react'
import { CloseIcon, DraftIcon, GearIcon, NoteIcon, OutlineIcon, PlotIcon, PlusIcon, TrashIcon } from '../../../icons'
import type { HistoryScope, WriterWorkspace } from '../useWriterWorkspace'
import { ProjectSaveCluster } from '../levels/WorkspaceSaveCluster'
import { ARRANGEMENTS, type ShelfTileId } from './arrangements'
import { isShown, type Arrangement } from './columns'
import Meters from './Meters'
import { AssignProvider } from './plot/assignTool'
import PlotTile from './plot/PlotTile'
import OutlineTile from './outline/OutlineTile'
import ShelfTiles, { type ShelfTile } from './ShelfTiles'
import { plotlineBars, type ShelfBars } from './shelfBars'
import { useArrangement } from './useArrangement'

const METERS_H = 46
const BAR_H = 40
// Under this width the bar's tools go on a second line, so the title and Close always show.
const SLIM_UNDER = 700
const SLIM_H = 78
const PAD = 8
const RAIL_W = 32

// What Undo and Redo act on: the document the tile last used edits.
const SCOPE: Partial<Record<ShelfTileId, HistoryScope>> = { settings: 'settings', outline: 'outline', plot: 'plot' }

// The project that is open: its two bars, its title with the arrangements, Save and Close, and its tiles. The ones put away are the square buttons at
// its left.
export default function OpenShelf({ w, width, height, pen, bars, onClose, children }: {
  w: WriterWorkspace
  width: number
  height: number
  pen: string
  bars: ShelfBars
  onClose: () => void
  // What lies over the tiles (a timed exercise).
  children?: ReactNode
}) {
  const title = w.activeProject?.title ?? 'Project'
  const slim = width < SLIM_UNDER
  const room = { width: Math.max(0, width - RAIL_W - 3 * PAD), height: Math.max(0, height - METERS_H - (slim ? SLIM_H : BAR_H) - 2 * PAD) }
  const arrange = useArrangement(w.activeProjectId!, room.width)
  const [whole, setWhole] = useState<string | null>(null)
  const [last, setLast] = useState<ShelfTileId>('outline')
  const live = useMemo<ShelfBars>(() => ({ ...bars, plotlines: plotlineBars(w.plotNodes) }), [bars, w.plotNodes])
  const show = (id: ShelfTileId) => { setWhole(null); arrange.open(id) }
  const apply = (value: Arrangement) => { setWhole(null); arrange.set(value) }

  // What the tiles are given: a chapter opened from one of them is chosen, and its draft shows.
  const shelf: WriterWorkspace = { ...w, openChapter: id => { w.pickOutline(id); if (!isShown(arrange.value, 'draft')) show('draft') } }
  const openPlot = (id: string) => {
    if (!isShown(arrange.value, 'plot')) { setWhole(null); arrange.show('plot') }
    const node = w.plotNodeById.get(id)
    if (node?.kind === 'plotpoint' && node.parentId) { w.focusPlotNode(node.parentId); w.highlightPlotpoint(id) } else w.focusPlotNode(id)
  }

  const soon = (what: string): ReactNode => <p className="bkNote">{what}</p>
  const tiles: ShelfTile<ShelfTileId>[] = [
    { id: 'settings', title: 'Project settings', Icon: GearIcon, body: () => soon('Project settings') },
    { id: 'outline', title: 'Outline', Icon: OutlineIcon, body: mode => <OutlineTile w={shelf} mode={mode} onPlot={openPlot} /> },
    { id: 'plot', title: 'Plot', Icon: PlotIcon, body: mode => <PlotTile w={shelf} mode={mode} /> },
    { id: 'draft', title: 'Draft', Icon: DraftIcon, body: () => soon('Draft') },
    { id: 'scratch', title: 'Scratchpad', Icon: NoteIcon, body: () => soon('Scratchpad') },
  ]
  const away = tiles.filter(t => !isShown(arrange.value, t.id))

  return (
    <AssignProvider w={w}>
    <div className="bkOpen" data-level="project">
      <Meters bars={live} projectHue={w.projectHue} onDraft={() => show('draft')} onPlot={() => show('plot')} />
      <div className={slim ? 'bkBar bkBar--slim' : 'bkBar'}>
        <button type="button" className="bkBarName" title="Project settings" aria-label={`${title}: project settings`} onClick={() => show('settings')}>{title}</button>
        <span className="bkBarPen">{pen}</span>
        <span className="bkBarSpace" />
        <div className="bkSeg" role="group" aria-label="Arrangements">
          {ARRANGEMENTS.map(a => <button key={a.name} type="button" onClick={() => apply(a.value)}>{a.name}</button>)}
          {arrange.mine.map(a => (
            <span key={a.name} className="bkSegOwn">
              <button type="button" onClick={() => apply(a.value)}>{a.name}</button>
              <button type="button" className="bkSegDrop" aria-label={`Delete the arrangement ${a.name}`} title="Delete this arrangement" onClick={() => arrange.forget(a.name)}><TrashIcon size={12} /></button>
            </span>
          ))}
          <button type="button" aria-label="Save this arrangement" title="Save this arrangement" onClick={arrange.keep}><PlusIcon size={14} /></button>
        </div>
        <ProjectSaveCluster w={w} scope={SCOPE[last]} />
        <button type="button" className="bkIcon bkBarClose" aria-label="Close the project" title="Close the project" onClick={onClose}><CloseIcon size={18} /></button>
      </div>
      <div className="bkWork">
        <div className="bkRail" role="group" aria-label="Hidden components">
          {away.map(t => <button key={t.id} type="button" className="bkRailBtn" aria-label={`Open ${t.title}`} title={t.title} onClick={() => { setWhole(null); arrange.show(t.id) }}><t.Icon size={18} /></button>)}
        </div>
        <div className="bkStage">
          <ShelfTiles
            tiles={tiles} arrangement={arrange.value} width={room.width} height={room.height} whole={whole && isShown(arrange.value, whole) ? whole : null} onWhole={setWhole}
            onChange={arrange.set} onMode={arrange.mode} onHide={id => { setWhole(null); arrange.hide(id) }} onFocusTile={id => setLast(id as ShelfTileId)}
          >
            <p className="bkNote">Every component is put away. Open one from the buttons on the left, or choose an arrangement above.</p>
          </ShelfTiles>
        </div>
        {children}
      </div>
    </div>
    </AssignProvider>
  )
}
