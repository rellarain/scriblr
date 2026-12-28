import { useState, type ReactNode } from 'react'
import type { MapLevel, PlotNode, PlotNodeKind } from '../../../../../api/types'
import { PlusIcon } from '../../../../icons'
import { FieldEditor, FieldGroups, type PlotDrag, type PlotUi } from '../../FieldBlocks'
import { PlotChipField } from '../../PlotChipField'
import { ELEMENT_LABEL, elementNodeOf, elementOf, elementOfCategory } from '../../plotElements'
import { textOf } from '../../plotFields'
import { PlotOrderToggle } from '../../plotOrder'
import { AdminFields, HueField, LockedFields, LockedNote, NO_DRAG, WorldConsole, deleteWorldThing, mayAdd } from '../../plotParts'
import { nodeLabel, plotTrail, sortByTitle } from '../../plotTree'
import { levelName } from '../../maps/mapLevels'
import { firstLevelUnder, isLine as takesLines, levelsInUse, levelsUnder, placeLevelName } from '../../settingLevels'
import { AutoTextarea, DeleteControl } from '../../shared'
import { useStoredState } from '../../storage'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import NodeFlags, { type Flags } from '../NodeFlags'
import { placesOf, type OutlineIndex } from './assigning'
import { AssignSquare, placeName } from './assignTool'
import { nodeLook } from './plotLook'
import PlaceMap from './PlaceMap'
import TimelinePane from '../../timeline/TimelinePane'
import { TimePicker } from '../../TimePicker'
import { compareMoments } from '../../../../../lib/calendar'
import { hasTime } from '../../timeSystem'

// The Timeline element's tab (its lanes, time systems, a moment, or the element), kept apart from the other tools' tab so it can be opened on one of
// them from elsewhere.
export { TIMELINE_TAB } from '../../timeline/TimelinePane'

const kindOf = (n: PlotNode): string => (n.kind === 'place' ? placeLevelName(n) : n.kind === 'element' ? 'element' : n.characterId ? 'Character' : n.itemId ? 'Item' : n.mapId ? 'Place' : n.kind)
// A node with a map shown beside it (ST3): a place, or the Setting element (once it has a place, it has a map: the one its top places are on).
export const hasMap = (n: PlotNode): boolean => n.kind === 'place' || (n.kind === 'element' && n.element === 'setting' && !!n.mapId)
// The Timeline element (ST9): its lanes, time systems and moments are its tools (ST10).
export const isTimeline = (n: PlotNode): boolean => n.kind === 'element' && n.element === 'timeline'
// A node with tools of its own beside its plotpoints: a character's, an item's or a place's plotline, the Setting element's map, or the Timeline's
// time systems.
const thingOf = (n: PlotNode): boolean => (takesLines(n) && !!(n.characterId ?? n.itemId ?? n.mapId)) || hasMap(n) || isTimeline(n)
export const hasTools = thingOf
// Where a plotpoint or a plotline is, in words.
export function whereSay(ix: OutlineIndex, node: PlotNode): string {
  const places = placesOf(ix, node)
  return places.length === 0 ? 'Not assigned yet' : `${placeName(ix, places[0].node)}${places.length > 1 ? `, and ${places.length - 1} more` : ''}`
}

