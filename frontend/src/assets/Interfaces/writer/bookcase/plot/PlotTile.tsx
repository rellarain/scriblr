import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeftIcon, EyeIcon, ListIcon, PencilIcon, TreeIcon } from '../../../../icons'
import { usePlotKeys, usePlotLinks, usePlotUi } from '../../plotEditing'
import { useStoredState } from '../../storage'
import { useRevisionFlags } from '../../useRevisionFlags'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import type { TileMode } from '../columns'
import { useAssigning } from './assignTool'
import NodePane from './NodePane'
import PlotTree from './PlotTree'
import Threads from './Threads'
import './plot.scss'

// The Plot tile. At max the tree stands beside the node that is open, to change it there, or the plotlines run along the book's chapters (Threads). At mini it is the
// tree, then the node opened from it, to read, with a switch at its foot to change it.
export default function PlotTile({ w, mode }: { w: WriterWorkspace; mode: TileMode }) {
  usePlotLinks(w)
  const index = useAssigning()!.index
  const [view, setView] = useStoredState<'tree' | 'threads'>('scriblr.writer.bookcase.plotView', 'tree')
  // At mini: the tree, or the node opened.
  const [onNode, setOnNode] = useState(w.focusedPlotNodeId !== null)
  const [editing, setEditing] = useState(false)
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
    setOnNode(true)
    if (fresh) { setEditing(true); focusTitle.current = true }
  }
  const point = (lineId: string, pointId: string) => { w.focusPlotNode(lineId); setOnNode(true); setEditing(true); ui.setNewValueId(pointId) }
  // A node just made is there to be named.
  const focusTitle = useRef(false)
  useEffect(() => {
    if (!focusTitle.current || !node) return
    focusTitle.current = false
    box.current?.querySelector<HTMLInputElement>('.bkNode input[data-kf]')?.focus()
  }, [node])
  // Opened from elsewhere (a link, the outline, a dot of Threads): the node shows.
  const last = useRef(w.focusedPlotNodeId)
  useEffect(() => {
    if (w.focusedPlotNodeId && w.focusedPlotNodeId !== last.current) setOnNode(true)
    last.current = w.focusedPlotNodeId
  }, [w.focusedPlotNodeId])
  // What is pointed at comes into view, its field open.
  const pointed = w.highlightedPointId
  const pointedField = pointed ? w.plotNodeById.get(pointed)?.fieldId ?? null : null
  useEffect(() => { if (pointedField) setOpenFields(prev => { if (!prev.has(pointedField)) return prev; const next = new Set(prev); next.delete(pointedField); return next }) }, [pointedField, setOpenFields])
  useEffect(() => { if (pointed) box.current?.querySelector(`[data-point="${pointed}"]`)?.scrollIntoView?.({ block: 'center' }) }, [pointed, node?.id])

  if (w.plotStatus === 'loading') return <p className="bkNote">Opening the plot…</p>
  if (w.plotStatus === 'error') return <p className="bkNote" role="alert">{w.plotError ?? 'The plot could not be opened.'}</p>
  const tree = <PlotTree w={w} ix={index} here={w.pickedId} flagged={flagged} onPick={pick} onPoint={point} />
  const pane = (edit: boolean) => node && <NodePane key={node.id} w={w} ix={index} node={node} mode={mode} edit={edit} ui={ui} flags={flags} onPick={pick} />
  if (mode === 'mini') {
    const shown = onNode && node
    return (
      <div ref={box} className="bkPlot bkPlot--mini" onKeyDown={shown ? keys.onKeyDown : undefined}>
        <div className="bkPane" key={shown ? node.id : 'tree'}>
          {shown ? <><div><button type="button" className="bkBtn" onClick={() => setOnNode(false)}><ChevronLeftIcon size={14} /> The plot tree</button></div>{pane(editing)}</> : tree}
        </div>
        {shown && <div className="bkPlotFoot"><button type="button" className="bkBtn bkBtn--main" aria-pressed={editing} onClick={() => setEditing(v => !v)}>{editing ? <EyeIcon size={14} /> : <PencilIcon size={14} />} {editing ? 'Read' : 'Edit'}</button></div>}
      </div>
    )
  }
  return (
    <div ref={box} className="bkPlot">
      <div className="bkPlotHead"><div className="bkSeg" role="group" aria-label="View">
        <button type="button" aria-pressed={view === 'tree'} onClick={() => setView('tree')}><TreeIcon size={14} /> Tree</button>
        <button type="button" aria-pressed={view === 'threads'} onClick={() => setView('threads')}><ListIcon size={14} /> Threads</button>
      </div></div>
      {view === 'threads' ? <Threads w={w} ix={index} onOpen={(lineId, pointId) => { setView('tree'); pick(pointId ?? lineId) }} /> : (
        <div className="bkPlotMax">
          <div className="bkPane">{tree}</div>
          <div className="bkPane bkPane--node" onKeyDown={keys.onKeyDown}>{node ? pane(true) : <p className="bkSoft">Choose a node in the tree to change it here.</p>}</div>
        </div>
      )}
    </div>
  )
}
