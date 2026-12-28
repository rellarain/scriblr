import { createContext, useContext, useEffect, useId, useSyncExternalStore, type RefObject } from 'react'
import type { AutosaveCountdown, SaveStatus } from './useAutosave'

// One Save and one Undo on the desk (R0 FX5, docs/requirements/characters-maps-items.md). A tool that keeps a document of its own (a character, an
// item, a map: each saved apart from the project's file) had a Save, an Undo and a Redo of its own inside the desk, beside the desk's. Here a tool
// tells the desk of its waiting edits instead: the desk's Save saves them with everything else, and its Undo and Redo act on the tool while the
// pointer or the focus was last in it. Where there is no desk above it (the design system's page, a console on its own) a tool keeps its own.

export interface ToolHistory { canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void }

// What a tool tells: how its save stands, when it saves on its own, how to save it now, and its undo history.
export interface ToolSave {
  status: SaveStatus
  countdown: AutosaveCountdown
  save: () => void | Promise<void>
  history?: ToolHistory
}

// What the desk shows of a tool (the rest is asked of the tool when a button is pressed).
export interface ToolSaveView { key: string; status: SaveStatus; countdown: AutosaveCountdown; canUndo: boolean; canRedo: boolean }
export interface ToolSavesShown { views: ToolSaveView[]; inUse: string | null }

export interface ToolSaves {
  subscribe: (fn: () => void) => () => void
  // The same object until something shown changes.
  shown: () => ToolSavesShown
  // A tool tells how it stands (null: it has closed).
  put: (key: string, tool: ToolSave | null) => void
  // The tool the pointer or the focus was last in (null: somewhere else on the desk).
  use: (key: string | null) => void
  saveAll: () => Promise<void>
  undo: (key: string) => void
  redo: (key: string) => void
}

const NONE: ToolSavesShown = { views: [], inUse: null }

const viewOf = (key: string, t: ToolSave): ToolSaveView => ({ key, status: t.status, countdown: t.countdown, canUndo: !!t.history?.canUndo, canRedo: !!t.history?.canRedo })
const same = (a: ToolSaveView, b: ToolSaveView) =>
  a.status.state === b.status.state && a.status.dirty === b.status.dirty && a.status.saving === b.status.saving && a.status.error === b.status.error
  && a.status.lastSavedAt === b.status.lastSavedAt && a.countdown.nextSaveAt === b.countdown.nextSaveAt && a.countdown.wait === b.countdown.wait
  && a.canUndo === b.canUndo && a.canRedo === b.canRedo

export function createToolSaves(): ToolSaves {
  const tools = new Map<string, ToolSave>()
  const listeners = new Set<() => void>()
  let shown: ToolSavesShown = NONE
  const tell = (next: ToolSavesShown) => { shown = next; listeners.forEach(fn => fn()) }
  return {
    subscribe: fn => { listeners.add(fn); return () => { listeners.delete(fn) } },
    shown: () => shown,
    put: (key, tool) => {
      if (!tool) {
        if (!tools.delete(key)) return
        tell({ views: shown.views.filter(v => v.key !== key), inUse: shown.inUse === key ? null : shown.inUse })
        return
      }
      // (The tool's latest callbacks are kept every time; the desk is told only when what it shows has changed.)
      tools.set(key, tool)
      const view = viewOf(key, tool), before = shown.views.find(v => v.key === key)
      if (before && same(before, view)) return
      tell({ views: before ? shown.views.map(v => (v.key === key ? view : v)) : [...shown.views, view], inUse: shown.inUse })
    },
    use: key => { if (shown.inUse !== key && (key === null || tools.has(key))) tell({ views: shown.views, inUse: key }) },
    saveAll: () => Promise.all([...tools.values()].map(t => t.save())).then(() => undefined),
    undo: key => { const h = tools.get(key)?.history; if (h?.canUndo) h.onUndo() },
    redo: key => { const h = tools.get(key)?.history; if (h?.canRedo) h.onRedo() },
  }
}

// The desk's registry, for the tools inside it.
export const ToolSavesContext = createContext<ToolSaves | null>(null)

// A tool's side. True: a desk above it saves and undoes for it, so it leaves its own Save, Undo and Redo out. `root` is the tool's own element:
// the pointer or the focus going into it makes it the tool in use, and going elsewhere (not to a Save cluster, whose buttons act on it) ends that.
export function useToolSave(tool: ToolSave, root: RefObject<HTMLElement | null>): boolean {
  const store = useContext(ToolSavesContext)
  const key = useId()
  useEffect(() => { store?.put(key, tool) })
  useEffect(() => () => { store?.put(key, null) }, [store, key])
  useEffect(() => {
    if (!store) return
    const mark = (e: Event) => {
      const el = root.current, target = e.target
      if (!el || !(target instanceof Node)) return
      if (el.contains(target)) store.use(key)
      else if (store.shown().inUse === key && !(target instanceof Element && target.closest('.saveCluster'))) store.use(null)
    }
    document.addEventListener('pointerdown', mark, true)
    document.addEventListener('focusin', mark, true)
    return () => { document.removeEventListener('pointerdown', mark, true); document.removeEventListener('focusin', mark, true) }
  }, [store, key, root])
  return store !== null
}

// The desk's side: what the tools inside it tell (nothing, where there is no registry).
const noSubscribe = () => () => {}
const none = () => NONE
export function useToolSaves(store: ToolSaves | null): ToolSavesShown {
  return useSyncExternalStore(store ? store.subscribe : noSubscribe, store ? store.shown : none)
}
