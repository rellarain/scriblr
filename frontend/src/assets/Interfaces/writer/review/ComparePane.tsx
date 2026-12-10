import { useState } from 'react'
import type { PlotElement, PlotNode } from '../../../../api/types'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { PlotNav } from '../PlotNav'
import { PlotCompare } from '../PlotCompare'
import type { ParentState, ParentStates } from '../PlotParents'
import { PLOT_BREAKPOINTS, plotSizeOf, useElementWidth } from '../useElementWidth'
import { useStoredState } from '../storage'
import { requestTab } from '../levels/levelNav'

// Review's Compare (the four consoles: wui-v1.md, The four consoles; out of the Plot console since R3): its own picker, the plot tree with a tick
// box on every row (a group's ticks every plotline under it), beside the ticked plotlines compared (PlotCompare.tsx: one list of their plotpoints,
// or grouped by plotline, with their chapters). A card, or a name in the picker, opens its plotline in the Plot console, the plotpoint pointed at.
export function ComparePane({ w }: { w: WriterWorkspace }) {
  const [ref, width] = useElementWidth<HTMLDivElement>(PLOT_BREAKPOINTS)
  const [openElements, setOpenElements] = useStoredState<PlotElement[]>('scriblr.writer.review.compare.elements', ['custom'])
  const setElement = (e: PlotElement, on: boolean) => setOpenElements(prev => (prev.includes(e) === on ? prev : on ? [...prev, e] : prev.filter(x => x !== e)))
  const [parentStates, setParentStates] = useState<ParentStates>(new Map())
  const setParentState = (kind: string, state: ParentState) => setParentStates(prev => { const next = new Map(prev); if (state === 'minimized') next.delete(kind); else next.set(kind, state); return next })
  const lines = w.plotSelection.map(id => w.plotNodeById.get(id)).filter((n): n is PlotNode => n?.kind === 'plotline')
  const showPlot = () => requestTab('scriblr.writer.project', 'plot')
  const openInPlot = (id: string) => { w.focusPlotNode(id); showPlot() }
  return (
    <div className="wrComparePane">
      <section className="wrComparePick" aria-label="Plotlines to compare">
        <PlotNav w={w} pick openElements={openElements} onElement={setElement} onOpenNode={showPlot} />
      </section>
      <section className="wrCompareMain" aria-label="Compare" ref={ref}>
        {lines.length < 2
          ? <p className="wrMuted">Tick two or more plotlines to compare them.</p>
          : (
            <PlotCompare
              w={w} lines={lines} size={plotSizeOf(width)} parentStates={parentStates} onParentState={setParentState}
              onOpen={(plotlineId, pointId) => { openInPlot(plotlineId); w.highlightPlotpoint(pointId) }}
              onOpenNode={openInPlot} onDeselect={id => w.togglePlotSelection(id, false)}
            />
          )}
      </section>
    </div>
  )
}
