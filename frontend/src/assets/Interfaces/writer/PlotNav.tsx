import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { PlotElement, PlotNode } from '../../../api/types'
import type { WriterWorkspace } from './useWriterWorkspace'
import { ChevronRightIcon, PlusIcon } from '../../icons'
import { LevelDots } from './LevelDots'
import { plotColors, plotColorVars } from './plotColors'
import { nodeLabel, plotlinesUnder, selectionState, sortByTitle, shownKeywords } from './plotTree'
import { linksOf } from './plotLinks'
import { PlotLinkChips } from './PlotChipField'
import { PresetPicker } from './PresetPicker'
import { useStoredState } from './storage'
import { ELEMENT_LABEL, PLOT_ELEMENTS, elementNodeId, elementOfCategory } from './plotElements'

// The Plot tool's contents: categories > subcategories > clusters > plotlines, alphabetized. In the Plot console (the four consoles, R3) it is the
// whole console: choosing a row's name opens that node's editor in place, under its row (`renderOpen`), one at a time; choosing it again closes it.
// A placed plotpoint dragged back onto it is taken out of the outline (`unplace`). As a picker (`pick`: Review's Compare) each row has a tick box
// instead: a plotline's ticks that plotline; a group's ticks (or unticks) every plotline under it and shows "some" when only part of it is ticked.
// "+ Category" and "+ Preset" (a published plot preset, see PresetPicker.tsx) head the panel at the left, in capitals; when they don't fit beside the
// circles they drop to a second line. Three small circles at the top right fold a whole level at once (categories, subcategories, clusters, left to
// right): lit while any node of that level is open, a click closes them all, and a click on an unlit one opens them all. A fourth circle, lit in the
// alert hue, shows the full description of every category, subcategory, cluster and plotline under its name, and a fifth, lit in the accent's lighter
// shade, shows its keywords as read-only chips under that, and a sixth, lit in the accent, its links to other plot nodes as chips under those, each in
// that node's colour, a click opening it (each hidden otherwise; each kept across restarts). It is the Plot console's Contents tile. Its top level is
// the seven elements (SL3, plotElements.ts): Character, Items, Setting, Style, Conflict and Theme, set up by the admin, then Custom, the writer's own
// (where + Category and + Preset put theirs); each folds open to its categories (`openElements`, kept by the console). With `element` it is that one
// element's categories only.

const LEVELS = [['category', 'categories'], ['subcategory', 'subcategories'], ['cluster', 'clusters']] as const

export function plotlineCount(node: PlotNode, children: Map<string | null, PlotNode[]>): number {
  return plotlinesUnder(node, children).length
}

