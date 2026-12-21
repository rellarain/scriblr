import { useEffect, useMemo, useRef } from 'react'
import { ListIcon, TreeIcon } from '../../../../icons'
import { usePlotKeys, usePlotLinks, usePlotUi } from '../../plotEditing'
import { useStoredState } from '../../storage'
import { useRevisionFlags } from '../../useRevisionFlags'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { useAssigning } from './assignTool'
import NodePane from './NodePane'
import PlotTree from './PlotTree'
import Threads from './Threads'
import './plot.scss'

// The Plot tile: the tree beside the node that is open, to change it there (under it when the tile is narrow, each scrolling on its own), or the plotlines
// along the book's chapters (Threads). The same at every size.
export default function PlotTile({ w }: { w: WriterWorkspace }) {
  usePlotLinks(w)
  const index = useAssigning()!.index
  const [view, setView] = useStoredState<'tree' | 'threads'>('scriblr.writer.bookcase.plotView', 'tree')
  const { ui: base, openFields, setOpenFields } = usePlotUi()
  // Every field is open until it is shut (the set holds the shut ones).
  const ui = useMemo(() => ({ ...base, isOpen: (id: string) => !openFields.has(id), setOpen: (id: string, open: boolean) => base.setOpen(id, !open) }), [base, openFields])
  const box = useRef<HTMLDivElement>(null)
  const flags = useRevisionFlags(w.activeProjectId, true)
  const flagged = useMemo(() => new Set(flags.flags.filter(f => f.scope === 'node' && f.tree === 'plot' && !f.resolvedAt && f.nodeId).map(f => f.nodeId!)), [flags.flags])

  // A plotpoint is read in its plotline: opened, its plotline opens and it is pointed at.
  const focused = w.focusedPlotNode
  const node = focused?.kind === 'plotpoint' ? w.plotNodeById.get(focused.parentId ?? '') : focused
  const keys = usePlotKeys(w, node, ui)
  const pick = (id: string, fresh = false) => {
    const n = w.plotNodeById.get(id)
    if (n?.kind === 'plotpoint' && n.parentId) { w.focusPlotNode(n.parentId); w.highlightPlotpoint(id) } else w.focusPlotNode(id)
    if (fresh) focusTitle.current = true
  }
  const point = (lineId: string, pointId: string) => { w.focusPlotNode(lineId); ui.setNewValueId(pointId) }
  // A node just made is there to be named.
  const focusTitle = useRef(false)
  useEffect(() => {
    if (!focusTitle.current || !node) return
    focusTitle.current = false
    box.current?.querySelector<HTMLInputElement>('.bkNode input[data-kf]')?.focus()
  }, [node])
  // What is pointed at comes into view, its field open.
  const pointed = w.highlightedPointId
  const pointedField = pointed ? w.plotNodeById.get(pointed)?.fieldId ?? null : null
  useEffect(() => { if (pointedField) setOpenFields(prev => { if (!prev.has(pointedField)) return prev; const next = new Set(prev); next.delete(pointedField); return next }) }, [pointedField, setOpenFields])
  useEffect(() => { if (pointed) box.current?.querySelector(`[data-point="${pointed}"]`)?.scrollIntoView?.({ block: 'center' }) }, [pointed, node?.id])

  if (w.plotStatus === 'loading') return <p className="bkNote">Opening the plot…</p>
  if (w.plotStatus === 'error') return <p className="bkNote" role="alert">{w.plotError ?? 'The plot could not be opened.'}</p>
  const tree = <PlotTree w={w} ix={index} here={w.pickedId} flagged={flagged} onPick={pick} onPoint={point} />
  return (
    <div ref={box} className="bkPlot">
      <div className="bkPlotHead"><div className="bkSeg" role="group" aria-label="View">
        <button type="button" aria-pressed={view === 'tree'} onClick={() => setView('tree')}><TreeIcon size={14} /> Tree</button>
        <button type="button" aria-pressed={view === 'threads'} onClick={() => setView('threads')}><ListIcon size={14} /> Threads</button>
      </div></div>
      {view === 'threads' ? <Threads w={w} ix={index} onOpen={(lineId, pointId) => { setView('tree'); pick(pointId ?? lineId) }} /> : (
        <div className="bkPlotParts">
          <div className="bkPane">{tree}</div>
          <div className="bkPane bkPane--node" onKeyDown={keys.onKeyDown}>{node ? <NodePane key={node.id} w={w} ix={index} node={node} ui={ui} flags={flags} onPick={pick} /> : <p className="bkSoft">Choose a node in the tree to change it here.</p>}</div>
        </div>
      )}
    </div>
  )
}
