import { useEffect, useMemo, useRef, useState } from 'react'
import type { MapLevel, PlotElement, PlotNode, PlotNodeKind } from '../../../../../api/types'
import { ChevronDownIcon, ChevronRightIcon, CloseIcon, PlusIcon, SearchIcon, TreeIcon } from '../../../../icons'
import { PresetPicker } from '../../PresetPicker'
import { ELEMENT_LABEL, elementOf, elementOfCategory } from '../../plotElements'
import { usePlotKeys, usePlotLinks, usePlotUi } from '../../plotEditing'
import { mayAdd } from '../../plotParts'
import { nodeLabel } from '../../plotTree'
import { useOutlines } from '../../maps/placeOutlines'
import { firstLevelUnder, isLine as takesLines, levelsInUse, levelsUnder, settingPlaces } from '../../settingLevels'
import { useStoredState } from '../../storage'
import { useRevisionFlags } from '../../useRevisionFlags'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { placesOf } from '../../bookcase/plot/assigning'
import { placeName, useAssigning } from '../../bookcase/plot/assignTool'
import NodePane, { hasMap, hasTools } from '../../bookcase/plot/NodePane'
import PlotTree, { FOLD_LEVELS, PLOT_VIEW, foldable, type PlotShown, type TreeDesk } from '../../bookcase/plot/PlotTree'
import SettingLevels from '../../bookcase/settings/SettingLevels'
import { useDeskSide } from '../Desk'
import MenuButton, { MenuRoot, type MenuItem } from '../draft/DeskMenu'
import { ENTRY_ELEMENT, ENTRY_NAME, UNSORTED, addPoint, makeEntry, placeSpot, spotFor, type EntryKind } from './addEntry'
import LevelChips from './LevelChips'
import PlotHere from './PlotHere'
import KnowsList from './KnowsList'
import ShortCard from './ShortCard'
import TickBox from './TickBox'
import { tickOf } from './ticks'
import '../../bookcase/plot/plot.scss'
import './plotTab.scss'

// How much wider the side is while a node's editor is open beside the list (a node with tools of its own, a map, a character, the Timeline, has
// the Draft's whole room).
export const EDITOR_W = 520
const LIST_W = 300

// What is being added: its name is asked for first, in a line at the top of the tab. An entry with no `parentId` goes to the first open spot.
type AddKind = EntryKind | 'plotpoint' | 'category' | 'subcategory' | 'cluster'
interface Adding { kind: AddKind; parentId?: string | null; element?: PlotElement }
const ADD_NAME: Record<AddKind, string> = { ...ENTRY_NAME, plotpoint: 'Plotpoint', category: 'Category', subcategory: 'Subcategory', cluster: 'Cluster' }

