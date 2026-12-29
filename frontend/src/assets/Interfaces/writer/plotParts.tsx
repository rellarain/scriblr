import { deleteCharacter } from '../../../api/charactersApi'
import { deleteItem } from '../../../api/itemsApi'
import { deleteMap } from '../../../api/mapsApi'
import type { PlotNode } from '../../../api/types'
import { LockIcon, SaveIcon } from '../../icons'
import CharactersConsole from './characters/CharactersConsole'
import { notifyCastChanged } from './characters/castStore'
import type { PlotDrag } from './FieldBlocks'
import HueSlider from './HueSlider'
import ItemsConsole from './items/ItemsConsole'
import { notifyItemsChanged } from './items/itemStore'
import MapsConsole from './maps/MapsConsole'
import { nearestOfKind } from './outlineTree'
import type { WriterWorkspace } from './useWriterWorkspace'

// The parts every editor of a plot node is made of (bookcase/plot/NodePane.tsx).

// The scenes of the project, with their locations, for a place's map (its places, and the old-locations tool).
const scenesOf = (nodes: WriterWorkspace['outlineNodes']) => nodes.filter(n => n.kind === 'scene').map(n => ({ id: n.id, title: n.title, location: n.location ?? '', placeIds: n.placeIds ?? [] }))

// What the writer may add under a node: anything under their own; under the admin's locked one (SL4) only what the admin allows.
export const mayAdd = (node: PlotNode, kind: PlotNode['kind']) => !node.locked || (kind !== 'subcategory' && (node.writerAdds ?? []).includes(kind as 'cluster' | 'plotline'))

// The colour selector of a category (measured from the project's hue), subcategory (from its category's) or cluster (from its subcategory's, or of its
// category's when it sits straight under one): each node's own range, 30 to 360 degrees either side (its kind's default until it is chosen), or Inherit.
// Saturation and lightness are the active zone's, so what the thumb shows is what the app draws.
export function HueField({ w, node }: { w: WriterWorkspace; node: PlotNode }) {
  const label = node.kind === 'place' ? 'Place colour' : node.kind === 'cluster' ? 'Cluster colour' : node.kind === 'subcategory' ? 'Subcategory colour' : 'Category colour'
  return <HueSlider label={label} {...w.plotHueSliderOf(node)} />
}

// Dragging does nothing in the category, subcategory and cluster editors (their values are not assigned there).
export const NO_DRAG: PlotDrag = {
  dragId: null, valueDrag: () => ({ onDragStart: () => {}, onDragEnd: () => {} }), dropIntoField: () => {}, dragFieldId: null, setDragFieldId: () => {},
  dragSetId: null, setDragSetId: () => {}, noPlacing: true,
}

// The admin's node (SL4): set up in AUI, so its name, description, keywords and fields are read here, not changed; the colour stays the writer's.
export function LockedNote({ node }: { node: PlotNode }) {
  const adds = node.writerAdds ?? []
  const what = adds.length === 2 ? 'plotlines and groups (clusters)' : adds.includes('cluster') ? 'groups (clusters)' : adds.includes('plotline') ? 'plotlines' : 'nothing'
  return <p className="wrLockedNote"><LockIcon size={13} /> Set up by the admin. You add {what} under it.</p>
}

// What a locked field holds, in words.
const lockedKindOf = (d: PlotNode['customFieldDefs'][number]) => (d.kind === 'text' ? 'text' : d.kind === 'multi' || d.kind === 'dropdown' ? `a choice: ${(d.options ?? []).map(o => o.label).join(', ')}` : 'plotpoints')

export function LockedFields({ node }: { node: PlotNode }) {
  if (node.customFieldDefs.length === 0) return null
  const kindOf = lockedKindOf
  return (
    <div>
      <div className="wrLabel">Fields its plotlines take</div>
      <ul className="wrLockedFields">{node.customFieldDefs.map(d => <li key={d.id}><b>{d.name}</b><span>{kindOf(d)}</span></li>)}</ul>
    </div>
  )
}

