import { useEffect, useMemo, useRef, useState } from 'react'
import type { PlotElement, PlotNode } from '../../../api/types'
import type { WriterWorkspace } from './useWriterWorkspace'
import { LockIcon, PlusIcon } from '../../icons'
import { DeleteControl } from './shared'
import { plotColors, plotColorVars } from './plotColors'
import { isPlaced } from './plotPlacement'
import { categoryOf, nodeLabel, sortByTitle, shownKeywords } from './plotTree'
import { FieldEditor, FieldGroups, type PlotDrag, type PlotUi } from './FieldBlocks'
import { PlotNav, plotlineCount } from './PlotNav'
import { PlotParents } from './PlotParents'
import { PlotNodeChip } from './PlotNodeChip'
import { PlotChipField } from './PlotChipField'
import { useStoredState } from './storage'
import { PlotOrderToggle } from './plotOrder'
import { ELEMENT_LABEL, PLOT_ELEMENTS, elementNodeOf, elementOf, elementOfCategory } from './plotElements'
import { AdminFields, DescriptionField, HueField, LockedFields, LockedNote, NO_DRAG, WorldConsole, deleteWorldThing, mayAdd } from './plotParts'
import { usePlotKeys, usePlotLinks, usePlotUi } from './plotEditing'

// The Plot console (the four consoles, R3: wui-v1.md, The four consoles): the plot tree, no tiles. Its head keeps the contents' tools (+ Category,
// + Preset, the circles that fold a level and show the descriptions, keywords and links); choosing a node's name opens its editor in place, under
// its row, one at a time (PlotNav.tsx):
//   an element, a category, subcategory or cluster: its own editor (its parents above its title as collapsibles by level, each opening onto its own
//   fields to change in place), with its children;
//   a plotline: its fields and their plotpoints, to drag onto a scene or a moment in the Outline (or, from R5, a box in the Draft); a character's,
//   an item's or a place's plotline keeps its switch: Character | Beats, Item | Beats, Map | Beats, its whole console inside the open node.
// A placed plotpoint dragged back onto the tree is taken out of the outline. The compare is Review's (review/ComparePane.tsx), the tray's work
// the plotline editors' (Show assigned, and the counts on each field).

const counted = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`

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
  return (
    <div className="wrCharLine">
      <div className="wrCharLineTabs" role="group" aria-label={`What to show of ${nodeLabel(node)}`}>
        <button type="button" className={tab === 'character' ? 'on' : undefined} aria-pressed={tab === 'character'} onClick={() => setTab('character')}>{isMap ? 'Map' : isItem ? 'Item' : 'Character'}</button>
        <button type="button" className={tab === 'beats' ? 'on' : undefined} aria-pressed={tab === 'beats'} onClick={() => setTab('beats')}>Beats</button>
      </div>
      {tab === 'beats' || !w.activeProjectId ? beats : (
        <div className="wrCharLineTiles">
          <WorldConsole w={w} node={node} />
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
            onConfirm={() => (thing ? deleteWorldThing(w, node) : w.deletePlotNode(node.id))}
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

// The elements folded open at the top of the tree (SL3); Custom (today's plot) to begin with.
const ELEMENTS_KEY = 'scriblr.writer.plot.elements'

export default function PlotView({ w }: { w: WriterWorkspace }) {
  const node = w.focusedPlotNode
  const [openElements, setOpenElements] = useStoredState<PlotElement[]>(ELEMENTS_KEY, ['custom'])
  const open = PLOT_ELEMENTS.filter(e => openElements.includes(e))
  const setElement = (e: PlotElement, on: boolean) => setOpenElements(prev => (prev.includes(e) === on ? prev : on ? [...prev, e] : prev.filter(x => x !== e)))
  usePlotLinks(w)
  // The plotpoint being dragged: the Writer's own (useWriterWorkspace), so a value from a plotline here drops onto a scene or a moment in the
  // Outline console beside it, and into another field here.
  const dragId = w.plotDragId
  const setDragId = (id: string | null) => w.setPlotDragId(id)
  const bodyRef = useRef<HTMLElement>(null)
  // A plotpoint is not a row of the tree: opened from elsewhere, its plotline opens, the plotpoint pointed at.
  useEffect(() => {
    if (node?.kind !== 'plotpoint' || !node.parentId) return
    w.focusPlotNode(node.parentId)
    w.highlightPlotpoint(node.id)
    // Only the node opened counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node?.id])

  const { ui, setOpenFields, openFields } = usePlotUi()
  const keys = usePlotKeys(w, node, ui)

  // A plotpoint pointed at (a card in Review's compare, a chip in the outline) is brought into view, its field opened.
  const pointedField = w.highlightedPointId ? w.plotNodeById.get(w.highlightedPointId)?.fieldId ?? null : null
  useEffect(() => {
    if (pointedField) setOpenFields(prev => (prev.has(pointedField) ? prev : new Set([...prev, pointedField])))
  }, [pointedField, setOpenFields])
  useEffect(() => {
    if (!w.highlightedPointId) return
    bodyRef.current?.querySelector(`[data-point="${w.highlightedPointId}"]`)?.scrollIntoView?.({ block: 'center' })
  }, [w.highlightedPointId, node?.id, openFields])

  // A node opened from anywhere (a compare card, the outline, a link) opens its element's tree.
  const focusedElement = node ? elementOf(node, w.plotNodeById) : null
  useEffect(() => { if (focusedElement) setOpenElements(prev => (prev.includes(focusedElement) ? prev : [...prev, focusedElement])) }, [focusedElement, setOpenElements])

  // The open node's editor, under its row.
  const editorOf = (open: PlotNode) => (
    <section className="wrPlotBody wrPlotBody--editor wrPlotOpen" aria-label="Editor" onKeyDown={keys.onKeyDown}>
      {open.kind === 'plotline'
        ? <PlotlineEditor key={open.id} w={w} node={open} ui={ui} dragId={dragId} setDragId={setDragId} />
        : open.kind === 'element'
          ? <ElementEditor key={open.id} w={w} node={open} ui={ui} />
          : <CategoryEditor key={open.id} w={w} node={open} ui={ui} />}
    </section>
  )
  return (
    <section className="wrPlotConsole wrPlotConsole--tree" aria-label="Plot tree" ref={bodyRef}>
      {w.plotSaveError && <p className="wrError">{w.plotSaveError}</p>}
      {w.plotStatus === 'loading' && <p className="wrMuted">Loading plot…</p>}
      {w.plotStatus === 'error' && <p className="wrError">{w.plotError ?? 'Failed to load plot.'}</p>}
      {w.plotStatus === 'idle' && <PlotNav w={w} openElements={open} onElement={setElement} renderOpen={editorOf} unplace />}
    </section>
  )
}
