import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { PlotElement, PlotNode } from '../../../api/types'
import type { WriterWorkspace } from './useWriterWorkspace'
import { GridViewIcon, LockIcon, OutlineIcon, PencilIcon, PlusIcon, QueueIcon, TreeIcon } from '../../icons'
import { AutoTextarea, DeleteControl } from './shared'
import { focusNodeField, useNodeKeys } from '../../../lib/nodeKeys'
import HueSlider from './HueSlider'
import { plotColors, plotColorVars } from './plotColors'
import { isPlaced } from './plotPlacement'
import { categoryOf, nodeLabel, sortByTitle, shownKeywords } from './plotTree'
import { FieldEditor, FieldGroups, type PlotDrag, type PlotUi } from './FieldBlocks'
import { PlotOutlinePanel } from './PlotOutlinePanel'
import { PlotNav, plotlineCount } from './PlotNav'
import { PlotCompare } from './PlotCompare'
import { PlotParents, type ParentState, type ParentStates } from './PlotParents'
import { PlotNodeChip } from './PlotNodeChip'
import { PlotChipField } from './PlotChipField'
import { linksOf } from './plotLinks'
import PlotpointsTab from './levels/PlotpointsTab'
import { SplitArea, type SplitTile } from './SplitArea'
import type { SplitNode } from '../../../components/tiles/splitTree'
import { ICON_PX } from './schedule/IconBtn'
import { PLOT_BREAKPOINTS, plotSizeOf, useElementWidth } from './useElementWidth'
import { useStoredState } from './storage'
import { PlotOrderToggle, usePlotOrder } from './plotOrder'
import { fieldIndex, fieldsInOrder, isScrapField, orderValues, valuesIn } from './plotFields'
import { isChoice } from './plotKinds'
import { ELEMENT_LABEL, PLOT_ELEMENTS, elementNodeOf, elementOf, elementOfCategory } from './plotElements'
import CharactersConsole from './characters/CharactersConsole'
import { notifyCastChanged, useCast } from './characters/castStore'
import { usePendingOpen, usePendingPeek } from './links/worldNav'
import MapsConsole from './maps/MapsConsole'
import { deleteMap, listMaps } from '../../../api/mapsApi'
import { deleteCharacter } from '../../../api/charactersApi'
import { deleteItem } from '../../../api/itemsApi'
import ItemsConsole from './items/ItemsConsole'
import { notifyItemsChanged, useItemStore } from './items/itemStore'
import { nearestOfKind } from './outlineTree'

// The Plot console: five tiles on a split grid (drag a title bar to move one, a divider to resize), with a rail of tile tabs in its tile's title bar
// to turn each on and off.
//   Contents    categories > subcategories > clusters > plotlines, alphabetized, each with a tick box (PlotNav.tsx)
//   Editor      the category/subcategory/cluster editor, or the plotline editor: its fields and their plotpoints. Above its title the parents
//               (category, subcategory, cluster) are collapsibles by level, each opening onto its own fields to change in place
//   Chapters    the open plotline's books and chapters (PlotOutlinePanel.tsx): a plotpoint is dragged from the Editor onto a chapter. A plotpoint
//               assigned within a chapter (to an act, scene or moment, from the Outline level) is locked here; the others can be unassigned
//   Compare     the ticked plotlines side by side (PlotCompare.tsx); it opens by itself when a second plotline is ticked
//   Plotpoints  the tray of every plotpoint, to drag onto the Outline's cards, and what is placed in the open book (levels/PlotpointsTab.tsx)
// Compare and Plotpoints start turned off. The layout and which tiles are off are kept per user. Each tile follows its own width, so the Compare
// tile's columns and its chapters panel come and go with the tile.

