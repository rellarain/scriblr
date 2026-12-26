import { Fragment, useEffect, useMemo, useRef, useState, type ComponentType, type KeyboardEvent, type ReactNode } from 'react'
import type { PlaceOutline, PlotElement, PlotNode, PlotNodeKind } from '../../../../../api/types'
import { CheckIcon, ChevronDownIcon, ChevronRightIcon, FilterIcon, FlagIcon, GripIcon, LinkIcon, ListIcon, PinIcon, PlusIcon, SearchIcon, SortAzIcon, SwapIcon, type IconProps } from '../../../../icons'
import { PlotLinkChips } from '../../PlotChipField'
import { PresetPicker } from '../../PresetPicker'
import { ELEMENT_LABEL, PLOT_ELEMENTS, elementNodeId, elementOf, elementOfCategory } from '../../plotElements'
import { fieldGroups, fieldIndex, isScrapField, textOf, valueHeader } from '../../plotFields'
import { isChoice } from '../../plotKinds'
import { linksOf } from '../../plotLinks'
import { mayAdd } from '../../plotParts'
import { compareByTitle, nodeLabel, plotlinesUnder, shownKeywords } from '../../plotTree'
import { thumbPath, useOutlines } from '../../maps/placeOutlines'
import { isLine as takesLines, placeLevelName, settingPlaces } from '../../settingLevels'
import { useStoredState } from '../../storage'
import TimelineRows from '../../timeline/TimelineRows'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { useRowDrag } from '../rowDrag'
import { placesOf, relevantLines, type OutlineIndex } from './assigning'
import { AssignSquare } from './assignTool'
import { glanceSay, placesIn, setHere } from './placeGlance'
import { nodeLook } from './plotLook'
import { mayMoveTo } from './plotMove'

type Shown = 'all' | 'assigned' | 'loose'
// What can be added under a node, in the order it is offered.
const UNDER: Partial<Record<PlotNodeKind, PlotNodeKind[]>> = {
  category: ['plotline', 'subcategory', 'cluster'], subcategory: ['plotline', 'cluster'], cluster: ['plotline'], plotline: ['plotpoint'], place: ['place', 'plotpoint'],
}
const THING: Partial<Record<PlotElement, string>> = { character: 'character', items: 'item', setting: 'place' }
const LEVELS: Array<[PlotNodeKind, string]> = [['category', 'categories'], ['subcategory', 'subcategories'], ['cluster', 'clusters'], ['place', 'places'], ['plotline', 'plotlines']]
const DEPTH = 12

// What the tree keeps of how it shows (for the writer; what is folded, for each project). The desk's Plot tab (desk/plot/PlotTab.tsx) has the same
// switches in its View menu: both read them here, and a change in one is seen by the other.
export const PLOT_VIEW = {
  descs: 'scriblr.writer.plotNavDescriptions', keys: 'scriblr.writer.plotNavKeywords', points: 'scriblr.writer.bookcase.plotPoints', shown: 'scriblr.writer.bookcase.plotShown',
  onlyHere: 'scriblr.writer.bookcase.plotHere', byHand: 'scriblr.writer.bookcase.plotByHand', elementsFirst: 'scriblr.writer.bookcase.plotElementsFirst',
  folds: (projectId: string | null) => `scriblr.writer.bookcase.plotFolds.${projectId ?? ''}`,
} as const
export type PlotShown = Shown
// The levels that fold whole, and the nodes of one that have something under them to fold.
export const FOLD_LEVELS = LEVELS
export function foldable(nodes: readonly PlotNode[], children: Map<string | null, PlotNode[]>, kind: PlotNodeKind, points: boolean): PlotNode[] {
  const has = (n: PlotNode) => (children.get(n.id) ?? []).some(c => (c.kind === 'plotpoint' ? points && (n.kind === 'plotline' || n.kind === 'place') : n.kind !== 'plotline'))
  return nodes.filter(n => n.kind === kind && has(n))
}