export function PlotNav({ w, element, openElements, onElement, onOpenNode, pick = false, renderOpen, unplace = false }: {
  w: WriterWorkspace
  // One element's categories only (none: the seven elements at the top, each folding open to its categories).
  element?: PlotElement
  // The elements folded open, and how one opens or closes (the console keeps them).
  openElements?: PlotElement[]
  onElement?: (element: PlotElement, open: boolean) => void
  // A row's name was chosen (its editor opens).
  onOpenNode?: () => void
  // Each row has a tick box, for picking plotlines (Review's Compare).
  pick?: boolean
  // The open node's editor, drawn under its row (the Plot console).
  renderOpen?: (node: PlotNode) => ReactNode
  // A placement dragged onto the rows is taken out of the outline.
  unplace?: boolean
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [fullDesc, setFullDesc] = useStoredState<boolean>('scriblr.writer.plotNavDescriptions', false)
  const [showKeys, setShowKeys] = useStoredState<boolean>('scriblr.writer.plotNavKeywords', false)
  const [showLinks, setShowLinks] = useStoredState<boolean>('scriblr.writer.plotNavLinks', false)
  const children = w.plotChildrenByParentId
  // Every row of the list (a plotpoint is not one) can have a description to show; with none, the toggle has nothing to switch.
  const described = w.plotNodes.some(n => n.kind !== 'plotpoint' && n.body.trim() !== '')
  // The same for the keywords.
  const keyed = w.plotNodes.some(n => n.kind !== 'plotpoint' && (n.title.trim() !== '' || n.keywords.length > 0))
  // And for the links.
  const linked = w.plotNodes.some(n => linksOf(n).length > 0)
  const selected = useMemo(() => new Set(w.plotSelection), [w.plotSelection])
  const ticked = w.plotSelection.filter(id => w.plotNodeById.get(id)?.kind === 'plotline').length
  const openId = renderOpen ? w.focusedPlotNodeId : null
  // A name chosen: its node opens (in place, when the editors are drawn here; chosen again, it closes).
  const choose = (id: string) => { w.focusPlotNode(renderOpen && id === w.focusedPlotNodeId ? null : id); onOpenNode?.() }
  // A node opened from anywhere (a link, a card) shows: the branches above it unfold, and its row comes into view.
  const rowsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!openId) return
    setCollapsed(prev => {
      let next = prev
      for (let at = w.plotNodeById.get(openId)?.parentId ?? null; at; at = w.plotNodeById.get(at)?.parentId ?? null) {
        if (next.has(at)) { if (next === prev) next = new Set(prev); next.delete(at) }
      }
      return next
    })
    // Only a newly opened node counts, not the plot changing under it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId])
  useEffect(() => {
    if (!openId) return
    rowsRef.current?.querySelector(`[data-nav-row="${openId}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }, [openId])
  const dragged = unplace && w.plotDragId && w.plotDragPlacementId ? { point: w.plotDragId, placement: w.plotDragPlacementId } : null
  // Only Custom (or every category) takes the writer's own categories; the element's categories at the top of its tree.
  const mine = !element || element === 'custom'
  // The seven elements at the top when the console keeps their folds (the Plot console's Contents); else the categories as they are.
  const byElement = !element && onElement !== undefined
  const tops = (children.get(null) ?? []).filter(n => n.kind === 'category' && (!element || elementOfCategory(n) === element))

  // Everything is open by default; the chevron collapses a branch.
  const toggle = (id: string) => setCollapsed(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })

  // The nodes of a level that have something under them (the ones that can fold), and whether any is open.
  const foldable = (kind: PlotNode['kind']) => w.plotNodes.filter(n => n.kind === kind && (children.get(n.id) ?? []).some(c => c.kind !== 'plotpoint'))
  const foldLevel = (kind: PlotNode['kind'], open: boolean) => setCollapsed(prev => {
    const next = new Set(prev)
    for (const n of foldable(kind)) { if (open) next.add(n.id); else next.delete(n.id) }
    return next
  })

  // The seven elements at the top: a row each (its fold, a tick for every plotline in it, its name, which opens its editor (PE2), its plotlines
  // counted; its description and keywords under it when they are shown), and, folded open, its categories under it; an element of the admin's
  // with none yet says so.
  function elementRows(): React.ReactNode[] {
    return PLOT_ELEMENTS.flatMap(e => {
      const cats = (children.get(null) ?? []).filter(n => n.kind === 'category' && elementOfCategory(n) === e)
      const lines = cats.flatMap(c => plotlinesUnder(c, children))
      const isOpen = (openElements ?? ['custom']).includes(e)
      const all = lines.length > 0 && lines.every(l => selected.has(l.id))
      const some = !all && lines.some(l => selected.has(l.id))
      const label = ELEMENT_LABEL[e]
      const node = w.plotNodeById.get(elementNodeId(e))
      const active = node !== undefined && node.id === w.focusedPlotNodeId
      const kw = node ? shownKeywords({ title: node.title, keywords: [...(node.adminKeywords ?? []), ...node.keywords] }) : { name: null, own: [] }
      const keywords = showKeys && node ? [...(kw.name ? [kw.name] : []), ...kw.own] : []
      const desc = fullDesc && node ? [node.adminBody ?? '', node.body].filter(s => s.trim() !== '').join('\n') : ''
      const stacked = keywords.length > 0 || desc !== ''
      const name = node
        ? <button type="button" className="wrNavLabel wrNavElement" aria-expanded={renderOpen ? active : undefined} onClick={() => { onElement?.(e, true); choose(node.id) }}>{label}</button>
        : <span className="wrNavLabel wrNavElement">{label}</span>
      return [
        <div key={`element-${e}`} data-nav-row={node?.id} className={`wrNavRow wrNavRow--element${e === 'custom' ? ' wrNavRow--custom' : ''}${active ? ' wrNavRow--active' : ''}${stacked ? ' wrNavRow--stack' : ''}`}>
          <button
            type="button" className="wrNavChevron" aria-expanded={isOpen} aria-label={`${isOpen ? 'Fold' : 'Unfold'} ${label}`} title={`${isOpen ? 'Fold' : 'Unfold'} ${label}`}
            style={{ transform: isOpen ? 'rotate(90deg)' : undefined }} onClick={() => onElement?.(e, !isOpen)}
          >
            <ChevronRightIcon size={12} />
          </button>
          {pick && (
            <input
              type="checkbox" className="wrNavCheck" aria-label={`Select every plotline of ${label}`} checked={all} disabled={lines.length === 0}
              ref={el => { if (el) el.indeterminate = some }}
              onChange={() => w.togglePlotSelection(lines.map(l => l.id), !all)}
            />
          )}
          {stacked ? (
            <span className="wrNavText">
              {name}
              {desc !== '' && <span className="wrNavDesc">{desc}</span>}
              {keywords.length > 0 && (
                <span className="wrNavChips" role="list" aria-label={`Keywords of ${label}`}>
                  {keywords.map((k, i) => <span key={k} className={i === 0 && kw.name ? 'wrNavChip wrNavChip--name' : 'wrNavChip'} role="listitem">{k}</span>)}
                </span>
              )}
            </span>
          ) : name}
          <span className="wrNavCount" aria-label={`${lines.length} ${lines.length === 1 ? 'plotline' : 'plotlines'}`}>{lines.length}</span>
        </div>,
        ...(node && openId === node.id && renderOpen ? [<div key={`element-${e}-open`} className="wrNavOpen">{renderOpen(node)}</div>] : []),
        ...(!isOpen ? [] : cats.length > 0 ? rows(null, 0, e) : [
          <p key={`element-${e}-none`} className="wrMuted wrNavNone">
            {e === 'custom' ? 'No categories of your own yet.' : `No categories in ${label} yet: the admin sets them up, and you add plotlines under them.`}
          </p>,
        ]),
      ]
    })
  }

  // Each level of nesting is indented 14px, so a plotline reads as belonging to what it sits directly under.
  function rows(parentId: string | null, depth: number, only: PlotElement | undefined = element): React.ReactNode[] {
    // What a node holds directly comes first: its plotlines, then its subcategories or clusters, each in title order. At the top, only the
    // element's categories (never the element's own node: it is the row above them, shown once).
    const here = (children.get(parentId) ?? []).filter(n => n.kind !== 'plotpoint' && n.kind !== 'element' && (parentId !== null || !only || elementOfCategory(n) === only))
    return [...sortByTitle(here.filter(n => n.kind === 'plotline')), ...sortByTitle(here.filter(n => n.kind !== 'plotline'))]
      .flatMap(node => {
        const kids = (children.get(node.id) ?? []).filter(c => c.kind !== 'plotpoint')
        const hasKids = kids.length > 0
        const open = !collapsed.has(node.id)
        const isLine = node.kind === 'plotline'
        const lines = plotlinesUnder(node, children)
        const state = selectionState(node, children, selected)
        const withDesc = fullDesc && node.body.trim() !== ''
        const kw = shownKeywords(node)
        const keywords = showKeys ? [...(kw.name ? [kw.name] : []), ...kw.own] : []
        const links = showLinks && linksOf(node).some(id => w.plotNodeById.has(id))
        const stacked = withDesc || keywords.length > 0 || links
        return [
          <div
            key={node.id} data-nav-row={node.id}
            className={`wrNavRow wrNavRow--${node.kind}${withDesc ? ' wrNavRow--desc' : ''}${stacked ? ' wrNavRow--stack' : ''}${node.id === w.focusedPlotNodeId ? ' wrNavRow--active' : ''}`}
            style={{ ...plotColorVars(plotColors(node, w.plotNodeById, w.projectHue)), marginLeft: depth * 14 }}
          >
            <button
              type="button" className="wrNavChevron" aria-label={open ? 'Collapse' : 'Expand'}
              style={{ visibility: hasKids ? 'visible' : 'hidden', transform: open ? 'rotate(90deg)' : undefined }}
              onClick={() => toggle(node.id)}
            >
              <ChevronRightIcon size={12} />
            </button>
            {pick && (
              <input
                type="checkbox" className="wrNavCheck" aria-label={`Select ${nodeLabel(node)}`}
                checked={state === 'all'} disabled={lines.length === 0}
                ref={el => { if (el) el.indeterminate = state === 'some' }}
                onChange={() => w.togglePlotSelection(lines.map(l => l.id), state !== 'all')}
              />
            )}
            {stacked ? (
              <span className="wrNavText">
                <button type="button" className="wrNavLabel" aria-expanded={renderOpen ? node.id === openId : undefined} onClick={() => choose(node.id)}>{nodeLabel(node)}</button>
                {withDesc && <span className="wrNavDesc">{node.body}</span>}
                {keywords.length > 0 && (
                  <span className="wrNavChips" role="list" aria-label={`Keywords of ${nodeLabel(node)}`}>
                    {keywords.map((k, i) => <span key={k} className={i === 0 && kw.name ? 'wrNavChip wrNavChip--name' : 'wrNavChip'} role="listitem">{k}</span>)}
                  </span>
                )}
                {links && <PlotLinkChips node={node} byId={w.plotNodeById} projectHue={w.projectHue} label={nodeLabel(node)} look="nav" onOpen={id => { w.focusPlotNode(id); onOpenNode?.() }} />}
              </span>
            ) : (
              <button type="button" className="wrNavLabel" aria-expanded={renderOpen ? node.id === openId : undefined} onClick={() => choose(node.id)}>{nodeLabel(node)}</button>
            )}
            {!isLine && <span className="wrNavCount">{lines.length}</span>}
          </div>,
          ...(openId === node.id && renderOpen ? [<div key={`${node.id}-open`} className="wrNavOpen" style={{ marginLeft: depth * 14 }}>{renderOpen(node)}</div>] : []),
          ...(open ? rows(node.id, depth + 1) : []),
        ]
      })
  }

  return (
    <div className="wrPlotNav">
      <div className="wrPlotNavHead">
        {mine && !pick ? (
          <div className="wrPlotNavAddRow">
            <button type="button" className="wrSmallBtn wrPlotNavAdd" title="A category of your own, in Custom" onClick={() => { onElement?.('custom', true); w.focusPlotNode(w.addPlotNode(null, 'category')); onOpenNode?.() }}>
              <PlusIcon size={13} /> Category
            </button>
            <PresetPicker onChoose={preset => { onElement?.('custom', true); w.focusPlotNode(w.addPlotPreset(preset)); onOpenNode?.() }} />
          </div>
        ) : <span className="wrPlotNavAddRow" />}
        <LevelDots
          groupLabel="Fold a whole level"
          levels={LEVELS.map(([kind, plural]) => {
            const nodes = foldable(kind)
            const open = nodes.some(n => !collapsed.has(n.id))
            return { key: kind, plural, foldable: nodes.length, open, onClick: () => foldLevel(kind, open) }
          })}
          desc={{ on: fullDesc, disabled: !described, noun: 'full descriptions', onClick: () => setFullDesc(!fullDesc) }}
          keys={{ on: showKeys, disabled: !keyed, onClick: () => setShowKeys(!showKeys) }}
          links={{ on: showLinks, disabled: !linked, onClick: () => setShowLinks(!showLinks) }}
        />
      </div>
      {pick && ticked > 0 && (
        <div className="wrPlotNavPicked">
          <span className="wrOutlineMeta">{ticked} selected</span>
          <button type="button" className="wrNavClear" onClick={() => w.setPlotSelection([])}>Clear</button>
        </div>
      )}
      <div
        ref={rowsRef} className={`wrPlotNavRows${dragged ? ' wrPlotNavRows--unplace' : ''}`}
        onDragOver={dragged ? e => e.preventDefault() : undefined}
        onDrop={dragged ? e => { e.preventDefault(); w.unplacePlotpoint(dragged.point, dragged.placement); w.setPlotDragId(null) } : undefined}
      >
        {!byElement && tops.length === 0 && <p className="wrMuted">{mine ? 'No categories yet.' : `No categories in ${ELEMENT_LABEL[element as PlotElement]} yet: the admin sets them up, and you add plotlines under them.`}</p>}
        {byElement ? elementRows() : rows(null, 0)}
        {byElement && <p className="wrPlotNavNote">The six above Custom are set up by the admin; your own categories go in Custom.</p>}
      </div>
    </div>
  )
}