const counted = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`
// The scenes of the project, with their locations, for a place's map (its places, and the old-locations tool).
const scenesOf = (nodes: WriterWorkspace['outlineNodes']) => nodes.filter(n => n.kind === 'scene').map(n => ({ id: n.id, title: n.title, location: n.location ?? '' }))

// What the writer may add under a node: anything under their own; under the admin's locked one (SL4) only what the admin allows.
export const mayAdd = (node: PlotNode, kind: PlotNode['kind']) => !node.locked || (kind !== 'subcategory' && (node.writerAdds ?? []).includes(kind as 'cluster' | 'plotline'))

function ChildRows({ w, node, kind, addLabel }: { w: WriterWorkspace; node: PlotNode; kind: 'subcategory' | 'cluster' | 'plotline'; addLabel: string }) {
  const kids = sortByTitle((w.plotChildrenByParentId.get(node.id) ?? []).filter(c => c.kind === kind))
  // In the Character element a plotline is a character (SL5a), in Items an item (SL5b): + Character or + Item makes one, with its plotline.
  const element = kind === 'plotline' ? elementOf(node, w.plotNodeById) : null
  const cast = element === 'character'
  const thing = element === 'items'
  const place = element === 'setting'
  const [failed, setFailed] = useState(false)
  if (!mayAdd(node, kind) && kids.length === 0) return null
  const add = () => {
    if (!cast && !thing && !place) { w.focusPlotNode(w.addPlotNode(node.id, kind)); return }
    setFailed(false)
    void (cast ? w.addCharacter(node.id) : thing ? w.addItem(node.id) : w.addPlace(node.id)).then(id => { if (id) w.focusPlotNode(id) }, () => setFailed(true))
  }
  return (
    <div className="wrChildRows">
      <div className="wrChildRowsHead">
        <span className="wrLabel">{kind === 'subcategory' ? 'Subcategories' : kind === 'cluster' ? 'Clusters' : cast ? 'Characters' : thing ? 'Items' : place ? 'Places' : 'Plotlines'}</span>
        {mayAdd(node, kind) && (
          <button type="button" className="wrSmallBtn" onClick={add}>
            <PlusIcon size={13} /> {cast ? 'Character' : thing ? 'Item' : place ? 'Place' : addLabel}
          </button>
        )}
      </div>
      {failed && <p className="wrError" role="alert">The {thing ? 'item' : place ? 'place' : 'character'} could not be made. Try again.</p>}
      {kids.length === 0 && <p className="wrMuted">None yet.</p>}
      {kids.map(k => (
        <PlotNodeChip
          key={k.id} w={w} node={k}
          meta={k.kind === 'plotline' ? counted((w.plotChildrenByParentId.get(k.id) ?? []).length, 'plotpoint') : counted(plotlineCount(k, w.plotChildrenByParentId), 'plotline')}
        />
      ))}
    </div>
  )
}

// The colour selector of a category (measured from the project's hue), subcategory (from its category's) or cluster (from its subcategory's, or of its
// category's when it sits straight under one): each node's own range, 30 to 360 degrees either side (its kind's default until it is chosen), or Inherit.
// Saturation and lightness are the active zone's, so what the thumb shows is what the app draws.
function HueField({ w, node }: { w: WriterWorkspace; node: PlotNode }) {
  const label = node.kind === 'cluster' ? 'Cluster colour' : node.kind === 'subcategory' ? 'Subcategory colour' : 'Category colour'
  return <HueSlider label={label} {...w.plotHueSliderOf(node)} />
}

// A plot editor's description: as tall as its text.
function DescriptionField({ w, node, label }: { w: WriterWorkspace; node: PlotNode; label?: string }) {
  return (
    <AutoTextarea
      className="wrField wrField--grow" keyField={label === undefined} rows={2} placeholder="Description" value={node.body} aria-label={label}
      onChange={value => w.updatePlotNodeField(node.id, 'body', value)}
    />
  )
}

// What a parent chip opens onto in an editor (PlotParents.tsx): the parent's own title, description, colour, keywords and links, changed in place.
function ParentFields({ w, node }: { w: WriterWorkspace; node: PlotNode }) {
  const kind = `${node.kind.charAt(0).toUpperCase()}${node.kind.slice(1)}`
  if (node.locked) return <div className="wrParentEdit"><LockedNote node={node} /><HueField w={w} node={node} /></div>
  return (
    <div className="wrParentEdit">
      <input
        className="wrField" aria-label={`${kind} title`} placeholder={`${kind} title`} value={node.title}
        onChange={e => w.updatePlotNodeField(node.id, 'title', e.target.value)}
      />
      <DescriptionField w={w} node={node} label={`${kind} description`} />
      <HueField w={w} node={node} />
      <PlotChipField w={w} node={node} />
    </div>
  )
}

// Dragging does nothing in the category, subcategory and cluster editors (their values are not assigned there).
const NO_DRAG: PlotDrag = {
  dragId: null, valueDrag: () => ({ onDragStart: () => {}, onDragEnd: () => {} }), dropIntoField: () => {}, dragFieldId: null, setDragFieldId: () => {},
  dragSetId: null, setDragSetId: () => {}, noPlacing: true,
}

// The admin's node (SL4): set up in AUI, so its name, description, keywords and fields are read here, not changed; the colour stays the writer's.
function LockedNote({ node }: { node: PlotNode }) {
  const adds = node.writerAdds ?? []
  const what = adds.length === 2 ? 'plotlines and groups (clusters)' : adds.includes('cluster') ? 'groups (clusters)' : adds.includes('plotline') ? 'plotlines' : 'nothing'
  return <p className="wrLockedNote"><LockIcon size={13} /> Set up by the admin. You add {what} under it.</p>
}

// What a locked field holds, in words.
const lockedKindOf = (d: PlotNode['customFieldDefs'][number]) => (d.kind === 'text' ? 'text' : d.kind === 'multi' || d.kind === 'dropdown' ? `a choice: ${(d.options ?? []).map(o => o.label).join(', ')}` : 'plotpoints')

function LockedFields({ node }: { node: PlotNode }) {
  if (node.customFieldDefs.length === 0) return null
  const kindOf = lockedKindOf
  return (
    <div>
      <div className="wrLabel">Fields its plotlines take</div>
      <ul className="wrLockedFields">{node.customFieldDefs.map(d => <li key={d.id}><b>{d.name}</b><span>{kindOf(d)}</span></li>)}</ul>
    </div>
  )
}

function LockedCategoryEditor({ w, node }: { w: WriterWorkspace; node: PlotNode }) {
  const colors = plotColors(node, w.plotNodeById, w.projectHue)
  return (
    <>
      <div className="wrCardPanelHead">
        <span className="wrKindBadge">{node.kind}</span>
        <h3 className="wrTitleField wrTitleField--locked">{nodeLabel(node)}</h3>
      </div>
      <LockedNote node={node} />
      {node.body.trim() !== '' && <div><div className="wrLabel">Description</div><p className="wrLockedText">{node.body}</p></div>}
      <HueField w={w} node={node} />
      <p className="wrNavChips" role="list" aria-label={`Keywords of ${nodeLabel(node)}`} style={plotColorVars(colors)}>
        {shownKeywords(node).name && <span className="wrNavChip wrNavChip--name" role="listitem">{shownKeywords(node).name}</span>}
        {shownKeywords(node).own.map(k => <span key={k} className="wrNavChip" role="listitem">{k}</span>)}
      </p>
      <LockedFields node={node} />
    </>
  )
}

// The admin's fields on an element (PE3): shown, with what each holds, loose ones first and then each fieldset; never changed here (the plotlines
// under the element answer them).
function AdminFields({ node, label }: { node: PlotNode; label: string }) {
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

// The element a node is in, by its category (PE2): its node, when the plot has it.
const elementAbove = (w: WriterWorkspace, node: PlotNode) => { const cat = categoryOf(node, w.plotNodeById); return cat ? elementNodeOf(cat, w.plotNodeById) : undefined }

// An element's editor (the plot elements as a level, PE2; wui-v1.md): its kind and fixed name, its description and keywords (no links), its fields
// and fieldsets (each value in them reaches every plotline under the element as a reference) and its categories. It is drawn in the project's
// colour (no colour of its own). On the six built-in elements the admin's description, keywords and fields (PE3) stand locked, the writer's own
// notes, keywords, fields and values beside them; Custom is the writer's, with + Category. Never renamed, never deleted.
function ElementEditor({ w, node, ui }: { w: WriterWorkspace; node: PlotNode; ui: PlotUi }) {
  const [dragFieldId, setDragFieldId] = useState<string | null>(null)
  const [dragSetId, setDragSetId] = useState<string | null>(null)
  const element = elementOfCategory(node)
  const label = ELEMENT_LABEL[element]
  const custom = element === 'custom'
  const colors = plotColors({ ...node, kind: 'category', hue: null }, w.plotNodeById, w.projectHue)
  const adminBody = (node.adminBody ?? '').trim()
  const adminFields = node.customFieldDefs.some(d => d.locked)
  const fromAdmin = adminBody !== '' || (node.adminKeywords ?? []).length > 0 || adminFields
  // The writer's own fields and fieldsets (the admin's are listed above them, locked).
  const own = useMemo(() => ({ ...node, customFieldDefs: node.customFieldDefs.filter(d => !d.locked), customFieldSets: (node.customFieldSets ?? []).filter(s => !s.locked) }), [node])
  const cats = sortByTitle((w.plotChildrenByParentId.get(null) ?? []).filter(n => n.kind === 'category' && elementOfCategory(n) === element))
  return (
    <div className="wrCardPanel wrCardPanel--category wrCardPanel--element" data-knode={node.id} style={plotColorVars(colors)}>
      <div className="wrCardPanelHead">
        <span className="wrKindBadge">element</span>
        <h3 className="wrTitleField wrTitleField--locked">{label}</h3>
        <span className="wrFixedNote" title="The seven elements keep their names"><LockIcon size={12} /> Its name is fixed</span>
      </div>
      {custom
        ? <p className="wrHint">Your own element: its description, keywords, fields and fieldsets are yours, and so are its categories.</p>
        : fromAdmin
          ? <p className="wrLockedNote"><LockIcon size={13} /> Set up by the admin, with yours beside it: the admin&apos;s description, keywords and fields are locked; your notes, keywords, fields and values you change.</p>
          : <p className="wrHint">The admin has not set up {label} yet: its description, keywords and fields here are yours.</p>}
      {adminBody !== '' && <div><div className="wrLabel">Description</div><p className="wrLockedText">{adminBody}</p></div>}
      <div>
        <div className="wrLabel">{adminBody !== '' ? 'Your notes' : 'Description'}</div>
        <DescriptionField w={w} node={node} />
      </div>
      <PlotChipField w={w} node={node} noLinks />
      <AdminFields node={node} label={label} />
      <FieldEditor w={w} owner={own} ui={ui} drag={{ ...NO_DRAG, dragFieldId, setDragFieldId, dragSetId, setDragSetId }} title={adminFields ? 'Your fields' : undefined} />
      <div className="wrChildRows">
        <div className="wrChildRowsHead">
          <span className="wrLabel">Categories</span>
          {custom && (
            <button type="button" className="wrSmallBtn" onClick={() => w.focusPlotNode(w.addPlotNode(null, 'category'))}>
              <PlusIcon size={13} /> Category
            </button>
          )}
        </div>
        {cats.length === 0 && <p className="wrMuted">{custom ? 'None yet.' : `None yet: the admin sets up the categories of ${label}, and you add plotlines under them.`}</p>}
        {cats.map(k => <PlotNodeChip key={k.id} w={w} node={k} meta={counted(plotlineCount(k, w.plotChildrenByParentId), 'plotline')} />)}
        {!custom && <p className="wrHint">Its categories are the admin&apos;s; your own categories go in Custom.</p>}
      </div>
    </div>
  )
}

function CategoryEditor({ w, node, ui }: { w: WriterWorkspace; node: PlotNode; ui: PlotUi }) {
  const [dragFieldId, setDragFieldId] = useState<string | null>(null)
  const [dragSetId, setDragSetId] = useState<string | null>(null)
  const isCategory = node.kind === 'category'
  const colors = plotColors(node, w.plotNodeById, w.projectHue)
  return (
    <div className={`wrCardPanel wrCardPanel--${node.kind}`} data-knode={node.id} style={plotColorVars(colors)}>
      <PlotParents node={node} byId={w.plotNodeById} projectHue={w.projectHue} states={ui.parentStates} onState={ui.setParentState} onOpen={w.focusPlotNode} renderEditor={p => <ParentFields w={w} node={p} />} element={elementAbove(w, node)} />
      {node.locked ? <LockedCategoryEditor w={w} node={node} /> : (
        <>
          <div className="wrCardPanelHead">
            <span className="wrKindBadge">{node.kind}</span>
            <input className="wrTitleField" data-kf="" value={node.title} onChange={e => w.updatePlotNodeField(node.id, 'title', e.target.value)} placeholder={`${node.kind.charAt(0).toUpperCase()}${node.kind.slice(1)} title`} />
            <DeleteControl
              tone="dark" message={`Delete ${nodeLabel(node)}? Its plotlines move to Unassigned.`}
              onConfirm={() => w.deletePlotNode(node.id)}
            />
          </div>
          <div>
            <div className="wrLabel">Description</div>
            <DescriptionField w={w} node={node} />
          </div>
          <HueField w={w} node={node} />
          <PlotChipField w={w} node={node} />
          <FieldEditor w={w} owner={node} ui={ui} drag={{ ...NO_DRAG, dragFieldId, setDragFieldId, dragSetId, setDragSetId }} />
        </>
      )}
      {isCategory && <ChildRows w={w} node={node} kind="subcategory" addLabel="Subcategory" />}
      {node.kind === 'subcategory' && <ChildRows w={w} node={node} kind="cluster" addLabel="Cluster" />}
      <ChildRows w={w} node={node} kind="plotline" addLabel="Plotline" />
    </div>
  )
}

// A character's or an item's plotline (SL5a, SL5b): its own tiles (the Characters console for that one character: appearance, look, profile,
// relationships, story, the cast; or the Items console for that one item) or its beats (the plotline's fields and plotpoints), chosen at the top.
function CharacterLine({ w, node, beats }: { w: WriterWorkspace; node: PlotNode; beats: React.ReactNode }) {
  const isItem = Boolean(node.itemId)
  const isMap = Boolean(node.mapId)
  const [tab, setTab] = useStoredState<'character' | 'beats'>(isMap ? 'scriblr.writer.plot.mapTab' : isItem ? 'scriblr.writer.plot.itemTab' : 'scriblr.writer.plot.characterTab', 'character')
  const projectId = w.activeProjectId
  const characterId = node.characterId as string
  const open = (id: string) => { const line = w.plotNodes.find(n => n.characterId === id); if (line) w.focusPlotNode(line.id) }
  const openScene = (id: string) => { const ch = nearestOfKind(w.outlineNodes, id, 'chapter'); if (ch) w.openChapter(ch.id) }
  return (
    <div className="wrCharLine">
      <div className="wrCharLineTabs" role="group" aria-label={`What to show of ${nodeLabel(node)}`}>
        <button type="button" className={tab === 'character' ? 'on' : undefined} aria-pressed={tab === 'character'} onClick={() => setTab('character')}>{isMap ? 'Map' : isItem ? 'Item' : 'Character'}</button>
        <button type="button" className={tab === 'beats' ? 'on' : undefined} aria-pressed={tab === 'beats'} onClick={() => setTab('beats')}>Beats</button>
      </div>
      {tab === 'beats' || !projectId ? beats : (
        <div className="wrCharLineTiles">
          {isMap
            ? (
              <MapsConsole
                key={node.mapId as string} projectId={projectId} mapId={node.mapId as string} projectTitle={w.activeProject?.title ?? ''} scenes={scenesOf(w.outlineNodes)}
                onSetLocation={(sceneId, location) => w.updateOutlineNode(sceneId, { location })} plotNodes={w.plotNodes} onOpenPlot={w.focusPlotNode} outline={w.outlineNodes} onOpenScene={openScene}
              />
            )
            : isItem
            ? <ItemsConsole key={node.itemId as string} projectId={projectId} itemId={node.itemId as string} outline={w.outlineNodes} plotNodes={w.plotNodes} onOpenPlot={w.focusPlotNode} onOpenScene={openScene} />
            : (
              <CharactersConsole
                key={characterId} projectId={projectId} characterId={characterId} outline={w.outlineNodes} plotNodes={w.plotNodes} onOpenPlot={w.focusPlotNode} onOpenCharacter={open}
                onOpenScene={openScene}
              />
            )}
        </div>
      )}
    </div>
  )
}

// `dragId` is the plotpoint being dragged to a chapter in the Chapters tile (the console holds it, being the tile's parent as well).
function PlotlineEditor({ w, node, ui, dragId, setDragId }: { w: WriterWorkspace; node: PlotNode; ui: PlotUi; dragId: string | null; setDragId: (id: string | null) => void }) {
  const [dragFieldId, setDragFieldId] = useState<string | null>(null)
  const [dragSetId, setDragSetId] = useState<string | null>(null)
  const [showAssigned, setShowAssigned] = useState(true)

  const outlineById = useMemo(() => new Map(w.outlineNodes.map(n => [n.id, n])), [w.outlineNodes])
  const points = w.plotNodes.filter(p => p.kind === 'plotpoint' && p.parentId === node.id)
  const hasAssigned = points.some(p => isPlaced(p, outlineById))
  const colors = plotColors(node, w.plotNodeById, w.projectHue)

  const drag: PlotDrag = {
    dragId,
    valueDrag: id => ({
      onDragStart: (e: React.DragEvent) => {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', id)
        const card = (e.currentTarget as HTMLElement).closest('[data-point]')
        if (card) e.dataTransfer.setDragImage(card, 12, 12)
        setDragId(id)
      },
      onDragEnd: () => setDragId(null),
    }),
    dropIntoField: fieldId => { if (dragId) w.movePlotValue(dragId, fieldId); setDragId(null) },
    dragFieldId, setDragFieldId, dragSetId, setDragSetId,
  }

  const character = node.characterId ?? null
  const item = node.itemId ?? null
  const map = node.mapId ?? null
  const thing = character ?? item ?? map
  const removeCharacter = () => {
    const projectId = w.activeProjectId
    if (!projectId) return
    if (character) void deleteCharacter(projectId, character).then(() => { notifyCastChanged(); w.deletePlotNode(node.id) }, () => {})
    else if (item) void deleteItem(projectId, item).then(() => { notifyItemsChanged(); w.deletePlotNode(node.id) }, () => {})
    else if (map) void deleteMap(projectId, map).then(() => w.deletePlotNode(node.id), () => {})
  }
  const editor = (
    <div className="wrPlotlineEditor">
      <div className="wrCardPanel wrCardPanel--plotline" data-knode={node.id} style={plotColorVars(colors)}>
        <PlotParents node={node} byId={w.plotNodeById} projectHue={w.projectHue} states={ui.parentStates} onState={ui.setParentState} onOpen={w.focusPlotNode} renderEditor={p => <ParentFields w={w} node={p} />} element={elementAbove(w, node)} />
        <div className="wrCardPanelHead">
          <span className="wrKindBadge">{character ? 'character' : item ? 'item' : map ? 'place' : 'plotline'}</span>
          {thing
            ? <h3 className="wrTitleField wrTitleField--locked" title={character ? "Named in the character's Appearance" : map ? "Named on the place's map" : "Named in the item's own tiles"}>{nodeLabel(node)}</h3>
            : <input className="wrTitleField" data-kf="" value={node.title} onChange={e => w.updatePlotNodeField(node.id, 'title', e.target.value)} placeholder="Plotline title" />}
          <DeleteControl
            tone="dark"
            message={character ? `Delete ${nodeLabel(node)}, the character and everything about them?` : item ? `Delete ${nodeLabel(node)}, the item and everything about it?` : map ? `Delete ${nodeLabel(node)}, the place and its map?` : `Delete ${nodeLabel(node)} and its plotpoints?`}
            onConfirm={() => (thing ? removeCharacter() : w.deletePlotNode(node.id))}
            blockedReason={hasAssigned ? 'Take this plotline\'s plotpoints out of the outline first' : undefined}
          />
        </div>
        <div>
          <div className="wrLabel">Description</div>
          <DescriptionField w={w} node={node} />
        </div>
        <PlotChipField w={w} node={node} />
      </div>

      <div className="wrFieldsPanel">
        <div className="wrChildRowsHead">
          <span className="wrLabel">Fields</span>
          <label className="wrShowAssigned">
            <input type="checkbox" role="switch" checked={showAssigned} onChange={e => setShowAssigned(e.target.checked)} />
            <span>Show assigned</span>
          </label>
          <PlotOrderToggle />
        </div>
        <FieldGroups w={w} plotline={node} ui={ui} drag={drag} showAssigned={showAssigned} />
      </div>
    </div>
  )
  return thing ? <CharacterLine w={w} node={node} beats={editor} /> : editor
}

const isBlank = (text: string | undefined) => !text || text.trim() === ''

// Where the tiles sit before any is moved: the contents beside the editor, the chapters beside that, the compare and the plotpoints under the chapters
// (both turned off until wanted, so the others take their room).
export const PLOT_TREE: SplitNode = {
  dir: 'row', ratio: 0.24,
  a: { id: 'contents' },
  b: { dir: 'row', ratio: 0.55, a: { id: 'editor' }, b: { dir: 'col', ratio: 0.5, a: { id: 'chapters' }, b: { dir: 'col', ratio: 0.5, a: { id: 'compare' }, b: { id: 'plotpoints' } } } },
}
const MINIMIZED_KEY = 'scriblr.writer.plot.minimized'
const STARTS_OFF = ['compare', 'plotpoints']
// The elements folded open at the top of the Contents (SL3); Custom (today's plot) to begin with.
const ELEMENTS_KEY = 'scriblr.writer.plot.elements'

// The compare tile's body: the view lays itself out by this tile's own width.
function CompareBody({ w, lines, onOpen, onOpenNode, onDeselect, ui }: {
  w: WriterWorkspace; lines: PlotNode[]; ui: PlotUi
  onOpen: (plotlineId: string, pointId: string) => void; onOpenNode: (id: string) => void; onDeselect: (id: string) => void
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>(PLOT_BREAKPOINTS)
  return (
    <div className="wrPlotBody" ref={ref}>
      {lines.length < 2
        ? <p className="wrMuted">Tick two or more plotlines in the contents to compare them.</p>
        : <PlotCompare w={w} lines={lines} size={plotSizeOf(width)} onOpen={onOpen} onOpenNode={onOpenNode} onDeselect={onDeselect} parentStates={ui.parentStates} onParentState={ui.setParentState} />}
    </div>
  )
}

// `titleSlot` is the element in the console's tab-tile title bar where the rail of the console's tiles goes (null while it is not drawn yet); without
// one (undefined) the rail is a bar above the tiles.
export default function PlotView({ w, titleSlot, columns }: { w: WriterWorkspace; titleSlot?: HTMLElement | null; columns?: 'auto' | 'one' }) {
  const [plotOrder] = usePlotOrder()
  const node = w.focusedPlotNode
  // Kinds of nodes created a moment ago (the workspace maps have not updated yet),
  // so focusing one can also open its editor.
  const created = useRef(new Map<string, PlotNode['kind']>())
  // The tiles that are turned off, and the element in the title bar that holds the rail of tile tabs.
  const [minimized, setMinimized] = useStoredState<string[]>(MINIMIZED_KEY, STARTS_OFF)
  const [railHost, setRailHost] = useState<HTMLElement | null>(null)
  const showTile = (id: string) => setMinimized(prev => (prev.includes(id) ? prev.filter(x => x !== id) : prev))
  const [openElements, setOpenElements] = useStoredState<PlotElement[]>(ELEMENTS_KEY, ['custom'])
  const open = PLOT_ELEMENTS.filter(e => openElements.includes(e))
  const setElement = (e: PlotElement, on: boolean) => setOpenElements(prev => (prev.includes(e) === on ? prev : on ? [...prev, e] : prev.filter(x => x !== e)))
  // The characters' and the items' plotlines follow their names (SL5a, SL5b); a link to a character or an item opens its plotline here.
  const cast = useCast(w.activeProjectId)
  const library = useItemStore(w.activeProjectId)
  const follow = w.followNames
  useEffect(() => { if (cast.ready) follow('characterId', new Map(cast.cast.map(c => [c.id, c.name]))) }, [cast, follow])
  useEffect(() => { if (library.ready) follow('itemId', new Map(library.items.map(i => [i.id, i.name]))) }, [library, follow])
  const openLine = (field: 'characterId' | 'itemId', id: string) => {
    const line = w.plotNodes.find(n => n[field] === id)
    if (line) { showTile('editor'); w.focusPlotNode(line.id) }
  }
  usePendingOpen('char', w.plotStatus === 'idle', id => openLine('characterId', id))
  usePendingOpen('item', w.plotStatus === 'idle', id => openLine('itemId', id))
  // A link to a place (on a map, or on a map inside one) opens the place's plotline on its map, which then takes the request and picks the place.
  usePendingPeek('place', w.plotStatus === 'idle', key => {
    const projectId = w.activeProjectId
    const mapId = key.split('/')[0]
    const direct = w.plotNodes.find(n => n.mapId === mapId)
    if (direct) { showTile('editor'); w.focusPlotNode(direct.id); return }
    if (!projectId) return
    void listMaps(projectId).then(maps => {
      const byId = new Map(maps.map(m => [m.id, m]))
      let at = byId.get(mapId)
      const seen = new Set<string>()
      while (at && (at.parentId || at.versionOf) && !seen.has(at.id)) { seen.add(at.id); at = byId.get((at.parentId ?? at.versionOf) as string) }
      const line = at ? w.plotNodes.find(n => n.mapId === at?.id) : undefined
      if (line) { showTile('editor'); w.focusPlotNode(line.id) }
    }, () => {})
  })
  // The plotpoint being dragged from a field to a chapter (the Editor's fields to the Chapters tile).
  const [dragId, setDragId] = useState<string | null>(null)
  useEffect(() => setDragId(null), [node?.id])
  // Ticking a second plotline turns the compare tile on.
  const selectedLines = w.plotSelection.map(id => w.plotNodeById.get(id)).filter((n): n is PlotNode => n?.kind === 'plotline')
  const tickedCount = selectedLines.length
  const lastTicked = useRef(0)
  useEffect(() => {
    if (tickedCount >= 2 && tickedCount > lastTicked.current) setMinimized(prev => (prev.includes('compare') ? prev.filter(x => x !== 'compare') : prev))
    lastTicked.current = tickedCount
  }, [tickedCount, setMinimized])
  // A node opens at the top of its editor, not where the last one was scrolled to.
  const bodyRef = useRef<HTMLDivElement>(null)
  useEffect(() => { if (bodyRef.current) { bodyRef.current.scrollTop = 0; bodyRef.current.scrollLeft = 0 } }, [node?.id])

  // Which fields are open (collapsed by default), and the value just created (it takes focus).
  const [openFields, setOpenFields] = useState<Set<string>>(new Set())
  const [newValueId, setNewValueId] = useState<string | null>(null)
  // The state of the parent chips by level, kept while moving from one node to another (expand the category chip once and every editor's
  // category chip is expanded). A level not in the map is minimized.
  const [parentStates, setParentStates] = useState<ParentStates>(new Map())
  const setParentState = (kind: string, state: ParentState) => setParentStates(prev => { const next = new Map(prev); if (state === 'minimized') next.delete(kind); else next.set(kind, state); return next })
  const ui: PlotUi = {
    parentStates, setParentState,
    isOpen: id => openFields.has(id),
    setOpen: (id, open) => setOpenFields(prev => {
      if (prev.has(id) === open) return prev
      const next = new Set(prev)
      if (open) next.add(id)
      else next.delete(id)
      return next
    }),
    newValueId, setNewValueId,
  }

  // A plotpoint pointed at (a click in the compare view or the chapter outline) is brought into view, its field opened.
  useEffect(() => {
    if (!w.highlightedPointId) return
    bodyRef.current?.querySelector(`[data-point="${w.highlightedPointId}"]`)?.scrollIntoView?.({ block: 'center' })
  }, [w.highlightedPointId, node?.id, openFields])

  // A node opened from anywhere (a compare card, the outline, a link) opens its element's tree.
  const focusedElement = node ? elementOf(node, w.plotNodeById) : null
  useEffect(() => { if (focusedElement) setOpenElements(prev => (prev.includes(focusedElement) ? prev : [...prev, focusedElement])) }, [focusedElement, setOpenElements])

  const fields = useMemo(() => fieldIndex(w.plotNodes), [w.plotNodes])
  const outlineById = useMemo(() => new Map(w.outlineNodes.map(o => [o.id, o])), [w.outlineNodes])

  // Keyboard shortcuts (lib/nodeKeys.ts). Categories, subcategories and plotlines are
  // separate editors, so a sibling is shown by focusing it. Inside an editor a node's fields
  // are nodes too: a field's parent is the node being edited, a value's parent is its field.
  //   Enter        the next value in its field, or the next field after a field name
  //   Shift+Enter  a child: category > subcategory > cluster > plotline > a value in its first field,
  //                a field > a value in it, a value has none
  //   Ctrl+Enter   a value > a new field after its field, a field > a new sibling of the node
  const holderOf = (fieldId: string) => (node?.kind === 'plotline' ? node : fields.get(fieldId)?.owner)
  const siblingValues = (id: string) => {
    const v = w.plotNodeById.get(id)
    if (!v?.parentId || !v.fieldId) return [id]
    return orderValues(valuesIn(w.plotNodes, v.parentId, v.fieldId), w.outlineNodes, w.activeProject?.settings.timeSystems ?? [], plotOrder).map(x => x.id)
  }
  const keys = useNodeKeys({
    parentOf: id => {
      if (fields.has(id)) return node?.id ?? null
      const n = w.plotNodeById.get(id)
      if (!n) return null
      if (n.kind === 'plotpoint') return n.fieldId && fields.has(n.fieldId) ? n.fieldId : n.parentId
      return n.parentId
    },
    siblingsOf: id => {
      const f = fields.get(id)
      if (f) return fieldsInOrder(f.owner).map(d => d.id)
      const n = w.plotNodeById.get(id)
      if (!n) return [id]
      if (n.kind === 'plotpoint') return siblingValues(id)
      return sortByTitle((w.plotChildrenByParentId.get(n.parentId) ?? []).filter(c => c.kind === n.kind)).map(c => c.id)
    },
    isEmpty: id => {
      const f = fields.get(id)
      if (f) return isBlank(f.def.name) && !isScrapField(f.def) && !w.plotNodes.some(p => p.fieldId === id)
      const n = w.plotNodeById.get(id)
      if (!n) return true
      if (n.kind === 'plotpoint') return !n.refId && isBlank(n.title) && isBlank(n.body) && !isPlaced(n, outlineById)
      if (!isBlank(n.title) || !isBlank(n.body) || n.keywords.length > 0 || linksOf(n).length > 0 || n.customFieldDefs.length > 0) return false
      return (w.plotChildrenByParentId.get(id) ?? []).filter(c => !c.refId).length === 0
    },
    createSibling: id => {
      const f = fields.get(id)
      if (f) { const made = w.addPlotField(f.owner.id, '', id); if (made) ui.setOpen(made, true); return made }
      const n = w.plotNodeById.get(id)
      if (!n) return null
      if (n.kind === 'plotpoint') {
        if (!n.parentId || !n.fieldId) return null
        ui.setOpen(n.fieldId, true)
        return w.addPlotValue(n.parentId, n.fieldId, id)
      }
      if (n.locked || n.kind === 'element') return null
      const parentNode = n.parentId ? w.plotNodeById.get(n.parentId) : undefined
      if (parentNode && !mayAdd(parentNode, n.kind)) return null
      const made = w.addPlotNode(n.parentId, n.kind, undefined, id)
      created.current.set(made, n.kind)
      return made
    },
    // A value or field starts at the plot node above it; a plotline goes down into its first field.
    createChild: id => {
      const f = fields.get(id)
      if (f) {
        const holder = holderOf(id)
        if (!holder) return null
        ui.setOpen(id, true)
        return w.addPlotValue(holder.id, id)
      }
      const n = w.plotNodeById.get(id)
      if (!n || n.kind === 'plotpoint') return null
      if (n.kind === 'plotline') {
        const first = n.customFieldDefs.find(d => !isScrapField(d) && !isChoice(d)) ?? undefined
        const fieldId = first?.id ?? w.addPlotField(n.id, 'Default')
        if (!fieldId) return null
        ui.setOpen(fieldId, true)
        return w.addPlotValue(n.id, fieldId)
      }
      if (n.kind === 'element') {
        if (elementOfCategory(n) !== 'custom') return null
        const made = w.addPlotNode(null, 'category')
        created.current.set(made, 'category')
        return made
      }
      const kind = n.locked
        ? (n.kind === 'subcategory' && mayAdd(n, 'cluster') ? 'cluster' : 'plotline')
        : n.kind === 'category' ? 'subcategory' : n.kind === 'subcategory' ? 'cluster' : 'plotline'
      if (!mayAdd(n, kind)) return null
      const made = w.addPlotNode(n.id, kind)
      created.current.set(made, kind)
      return made
    },
    canCreateChild: id => {
      if (fields.has(id)) return Boolean(holderOf(id))
      const n = w.plotNodeById.get(id)
      return Boolean(n && n.kind !== 'plotpoint')
    },
    // value -> a new field after its field, field -> a new sibling of the node being edited,
    // node -> a new sibling of its parent.
    createParentSibling: id => {
      const f = fields.get(id)
      if (f) {
        if (!node || node.kind === 'element') return null
        const made = w.addPlotNode(node.parentId, node.kind, undefined, node.id)
        created.current.set(made, node.kind)
        return made
      }
      const n = w.plotNodeById.get(id)
      if (!n) return null
      if (n.kind === 'plotpoint') {
        const info = n.fieldId ? fields.get(n.fieldId) : undefined
        const ownerId = info && (info.owner.id === node?.id || info.owner.kind === 'plotline') ? info.owner.id : node?.id
        if (!ownerId) return null
        const made = w.addPlotField(ownerId, '', info?.owner.id === ownerId ? n.fieldId ?? undefined : undefined)
        if (made) ui.setOpen(made, true)
        return made
      }
      const parent = n.parentId ? w.plotNodeById.get(n.parentId) : undefined
      if (!parent || parent.locked) return null
      const made = w.addPlotNode(parent.parentId, parent.kind, undefined, parent.id)
      created.current.set(made, parent.kind)
      return made
    },
    canCreateParentSibling: id => {
      if (fields.has(id)) return Boolean(node) && node?.kind !== 'element'
      const n = w.plotNodeById.get(id)
      if (n?.kind === 'plotpoint') return Boolean(node)
      const parentId = n?.parentId
      return Boolean(parentId && w.plotNodeById.get(parentId))
    },
    remove: id => {
      const f = fields.get(id)
      if (f) { if (!f.owner.locked && !f.def.locked) w.removePlotField(f.owner.id, id) }
      else if (w.plotNodeById.get(id)?.kind === 'plotpoint') w.removePlotValue(id)
      else if (!w.plotNodeById.get(id)?.locked && w.plotNodeById.get(id)?.kind !== 'element') w.deletePlotNode(id)
    },
    focusNode: (id, which) => {
      const v = w.plotNodeById.get(id)
      if (v?.kind === 'plotpoint' && v.fieldId) ui.setOpen(v.fieldId, true)
      const kind = v?.kind ?? created.current.get(id)
      if (kind && kind !== 'plotpoint' && w.focusedPlotNodeId !== id) w.focusPlotNode(id)
      return focusNodeField(id, which)
    },
  })

  // Opening a node from anywhere (the contents, a compare card) brings the editor back if it was turned off. The contents' top level is the elements.
  const nav = <PlotNav w={w} openElements={open} onElement={setElement} onOpenNode={() => showTile('editor')} onCompare={() => showTile('compare')} />
  const tiles: SplitTile[] = [
    { id: 'contents', title: 'Contents', Icon: TreeIcon, children: nav },
    {
      // It can fill the console: a character's, an item's or a place's own tiles are a console of their own (SL5).
      id: 'editor', title: 'Editor', Icon: PencilIcon, maximizable: true,
      children: (
        <div className="wrPlotBody wrPlotBody--editor" ref={bodyRef} onKeyDown={keys.onKeyDown}>
          {w.plotSaveError && <p className="wrError">{w.plotSaveError}</p>}
          {w.plotStatus === 'loading' && <p className="wrMuted">Loading plot…</p>}
          {w.plotStatus === 'error' && <p className="wrError">{w.plotError ?? 'Failed to load plot.'}</p>}
          {w.plotStatus === 'idle' && !node && <p className="wrMuted">Select an element, a category or a plotline to edit it, or add a category.</p>}
          {w.plotStatus === 'idle' && node && (node.kind === 'plotline'
            ? <PlotlineEditor key={node.id} w={w} node={node} ui={ui} dragId={dragId} setDragId={setDragId} />
            : node.kind === 'plotpoint'
              ? <p className="wrMuted">Plotpoints are edited from their plotline.</p>
              : node.kind === 'element'
                ? <ElementEditor key={node.id} w={w} node={node} ui={ui} />
                : <CategoryEditor key={node.id} w={w} node={node} ui={ui} />)}
        </div>
      ),
    },
    {
      id: 'chapters', title: 'Chapters', Icon: OutlineIcon,
      children: (
        <div className="wrPlotBody">
          {w.plotStatus === 'idle' && node?.kind === 'plotline'
            ? <PlotOutlinePanel key={node.id} w={w} plotlines={[node]} dragId={dragId} onDropChapter={chapterId => { if (dragId) w.placePlotpoint(dragId, chapterId); setDragId(null) }} />
            : <p className="wrMuted">Open a plotline to place its plotpoints in the chapters.</p>}
        </div>
      ),
    },
    {
      id: 'compare', title: 'Compare', Icon: GridViewIcon,
      children: (
        <CompareBody
          w={w} lines={selectedLines} ui={ui}
          onOpen={(plotlineId, pointId) => {
            const fieldId = w.plotNodeById.get(pointId)?.fieldId
            if (fieldId) ui.setOpen(fieldId, true)
            showTile('editor'); w.focusPlotNode(plotlineId); w.highlightPlotpoint(pointId)
          }}
          onDeselect={id => w.togglePlotSelection(id, false)}
          onOpenNode={id => { showTile('editor'); w.focusPlotNode(id) }}
        />
      ),
    },
    { id: 'plotpoints', title: 'Plotpoints', Icon: QueueIcon, children: <div className="wrPlotBody"><PlotpointsTab w={w} /></div> },
  ]

  return (
    <div className="wrPlotConsole">
      {titleSlot && createPortal(<span ref={setRailHost} className="wrPlotRail" />, titleSlot)}
      <SplitArea
        iconSize={ICON_PX} gridId="scriblr.writer.plot.layout" columns={columns} label="Plot tiles" bar barHost={titleSlot === undefined ? undefined : railHost}
        minimized={minimized} onMinimizedChange={(id, off) => setMinimized(prev => (off ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter(x => x !== id)))}
        tiles={tiles.map(t => ({ ...t, bodyClassName: 'wrTabTileBody--surface wrPlotTileBody' }))} defaultTree={PLOT_TREE}
      />
    </div>
  )
}