// The admin's fields on an element (PE3): shown, with what each holds, loose ones first and then each fieldset; never changed here (the plotlines
// under the element answer them).
export function AdminFields({ node, label }: { node: PlotNode; label: string }) {
  const defs = node.customFieldDefs.filter(d => d.locked)
  if (defs.length === 0) return null
  const sets = (node.customFieldSets ?? []).filter(s => s.locked)
  const loose = defs.filter(d => !sets.some(s => s.id === d.setId))
  const rows = (list: typeof defs) => <ul className="wrLockedFields">{list.map(d => <li key={d.id}><b>{d.name}</b><span>{lockedKindOf(d)}</span></li>)}</ul>
  return (
    <section className="wrFieldGroup wrAdminFields" aria-label="The admin's fields">
      <div className="wrFieldGroupHead">
        <span className="wrLabel"><LockIcon size={12} /> From the admin</span>
        <span className="wrMuted">locked · every project</span>
      </div>
      <p className="wrHint">Every plotline under {label} takes them; you answer them there.</p>
      {loose.length > 0 && rows(loose)}
      {sets.map(s => {
        const inSet = defs.filter(d => d.setId === s.id)
        return inSet.length === 0 ? null : <div key={s.id} className="wrLockedSet"><div className="wrLabel">{s.name}</div>{rows(inSet)}</div>
      })}
    </section>
  )
}

// The console of one character, item or place, in its plotline's editor (SL5a to SL5c); a place's map, or the Setting element's (ST3). What the map editor
// changes about the maps (a map made in one, renamed, at another level) comes back to the places at once (the backend keeps them in step).
export function WorldConsole({ w, node, onPlaceDetails }: { w: WriterWorkspace; node: PlotNode; onPlaceDetails?: (mapId: string) => void }) {
  const projectId = w.activeProjectId
  const open = (id: string) => { const line = w.plotNodes.find(n => n.characterId === id); if (line) w.focusPlotNode(line.id) }
  const openScene = (id: string) => { const ch = nearestOfKind(w.outlineNodes, id, 'chapter'); if (ch) w.openChapter(ch.id) }
  if (!projectId) return null
  // A new place's map is made by the server when the plot is saved (with autosave off, by the Save button).
  if (node.kind === 'place' && !node.mapId) {
    return (
      <div className="bkStack">
        <p className="bkSoft">Its map is made when the project is saved.</p>
        <div><button type="button" className="bkBtn" onClick={() => { void w.saveNow() }}><SaveIcon size={14} /> Save now</button></div>
      </div>
    )
  }
  if (node.mapId) {
    return (
      <MapsConsole
        key={node.mapId} projectId={projectId} mapId={node.mapId} projectTitle={w.activeProject?.title ?? ''} scenes={scenesOf(w.outlineNodes)}
        onSetLocation={(sceneId, location) => w.updateOutlineNode(sceneId, { location })} plotNodes={w.plotNodes} onOpenPlot={w.focusPlotNode} outline={w.outlineNodes} onOpenScene={openScene}
        onMapsChanged={w.syncPlaces} onPlaceDetails={onPlaceDetails} onPlaceMade={w.adoptPlace} startAt={w.pickedId}
      />
    )
  }
  if (node.itemId) return <ItemsConsole key={node.itemId} projectId={projectId} itemId={node.itemId} outline={w.outlineNodes} plotNodes={w.plotNodes} onOpenPlot={w.focusPlotNode} onOpenScene={openScene} />
  if (!node.characterId) return null
  return (
    <CharactersConsole
      key={node.characterId} projectId={projectId} characterId={node.characterId} outline={w.outlineNodes} plotNodes={w.plotNodes} onOpenPlot={w.focusPlotNode} onOpenCharacter={open}
      onOpenScene={openScene} w={w} line={node}
    />
  )
}

// A character, an item or a place deleted with everything about it, and then its plotline. A place's map goes first (a map already gone, or one not
// made yet, does not keep the place).
export function deleteWorldThing(w: WriterWorkspace, node: PlotNode) {
  const projectId = w.activeProjectId
  if (!projectId) return
  if (node.kind === 'place') {
    if (node.mapId) void deleteMap(projectId, node.mapId).then(() => w.deletePlotNode(node.id), () => w.deletePlotNode(node.id))
    else w.deletePlotNode(node.id)
    return
  }
  if (node.characterId) void deleteCharacter(projectId, node.characterId).then(() => { notifyCastChanged(); w.deletePlotNode(node.id) }, () => {})
  else if (node.itemId) void deleteItem(projectId, node.itemId).then(() => { notifyItemsChanged(); w.deletePlotNode(node.id) }, () => {})
  else if (node.mapId) void deleteMap(projectId, node.mapId).then(() => w.deletePlotNode(node.id), () => {})
}
