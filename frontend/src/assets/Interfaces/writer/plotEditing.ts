import { useEffect, useMemo, useRef, useState } from 'react'
import { listMaps } from '../../../api/mapsApi'
import type { PlotNode } from '../../../api/types'
import { focusNodeField, useNodeKeys } from '../../../lib/nodeKeys'
import { useCast } from './characters/castStore'
import { useCharacterLibrary } from './characters/creator/libraryStore'
import { syncSheets } from './characters/sheet/sync'
import { storyPoints } from './characters/story'
import type { PlotUi } from './FieldBlocks'
import { useItemStore } from './items/itemStore'
import { usePendingOpen, usePendingPeek } from './links/worldNav'
import { elementOfCategory } from './plotElements'
import { fieldIndex, fieldsInOrder, isScrapField, orderValues, valuesIn } from './plotFields'
import { isChoice } from './plotKinds'
import { linksOf } from './plotLinks'
import { usePlotOrder } from './plotOrder'
import { mayAdd } from './plotParts'
import { isPlaced } from './plotPlacement'
import { sortByTitle } from './plotTree'
import type { WriterWorkspace } from './useWriterWorkspace'

// What the plot's editors share beside their parts (plotParts.tsx): which fields are open, the keys, and the links from elsewhere that open a node.

const isBlank = (text: string | undefined) => !text || text.trim() === ''

export function usePlotLinks(w: WriterWorkspace) {
  // The characters' and the items' plotlines follow their names (SL5a, SL5b); a link to a character or an item opens its plotline here.
  const cast = useCast(w.activeProjectId)
  const library = useItemStore(w.activeProjectId)
  const follow = w.followNames
  useEffect(() => { if (cast.ready) follow('characterId', new Map(cast.cast.map(c => [c.id, c.name]))) }, [cast, follow])
  // (R3) And their plotpoints of the look follow their looks: one in each area for the first form, one for each area a later form changes.
  const characterLibrary = useCharacterLibrary()
  const followSheet = w.followSheet
  const points = useMemo(() => storyPoints(w.outlineNodes), [w.outlineNodes])
  const steady = w.plotStatus === 'idle' && w.outlineStatus === 'idle'
  useEffect(() => {
    if (cast.ready && characterLibrary && steady) followSheet(nodes => syncSheets(nodes, cast.cast, characterLibrary, points))
  }, [cast, characterLibrary, points, steady, followSheet, w.plotNodes])
  useEffect(() => { if (library.ready) follow('itemId', new Map(library.items.map(i => [i.id, i.name]))) }, [library, follow])
  const openLine = (field: 'characterId' | 'itemId', id: string) => {
    const line = w.plotNodes.find(n => n[field] === id)
    if (line) w.focusPlotNode(line.id)
  }
  usePendingOpen('char', w.plotStatus === 'idle', id => openLine('characterId', id))
  usePendingOpen('item', w.plotStatus === 'idle', id => openLine('itemId', id))
  // A link to a place (on a map, or on a map inside one) opens the place's plotline on its map, which then takes the request and picks the place.
  usePendingPeek('place', w.plotStatus === 'idle', key => {
    const projectId = w.activeProjectId
    const mapId = key.split('/')[0]
    const direct = w.plotNodes.find(n => n.mapId === mapId)
    if (direct) { w.focusPlotNode(direct.id); return }
    if (!projectId) return
    void listMaps(projectId).then(maps => {
      const byId = new Map(maps.map(m => [m.id, m]))
      let at = byId.get(mapId)
      const seen = new Set<string>()
      while (at && (at.parentId || at.versionOf) && !seen.has(at.id)) { seen.add(at.id); at = byId.get((at.parentId ?? at.versionOf) as string) }
      const line = at ? w.plotNodes.find(n => n.mapId === at?.id) : undefined
      if (line) w.focusPlotNode(line.id)
    }, () => {})
  })
}

export function usePlotUi() {
  // Which fields are open (collapsed by default), and the value just created (it takes focus).
  const [openFields, setOpenFields] = useState<Set<string>>(new Set())
  const [newValueId, setNewValueId] = useState<string | null>(null)
  const ui: PlotUi = {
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

  return { ui, openFields, setOpenFields }
}

// `node` is the one being edited.
export function usePlotKeys(w: WriterWorkspace, node: PlotNode | undefined, ui: PlotUi) {
  const [plotOrder] = usePlotOrder()
  // Kinds of nodes created a moment ago (the workspace maps have not updated yet), so focusing one can also open its editor.
  const created = useRef(new Map<string, PlotNode['kind']>())
  const fields = useMemo(() => fieldIndex(w.plotNodes), [w.plotNodes])
  const outlineById = useMemo(() => new Map(w.outlineNodes.map(o => [o.id, o])), [w.outlineNodes])

  // Keyboard shortcuts (lib/nodeKeys.ts). Categories, subcategories and plotlines are
  // separate editors, so a sibling is shown by focusing it. Inside an editor a node's fields
  // are nodes too: a field's parent is the node being edited, a value's parent is its field.
  //   Enter        the next value in its field, or the next field after a field name
  //   Shift+Enter  a child: category > subcategory > cluster > plotline > a value in its first field,
  //                a field > a value in it, a value has none
  //   Ctrl+Enter   a value > a new field after its field, a field > a new sibling of the node
  const holderOf = (fieldId: string) => (node?.kind === 'plotline' || node?.kind === 'place' ? node : fields.get(fieldId)?.owner)
  const siblingValues = (id: string) => {
    const v = w.plotNodeById.get(id)
    if (!v?.parentId || !v.fieldId) return [id]
    return orderValues(valuesIn(w.plotNodes, v.parentId, v.fieldId), w.outlineNodes, w.activeProject?.settings.timeSystems ?? [], plotOrder).map(x => x.id)
  }
  return useNodeKeys({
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
      const made = w.addPlotNode(n.parentId, n.kind, undefined, id, n.kind === 'place' ? n.level ?? undefined : undefined)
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
      // A place's child is a place a level down (ST3); Setting's is a top place.
      if (n.kind === 'place' || (n.kind === 'element' && elementOfCategory(n) === 'setting')) {
        const made = w.addPlotNode(n.kind === 'place' ? n.id : null, 'place')
        created.current.set(made, 'place')
        return made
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
        const ownerId = info && (info.owner.id === node?.id || info.owner.kind === 'plotline' || info.owner.kind === 'place') ? info.owner.id : node?.id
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
}