// A node of the plot: what it is in, its name, then everything about it to change. A character's, an item's or a place's tools are in it too, beside
// its plotpoints (each with its square, to place it).
export default function NodePane({ w, ix, node, ui, flags, onPick, wide = false, onWide, extra }: {
  w: WriterWorkspace
  ix: OutlineIndex
  node: PlotNode
  ui: PlotUi
  flags: Flags
  onPick: (id: string, fresh?: boolean) => void
  // A map shown wide (the Plot tab's list folded to a strip, ST4), and how to change it.
  wide?: boolean
  onWide?: (wide: boolean) => void
  // What the Plot tab puts under a node's editor (the Setting element's levels, what a character knows).
  extra?: ReactNode
}) {
  const byId = w.plotNodeById
  const [worldTab, setWorldTab] = useStoredState<'tools' | 'beats'>('scriblr.writer.bookcase.worldTab', 'tools')
  const [tab, setTab] = [worldTab, setWorldTab]
  const isElement = node.kind === 'element'
  const thing = thingOf(node)
  const label = nodeLabel(node)
  const top = node.kind === 'category' || (node.kind === 'place' && !node.parentId) ? node : plotTrail(node, byId)[0]
  const element = top && !isElement && elementOfCategory(top) !== 'custom' ? elementNodeOf(top, byId) : undefined
  const up = [...(element ? [element] : []), ...plotTrail(node, byId)]
  const tools = thing && tab === 'tools'
  return (
    <div className="bkNode" data-knode={node.id} style={nodeLook(node, byId, w.projectHue)}>
      {up.length > 0 && (
        <div className="bkChips" role="group" aria-label={`What ${label} is in`}>
          {up.map(u => <button key={u.id} type="button" className="bkChip bkChip--hued" style={nodeLook(u, byId, w.projectHue)} onClick={() => onPick(u.id)}>{u.kind === 'element' ? ELEMENT_LABEL[elementOfCategory(u)] : nodeLabel(u)}</button>)}
        </div>
      )}
      <div className="bkNodeHead bkHued">
        <div className="bkGrow"><span className="bkLab">{kindOf(node)}</span><h4>{isElement ? ELEMENT_LABEL[elementOfCategory(node)] : label}</h4></div>
      </div>
      {isTimeline(node) && <TimelinePane w={w} onPick={onPick} element={<Edit w={w} ix={ix} node={node} ui={ui} thing={thing} onPick={onPick} />} />}
      {thing && !isTimeline(node) && (
        <div className="bkRow">
          <div className="bkSeg" role="group" aria-label={`What to show of ${label}`}>
            <button type="button" aria-pressed={tab === 'tools'} onClick={() => setTab('tools')}>{node.mapId || node.kind === 'place' ? 'Map' : node.itemId ? 'Item' : 'Character'}</button>
            <button type="button" aria-pressed={tab === 'beats'} onClick={() => setTab('beats')}>{isElement ? 'Element' : 'Plotpoints'}</button>
          </div>
        </div>
      )}
      {isTimeline(node) ? null
        : tools && hasMap(node) && node.mapId
        ? <PlaceMap w={w} node={node} wide={wide} onWide={v => onWide?.(v)} onPick={onPick} renderEdit={n => <Edit key={n.id} w={w} ix={ix} node={n} ui={ui} thing={thingOf(n)} onPick={onPick} />} />
        : tools ? <div className="wrCharLineTiles bkWorldTools"><WorldConsole w={w} node={node} /></div>
        : <div className="bkEdit"><Edit w={w} ix={ix} node={node} ui={ui} thing={thing} onPick={onPick} /></div>}
      {!tools && !isTimeline(node) && extra}
      {!tools && !isElement && <NodeFlags key={node.id} flags={flags} tree="plot" nodeId={node.id} label={label} />}
    </div>
  )
}

// A plotline's or a place's span (ST9): when it starts and ends, each in any calendar (joined to the place's map in time in ST10).
function SpanField({ w, node, label }: { w: WriterWorkspace; node: PlotNode; label: string }) {
  const systems = w.activeProject?.settings.timeSystems ?? []
  const span = node.span ?? {}
  const set = (patch: { start?: PlotNode['time']; end?: PlotNode['time'] }) => {
    const next = { ...span, ...patch }
    w.setPlotTime(node.id, { span: hasTime(next.start) || hasTime(next.end) ? next : null })
  }
  const backwards = hasTime(span.start) && hasTime(span.end) && compareMoments(systems, span.start, span.end) > 0
  return (
    <div className="bkField">
      <span>Span</span>
      <div className="bkRow bkRow--wrap bkSpan" role="group" aria-label={`Span of ${label}`}>
        <TimePicker systems={systems} value={span.start} label={`Start of ${label}`} placeholder="Starts" onChange={start => set({ start })} />
        <span className="bkSoft">to</span>
        <TimePicker systems={systems} value={span.end} label={`End of ${label}`} placeholder="Ends" onChange={end => set({ end })} />
      </div>
      {backwards && <p className="bkSoft" role="alert">It ends before it starts.</p>}
    </div>
  )
}

