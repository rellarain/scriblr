import { useState, type ReactNode } from 'react'
import type { PlotNode, PlotNodeKind } from '../../../../../api/types'
import { LinkIcon, PlusIcon } from '../../../../icons'
import { FieldEditor, FieldGroups, type PlotDrag, type PlotUi } from '../../FieldBlocks'
import { PlotChipField, PlotLinkChips } from '../../PlotChipField'
import { ELEMENT_LABEL, elementNodeOf, elementOf, elementOfCategory } from '../../plotElements'
import { fieldGroups, isScrapField, textOf, valuesIn } from '../../plotFields'
import { isChoice } from '../../plotKinds'
import { linksOf } from '../../plotLinks'
import { PlotOrderToggle } from '../../plotOrder'
import { AdminFields, HueField, LockedFields, LockedNote, NO_DRAG, WorldConsole, deleteWorldThing, mayAdd } from '../../plotParts'
import { nodeLabel, plotTrail, shownKeywords, sortByTitle } from '../../plotTree'
import { AutoTextarea, DeleteControl } from '../../shared'
import { useStoredState } from '../../storage'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import NodeFlags, { type Flags } from '../NodeFlags'
import type { TileMode } from '../columns'
import { placesOf, type OutlineIndex } from './assigning'
import { AssignSquare, placeName } from './assignTool'
import { nodeLook } from './plotLook'
import WorldCard from './WorldCard'

const kindOf = (n: PlotNode): string => (n.characterId ? 'Character' : n.itemId ? 'Item' : n.mapId ? 'Place' : n.kind)
// Where a plotpoint or a plotline is, in words.
export function whereSay(ix: OutlineIndex, node: PlotNode): string {
  const places = placesOf(ix, node)
  return places.length === 0 ? 'Not assigned yet' : `${placeName(ix, places[0].node)}${places.length > 1 ? `, and ${places.length - 1} more` : ''}`
}

// A node of the plot: what it is in, its name with its assign square, then to read (its words, keywords, links, plotpoints and where each is) or to change
// (everything about it). At max it is beside the tree and a character's, an item's or a place's tools are in it; at mini it fills the tile.
export default function NodePane({ w, ix, node, mode, edit, ui, flags, onPick }: {
  w: WriterWorkspace
  ix: OutlineIndex
  node: PlotNode
  mode: TileMode
  edit: boolean
  ui: PlotUi
  flags: Flags
  onPick: (id: string, fresh?: boolean) => void
}) {
  const byId = w.plotNodeById
  const [tab, setTab] = useStoredState<'tools' | 'beats'>('scriblr.writer.bookcase.worldTab', 'tools')
  const isLine = node.kind === 'plotline', isElement = node.kind === 'element'
  const thing = isLine && !!(node.characterId ?? node.itemId ?? node.mapId)
  const label = nodeLabel(node)
  const top = node.kind === 'category' ? node : plotTrail(node, byId)[0]
  const element = top && !isElement && elementOfCategory(top) !== 'custom' ? elementNodeOf(top, byId) : undefined
  const up = [...(element ? [element] : []), ...plotTrail(node, byId)]
  const tools = thing && mode === 'max' && edit && tab === 'tools'
  return (
    <div className="bkNode" data-knode={node.id} style={nodeLook(node, byId, w.projectHue)}>
      {up.length > 0 && (
        <div className="bkChips" role="group" aria-label={`What ${label} is in`}>
          {up.map(u => <button key={u.id} type="button" className="bkChip bkChip--hued" style={nodeLook(u, byId, w.projectHue)} onClick={() => onPick(u.id)}>{u.kind === 'element' ? ELEMENT_LABEL[elementOfCategory(u)] : nodeLabel(u)}</button>)}
        </div>
      )}
      <div className="bkNodeHead bkHued">
        <div className="bkGrow"><span className="bkLab">{kindOf(node)}</span><h4>{isElement ? ELEMENT_LABEL[elementOfCategory(node)] : label}</h4></div>
        {isLine && <AssignSquare node={node} title={label} />}
      </div>
      {thing && mode === 'max' && edit && (
        <div className="bkRow">
          <div className="bkSeg" role="group" aria-label={`What to show of ${label}`}>
            <button type="button" aria-pressed={tab === 'tools'} onClick={() => setTab('tools')}>{node.mapId ? 'Map' : node.itemId ? 'Item' : 'Character'}</button>
            <button type="button" aria-pressed={tab === 'beats'} onClick={() => setTab('beats')}>Plotpoints</button>
          </div>
        </div>
      )}
      {tools ? <div className="wrCharLineTiles bkWorldTools"><WorldConsole w={w} node={node} /></div>
        : edit ? <div className="bkEdit"><Edit w={w} ix={ix} node={node} ui={ui} thing={thing} onPick={onPick} /></div>
          : <Reading w={w} ix={ix} node={node} onPick={onPick} />}
      {!tools && !isElement && <NodeFlags key={node.id} flags={flags} tree="plot" nodeId={node.id} label={label} />}
    </div>
  )
}