// The desk's Plot tab (the Writer as a desk, D6): how the story's content is organised. One line of tools (the search, Add, the View menu); Here,
// what of the plot is where the writing is; and under it the rest of the plot, the tree (elements, categories, subcategories, clusters,
// plotlines, plotpoints). The node that is open has a short card under its own row; its Edit opens everything else about it beside the list, the side
// widening over the Draft for it. Something added is named first, in one line, and goes where it is said, or to the first open spot.
export default function PlotTab({ w, tickNode = null, onLine }: {
  w: WriterWorkspace
  // D7, assigning by checkboxes. The book, arc or chapter whose editor is open in the Outline: every plotline here has a tick for it.
  tickNode?: string | null
  // Told of the plotline whose editor is open here (the Outline then has a tick for it on its books, arcs and chapters).
  onLine?: (id: string | null) => void
}) {
  usePlotLinks(w)
  const index = useAssigning()!.index
  const side = useDeskSide()
  const byId = w.plotNodeById, children = w.plotChildrenByParentId
  const [mapWide, setMapWide] = useStoredState<boolean>('scriblr.writer.bookcase.mapWide', false)
  const { ui: base, openFields, setOpenFields } = usePlotUi()
  // Every field is open until it is shut (the set holds the shut ones).
  const ui = useMemo(() => ({ ...base, isOpen: (id: string) => !openFields.has(id), setOpen: (id: string, open: boolean) => base.setOpen(id, !open) }), [base, openFields])
  const box = useRef<HTMLDivElement>(null)
  const flags = useRevisionFlags(w.activeProjectId, true)
  const flagged = useMemo(() => new Set(flags.flags.filter(f => f.scope === 'node' && f.tree === 'plot' && !f.resolvedAt && f.nodeId).map(f => f.nodeId!)), [flags.flags])
  const outlines = useOutlines(w.activeProjectId, settingPlaces(w.plotNodes).map(n => `${n.id}:${n.mapId ?? ''}:${n.parentId ?? ''}`).join(','))

  // ---- what the tab shows (the tree's own switches are the tree's: PLOT_VIEW)
  const [find, setFind] = useState('')
  const [hereFirst, setHereFirst] = useStoredState<boolean>('scriblr.writer.desk.plot.hereFirst', true)
  const [restShut, setRestShut] = useStoredState<boolean>(`scriblr.writer.desk.plot.restShut.${w.activeProjectId ?? ''}`, false)
  const [folded, setFolded] = useStoredState<string[]>(PLOT_VIEW.folds(w.activeProjectId), [])
  const [descs, setDescs] = useStoredState<boolean>(PLOT_VIEW.descs, false)
  const [keywords, setKeywords] = useStoredState<boolean>(PLOT_VIEW.keys, false)
  const [points, setPoints] = useStoredState<boolean>(PLOT_VIEW.points, true)
  const [shown, setShown] = useStoredState<PlotShown>(PLOT_VIEW.shown, 'all')
  const [onlyHere, setOnlyHere] = useStoredState<boolean>(PLOT_VIEW.onlyHere, false)
  const [byHand, setByHand] = useStoredState<boolean>(PLOT_VIEW.byHand, false)
  const [elementsFirst, setElementsFirst] = useStoredState<boolean>(PLOT_VIEW.elementsFirst, false)

  // ---- the node that is open (a plotpoint is read in its plotline: opened, its plotline opens and it is pointed at)
  const focused = w.focusedPlotNode
  const node = focused?.kind === 'plotpoint' ? byId.get(focused.parentId ?? '') : focused
  const keys = usePlotKeys(w, node, ui)
  // The card is in Here when the node is there, unless it was opened from the tree beneath.
  const fromTree = useRef<string | null>(null)
  const [hereShows, setHereShows] = useState(false)
  const [editing, setEditing] = useState(false)
  const focusTitle = useRef(false)
  const pick = (id: string, fresh = false, from: 'here' | 'tree' = 'tree') => {
    const n = byId.get(id)
    // (Pressing on is done with adding.)
    if (adding && !fresh) setAdding(null)
    fromTree.current = from === 'tree' ? (n?.kind === 'plotpoint' ? n.parentId : id) : null
    if (n?.kind === 'plotpoint' && n.parentId) { w.focusPlotNode(n.parentId); w.highlightPlotpoint(id) }
    // A second press on the open row shuts its card.
    else if (!fresh && !editing && w.focusedPlotNodeId === id) w.focusPlotNode(null)
    else w.focusPlotNode(id)
    if (fresh) focusTitle.current = true
  }
  const point = (lineId: string, pointId: string) => { w.focusPlotNode(lineId); ui.setNewValueId(pointId) }
  // A node just made is there to be named: in its editor when that is open, else on its card.
  useEffect(() => {
    if (!focusTitle.current || !node) return
    focusTitle.current = false
    box.current?.querySelector<HTMLInputElement>(editing ? '.bkNode input[data-kf]' : '.dkPCard input[data-kf], .dkPCard textarea')?.focus()
  }, [node, editing])
  // What is pointed at comes into view, its field open.
  const pointed = w.highlightedPointId
  const pointedField = pointed ? byId.get(pointed)?.fieldId ?? null : null
  useEffect(() => { if (pointedField) setOpenFields(prev => { if (!prev.has(pointedField)) return prev; const next = new Set(prev); next.delete(pointedField); return next }) }, [pointedField, setOpenFields])
  useEffect(() => { if (pointed) box.current?.querySelector(`[data-point="${pointed}"]`)?.scrollIntoView?.({ block: 'center' }) }, [pointed, node?.id, editing])

  // ---- the editor, beside the list in the widened side
  const wide = side ? side.wide : undefined
  const setWide = side?.setWide, own = side?.own ?? LIST_W
  const tools = !!node && hasTools(node)
  useEffect(() => { if (editing && node) setWide?.(tools ? 'full' : own + EDITOR_W) }, [editing, node?.id, tools]) // eslint-disable-line react-hooks/exhaustive-deps
  const closeEditor = () => { setEditing(false); setWide?.(null) }
  // The side brought back to its column from its own button: the editor closes. Widened from there with a node open: its editor opens.
  useEffect(() => { if (wide === null && editing) setEditing(false); else if (wide != null && !editing && node) setEditing(true) }, [wide]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (editing && !node) closeEditor() })
  const edit = (pointId?: string) => { setEditing(true); if (pointId) w.highlightPlotpoint(pointId) }
  const lineOpen = editing && node && takesLines(node) ? node.id : null
  useEffect(() => { onLine?.(lineOpen) }, [lineOpen]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onLine?.(null), []) // eslint-disable-line react-hooks/exhaustive-deps
  // At the end of a plotline's row: a tick for the node the Outline is editing, else how often it is assigned (a press opens its editor, where the
  // Outline is ticked). A plotpoint keeps its square: it is dragged onto a scene.
  const ticked = tickNode ? index.byId.get(tickNode) : undefined
  const square = (n: PlotNode, label: string) => {
    if (!takesLines(n)) return undefined
    if (ticked) return <TickBox tick={tickOf(index, n.id, ticked.id)} label={`${label}: relevant to ${placeName(index, ticked)}`} onPress={() => w.tickPlot(n.id, ticked.id)} />
    const places = placesOf(index, n).length
    return <button type="button" className={`dkCount${places ? '' : ' dkCount--none'}`} aria-label={`${label}: assigned to ${places} ${places === 1 ? 'place' : 'places'}. Open its editor to tick where`} title={`Assigned to ${places} ${places === 1 ? 'place' : 'places'}. Its editor turns the Outline into ticks`} onClick={() => { fromTree.current = null; w.focusPlotNode(n.id); setEditing(true) }}>{places}</button>
  }

  // ---- adding: a line asks for the name first
  const [adding, setAdding] = useState<Adding | null>(null)
  const [name, setName] = useState('')
  const [said, setSaid] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const nameBox = useRef<HTMLInputElement>(null)
  const ask = (next: Adding) => { setAdding(next); setName(''); setSaid(null); setLevelPick(null); setTimeout(() => nameBox.current?.focus(), 0) }
  const group = (n: PlotNode | undefined) => n && (n.kind === 'category' || n.kind === 'subcategory' || n.kind === 'cluster')
  const line = node && takesLines(node) ? node : undefined
  // A new place (R0 FX3, from the world down): what it is, the next level down in use where it goes until another is pressed, and where that puts
  // it (the tree's own plus on a place says where itself, and offers what can be inside that place).
  const [levelPick, setLevelPick] = useState<MapLevel | null>(null)
  const newPlace = (() => {
    if (adding?.kind !== 'place') return null
    const inUse = levelsInUse(w.activeProject?.settings)
    const said = adding.parentId !== undefined
    const open = said ? (adding.parentId ? byId.get(adding.parentId) : undefined) : (() => { const id = placeSpot(w.plotNodes, node?.id ?? null); return id ? byId.get(id) : undefined })()
    const levels = said ? levelsUnder(open, inUse) : inUse
    const level = levelPick && levels.includes(levelPick) ? levelPick : firstLevelUnder(open, inUse)
    const parentId = said ? adding.parentId ?? null : placeSpot(w.plotNodes, node?.id ?? null, level)
    return { levels, level, parentId }
  })()
  // Where what is being added will go, in words.
  const whereOf = (a: Adding): string => {
    if (a.kind === 'plotpoint') return line ? nodeLabel(line) : ''
    if (a.kind === 'category') return a.element && a.element !== 'custom' ? ELEMENT_LABEL[a.element] : 'your own plots'
    if (a.kind === 'place' && newPlace) return newPlace.parentId ? nodeLabel(byId.get(newPlace.parentId) ?? { title: '', kind: 'group' }) : 'Setting'
    if (a.parentId !== undefined) return a.parentId ? nodeLabel(byId.get(a.parentId) ?? { title: '', kind: 'group' }) : 'Setting'
    if (a.kind === 'subcategory' || a.kind === 'cluster') return ''
    const spot = spotFor(w.plotNodes, a.kind, node?.id ?? null)
    return spot.parentId ? nodeLabel(byId.get(spot.parentId) ?? { title: '', kind: 'group' }) : a.kind === 'place' ? 'Setting' : `${ELEMENT_LABEL[ENTRY_ELEMENT[a.kind]]}, in a new category, ${UNSORTED}`
  }
  const make = async () => {
    const a = adding, title = name.trim()
    if (!a || !title || busy) return
    const where = whereOf(a)
    setBusy(true)
    try {
      let id: string | null = null
      if (a.kind === 'plotpoint') id = line ? addPoint(w, line, title) : null
      else if (a.kind === 'category') {
        if (a.element && a.element !== 'custom') { id = w.addElementCategory(a.element); w.updatePlotNodeField(id, 'title', title) } else id = w.addPlotNode(null, 'category', title)
      } else if (a.kind === 'subcategory' || a.kind === 'cluster') id = a.parentId ? w.addPlotNode(a.parentId, a.kind, title) : null
      else if (a.kind === 'place' && newPlace) id = await makeEntry(w, 'place', title, node?.id ?? null, newPlace.parentId, newPlace.level)
      else id = await makeEntry(w, a.kind, title, node?.id ?? null, a.parentId)
      if (!id) { setSaid('It could not be made. Try again.'); return }
      setName('')
      setSaid(a.kind === 'plotpoint' ? `Added to ${where}.` : `${title} is in ${where}.`)
      if (a.kind === 'plotpoint') w.highlightPlotpoint(id)
      else { fromTree.current = null; w.focusPlotNode(id) }
      nameBox.current?.focus()
    } catch { setSaid('It could not be made. Try again.') } finally { setBusy(false) }
  }
  // The tree's own plus on a row: the same line, with where it goes said by the row.
  const treeAdd: TreeDesk['onAdd'] = (parent: PlotNode | null, kind: PlotNodeKind, element?: PlotElement) => {
    if (kind === 'plotpoint') { if (!parent) return false; w.focusPlotNode(parent.id); ask({ kind: 'plotpoint' }); return true }
    if (kind === 'category') { ask({ kind: 'category', element: element ?? 'custom' }); return true }
    if (kind === 'subcategory' || kind === 'cluster') { ask({ kind, parentId: parent?.id ?? null }); return true }
    if (kind === 'place') { ask({ kind: 'place', parentId: parent?.kind === 'place' ? parent.id : null }); return true }
    if (kind !== 'plotline' || !parent) return false
    const e = elementOf(parent, byId)
    ask({ kind: e === 'character' ? 'character' : e === 'items' ? 'item' : e === 'setting' ? 'place' : 'plotline', parentId: parent.id })
    return true
  }
  const [presetAsk, setPresetAsk] = useState(0)
  const subUnder = node && (node.kind === 'category') && mayAdd(node, 'subcategory') ? node : undefined
  const clusterUnder = node && (node.kind === 'category' || node.kind === 'subcategory') && mayAdd(node, 'cluster') ? node : undefined
  const addMenu: MenuItem[] = [
    { head: true, label: 'Add' },
    ...(['character', 'place', 'item', 'plotline'] as const).map((kind): MenuItem => ({ label: ENTRY_NAME[kind], onPick: () => ask({ kind }) })),
    { label: line ? `Plotpoint of ${nodeLabel(line)}` : 'Plotpoint: open its plotline first', disabled: !line || !!line.locked, onPick: () => ask({ kind: 'plotpoint' }) },
    { rule: true }, { head: true, label: 'To organise' },
    { label: 'Category', onPick: () => ask({ kind: 'category', element: group(node) || node?.kind === 'element' ? elementOf(node!, byId) : 'custom' }) },
    { label: subUnder ? `Subcategory of ${nodeLabel(subUnder)}` : 'Subcategory: open its category first', disabled: !subUnder, onPick: () => ask({ kind: 'subcategory', parentId: subUnder!.id }) },
    { label: clusterUnder ? `Cluster of ${nodeLabel(clusterUnder)}` : 'Cluster: open its category first', disabled: !clusterUnder, onPick: () => ask({ kind: 'cluster', parentId: clusterUnder!.id }) },
    { rule: true }, { label: 'A preset\u2026', onPick: () => setPresetAsk(n => n + 1) },
  ]

  // ---- the View menu: every switch of the tree, and the tab's own
  const shut = new Set(folded)
  const hereKind = w.pickedId ? index.byId.get(w.pickedId)?.kind : undefined
  const viewMenu: MenuItem[] = [
    { head: true, label: 'Show' },
    ...([['all', 'All'], ['assigned', 'Assigned'], ['loose', 'Not assigned']] as const).map(([v, label]): MenuItem => ({ label, checked: shown === v, onPick: () => setShown(v) })),
    { label: hereKind ? `Only what touches this ${hereKind}` : 'Only what touches what the Outline has chosen', checked: onlyHere && hereKind !== undefined, disabled: hereKind === undefined, onPick: () => setOnlyHere(!onlyHere) },
    { rule: true },
    { label: 'Here first: what is where the writing is', checked: hereFirst, onPick: () => setHereFirst(!hereFirst) },
    { label: 'Descriptions', checked: descs, onPick: () => setDescs(!descs) },
    { label: 'Keywords and links', checked: keywords, onPick: () => setKeywords(!keywords) },
    { label: 'Plotpoints in the tree', checked: points, onPick: () => setPoints(!points) },
    { rule: true }, { head: true, label: 'Order' },
    { label: 'A to Z', checked: !byHand, onPick: () => setByHand(false) }, { label: 'My own order', checked: byHand, onPick: () => setByHand(true) },
    { label: 'Elements above my plots', checked: elementsFirst, onPick: () => setElementsFirst(!elementsFirst) },
    { rule: true }, { head: true, label: 'Fold a whole level' },
    ...FOLD_LEVELS.filter(([kind]) => kind !== 'plotline' || points).map(([kind, plural]): MenuItem => {
      const nodes = foldable(w.plotNodes, children, kind, points), open = nodes.some(n => !shut.has(n.id))
      return {
        label: `${plural[0].toUpperCase()}${plural.slice(1)}`, checked: nodes.length > 0 && !open, disabled: nodes.length === 0,
        onPick: () => setFolded(prev => (open ? [...new Set([...prev, ...nodes.map(n => n.id)])] : prev.filter(id => !nodes.some(n => n.id === id)))),
      }
    }),
  ]

  if (w.plotStatus === 'loading') return <p className="bkNote">Opening the plot…</p>
  if (w.plotStatus === 'error') return <p className="bkNote" role="alert">{w.plotError ?? 'The plot could not be opened.'}</p>

  const searching = find.trim() !== ''
  const inTree = !!node && fromTree.current === node.id
  const card = (n: PlotNode, depth = 0) => <ShortCard key={n.id} w={w} ix={index} node={n} depth={depth} outlines={outlines} onEdit={edit} onAddPoint={() => { w.focusPlotNode(n.id); ask({ kind: 'plotpoint' }) }} />
  const showHere = hereFirst && !searching
  const mapOut = editing && mapWide && !!node && hasMap(node) && !!node.mapId
  const list = (
    <div className="dkPList">
      <div className="bkTools dkPTools">
        <label className="bkFind"><SearchIcon size={14} /><input aria-label="Search the plot" placeholder="Search the plot" value={find} onChange={e => setFind(e.target.value)} /></label>
        <MenuButton className="bkIcon" label="Add to the plot" items={addMenu} wide={250}><PlusIcon size={15} /></MenuButton>
        <MenuButton className="bkBtn" label="View" title="What the plot shows" items={viewMenu} wide={270}>View <ChevronDownIcon size={12} /></MenuButton>
        <PresetPicker bare ask={presetAsk} onChoose={preset => { fromTree.current = null; w.focusPlotNode(w.addPlotPreset(preset)) }} />
      </div>
      {adding && (
        <form className="dkPAdd" aria-label={`A new ${ADD_NAME[adding.kind].toLowerCase()}`} onSubmit={e => { e.preventDefault(); void make() }} onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setAdding(null) } }}>
          <span className="dkPCardIn"><b>A new {ADD_NAME[adding.kind].toLowerCase()}</b>{whereOf(adding) && <> in {whereOf(adding)}</>}</span>
          <div className="bkRow">
            <input ref={nameBox} value={name} maxLength={200} placeholder={adding.kind === 'plotpoint' ? 'What happens' : 'Its name'} aria-label={adding.kind === 'plotpoint' ? 'What happens' : `The ${ADD_NAME[adding.kind].toLowerCase()}\u2019s name`} onChange={e => setName(e.target.value)} />
            <button type="submit" className="bkBtn bkBtn--main" disabled={!name.trim() || busy}>Add</button>
            <button type="button" className="bkIcon" aria-label="Close" title="Close (Escape)" onClick={() => setAdding(null)}><CloseIcon size={14} /></button>
          </div>
          {newPlace && newPlace.levels.length > 1 && <LevelChips levels={newPlace.levels} value={newPlace.level} label="What the new place is" onPick={setLevelPick} />}
          {said && <p className="bkSoft" role="status">{said}</p>}
        </form>
      )}
      {ticked && <p className="dkTickSay" role="status">Relevant to <b>{placeName(index, ticked)}</b>: tick its plotlines.</p>}
      {(
        <div className="dkPScroll">
          {showHere && <PlotHere w={w} ix={index} here={w.pickedId} focusedId={node?.id ?? null} allow={!inTree} card={n => card(n)} square={square} onPick={id => pick(id, false, 'here')} onShows={setHereShows} />}
          {showHere && (
            <h4 className="bkLab dkPHead">
              <button type="button" aria-expanded={!restShut} onClick={() => setRestShut(!restShut)}>{restShut ? <ChevronRightIcon size={12} /> : <ChevronDownIcon size={12} />} The rest of the plot</button>
            </h4>
          )}
          {(!showHere || !restShut) && (
            <PlotTree
              w={w} ix={index} here={w.pickedId} flagged={flagged} onPick={(id, fresh) => pick(id, fresh, 'tree')} onPoint={point}
              desk={{ find, card: showHere && hereShows ? undefined : card, onAdd: treeAdd, square }}
            />
          )}
        </div>
      )}
    </div>
  )
  return (
    <MenuRoot.Provider value={box}>
      <div ref={box} className={`bkPlot dkPlot${editing && node ? ' dkPlot--editing' : ''}`} style={editing && node ? { gridTemplateColumns: `${mapOut ? 40 : own}px minmax(0, 1fr)` } : undefined}>
        {mapOut
          ? <div className="bkPane bkPane--strip"><button type="button" className="bkIcon" aria-label="Show the tree" title="Show the tree" onClick={() => setMapWide(false)}><TreeIcon size={16} /></button></div>
          : list}
        {editing && node && (
          <section className="dkPEdit" aria-label={`${nodeLabel(node)}: its editor`} onKeyDown={keys.onKeyDown}>
            <div className="dkPEditBar">
              <span className="bkLab bkGrow">Everything about it</span>
              <button type="button" className="bkIcon" aria-label="Close the editor" title="Close the editor" onClick={closeEditor}><CloseIcon size={15} /></button>
            </div>
            <div className="bkPane bkPane--node">
              <NodePane
                key={node.id} w={w} ix={index} node={node} ui={ui} flags={flags} onPick={(id, fresh) => pick(id, fresh, 'tree')} wide={mapOut} onWide={setMapWide}
                extra={node.kind === 'element' && elementOfCategory(node) === 'setting' ? <SettingLevels w={w} />
                  : node.kind === 'plotline' && elementOf(node, byId) === 'character' ? <KnowsList w={w} ix={index} node={node} onPlot={id => pick(id, false, 'tree')} /> : undefined}
              />
            </div>
          </section>
        )}
      </div>
    </MenuRoot.Provider>
  )
}