// What is in a node, as chips, and a button for each kind it can take. An element takes categories: the writer's own, beside the admin's.
function Under({ w, node, onPick }: { w: WriterWorkspace; node: PlotNode; onPick: (id: string, fresh?: boolean) => void }) {
  const [failed, setFailed] = useState(false)
  const byId = w.plotNodeById
  const isElement = node.kind === 'element'
  if (node.kind === 'place' || (isElement && elementOfCategory(node) === 'setting')) return <PlacesUnder w={w} node={node} onPick={onPick} />
  // Nothing is filed under the Timeline: it shows the other elements' times in order.
  if (isElement && elementOfCategory(node) === 'timeline') return <p className="bkSoft">Nothing is filed under the Timeline: it puts the times given everywhere else (scenes, plotpoints, Time fields, spans) in order, in the calendars set up in its Time systems.</p>
  const kids = sortByTitle(isElement
    ? (w.plotChildrenByParentId.get(null) ?? []).filter(n => n.kind === 'category' && elementOfCategory(n) === elementOfCategory(node))
    : (w.plotChildrenByParentId.get(node.id) ?? []).filter(n => n.kind !== 'plotpoint'))
  const offers: PlotNodeKind[] = isElement ? ['category']
    : (node.kind === 'category' ? ['subcategory', 'cluster', 'plotline'] as const : node.kind === 'subcategory' ? ['cluster', 'plotline'] as const : ['plotline'] as const).filter(k => mayAdd(node, k))
  const what = isElement ? 'custom' : elementOf(node, byId)
  const add = (kind: PlotNodeKind) => {
    setFailed(false)
    const make = kind !== 'plotline' ? null : what === 'character' ? w.addCharacter : what === 'items' ? w.addItem : what === 'setting' ? w.addPlace : null
    if (make) void make(node.id).then(id => { if (id) onPick(id, true) }, () => setFailed(true))
    else onPick(isElement ? w.addElementCategory(elementOfCategory(node)) : w.addPlotNode(node.id, kind), true)
  }
  if (kids.length === 0 && offers.length === 0) return null
  return (
    <div className="bkStack">
      <span className="bkLab">Under it</span>
      <div className="bkChips">
        {kids.map(k => <button key={k.id} type="button" className="bkChip bkChip--hued" style={nodeLook(k, byId, w.projectHue)} onClick={() => onPick(k.id)}>{nodeLabel(k)}</button>)}
        {kids.length === 0 && <span className="bkSoft">Nothing yet.</span>}
      </div>
      {offers.length > 0 && <div className="bkRow bkRow--wrap">{offers.map(k => <button key={k} type="button" className="bkBtn" onClick={() => add(k)}><PlusIcon size={13} /> {k === 'plotline' ? ({ character: 'Character', items: 'Item', setting: 'Place' } as Record<string, string>)[what] ?? 'Plotline' : k[0].toUpperCase() + k.slice(1)}</button>)}</div>}
      {failed && <p role="alert">It could not be made. Try again.</p>}
    </div>
  )
}

// The places in a place (or at the top of Setting), and a new one at a level below it (of the levels in use: the project's Setting levels).
function PlacesUnder({ w, node, onPick }: { w: WriterWorkspace; node: PlotNode; onPick: (id: string, fresh?: boolean) => void }) {
  const byId = w.plotNodeById
  const parent = node.kind === 'place' ? node : null
  const kids = sortByTitle((w.plotChildrenByParentId.get(parent?.id ?? null) ?? []).filter(n => n.kind === 'place'))
  const offered = levelsUnder(parent, levelsInUse(w.activeProject?.settings))
  const [picked, setPicked] = useState<MapLevel | ''>('')
  const first = firstLevelUnder(parent, levelsInUse(w.activeProject?.settings))
  const level: MapLevel | undefined = picked && offered.includes(picked) ? picked : offered.includes(first) ? first : offered[0]
  const add = () => { void w.addPlace(parent?.id ?? null, 'New place', level).then(id => { if (id) onPick(id, true) }) }
  return (
    <div className="bkStack">
      <span className="bkLab">Places in it</span>
      <div className="bkChips">
        {kids.map(k => <button key={k.id} type="button" className="bkChip bkChip--hued" style={nodeLook(k, byId, w.projectHue)} onClick={() => onPick(k.id)}>{nodeLabel(k)}</button>)}
        {kids.length === 0 && <span className="bkSoft">Nothing yet.</span>}
      </div>
      {level && (
        <div className="bkRow bkRow--wrap">
          <button type="button" className="bkBtn" onClick={add}><PlusIcon size={13} /> Place</button>
          <label className="bkRow"><span className="bkLab">Level</span>
            <select value={level} aria-label="The new place's level" onChange={e => setPicked(e.target.value as MapLevel)}>
              {offered.map(l => <option key={l} value={l}>{levelName(l)}</option>)}
            </select>
          </label>
        </div>
      )}
    </div>
  )
}