function Under({ w, node, onPick, adding }: { w: WriterWorkspace; node: PlotNode; onPick: (id: string, fresh?: boolean) => void; adding: boolean }) {
  const [failed, setFailed] = useState(false)
  const byId = w.plotNodeById
  const isElement = node.kind === 'element'
  const kids = sortByTitle(isElement
    ? (w.plotChildrenByParentId.get(null) ?? []).filter(n => n.kind === 'category' && elementOfCategory(n) === elementOfCategory(node))
    : (w.plotChildrenByParentId.get(node.id) ?? []).filter(n => n.kind !== 'plotpoint'))
  const offers: PlotNodeKind[] = !adding ? [] : isElement ? (elementOfCategory(node) === 'custom' ? ['category'] : [])
    : (node.kind === 'category' ? ['subcategory', 'cluster', 'plotline'] as const : node.kind === 'subcategory' ? ['cluster', 'plotline'] as const : ['plotline'] as const).filter(k => mayAdd(node, k))
  const what = isElement ? 'custom' : elementOf(node, byId)
  const add = (kind: PlotNodeKind) => {
    setFailed(false)
    const make = kind !== 'plotline' ? null : what === 'character' ? w.addCharacter : what === 'items' ? w.addItem : what === 'setting' ? w.addPlace : null
    if (make) void make(node.id).then(id => { if (id) onPick(id, true) }, () => setFailed(true))
    else onPick(w.addPlotNode(isElement ? null : node.id, kind), true)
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

function Reading({ w, ix, node, onPick }: { w: WriterWorkspace; ix: OutlineIndex; node: PlotNode; onPick: (id: string) => void }) {
  const byId = w.plotNodeById
  const own = shownKeywords(node).own, admin = node.adminBody?.trim()
  const groups = fieldGroups(node, byId)
  const fields = [...groups.plotline, ...groups.cluster, ...groups.subcategory, ...groups.category, ...groups.element]
    .map(f => ({ f, values: valuesIn(w.plotNodes, node.id, f.def.id) })).filter(x => x.values.length > 0)
  return (
    <>
      <WorldCard projectId={w.activeProjectId} node={node} />
      {admin && <p className="bkSerif">{admin}</p>}
      {node.body.trim() ? <p className="bkSerif">{node.body}</p> : !admin && <p className="bkSoft">No description yet.</p>}
      {own.length > 0 && <div className="bkChips" aria-label="Keywords">{own.map(k => <span key={k} className="bkChip">{k}</span>)}</div>}
      {linksOf(node).length > 0 && <div className="bkChips"><LinkIcon size={14} /><PlotLinkChips node={node} byId={byId} projectHue={w.projectHue} label={nodeLabel(node)} look="nav" onOpen={onPick} /></div>}
      {fields.map(({ f, values }) => (
        <div key={f.def.id} className="bkStack bkStack--close">
          <span className="bkLab">{f.def.name || 'Untitled field'}</span>
          {isChoice(f.def)
            ? <div className="bkChips">{values.map(v => <span key={v.id} className="bkChip">{textOf(v, byId).title}</span>)}</div>
            : values.map(v => {
              const text = textOf(v, byId)
              return (
                <div key={v.id} className={w.highlightedPointId === v.id ? 'bkBeat bkBeat--on' : 'bkBeat'} data-point={v.id}>
                  <div className="bkGrow"><span className="bkSerif">{text.title || 'Untitled'}</span>{text.body.trim() && <p className="bkPSub">{text.body}</p>}{node.kind === 'plotline' && !isScrapField(f.def) && <span className="bkSoft">{whereSay(ix, v)}</span>}</div>
                  {node.kind === 'plotline' && <AssignSquare node={v} title={text.title || 'Untitled'} />}
                </div>
              )
            })}
        </div>
      ))}
      {node.kind !== 'plotline' && <Under w={w} node={node} onPick={onPick} adding={false} />}
    </>
  )
}

function Edit({ w, ix, node, ui, thing, onPick }: { w: WriterWorkspace; ix: OutlineIndex; node: PlotNode; ui: PlotUi; thing: boolean; onPick: (id: string, fresh?: boolean) => void }) {
  const [dragFieldId, setDragFieldId] = useState<string | null>(null)
  const [dragSetId, setDragSetId] = useState<string | null>(null)
  const [showAssigned, setShowAssigned] = useState(true)
  const byId = w.plotNodeById
  const label = nodeLabel(node)
  const isElement = node.kind === 'element', isLine = node.kind === 'plotline'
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
      {thing && <p className="bkSoft">{node.characterId ? 'Named in the character\u2019s Appearance.' : node.mapId ? 'Named on its map.' : 'Named with the item.'}</p>}
      {(node.kind === 'category' || node.kind === 'subcategory' || node.kind === 'cluster') && <HueField w={w} node={node} />}
      {node.locked ? node.body.trim() !== '' && <p className="bkSerif">{node.body}</p> : (
        <>
          {admin && <p className="bkSerif">{admin}</p>}
          {field(admin ? 'Your notes' : 'Description', <AutoTextarea className="bkSerif" keyField rows={2} placeholder="Description" value={node.body} aria-label={`Description of ${label}`} onChange={v => w.updatePlotNodeField(node.id, 'body', v)} />)}
          <PlotChipField w={w} node={node} noLinks={isElement} label="Keywords and links" />
        </>
      )}
      {node.locked && <LockedFields node={node} />}
      {isElement && <AdminFields node={node} label={label} />}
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
      {!isLine && <Under w={w} node={node} onPick={onPick} adding />}
      {!node.locked && !isElement && (
        <div className="bkRow bkRow--end">
          <DeleteControl
            tone="dark" blockedReason={assigned ? 'Take its plotpoints off the outline first' : undefined}
            message={isLine ? (thing ? `Delete ${label} and everything about ${node.characterId ? 'them' : 'it'}?` : `Delete ${label} and its plotpoints?`) : `Delete ${label}? Its plotlines move to Unassigned.`}
            onConfirm={() => (thing ? deleteWorldThing(w, node) : w.deletePlotNode(node.id))}
          />
        </div>
      )}
    </>
  )
}
