import { useEffect, useRef, useState } from 'react'
import {
  discardElementCardChanges, discardPresetChanges, getPresets, publishElementCard, publishPreset, putPresets, restoreElementCardVersion,
  restorePresetVersion, unpublishElementCard, unpublishPreset,
} from '../../../../api/presetsApi'
import type { ElementEntry, PlotElement, PresetCatalog, PresetContent, PresetDraftList, PresetEntry } from '../../../../api/types'
import { combineCountdown, combineSaveStatus, useAutosave } from '../../../../lib/useAutosave'
import { blankContent, copyName, moveBefore, normalizeContent, randomId, withNewIds, type MakeId } from './presetModel'

type LoadStatus = 'loading' | 'ready' | 'error'

const message = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)

// What a save sends: every draft, cleaned the way the server cleans it, and the elements' cards (PE3) when there are any.
function draftsOf(entries: PresetEntry[], elements: ElementEntry[]): PresetDraftList {
  const presets = entries.map(e => ({ id: e.id, draft: normalizeContent(e.draft) }))
  return elements.length === 0 ? { presets } : { presets, elements: elements.map(e => ({ element: e.element, draft: normalizeContent(e.draft) })) }
}

// An element's card before anything is saved for it.
const blankElementEntry = (element: PlotElement): ElementEntry => ({ element, draft: blankContent(), published: null, history: [], nextVersion: 1 })

// The server's answer to a save carries the published copies; the drafts stay as they are in the page (the server only trimmed them, and a
// stray space typed since must not be taken away).
function adoptPublished(local: PresetEntry[], server: PresetEntry[]): PresetEntry[] {
  const byId = new Map(server.map(e => [e.id, e]))
  return local.map(e => {
    const s = byId.get(e.id)
    return s ? { ...e, published: s.published, history: s.history, nextVersion: s.nextVersion } : e
  })
}
function adoptPublishedCards(local: ElementEntry[], server: ElementEntry[]): ElementEntry[] {
  const byElement = new Map(server.map(e => [e.element, e]))
  return local.map(e => {
    const s = byElement.get(e.element)
    return s ? { ...e, published: s.published, history: s.history, nextVersion: s.nextVersion } : e
  })
}