function Edit({ w, ix, node, ui, thing, onPick }: { w: WriterWorkspace; ix: OutlineIndex; node: PlotNode; ui: PlotUi; thing: boolean; onPick: (id: string, fresh?: boolean) => void }) {
  const [dragFieldId, setDragFieldId] = useState<string | null>(null)
  const [dragSetId, setDragSetId] = useState<string | null>(null)
  const [showAssigned, setShowAssigned] = useState(true)
  const byId = w.plotNodeById
  const label = nodeLabel(node)
  const isElement = node.kind === 'element', isLine = takesLines(node), isPlace = node.kind === 'place'
  const beats = (w.plotChildrenByParentId.get(node.id) ?? []).filter(p => p.kind === 'plotpoint')
  const assigned = isLine && beats.some(p => placesOf(ix, p).length > 0)
  const fieldDrag = { dragFieldId, setDragFieldId, dragSetId, setDragSetId }
  const drag: PlotDrag = {
    ...fieldDrag, dragId: w.plotDragId,
    valueDrag: id => ({
      onDragStart: e => {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', id)
        const card = (e.currentTarget as HTMLElement).closest('[data-point]')
        if (card) e.dataTransfer.setDragImage(card, 12, 12)
        w.setPlotDragId(id)
      },
      onDragEnd: () => w.setPlotDragId(null),
    }),
    dropIntoField: fieldId => { if (w.plotDragId) w.movePlotValue(w.plotDragId, fieldId); w.setPlotDragId(null) },
    assign: point => ({ square: <AssignSquare node={point} title={textOf(point, byId).title || 'Untitled'} />, where: whereSay(ix, point) }),
  }
  const groupDrag: PlotDrag = { ...NO_DRAG, ...fieldDrag }
  const admin = node.adminBody?.trim()
  const field = (name: string, body: ReactNode) => <div className="bkField"><span>{name}</span>{body}</div>
  // The writer's own fields of an element (the admin's are listed above them, locked).
  const own = isElement ? { ...node, customFieldDefs: node.customFieldDefs.filter(d => !d.locked), customFieldSets: (node.customFieldSets ?? []).filter(s => !s.locked) } : node
  return (
    <>
      {node.locked && <LockedNote node={node} />}
      {!node.locked && !isElement && !thing && (
        <label className="bkField"><span>Title</span><input data-kf="" value={node.title} maxLength={200} placeholder={`${node.kind[0].toUpperCase()}${node.kind.slice(1)} title`} onChange={e => w.updatePlotNodeField(node.id, 'title', e.target.value)} /></label>
      )}
      {thing && !isElement && <p className="bkSoft">{node.characterId ? 'Named in the character\u2019s Appearance.' : node.mapId || isPlace ? 'Named on its map.' : 'Named with the item.'}</p>}
      {(node.kind === 'category' || node.kind === 'subcategory' || node.kind === 'cluster' || isPlace) && <HueField w={w} node={node} />}
      {node.locked ? node.body.trim() !== '' && <p className="bkSerif">{node.body}</p> : (
        <>
          {admin && <p className="bkSerif">{admin}</p>}
          {field(admin ? 'Your notes' : 'Description', <AutoTextarea className="bkSerif" keyField rows={2} placeholder="Description" value={node.body} aria-label={`Description of ${label}`} onChange={v => w.updatePlotNodeField(node.id, 'body', v)} />)}
          <PlotChipField w={w} node={node} noLinks={isElement} label="Keywords and links" />
        </>
      )}
      {node.locked && <LockedFields node={node} />}
      {isElement && <AdminFields node={node} label={label} />}
      {isLine && !node.locked && <SpanField w={w} node={node} label={label} />}
      {isLine ? (
        <div className="bkStack">
          <div className="bkRow bkRow--wrap">
            <span className="bkLab bkGrow">Plotpoints</span>
            <button type="button" className="bkBtn" aria-pressed={!showAssigned} onClick={() => setShowAssigned(v => !v)}>Not assigned only</button>
            <PlotOrderToggle />
          </div>
          <FieldGroups w={w} plotline={node} ui={ui} drag={drag} showAssigned={showAssigned} />
        </div>
      ) : !node.locked && <FieldEditor w={w} owner={own} ui={ui} drag={groupDrag} title={isElement && node.customFieldDefs.some(d => d.locked) ? 'Your fields' : undefined} />}
      {(!isLine || isPlace) && <Under w={w} node={node} onPick={onPick} />}
      {!node.locked && !isElement && (
        <div className="bkRow bkRow--end">
          <DeleteControl
            tone="dark" blockedReason={assigned ? 'Take its plotpoints off the outline first' : undefined}
            message={isPlace ? `Delete ${label}, its map and its plotpoints? The places in it move up a level.` : isLine ? (thing ? `Delete ${label} and everything about ${node.characterId ? 'them' : 'it'}?` : `Delete ${label} and its plotpoints?`) : `Delete ${label}? Its plotlines move to Unassigned.`}
            onConfirm={() => (thing ? deleteWorldThing(w, node) : w.deletePlotNode(node.id))}
          />
        </div>
      )}
    </>
  )
}