// The tree in the desk's Plot tab: its bars are the tab's (the search, Add, the View menu), so it is given what is searched for; the node that is open
// has its short card under its row; and what is added is asked of the tab, which asks for its name first (true: the tab took it).
export interface TreeDesk {
  find: string
  card?: (node: PlotNode, depth: number) => ReactNode
  onAdd?: (parent: PlotNode | null, kind: PlotNodeKind, element?: PlotElement) => boolean
  // What stands at the end of a plotline's row in place of the assign square (D7: a tick, or how often it is assigned). Nothing given: the square.
  square?: (node: PlotNode, label: string) => ReactNode
}

// The plot as a tree: the writer's own categories first, in a part without a name, and under them (or above, by the swap button) the six elements, each with
// its categories (the admin's, then the writer's own), their subcategories, clusters and plotlines. A name opens its node; a plotline's and a plotpoint's square
// assigns it; the + on a row adds what can go under it (on an element, a category of the writer's own); a row is moved by its grip.
export default function PlotTree({ w, ix, here, flagged, onPick, onPoint, desk }: {
  w: WriterWorkspace
  ix: OutlineIndex
  // The outline node chosen: what does not touch it is drawn without its colour, and "Only here" leaves it out.
  here: string | null
  // The nodes with an open revision flag.
  flagged: ReadonlySet<string>
  // A node opened; `fresh` when it was just made (to be written in).
  onPick: (id: string, fresh?: boolean) => void
  // A plotpoint just added to a plotline.
  onPoint: (lineId: string, pointId: string) => void
  desk?: TreeDesk
}) {
  const [typed, setFind] = useState('')
  const find = desk ? desk.find : typed
  // A place's row at a glance (ST4): its outline on the map it is in, the places in it, and what is set there.
  const outlines = useOutlines(w.activeProjectId, settingPlaces(w.plotNodes).map(n => `${n.id}:${n.mapId ?? ''}:${n.parentId ?? ''}`).join(','))
  const setAt = useMemo(() => setHere(w.outlineNodes, w.plotNodeById), [w.outlineNodes, w.plotNodeById])
  const [folded, setFolded] = useStoredState<string[]>(PLOT_VIEW.folds(w.activeProjectId), [])
  const [descs, setDescs] = useStoredState<boolean>(PLOT_VIEW.descs, false)
  const [keys, setKeys] = useStoredState<boolean>(PLOT_VIEW.keys, false)
  const [points, setPoints] = useStoredState<boolean>(PLOT_VIEW.points, true)
  const [shown, setShown] = useStoredState<Shown>(PLOT_VIEW.shown, 'all')
  const [onlyHere, setOnlyHere] = useStoredState<boolean>(PLOT_VIEW.onlyHere, false)
  const [byHand, setByHand] = useStoredState<boolean>(PLOT_VIEW.byHand, false)
  const [elementsFirst, setElementsFirst] = useStoredState<boolean>(PLOT_VIEW.elementsFirst, false)
  // A character's, an item's or a place's plotline put on an admin's category or subcategory with levels under it when it was made, which the writer keeps there.
  // The Timeline's moments (ST10), folded until asked for (they are read from the maps, the cast and the items).
  const [timeRows, setTimeRows] = useStoredState<boolean>('scriblr.writer.bookcase.timelineRows', false)
  const [keptHere, setKeptHere] = useStoredState<string[]>(`scriblr.writer.bookcase.keptHere.${w.activeProjectId ?? ''}`, [])
  const [adding, setAdding] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const rows = useRef<HTMLDivElement>(null)
  const children = w.plotChildrenByParentId
  const byId = w.plotNodeById
  const fields = useMemo(() => fieldIndex(w.plotNodes), [w.plotNodes])
  const shut = useMemo(() => new Set(folded), [folded])

  // ---- what a row may show
  const relevant = useMemo(() => new Set(relevantLines(ix, here)), [ix, here])
  // (An answer to a choice or a short-text field describes its plotline; it is not a beat to place.)
  const beatsOf = (line: PlotNode) => (children.get(line.id) ?? []).filter(p => p.kind === 'plotpoint' && !(p.fieldId && isChoice(fields.get(p.fieldId)?.def ?? {}))).sort((a, b) => a.order - b.order)
  // Does a plotline or a plotpoint touch the node chosen: assigned to it, to what it is in, or to what is in it?
  const inside = (id: string): boolean => here !== null && (ix.chain(here).some(n => n.id === id) || ix.chain(id).some(n => n.id === here))
  const touches = (n: PlotNode): boolean =>
    here === null || (takesLines(n) ? relevant.has(n.id) || placesOf(ix, n).some(p => ix.chain(p.node.id).some(x => x.id === here)) || beatsOf(n).some(touches) : placesOf(ix, n).some(p => inside(p.node.id)))
  const words = find.trim().toLowerCase()
  const says = (n: PlotNode) => { const t = textOf(n, byId); return words === '' || [t.title, t.body, ...n.keywords].some(x => x.toLowerCase().includes(words)) }
  const fits = (n: PlotNode): boolean => (shown === 'all' || (shown === 'assigned') === (placesOf(ix, n).length > 0)) && (!onlyHere || touches(n))
  const narrowed = shown !== 'all' || (onlyHere && here !== null)
  const filtering = words !== '' || narrowed
  // A plotline is there for itself or for a plotpoint of its; a group for what fits under it, or (with nothing but words to go by) for its own name.
  const keeps = (n: PlotNode): boolean => {
    if (n.kind === 'plotpoint') return says(n) && fits(n)
    if (n.kind === 'plotline') return (says(n) && (fits(n) || beatsOf(n).some(fits))) || beatsOf(n).some(keeps)
    // A place (ST3) is there for itself, a plotpoint of its, or a place in it.
    if (n.kind === 'place') return (says(n) && (fits(n) || beatsOf(n).some(fits))) || beatsOf(n).some(keeps) || (children.get(n.id) ?? []).some(c => c.kind === 'place' && keeps(c))
    return (children.get(n.id) ?? []).some(keeps) || (!narrowed && says(n))
  }
  const sorted = (list: PlotNode[]) => [...list].sort(byHand ? (a, b) => a.order - b.order : compareByTitle)
  const under = (n: PlotNode): PlotNode[] => {
    if (n.kind === 'plotline') return points ? beatsOf(n) : []
    if (n.kind === 'place') return [...sorted((children.get(n.id) ?? []).filter(c => c.kind === 'place')), ...(points ? beatsOf(n) : [])]
    const kids = (children.get(n.id) ?? []).filter(c => c.kind !== 'plotpoint')
    return [...sorted(kids.filter(k => k.kind === 'plotline')), ...sorted(kids.filter(k => k.kind !== 'plotline'))]
  }

  // A thing's plotline (a character, an item, a place) straight on an admin's node that has the admin's subcategories or clusters under it: made before it
  // had a place lower down, it says so until it is dragged there or kept.
  const above = (n: PlotNode): boolean => {
    if (n.kind !== 'plotline' || !(n.characterId || n.itemId || n.mapId) || keptHere.includes(n.id)) return false
    const parent = n.parentId ? byId.get(n.parentId) : undefined
    return !!parent?.locked && (children.get(parent.id) ?? []).some(c => c.locked && (c.kind === 'subcategory' || c.kind === 'cluster'))
  }

  // ---- folding
  const toggle = (id: string) => setFolded(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]))
  const focused = w.focusedPlotNodeId
  // A node opened from anywhere shows: what it is in unfolds, and its row comes into view.
  useEffect(() => {
    if (!focused) return
    const up = new Set<string>()
    for (let at = byId.get(focused); at; at = at.parentId ? byId.get(at.parentId) : undefined) { if (at.id !== focused) up.add(at.id); if (at.kind === 'category' || at.kind === 'place') up.add(elementNodeId(elementOfCategory(at))) }
    setFolded(prev => (prev.some(id => up.has(id)) ? prev.filter(id => !up.has(id)) : prev))
    const t = setTimeout(() => rows.current?.querySelector(`[data-row="${focused}"]`)?.scrollIntoView?.({ block: 'nearest' }), 0)
    return () => clearTimeout(t)
    // Only a newly opened node counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused])

  // ---- adding
  const add = (parent: PlotNode | null, kind: PlotNodeKind) => {
    setAdding(null)
    setFailed(false)
    if (parent) setFolded(prev => prev.filter(x => x !== parent.id))
    if (desk?.onAdd?.(parent, kind)) return
    if (kind === 'plotpoint' && parent) {
      const groups = fieldGroups(parent, byId)
      const first = [...groups.plotline, ...groups.cluster, ...groups.subcategory, ...groups.category, ...groups.element].find(f => !isChoice(f.def) && !isScrapField(f.def))
      const fieldId = first?.def.id ?? w.addPlotField(parent.id, 'Beats')
      const made = fieldId ? w.addPlotValue(parent.id, fieldId) : null
      if (made) onPoint(parent.id, made)
      return
    }
    if (kind === 'place') { void w.addPlace(parent?.kind === 'place' ? parent.id : null).then(id => { if (id) onPick(id, true) }); return }
    const element = parent && kind === 'plotline' ? elementOf(parent, byId) : 'custom'
    const make = element === 'character' ? w.addCharacter : element === 'items' ? w.addItem : element === 'setting' ? w.addPlace : null
    if (make && parent) { void make(parent.id).then(id => { if (id) onPick(id, true) }, () => setFailed(true)); return }
    onPick(w.addPlotNode(parent?.id ?? null, kind), true)
  }

  // ---- moving
  const besideOf = (n: PlotNode, parentId: string | null) => under2(parentId).filter(x => x.kind === n.kind)
  function under2(parentId: string | null): PlotNode[] { return sorted((children.get(parentId) ?? []).filter(x => x.kind !== 'plotpoint')) }
  // A row put somewhere in the A to Z order would not stay there: the tree goes over to the writer's own order, starting from what is shown.
  const move = (id: string, parentId: string | null, beforeId: string | null) => {
    w.movePlotNode(id, parentId, beforeId, under2(parentId).map(n => n.id))
    if (!byHand) setByHand(true)
  }
  const nextTo = (node: PlotNode, target: PlotNode, after: boolean): string | null => {
    const beside = besideOf(node, target.parentId).filter(n => n.id !== node.id)
    return after ? beside[beside.findIndex(n => n.id === target.id) + 1]?.id ?? null : target.id
  }
  const parentOf = (n: PlotNode): PlotNode | null => (n.parentId ? byId.get(n.parentId) ?? null : null)
  const drag = useRowDrag({
    scope: '[data-plottree]',
    can: (id, at) => {
      const node = byId.get(id), target = at.row ? byId.get(at.row) : undefined
      if (!node || !target || target.kind === 'plotpoint' || target.kind === 'element') return false
      return mayMoveTo(byId, node, target) || (target.kind === node.kind && mayMoveTo(byId, node, parentOf(target)))
    },
    into: (id, row) => mayMoveTo(byId, byId.get(id), byId.get(row) ?? null),
    onDrop: (id, at) => {
      const node = byId.get(id), target = at.row ? byId.get(at.row) : undefined
      if (!node || !target) return
      // Onto a node it can be in, it goes in; onto one of its own kind, before or after it.
      if (mayMoveTo(byId, node, target)) w.movePlotNode(id, target.id, null)
      else move(id, target.parentId, nextTo(node, target, at.after))
    },
  })
  const gripKey = (e: KeyboardEvent, node: PlotNode) => {
    const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
    if (!by) return
    e.preventDefault()
    const beside = besideOf(node, node.parentId), other = beside[beside.findIndex(n => n.id === node.id) + by]
    if (other) move(node.id, node.parentId, nextTo(node, other, by > 0))
  }

  // ---- drawing
  const chevron = (id: string, label: string, has: boolean) => {
    if (!has) return <span className="bkChev" aria-hidden="true" />
    const open = !shut.has(id)
    return <button type="button" className="bkChev" aria-expanded={open} aria-label={`${open ? 'Fold' : 'Unfold'} ${label}`} title={open ? 'Fold' : 'Unfold'} onClick={() => toggle(id)}>{open ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}</button>
  }
  const row = (node: PlotNode, depth: number): ReactNode[] => {
    if (filtering && !keeps(node)) return []
    const isPoint = node.kind === 'plotpoint', isLine = takesLines(node)
    const text = textOf(node, byId), label = text.title.trim() || nodeLabel(node)
    // Found by its own name, a plotline has all its plotpoints.
    const whole = isLine && !narrowed && says(node)
    const kids = under(node).filter(k => !filtering || whole || keeps(k))
    const open = !shut.has(node.id) || (words !== '' && kids.length > 0)
    const own = shownKeywords(node).own
    const offers = (UNDER[node.kind] ?? []).filter(k => mayAdd(node, k))
    const apart = (isLine || isPoint) && !touches(node)
    const lines = isLine || isPoint ? 0 : plotlinesUnder(node, children).length
    return [
      <div
        key={node.id} data-row={node.id} style={{ ...nodeLook(node, byId, w.projectHue), marginLeft: depth * DEPTH }}
        className={`bkPRow bkPRow--${node.kind}${apart ? ' bkPRow--apart' : isPoint ? '' : ' bkHued'}${node.id === focused ? ' bkPRow--on' : ''}${drag.hint(node.id)}`}
      >
        {chevron(node.id, label, kids.length > 0)}
        <div className="bkGrow">
          <button type="button" className="bkPName" aria-current={node.id === focused || undefined} title={isPoint ? valueHeader(node, byId).field : undefined} onClick={() => onPick(node.id)}>{label}</button>
          {node.kind === 'place' && <span className="bkPLevel">{placeLevelName(node)}</span>}
          {node.kind === 'place' && <PlaceGlance node={node} outline={node.mapId ? outlines.ofPlace.get(node.mapId) : undefined} places={placesIn(children, node.id).length} set={setAt.get(node.id)?.length ?? 0} />}
          {flagged.has(node.id) && <span className="bkPFlag" role="img" aria-label="Has a revision flag" title="Has a revision flag"><FlagIcon size={12} /></span>}
          {descs && text.body.trim() !== '' && <p className="bkPSub">{text.body}</p>}
          {above(node) && (
            <p className="bkPSay">
              <span>Put here when it was made: drag it into a group below, or</span>
              <button type="button" className="bkBtn" onClick={() => setKeptHere(prev => [...prev, node.id])}><CheckIcon size={12} /> Keep it here</button>
            </p>
          )}
          {keys && !isPoint && (own.length > 0 || linksOf(node).length > 0) && (
            <div className="bkChips">{own.map(k => <span key={k} className="bkChip">{k}</span>)}<PlotLinkChips node={node} byId={byId} projectHue={w.projectHue} label={label} look="nav" onOpen={onPick} /></div>
          )}
        </div>
        {offers.length > 0 && (
          <button type="button" className="bkIcon bkPTool" aria-label={`Add under ${label}`} title="Add under it" aria-expanded={offers.length > 1 ? adding === node.id : undefined} onClick={() => (offers.length === 1 ? add(node, offers[0]) : setAdding(adding === node.id ? null : node.id))}><PlusIcon size={14} /></button>
        )}
        {!node.locked && !isPoint && <button type="button" className="bkIcon bkPTool bkGrip" aria-label={`Move ${label}: drag it, or use the up and down keys`} title="Drag to move it" onPointerDown={e => drag.start(e, node.id)} onKeyDown={e => gripKey(e, node)}><GripIcon size={12} /></button>}
        {isLine || isPoint ? (desk?.square?.(node, label) ?? <AssignSquare node={node} title={label} />) : <span className="bkPCount" title={`${lines} ${lines === 1 ? 'plotline' : 'plotlines'}`}>{lines}</span>}
      </div>,
      ...(adding === node.id ? [
        <div key={`${node.id}+`} className="bkPAdd" style={{ marginLeft: (depth + 1) * DEPTH }}>
          {offers.map(k => <button key={k} type="button" className="bkBtn" onClick={() => add(node, k)}><PlusIcon size={12} /> {(k === 'plotline' ? THING[elementOf(node, byId)] : undefined) ?? k}</button>)}
        </div>,
      ] : []),
      ...(desk?.card && node.id === focused ? [<Fragment key={`${node.id}:card`}>{desk.card(node, depth)}</Fragment>] : []),
      ...(open ? kids.flatMap(k => row(k, depth + 1)) : []),
    ]
  }
  // Setting's tree is its places (ST3): its top places stand where another element's categories do.
  const catsOf = (e: PlotElement) => under2(null).filter(n => (e === 'setting' ? n.kind === 'place' : n.kind === 'category' && elementOfCategory(n) === e))
  const mine = catsOf('custom').flatMap(c => row(c, 0))
  // (The Timeline, ST9, has its moments under it, read only, ST10: its count is its calendars.)
  const calendars = w.activeProject?.settings.timeSystems?.length ?? 0
  const elements = PLOT_ELEMENTS.filter(e => e !== 'custom').flatMap(e => {
    const cats = e === 'timeline' ? [] : catsOf(e), id = elementNodeId(e)
    const list = e === 'timeline' ? (timeRows && !filtering && calendars > 0 ? [<TimelineRows key="tl-rows" w={w} depth={1} onPick={onPick} />] : []) : cats.flatMap(c => row(c, 1))
    const lines = e === 'timeline' ? calendars : cats.reduce((n, c) => n + plotlinesUnder(c, children).length, 0)
    const word = e === 'setting' ? ['place', 'places'] : e === 'timeline' ? ['calendar', 'calendars'] : ['plotline', 'plotlines']
    if (filtering && list.length === 0) return []
    const timeChev = e === 'timeline' && calendars > 0 && (
      <button type="button" className="bkChev" aria-expanded={timeRows} aria-label={`${timeRows ? 'Fold' : 'Unfold'} the moments of the Timeline`} title={timeRows ? 'Fold' : 'Unfold'} onClick={() => setTimeRows(!timeRows)}>
        {timeRows ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}
      </button>
    )
    return [
      <div key={id} className={`bkPRow bkPRow--element${id === focused ? ' bkPRow--on' : ''}`} data-row={id}>
        {timeChev || chevron(id, ELEMENT_LABEL[e], cats.length > 0)}
        {byId.has(id) ? <button type="button" className="bkPName bkGrow" aria-current={id === focused || undefined} onClick={() => onPick(id)}>{ELEMENT_LABEL[e]}</button> : <span className="bkPName bkGrow">{ELEMENT_LABEL[e]}</span>}
        {e === 'timeline' ? null : e === 'setting'
          ? <button type="button" className="bkIcon bkPTool" aria-label="Add a place to Setting" title="Add a place" onClick={() => { setFolded(prev => prev.filter(x => x !== id)); add(null, 'place') }}><PlusIcon size={14} /></button>
          : <button type="button" className="bkIcon bkPTool" aria-label={`Add a category to ${ELEMENT_LABEL[e]}`} title="Add a category of your own" onClick={() => { setFolded(prev => prev.filter(x => x !== id)); if (!desk?.onAdd?.(null, 'category', e)) onPick(w.addElementCategory(e), true) }}><PlusIcon size={14} /></button>}
        <span className="bkPCount" title={`${lines} ${lines === 1 ? word[0] : word[1]}`}>{lines}</span>
      </div>,
      ...(desk?.card && id === focused && byId.has(id) ? [<Fragment key={`${id}:card`}>{desk.card(byId.get(id)!, 0)}</Fragment>] : []),
      ...(e === 'timeline' || !shut.has(id) || words !== '' ? list : []),
    ]
  })
  const tog = (on: boolean, set: (v: boolean) => void, label: string, Icon: ComponentType<IconProps>, disabled = false) => (
    <button type="button" className="bkIcon" aria-pressed={on} aria-label={label} title={label} disabled={disabled} onClick={() => set(!on)}><Icon size={14} /></button>
  )
  const hereKind = here ? ix.byId.get(here)?.kind : undefined
  return (
    <div className="bkPTree" data-plottree="">
      {!desk && <>
      <div className="bkTools">
        <label className="bkFind"><SearchIcon size={14} /><input aria-label="Search the plot" placeholder="Search the plot" value={find} onChange={e => setFind(e.target.value)} /></label>
        <button type="button" className="bkBtn" onClick={() => add(null, 'category')}><PlusIcon size={13} /> Category</button>
        <PresetPicker onChoose={preset => onPick(w.addPlotPreset(preset))} />
      </div>
      <div className="bkTools">
        <div className="bkSeg" role="group" aria-label="Show">
          {([['all', 'All'], ['assigned', 'Assigned'], ['loose', 'Not assigned']] as const).map(([v, t]) => <button key={v} type="button" aria-pressed={shown === v} onClick={() => setShown(v)}>{t}</button>)}
        </div>
      </div>
      <div className="bkTools">
        {tog(onlyHere && hereKind !== undefined, setOnlyHere, hereKind ? `Only what touches this ${hereKind}` : 'Only what touches the book or chapter chosen: choose one in the Outline first', FilterIcon, hereKind === undefined)}
        {tog(descs, setDescs, 'Descriptions', ListIcon)}
        {tog(keys, setKeys, 'Keywords and links', LinkIcon)}
        {tog(points, setPoints, 'Plotpoints', PinIcon)}
        {tog(byHand, setByHand, byHand ? 'In your own order. Press for A to Z' : 'A to Z. Press for your own order', SortAzIcon)}
        {tog(elementsFirst, setElementsFirst, elementsFirst ? 'Put your own plots above the elements' : 'Put the elements above your own plots', SwapIcon)}
        <span className="bkGrow" />
        <span className="bkDots" role="group" aria-label="Fold a whole level">
          {LEVELS.filter(([kind]) => kind !== 'plotline' || points).map(([kind, plural]) => {
            const nodes = w.plotNodes.filter(n => n.kind === kind && under(n).length > 0), open = nodes.some(n => !shut.has(n.id)), label = `${open ? 'Fold' : 'Unfold'} all ${plural}`
            return (
              <button
                key={kind} type="button" aria-pressed={open} aria-label={label} title={label} disabled={nodes.length === 0}
                onClick={() => setFolded(prev => (open ? [...new Set([...prev, ...nodes.map(n => n.id)])] : prev.filter(id => !nodes.some(n => n.id === id))))}
              ><i /></button>
            )
          })}
        </span>
      </div>
      </>}
      {failed && <p role="alert">It could not be made. Try again.</p>}
      <div ref={rows} className="bkPRows">
        {elementsFirst && elements}
        {elementsFirst && elements.length > 0 && <div className="bkPBreak" />}
        {mine}
        {mine.length === 0 && !filtering && <p className="bkSoft">{desk ? 'No plots of your own yet. The plus above adds a plotline, a category to keep some in, or a preset.' : 'No plots of your own yet. Start with a category, or a preset.'}</p>}
        {!elementsFirst && elements.length > 0 && <div className="bkPBreak" />}
        {!elementsFirst && elements}
        {filtering && mine.length === 0 && elements.length === 0 && <p>Nothing matches.</p>}
      </div>
    </div>
  )
}

// A place's outline, drawn small, and how many places are in it and what is set there.
function PlaceGlance({ node, outline, places, set }: { node: PlotNode; outline: PlaceOutline | undefined; places: number; set: number }) {
  const say = glanceSay(places, set)
  const d = outline ? thumbPath(outline, 16) : ''
  if (!d && !say) return null
  return (
    <span className="bkPGlance" title={say || undefined}>
      {d && <svg className="bkPThumb" viewBox="0 0 16 16" width={16} height={16} role="img" aria-label={`The outline of ${nodeLabel(node)}`}><path d={d} /></svg>}
      {say && <span>{say}</span>}
    </span>
  )
}