// The Plot presets page's state: the catalog (every preset's draft, published copy and versions), edits that autosave like the Writer's
// (lib/useAutosave.ts: structural edits and text edits both wait for the user's autosave interval, or for Save), and Publish, Unpublish,
// Discard and Restore, which save what is waiting first. The elements' cards (PE3) are kept beside the presets, saved with them and published on
// their own.
export function usePlotPresets(makeId: MakeId = randomId) {
  const [entries, setEntries] = useState<PresetEntry[]>([])
  const [elements, setElements] = useState<ElementEntry[]>([])
  const [elementError, setElementError] = useState<string | undefined>(undefined)
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [loadError, setLoadError] = useState<string | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | undefined>(undefined)

  const ref = useRef(entries)
  ref.current = entries
  const cardsRef = useRef(elements)
  cardsRef.current = elements

  const draftSave = useAutosave<PresetDraftList>({
    save: async list => {
      const catalog = await putPresets(list)
      setEntries(prev => {
        const next = adoptPublished(prev, catalog.presets)
        ref.current = next
        return next
      })
      setElements(prev => {
        const next = adoptPublishedCards(prev, catalog.elements ?? [])
        cardsRef.current = next
        return next
      })
    },
  })

  function commit(next: PresetEntry[], immediate: boolean) {
    ref.current = next
    setEntries(next)
    setActionError(undefined)
    send(immediate)
  }

  function send(immediate: boolean) {
    const list = draftsOf(ref.current, cardsRef.current)
    if (immediate) void draftSave.saveNow(list)
    else draftSave.schedule(list)
  }

  function adopt(catalog: PresetCatalog) {
    ref.current = catalog.presets
    setEntries(catalog.presets)
    cardsRef.current = catalog.elements ?? []
    setElements(cardsRef.current)
  }

  async function load() {
    setStatus('loading')
    setLoadError(undefined)
    try {
      const catalog = await getPresets()
      ref.current = catalog.presets
      setEntries(catalog.presets)
      cardsRef.current = catalog.elements ?? []
      setElements(cardsRef.current)
      setStatus('ready')
    } catch (err) {
      setLoadError(message(err, 'The presets could not be loaded.'))
      setStatus('error')
    }
  }
  useEffect(() => { void load() }, [])

  // ---- editing ----

  // Change one preset's draft. A text edit waits like typing; pass `immediate` for a structural one.
  function edit(id: string, change: (draft: PresetContent) => PresetContent, immediate = false) {
    commit(ref.current.map(e => (e.id === id ? { ...e, draft: change(e.draft) } : e)), immediate)
  }

  function addPreset(content: PresetContent = blankContent(), afterId?: string): string {
    const id = makeId('preset')
    const entry: PresetEntry = { id, draft: content, published: null, history: [], nextVersion: 1 }
    const list = ref.current
    const at = afterId ? list.findIndex(e => e.id === afterId) : -1
    commit(at >= 0 ? [...list.slice(0, at + 1), entry, ...list.slice(at + 1)] : [...list, entry], true)
    return id
  }

  function removePreset(id: string) {
    commit(ref.current.filter(e => e.id !== id), true)
  }

  function movePreset(id: string, beforeId: string | null) {
    commit(moveBefore(ref.current, id, beforeId), true)
  }

  // A copy right after the original, named "(copy)" when the name is taken, and never published.
  function duplicatePreset(id: string): string | null {
    const source = ref.current.find(e => e.id === id)
    if (!source) return null
    return addPreset({ ...withNewIds(source.draft, makeId), name: copyName(source.draft.name, ref.current) }, id)
  }

  // Imported presets join the end as drafts (a name already taken gets "(copy)") and are saved at once. Returns what was added.
  async function importPresets(contents: PresetContent[]): Promise<Array<{ id: string; name: string }>> {
    if (contents.length === 0) return []
    let list = ref.current
    const added: Array<{ id: string; name: string }> = []
    for (const content of contents) {
      const id = makeId('preset')
      const name = copyName(content.name, list)
      added.push({ id, name })
      list = [...list, { id, draft: { ...content, name }, published: null, history: [], nextVersion: 1 }]
    }
    commit(list, true)
    await draftSave.flush()
    return added
  }

  // ---- the elements' cards (PE3) ----

  // The element's card: the one saved, or a blank one until something is.
  const elementCard = (element: PlotElement): ElementEntry => elements.find(e => e.element === element) ?? blankElementEntry(element)

  // Change an element's draft card. A text edit waits like typing; pass `immediate` for a structural one.
  function editElement(element: PlotElement, change: (draft: PresetContent) => PresetContent, immediate = false) {
    const list = cardsRef.current.some(e => e.element === element) ? cardsRef.current : [...cardsRef.current, blankElementEntry(element)]
    const next = list.map(e => (e.element === element ? { ...e, draft: change(e.draft) } : e))
    cardsRef.current = next
    setElements(next)
    setElementError(undefined)
    send(immediate)
  }

  // ---- publishing ----

  async function act(run: () => Promise<PresetCatalog>, setError: (e: string | undefined) => void = setActionError): Promise<boolean> {
    setBusy(true)
    setError(undefined)
    try {
      await draftSave.flush()
      if (draftSave.isPending()) throw new Error('The changes could not be saved first, so nothing was done.')
      adopt(await run())
      return true
    } catch (err) {
      setError(message(err, 'That did not work.'))
      return false
    } finally {
      setBusy(false)
    }
  }

  const publish = (id: string) => act(() => publishPreset(id))
  const unpublish = (id: string) => act(() => unpublishPreset(id))
  const discard = (id: string) => act(() => discardPresetChanges(id))
  const restore = (id: string, version: number) => act(() => restorePresetVersion(id, version))
  const publishElement = (element: PlotElement) => act(() => publishElementCard(element), setElementError)
  const unpublishElement = (element: PlotElement) => act(() => unpublishElementCard(element), setElementError)
  const discardElement = (element: PlotElement) => act(() => discardElementCardChanges(element), setElementError)
  const restoreElement = (element: PlotElement, version: number) => act(() => restoreElementCardVersion(element, version), setElementError)

  return {
    entries, status, loadError, reload: load, busy, actionError, clearActionError: () => setActionError(undefined),
    edit, addPreset, removePreset, movePreset, duplicatePreset, importPresets,
    publish, unpublish, discard, restore,
    elements, elementCard, editElement, publishElement, unpublishElement, discardElement, restoreElement,
    elementError, clearElementError: () => setElementError(undefined),
    saveStatus: combineSaveStatus(draftSave), saveCountdown: combineCountdown(draftSave), saveNow: draftSave.flush,
  }
}

export type PlotPresets = ReturnType<typeof usePlotPresets>
