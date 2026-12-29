import { useActivityTime } from '../learning/useActivityTime'
import { useOpenProjectRequest } from './openProjectRequest'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  BookProgress, MapLevel, OutlineNode, OutlineNodeKind, PlotElement, PlotFieldKind, PlotNode, PlotNodeKind, PlotTrait, PresetContent, PreviewFormat, ProjectIndex, ProjectSettings, TimeEra, TimeMoment, TimeSpan, TimeSystem,
} from '../../../api/types'
import { OUTLINE_KIND_ORDER, TIMELINE_MAX_ERAS } from '../../../api/types'
import { formatMoment } from '../../../lib/calendar'
import { setStorySystems } from './storyTime'
import type { DraftChapter, SettingsLogEntry } from '../../../types'
import { getProjectShelf } from '../../../api/bookProgressApi'
import { getKv, setKv } from '../../../settings/settingsStore'
import { pageFormat } from './bookcase/draft/pageFormat'
import { NO_BARS, type ShelfBars } from './bookcase/shelfBars'
import { assignLine, chapterOf, dropLine, forgetLines, outlineIndex, relevantLines, sameShape, settlePlacements, takes } from './bookcase/plot/assigning'
import { movePlot } from './bookcase/plot/plotMove'
import {
  createProject as apiCreateProject,
  deleteProject as apiDeleteProject,
  getProject as apiGetProject,
  getProjectsOverview as apiGetProjectsOverview,
  PROJECTS_CHANGED,
  updateProject as apiUpdateProject,
} from '../../../api/projectsApi'
import { getWordCounts } from '../../../api/draftFetch'
import { putOutline as apiPutOutline, switchLevelOff } from '../../../api/outlineApi'
import { putPlot as apiPutPlot } from '../../../api/plotApi'
import { setMapLevel as apiSetMapLevel } from '../../../api/mapsApi'
import { createCharacter } from '../../../api/charactersApi'
import { createItem } from '../../../api/itemsApi'
import { notifyItemsChanged } from './items/itemStore'
import { notifyCastChanged } from './characters/castStore'
import { characterLibraryNow } from './characters/creator/libraryStore'
import { newLook } from './characters/creator/look'
import { booksOf, dissolveSeries, moveNodeTo, nearestOfKind } from './outlineTree'
import {
  addOption, chooseOption, moveOption, removeAnswer, removeOption, renameOption, setFieldKind, setTextAnswer, setTimeAnswer, setFieldMany, toggleOption,
} from './plotAnswers'
import { linkNodes, syncLinks, unlinkNodes } from './plotLinks'
import { isPlaced, placeValue, placementsOf, setPlacementKnows, unplace } from './plotPlacement'
import { pressTick } from './desk/plot/ticks'
import { firstLevelUnder, isLine, levelsInUse, settingLevelHue, shownPlaceHue } from './settingLevels'
import { nodesFromPreset } from './plotPreset'
import {
  addField, addFieldset, addValue, deleteField, deleteFieldset, deleteValue, migratePlot, moveFieldset, moveValue, renameField,
  renameFieldset, setFieldSet, syncReferences, updateValue,
} from './plotFields'
import { combineCountdown, combineSaveStatus, useAutosave } from '../../../lib/useAutosave'
import { getOutlineSnapshot, getPlotSnapshot, getProjectSettingsLog, listOutlineHistory, listPlotHistory } from '../../../api/historyFetch'
import { newestFirst, nextSetting, nextSnapshot, sameValue, type LogEntry } from '../../../lib/logUndo'
import { useUndoHistory } from '../../../lib/useUndoHistory'
import { insertAfter } from '../../../lib/siblingOrder'
import { effectiveRange, fillColorCss, hueOfCode, outlineSat } from '../../../theme/bookColors'
import { useThemeState } from '../../../theme/useTheme'
import { autoPickHue, defaultProjectHue, fitToParent, hueCentre, hueSiblings, levelHue, levelRange, ownHue, rangeCapOf, reconcileHues } from './levelHues'
import type { HueSliderValue } from './HueSlider'
import { plotHueSiblings, plotParentOf, plotRange, plotRangeCap, reconcilePlotHues, shownPlotHue } from './plotHues'

// (No calendars: one list, so what keeps them sees no change.)
const NO_SYSTEMS: TimeSystem[] = []
// The Timeline element's node (ST10: its eras are kept on it).
const TIMELINE_NODE_ID = 'el-timeline'

type AsyncStatus = 'idle' | 'loading' | 'error'

// The longest name a project can have (the backend refuses a longer one; the name fields stop at it).
export const PROJECT_NAME_MAX = 100
// The longest description of a project (backend PROJECT_DESCRIPTION_MAX).
export const PROJECT_DESCRIPTION_MAX = 2000
// The outline kinds that carry a colour of their own (levelHues.ts): acts, scenes and moments show their chapter's.
const HUED_KINDS = new Set<OutlineNodeKind>(['series', 'book', 'arc', 'chapter'])

export function newId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`
}

function errMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback
}

function nextOrderAmong<T extends { order: number; parentId: string | null }>(nodes: T[], parentId: string | null): number {
  const siblings = nodes.filter(n => n.parentId === parentId)
  return siblings.length === 0 ? 0 : Math.max(...siblings.map(s => s.order)) + 1
}

// The outline node last chosen in a project, kept with the user's settings.
const PICK_KEY = (projectId: string) => `scriblr.writer.bookcase.pick.${projectId}`

// Everything the Writer needs: the project list (with each project's outline and bars, for the shelves), the open project's outline and plot trees
// with debounced or immediate autosave, its settings, Undo and Redo, and the node of the outline that is chosen.
export function useWriterWorkspace() {
  const [projects, setProjects] = useState<ProjectIndex[]>([])
  const [projectsStatus, setProjectsStatus] = useState<AsyncStatus>('idle')
  const [projectsError, setProjectsError] = useState<string | undefined>(undefined)
  // Every project's outline nodes, loaded once for the shelves (the open project's entry is its live outline, see `projectOutlines` below).
  const [loadedOutlines, setLoadedOutlines] = useState<Record<string, OutlineNode[]>>({})
  // The bars on each project's spines (per project id, then book id).
  const [projectProgress, setProjectProgress] = useState<Record<string, Record<string, BookProgress>>>({})
  // The two bars of each project's shelf: its words, and its plotlines with how far each is placed.
  const [shelfBars, setShelfBars] = useState<Record<string, ShelfBars>>({})

  const [activeProjectId, setActiveProjectId] = useState<string | null>(null)
  const [activeProject, setActiveProject] = useState<ProjectIndex | null>(null)
  const hasOpenProject = activeProjectId != null && activeProject != null
  const activeProjectRef = useRef<ProjectIndex | null>(null)
  activeProjectRef.current = activeProject
  // The open project's calendars, for what is set in time (storyTime.ts, ST10).
  setStorySystems(activeProject?.settings.timeSystems ?? NO_SYSTEMS)

  const [outlineNodes, setOutlineNodes] = useState<OutlineNode[]>([])
  const [outlineSchemaVersion, setOutlineSchemaVersion] = useState<number>(2)
  const [outlineStatus, setOutlineStatus] = useState<AsyncStatus>('idle')
  const [outlineError, setOutlineError] = useState<string | undefined>(undefined)
  const [warnings, setWarnings] = useState<string[]>([])

  // The node of the outline chosen in the Outline tile (a series, a book, an arc, a chapter or what is in one), which the Draft and the Plot follow. Kept for
  // each project.
  const [chosenId, setChosenId] = useState<string | null>(null)

  // --- plot tree ---
  const [plotNodes, setPlotNodes] = useState<PlotNode[]>([])
  const [plotSchemaVersion, setPlotSchemaVersion] = useState<number>(1)
  const [plotStatus, setPlotStatus] = useState<AsyncStatus>('idle')
  const [plotError, setPlotError] = useState<string | undefined>(undefined)
  const [focusedPlotNodeId, setFocusedPlotNodeId] = useState<string | null>(null)
  // The plotpoint pointed at in the Plot (shown highlighted for a moment).
  const [highlightedPointId, setHighlightedPointId] = useState<string | null>(null)
  // The value being dragged from one field of the plot editor to another.
  const [plotDragId, setPlotDragId] = useState<string | null>(null)

  const activeProjectIdRef = useRef<string | null>(null)
  const outlineNodesRef = useRef<OutlineNode[]>([])
  const plotNodesRef = useRef<PlotNode[]>([])
  activeProjectIdRef.current = activeProjectId

  outlineNodesRef.current = outlineNodes
  plotNodesRef.current = plotNodes

  // --- derived outline data ---
  const books = useMemo(() => booksOf(outlineNodes), [outlineNodes])
  const pickedId = chosenId && outlineNodes.some(n => n.id === chosenId) ? chosenId : null
  const activeChapterId = useMemo(() => (pickedId ? nearestOfKind(outlineNodes, pickedId, 'chapter')?.id ?? null : null), [outlineNodes, pickedId])

  // --- level colours (levelHues.ts): hues only; saturation and lightness are the zone's ---
  const { settings: themeSettings, activeZone } = useThemeState()
  const appHue = themeSettings.zones[activeZone].palette.theme.h
  // A project's colour: the app theme's own hue when it inherits, else its own, else the default off the app theme's hue. (The shelves show every
  // project's, not only the open one's.)
  const projectHueOf = (p: ProjectIndex): number => (p.settings.hueInherit ? appHue : p.settings.themeHue ?? defaultProjectHue(appHue))
  const projectHue = activeProject ? projectHueOf(activeProject) : defaultProjectHue(appHue)
  const projectHueRef = useRef(projectHue)
  projectHueRef.current = projectHue
  // How far the project's colour may sit from the app theme's hue (degrees either side), and what its children's ranges are held to.
  const projectRange = effectiveRange(activeProject?.settings.hueRange, 'project')
  const projectRangeRef = useRef(projectRange)
  projectRangeRef.current = projectRange
  const appHueRef = useRef(appHue)
  appHueRef.current = appHue
  const hueNodes = useMemo(() => new Map(outlineNodes.map(n => [n.id, n])), [outlineNodes])
  const levelHueOf = (node: OutlineNode): number => levelHue(node, hueNodes, projectHue)
  // The same colour as a panel's flat fill (the accent's saturation and lightness).
  const levelFillOf = (node: OutlineNode): string => fillColorCss(levelHue(node, hueNodes, projectHue), outlineSat(node.kind))
  // What a colour selector (HueSlider.tsx) needs for a series, book, arc or chapter, for a plot category, subcategory or cluster, and for the project.
  function hueSliderOf(node: OutlineNode): HueSliderValue {
    const own = ownHue(node)
    return {
      hue: levelHue(node, hueNodes, projectHue), centre: hueCentre(node, hueNodes, projectHue), range: levelRange(node, hueNodes, projectRange),
      maxRange: rangeCapOf(node, hueNodes, projectRange), inherit: own === null,
      onChange: code => setNodeHue(node.id, code), onRange: range => setNodeHueRange(node.id, range), onInherit: on => setNodeInherit(node.id, on),
    }
  }
  function plotHueSliderOf(node: PlotNode): HueSliderValue {
    if (node.kind === 'place') {
      // A place (ST3): any hue, or its parent place's (a top place with none shows its level's).
      const under = Boolean(node.parentId && plotNodeById.get(node.parentId)?.kind === 'place')
      return {
        hue: shownPlaceHue(node, plotNodeById), centre: null, range: 360, maxRange: 360, inherit: node.hue == null,
        onChange: code => setPlotHue(node.id, code), ...(under || node.hue != null ? { onInherit: (on: boolean) => setPlotInherit(node.id, on) } : {}),
      }
    }
    const parent = plotParentOf(node, plotNodeById)
    const centre = parent ? shownPlotHue(parent, plotNodeById, projectHue) : projectHue
    return {
      hue: shownPlotHue(node, plotNodeById, projectHue), centre, range: plotRange(node, plotNodeById, projectRange), maxRange: plotRangeCap(node, plotNodeById, projectRange),
      inherit: node.hue == null, onChange: code => setPlotHue(node.id, code, centre), onRange: range => setPlotHueRange(node.id, range), onInherit: on => setPlotInherit(node.id, on),
    }
  }
  function projectHueSlider(): HueSliderValue {
    return {
      hue: projectHue, centre: appHue, range: projectRange, maxRange: 360, inherit: activeProject?.settings.hueInherit ?? false,
      onChange: setProjectHue, onRange: setProjectHueRange, onInherit: setProjectInherit,
    }
  }

  // The shelves' copy of every outline, the open project's being the live one (derived, not copied into state by an
  // effect: that cost a second render of the whole interface after every edit).
  const projectOutlines = useMemo(
    () => (activeProjectId && outlineStatus === 'idle' ? { ...loadedOutlines, [activeProjectId]: outlineNodes } : loadedOutlines),
    [loadedOutlines, activeProjectId, outlineStatus, outlineNodes],
  )
  // When the open project is left, the last copy of its outline stays behind for the shelves.
  function stashOpenOutline() {
    const id = activeProjectIdRef.current
    if (id && outlineStatus === 'idle') setLoadedOutlines(prev => ({ ...prev, [id]: outlineNodesRef.current }))
  }

  // --- derived plot data ---
  const plotChildrenByParentId = useMemo(() => {
    const map = new Map<string | null, PlotNode[]>()
    for (const n of plotNodes) {
      const bucket = map.get(n.parentId)
      if (bucket) bucket.push(n)
      else map.set(n.parentId, [n])
    }
    for (const bucket of map.values()) bucket.sort((a, b) => a.order - b.order)
    return map
  }, [plotNodes])
  const plotNodeById = useMemo(() => new Map(plotNodes.map(n => [n.id, n])), [plotNodes])
  const focusedPlotNode = focusedPlotNodeId ? plotNodeById.get(focusedPlotNodeId) : undefined

  // --- persistence (autosave, see lib/useAutosave.ts) ---
  // Text edits save after a pause; structural edits (add/delete/move) save at
  // once; navigation flushes whatever is waiting. The value carries its own
  // project id, so a save that finishes after switching projects can never
  // land on the wrong one.
  const outlineSave = useAutosave<{ projectId: string; schemaVersion: number; nodes: OutlineNode[] }>({
    save: async ({ projectId, schemaVersion, nodes }) => {
      const tree = await apiPutOutline(projectId, { schemaVersion, nodes })
      // Adopt the server's copy only if nothing newer is waiting or queued (it would
      // otherwise briefly revert keystrokes typed while this save ran).
      if (activeProjectIdRef.current === projectId && !outlineSave.hasNewer()) setOutlineNodes(tree.nodes)
    },
  })
  const plotSave = useAutosave<{ projectId: string; schemaVersion: number; nodes: PlotNode[] }>({
    save: async ({ projectId, schemaVersion, nodes }) => {
      const tree = await apiPutPlot(projectId, { schemaVersion, nodes })
      if (activeProjectIdRef.current === projectId && !plotSave.hasNewer()) setPlotNodes(tree.nodes)
    },
  })

  // The open project's bars follow what is saved (the outline, the plot, the draft) and where the user is. A saved draft asks for them itself. The project just closed
  // is read too: its last changes are saved as it closes.
  const barsOf = useRef<string | null>(null)
  const [barsAsked, setBarsAsked] = useState(0)
  const refreshBars = useCallback(() => setBarsAsked(n => n + 1), [])
  // Changes when something of the project was saved.
  const savedAt = `${outlineSave.lastSavedAt ?? ''}/${plotSave.lastSavedAt ?? ''}/${barsAsked}`
  useEffect(() => {
    if (activeProjectId) barsOf.current = activeProjectId
    const id = barsOf.current
    if (!id) return
    let cancelled = false
    getProjectShelf(id).then(({ progress, words, plotlines }) => {
      if (cancelled) return
      setProjectProgress(prev => ({ ...prev, [id]: progress }))
      setShelfBars(prev => ({ ...prev, [id]: { words, plotlines } }))
    }, () => {})
    return () => { cancelled = true }
  }, [activeProjectId, outlineSave.lastSavedAt, plotSave.lastSavedAt, barsAsked])

  // --- undo and redo (lib/useUndoHistory.ts) ---
  // One history per document, each step a committed edit. An Undo or Redo is shown as an unsaved edit (it goes through the same commit and autosave as any
  // change) and is not recorded again. The histories start afresh when a project is opened.
  const outlineHistory = useUndoHistory<OutlineNode[]>()
  const plotHistory = useUndoHistory<PlotNode[]>()
  const settingsHistory = useUndoHistory<ProjectSettingsValue>()
  const applyingHistory = useRef(false)
  useEffect(() => { outlineHistory.markSaved() }, [outlineSave.lastSavedAt])
  useEffect(() => { plotHistory.markSaved() }, [plotSave.lastSavedAt])

  // The project's settings the Writer edits (name, description, time systems, colour): saved like the trees.
  // Each save carries all of them, so a later colour change never drops a waiting time-system edit.
  // The name goes only while the server does not have it yet (`pendingName`), so a save of the colour alone never sends one.
  const pendingName = useRef<{ projectId: string; title: string } | null>(null)
  const settingsSave = useAutosave<{ projectId: string; timeSystems: TimeSystem[]; themeHue: number | null; hueInherit: boolean; hueRange: number | null; title: string | null; description: string; draft: DraftSettingsValue }>({
    save: async ({ projectId, timeSystems, themeHue, hueInherit, hueRange, title, description, draft }) => {
      const index = await apiUpdateProject(projectId, { timeSystems, hueInherit, description, ...draft, ...(themeHue != null ? { themeHue } : {}), ...(hueRange != null ? { hueRange } : {}), ...(title != null ? { title } : {}) })
      if (pendingName.current?.projectId === projectId && pendingName.current.title === title) pendingName.current = null
      if (activeProjectIdRef.current === projectId && !settingsSave.hasNewer()) {
        setActiveProject(index)
        setProjects(prev => prev.map(p => (p.projectId === projectId ? index : p)))
      }
    },
  })

  useEffect(() => { settingsHistory.markSaved() }, [settingsSave.lastSavedAt])

  function updateProjectSettings(patch: { title?: string; description?: string; timeSystems?: TimeSystem[]; themeHue?: number; hueInherit?: boolean; hueRange?: number } & DraftSettingsValue, immediate: boolean) {
    const current = activeProjectRef.current
    const projectId = activeProjectIdRef.current
    if (!current || !projectId) return
    const { title, ...settingsPatch } = patch
    const settings = { ...current.settings, ...settingsPatch }
    const next = { ...current, ...(title !== undefined ? { title } : {}), settings }
    activeProjectRef.current = next
    setActiveProject(next)
    // The shelves show the new name and colour at once, not when the save lands.
    setProjects(prev => prev.map(p => (p.projectId === projectId ? next : p)))
    if (title !== undefined && title !== current.title) pendingName.current = { projectId, title }
    const hueInherit = settings.hueInherit ?? false
    const hueRange = settings.hueRange ?? null
    const description = settings.description ?? ''
    const draft = draftSettingsOf(settings)
    if (!applyingHistory.current) settingsHistory.record({ timeSystems: settings.timeSystems, themeHue: settings.themeHue ?? null, hueInherit, hueRange, title: next.title, description, ...draft }, { text: !immediate })
    const pending = pendingName.current
    const value = { projectId, timeSystems: settings.timeSystems, themeHue: settings.themeHue ?? null, hueInherit, hueRange, title: pending?.projectId === projectId ? pending.title : null, description, draft }
    if (immediate) void settingsSave.saveNow(value)
    else settingsSave.schedule(value)
  }
  function updateTimeSystems(next: TimeSystem[], immediate: boolean) {
    updateProjectSettings({ timeSystems: next }, immediate)
  }
  // Renames the open project: saved after a pause, like the rest of its settings. A name is trimmed and cut to its limit, and a blank one
  // changes nothing (the name stays what it was).
  function renameProject(title: string) {
    const name = title.trim().slice(0, PROJECT_NAME_MAX)
    if (name) updateProjectSettings({ title: name }, false)
  }
  // What the project is about (Project settings): saved after a pause like the name, cut to its limit; it may be blank.
  function describeProject(text: string) {
    updateProjectSettings({ description: text.slice(0, PROJECT_DESCRIPTION_MAX) }, false)
  }
  // How the project's text looks and what typing does (Project settings, Draft formatting).
  function setDraftSettings(patch: DraftSettingsValue) {
    updateProjectSettings(patch, false)
  }
  // A step of the settings' history (or a log entry) as the patch that applies it.
  const settingsPatchOf = (v: ProjectSettingsValue) => ({
    timeSystems: v.timeSystems, ...(v.themeHue != null ? { themeHue: v.themeHue } : {}), hueInherit: v.hueInherit ?? false,
    ...(v.hueRange != null ? { hueRange: v.hueRange } : {}), ...(v.title ? { title: v.title } : {}), ...(v.description != null ? { description: v.description } : {}),
    ...(v.draftFormat ? { draftFormat: v.draftFormat, smartTyping: v.smartTyping, spelling: v.spelling } : {}),
  })

  // Apply an edit to the outline: `immediate` saves now (structural edits),
  // otherwise after a pause. Computed from the ref so edits in the same tick
  // compose, and kept out of state updaters (which run twice in StrictMode).
  function commitOutline(next: OutlineNode[], immediate: boolean) {
    const before = outlineNodesRef.current
    outlineNodesRef.current = next
    setOutlineNodes(next)
    if (!applyingHistory.current) outlineHistory.record(next, { text: !immediate })
    // The plotpoints follow (onto a lower level that appeared, up from one that went).
    if (!sameShape(before, next)) {
      const settled = settlePlacements(plotNodesRef.current, outlineIndex(before), outlineIndex(next))
      if (settled !== plotNodesRef.current) commitPlot(settled, true)
    }
    const projectId = activeProjectIdRef.current
    if (!projectId) return
    const value = { projectId, schemaVersion: outlineSchemaVersion, nodes: next }
    if (immediate) void outlineSave.saveNow(value)
    else outlineSave.schedule(value)
  }

  function commitPlot(changed: PlotNode[], immediate: boolean) {
    // Every plotline keeps one reference per value defined on its category and subcategory, and every link is on both of its ends (and none is left
    // to a node that is gone).
    const next = syncLinks(syncReferences(changed, new Map(outlineNodesRef.current.map(n => [n.id, n]))))
    plotNodesRef.current = next
    setPlotNodes(next)
    if (!applyingHistory.current) plotHistory.record(next, { text: !immediate })
    const projectId = activeProjectIdRef.current
    if (!projectId) return
    const value = { projectId, schemaVersion: plotSchemaVersion, nodes: next }
    if (immediate) void plotSave.saveNow(value)
    else plotSave.schedule(value)
  }

  // Save everything waiting: navigation calls this, and so does the Save button.
  function saveNow(): Promise<void> {
    return Promise.all([outlineSave.flush(), plotSave.flush(), settingsSave.flush()]).then(() => undefined)
  }
  function flushAll() { void saveNow() }

  // --- today's activity log behind Undo ---
  // When a document's own history is used up, Undo goes on into what the backend logged today: the outline and plot snapshots, and the
  // project's settings changes (lib/logUndo.ts). The lists are fetched when a project opens and after each save.
  const [logs, setLogs] = useState<{ outline: LogEntry[]; plot: LogEntry[]; settings: SettingsLogEntry[] }>({ outline: [], plot: [], settings: [] })
  const logCursors = useRef<Record<HistoryScope, string | null>>({ outline: null, plot: null, settings: null })
  // Each list is fetched again only when its own document was saved (a save of the outline used to refetch all three).
  async function refreshLog(projectId: string, scope: HistoryScope) {
    try {
      const entry = (x: { snapshotId: string; createdAt: string }): LogEntry => ({ id: x.snapshotId, createdAt: x.createdAt })
      const next = scope === 'outline' ? newestFirst((await listOutlineHistory(projectId)).map(entry))
        : scope === 'plot' ? newestFirst((await listPlotHistory(projectId)).map(entry))
        : newestFirst(await getProjectSettingsLog(projectId))
      if (activeProjectIdRef.current !== projectId) return
      setLogs(prev => ({ ...prev, [scope]: next }))
    } catch { /* the log is a convenience: Undo then has only the history in memory */ }
  }
  useEffect(() => { if (activeProjectId) void refreshLog(activeProjectId, 'outline') }, [activeProjectId, outlineSave.lastSavedAt])
  useEffect(() => { if (activeProjectId) void refreshLog(activeProjectId, 'plot') }, [activeProjectId, plotSave.lastSavedAt])
  useEffect(() => { if (activeProjectId) void refreshLog(activeProjectId, 'settings') }, [activeProjectId, settingsSave.lastSavedAt])
  const logTarget = (scope: HistoryScope, cursor: string | null): { id: string } | null =>
    scope === 'settings' ? nextSetting(logs.settings, cursor) : nextSnapshot(scope === 'outline' ? logs.outline : logs.plot, cursor)
  const currentOf = (scope: HistoryScope): unknown =>
    scope === 'outline' ? outlineNodesRef.current
      : scope === 'plot' ? plotNodesRef.current
      : { timeSystems: activeProjectRef.current?.settings.timeSystems ?? [], themeHue: activeProjectRef.current?.settings.themeHue ?? null, title: activeProjectRef.current?.title ?? '', description: activeProjectRef.current?.settings.description ?? '' }

  // Go back into today's log: the next older state that is not the one shown, applied as an unsaved edit (and redoable).
  async function logUndo(scope: HistoryScope) {
    const projectId = activeProjectIdRef.current
    if (!projectId) return
    let cursor = logCursors.current[scope]
    for (let guard = 0; guard < 25; guard += 1) {
      const target = logTarget(scope, cursor)
      if (!target) break
      cursor = target.id
      let value: unknown
      try {
        if (scope === 'settings') {
          // (An entry from before the name was logged has no title: the name stays as it is.)
          const before = logs.settings.find(e => e.id === target.id)?.before as { timeSystems?: TimeSystem[]; themeHue?: number | null; title?: string; description?: string } | undefined
          value = {
            timeSystems: before?.timeSystems ?? activeProjectRef.current?.settings.timeSystems ?? [], themeHue: before?.themeHue ?? null,
            title: before?.title ?? activeProjectRef.current?.title ?? '',
            description: before?.description ?? activeProjectRef.current?.settings.description ?? '',
          }
        } else if (scope === 'outline') {
          const nodes = (await getOutlineSnapshot(projectId, target.id)).nodes
          if (await losesWords(projectId, nodes)) { setLogs(prev => ({ ...prev, outline: [] })); return }
          value = nodes
        } else {
          value = (await getPlotSnapshot(projectId, target.id)).nodes
        }
      } catch { break }
      if (activeProjectIdRef.current !== projectId) return
      if (sameValue(value, currentOf(scope))) continue
      logCursors.current[scope] = cursor
      applyingHistory.current = true
      try {
        if (scope === 'outline') { const nodes = withWriting(value as OutlineNode[]); outlineHistory.stepBack(nodes); commitOutline(nodes, false) }
        else if (scope === 'plot') { plotHistory.stepBack(value as PlotNode[]); commitPlot(value as PlotNode[], false) }
        else {
          const v = value as ProjectSettingsValue
          settingsHistory.stepBack(v)
          updateProjectSettings(settingsPatchOf(v), false)
        }
      } finally {
        applyingHistory.current = false
      }
      return
    }
    logCursors.current[scope] = cursor
  }

  // An outline from before something that has been written in since (a text cut into chapters, say) is not gone back to: the words would
  // be left without their place.
  async function losesWords(projectId: string, nodes: OutlineNode[]): Promise<boolean> {
    const has = new Set(nodes.map(n => n.id)), gone = outlineNodesRef.current.filter(n => !has.has(n.id))
    if (gone.length === 0) return false
    const { nodes: words } = await getWordCounts(projectId)
    return gone.some(n => (words?.[n.id] ?? 0) > 0)
  }

  // An earlier outline does not take away where text is written (the hidden free drafts): those whose owner is in it stay.
  function withWriting(nodes: OutlineNode[]): OutlineNode[] {
    const has = new Set(nodes.map(n => n.id))
    const kept = outlineNodesRef.current.filter(n => n.freeDraft && !has.has(n.id) && (n.parentId === null || has.has(n.parentId)))
    return kept.length ? [...nodes, ...kept] : nodes
  }

  // Undo and Redo of one document (outline, plot or the project's settings): the step is applied as an unsaved edit.
  function stepHistory(scope: HistoryScope, direction: 'undo' | 'redo') {
    applyingHistory.current = true
    try {
      if (scope === 'outline') {
        const value = direction === 'undo' ? outlineHistory.undo() : outlineHistory.redo()
        if (value) commitOutline(withWriting(value), false)
      } else if (scope === 'plot') {
        const value = direction === 'undo' ? plotHistory.undo() : plotHistory.redo()
        if (value) commitPlot(value, false)
      } else {
        const value = direction === 'undo' ? settingsHistory.undo() : settingsHistory.redo()
        if (value) updateProjectSettings(settingsPatchOf(value), false)
      }
    } finally {
      applyingHistory.current = false
    }
  }
  const historyOf = (scope: HistoryScope) => (scope === 'outline' ? outlineHistory : scope === 'plot' ? plotHistory : settingsHistory)
  const history = {
    // Something in memory to undo, or a change in today's log.
    canUndo: (scope: HistoryScope) => historyOf(scope).canUndo || logTarget(scope, logCursors.current[scope]) !== null,
    canRedo: (scope: HistoryScope) => historyOf(scope).canRedo,
    undo: (scope: HistoryScope) => { if (historyOf(scope).canUndo) stepHistory(scope, 'undo'); else void logUndo(scope) },
    redo: (scope: HistoryScope) => stepHistory(scope, 'redo'),
  }
  // A fresh start for all three: a project was opened.
  function resetHistories(outline: OutlineNode[], plot: PlotNode[], project: ProjectIndex | null) {
    logCursors.current = { outline: null, plot: null, settings: null }
    outlineHistory.reset(outline)
    plotHistory.reset(plot)
    if (project) settingsHistory.reset({ timeSystems: project.settings.timeSystems, themeHue: project.settings.themeHue ?? null, hueInherit: project.settings.hueInherit ?? false, hueRange: project.settings.hueRange ?? null, title: project.title, description: project.settings.description ?? '', ...draftSettingsOf(project.settings) })
    else settingsHistory.clear()
  }
  // Opening or closing a project saves what is waiting, whatever the autosave setting, and starts the histories afresh. (Choosing a book or a chapter does not:
  // everything stays on the screen.)
  const firstPage = useRef(true)
  useEffect(() => {
    if (firstPage.current) { firstPage.current = false; return }
    flushAll()
    resetHistories(outlineNodesRef.current, plotNodesRef.current, activeProjectRef.current)
  }, [activeProjectId])

  const saveStatus = combineSaveStatus(outlineSave, plotSave, settingsSave)
  const saveCountdown = combineCountdown(outlineSave, plotSave, settingsSave)

  // --- projects ---
  async function loadProjects() {
    setProjectsStatus('loading')
    setProjectsError(undefined)
    try {
      // One request fills the list, the shelves (each project's books), their bars and the spines' bars;
      // a project that cannot be read is left out of it by the backend.
      const overview = await apiGetProjectsOverview()
      setProjects(overview.map(o => o.index))
      setLoadedOutlines(prev => ({ ...Object.fromEntries(overview.map(o => [o.index.projectId, o.outline])), ...prev }))
      setProjectProgress(prev => ({ ...Object.fromEntries(overview.map(o => [o.index.projectId, o.progress])), ...prev }))
      setShelfBars(prev => ({ ...Object.fromEntries(overview.map(o => [o.index.projectId, { words: o.words ?? NO_BARS.words, plotlines: o.plotlines ?? [] }])), ...prev }))
      setProjectsStatus('idle')
    } catch (err) {
      setProjectsStatus('error')
      setProjectsError(errMessage(err, 'Failed to load projects'))
    }
  }
  useEffect(() => { void loadProjects() }, [])
  // A project made or cleared elsewhere (Portfolio's course shelf) shows on the shelves at once.
  useEffect(() => {
    const onChanged = () => { void loadProjects() }
    window.addEventListener(PROJECTS_CHANGED, onChanged)
    return () => window.removeEventListener(PROJECTS_CHANGED, onChanged)
  }, [])  // eslint-disable-line react-hooks/exhaustive-deps

  // `onCreated` is told the new project's id before it is opened (to give it a plan from the template, say).
  async function createProject(title: string, onCreated?: (projectId: string) => void, templateId?: string) {
    if (!title.trim()) return
    try {
      const created = await apiCreateProject(title.trim().slice(0, PROJECT_NAME_MAX), templateId)
      setProjects(prev => [...prev, created])
      onCreated?.(created.projectId)
      await openProject(created.projectId)
    } catch (err) {
      setProjectsStatus('error')
      setProjectsError(errMessage(err, 'Failed to create project'))
    }
  }

  // Opens a project on the node of its outline that was last chosen, or on a book or series of it.
  async function openProject(id: string, nodeId?: string) {
    flushAll()
    stashOpenOutline()
    setOutlineStatus('loading')
    setOutlineError(undefined)
    setPlotStatus('loading')
    setPlotError(undefined)
    try {
      const summary = await apiGetProject(id)
      // At once, not at the next render: a save of the project just left that answers before the render must not be adopted as this one's.
      activeProjectIdRef.current = id
      setActiveProjectId(id)
      setActiveProject(summary.index)

      const nodes = summary.outline?.nodes ?? []
      setOutlineNodes(nodes)
      setOutlineSchemaVersion(summary.outline?.schemaVersion ?? 2)
      setWarnings(summary.warnings)
      setOutlineStatus('idle')

      // A plot saved before fields had values is brought into the new shape (and saved that way).
      const loaded = summary.plot?.nodes ?? []
      const plot = migratePlot(loaded, nodes)
      const migrated = JSON.stringify(plot) !== JSON.stringify(loaded)
      plotNodesRef.current = plot
      setPlotNodes(plot)
      setPlotSchemaVersion(summary.plot?.schemaVersion ?? 1)
      setPlotStatus('idle')
      setFocusedPlotNodeId(null)
      resetHistories(nodes, plot, summary.index)
      if (migrated) void plotSave.saveNow({ projectId: id, schemaVersion: summary.plot?.schemaVersion ?? 1, nodes: plot })

      const kept = nodeId ?? getKv<string | null>(PICK_KEY(id))
      if (kept && nodes.some(n => n.id === kept && !n.freeDraft)) showPick(id, kept)
      else setChosenId(null)
    } catch (err) {
      setOutlineStatus('error')
      setOutlineError(errMessage(err, 'Failed to open project'))
      setPlotStatus('error')
      setPlotError(errMessage(err, 'Failed to open project'))
    }
  }

  function backToShelves() {
    flushAll()
    stashOpenOutline()
    activeProjectIdRef.current = null
    setActiveProjectId(null)
    setActiveProject(null)
    setOutlineNodes([])
    setOutlineStatus('idle')
    setOutlineError(undefined)
    setWarnings([])

    setPlotNodes([])
    setPlotStatus('idle')
    setPlotError(undefined)
    setFocusedPlotNodeId(null)
    resetHistories([], [], null)
    setChosenId(null)
  }

  async function deleteProject(id: string) {
    try {
      await apiDeleteProject(id)
      setProjects(prev => prev.filter(p => p.projectId !== id))
      setLoadedOutlines(prev => {
        const { [id]: _removed, ...rest } = prev
        return rest
      })
      if (activeProjectId === id) backToShelves()
    } catch (err) {
      setProjectsStatus('error')
      setProjectsError(errMessage(err, 'Failed to delete project'))
    }
  }

  // --- navigation ---
  function showPick(projectId: string | null, id: string | null) {
    setChosenId(id)
    if (projectId) setKv(PICK_KEY(projectId), id)
  }
  function pickOutline(id: string | null) {
    flushAll()
    showPick(activeProjectIdRef.current, id)
  }
  // Opens a chapter: it is chosen (the open shelf shows its draft too: bookcase/OpenShelf.tsx).
  const openChapter = (chapterId: string) => pickOutline(chapterId)

  // --- outline node mutators ---
  // `afterId` places the new node right after that sibling (keyboard shortcuts);
  // otherwise it goes last. Returns the new node's id.
  // A new node with nothing in it yet (no title: the input shows a placeholder until something is typed), and its colour: a new book starts at
  // the hue it is measured from (its series', else the project's); a new series, arc or chapter takes a hue in its range, spread away from its
  // siblings' in `list` (the outline it joins).
  function freshNode(list: OutlineNode[], parentId: string | null, kind: OutlineNodeKind, patch: Partial<OutlineNode> = {}): OutlineNode {
    const node: OutlineNode = {
      id: newId('node'), kind, parentId, order: nextOrderAmong(list, parentId),
      title: '',
      synopsis: '', draftRef: null, flag: null,
      color: null, chapterCountTarget: null, plotlineIds: [], wordCountGoal: null,
      location: '', action: '',
      createdAt: new Date().toISOString(),
      ...patch,
    }
    if (HUED_KINDS.has(kind) && node.themeHue == null) {
      const map = new Map([...list, node].map(n => [n.id, n]))
      const centre = hueCentre(node, map, projectHueRef.current)
      if (kind === 'book') node.themeHue = centre
      else {
        const siblingHues = list
          .filter(n => n.parentId === parentId && n.kind === kind && n.themeHue != null)
          .map(n => hueOfCode(n.themeHue as number))
        node.themeHue = autoPickHue(centre, siblingHues, effectiveRange(null, kind, rangeCapOf(node, map, projectRangeRef.current)))
      }
    }
    return node
  }

  function addOutlineNode(parentId: string | null, kind: OutlineNodeKind, patch: Partial<OutlineNode> = {}, afterId?: string): string {
    const prev = outlineNodesRef.current
    const node = freshNode(prev, parentId, kind, patch)
    commitOutline(afterId ? insertAfter(prev, node, afterId, n => n.parentId === parentId) : [...prev, node], true)
    return node.id
  }

  // Where the text of a node with no lower level is kept, a hidden free draft made when it is first written (`ownerId` null: the
  // project's). It is no step of Undo. Returns its id.
  function addFreeDraft(ownerId: string | null): string {
    const prev = outlineNodesRef.current
    const there = prev.find(n => n.freeDraft && n.parentId === ownerId)
    if (there) return there.id
    const node = freshNode(prev, ownerId, 'moment', { freeDraft: true, order: -1 })
    const applying = applyingHistory.current
    applyingHistory.current = true
    try { commitOutline([...prev, node], true) } finally { applyingHistory.current = applying }
    return node.id
  }
  // Rows made of written text that was cut (bookcase/draft/): under `parentId`, each with its title and where its text is now (a row that is not a moment keeps it
  // in a hidden free draft, `momentId`); the free draft the text came from goes. Undo does not go back past it (the text would be left without its rows): the Draft
  // offers to put the text back as it was. `book`: a book to make first, for the project's own text.
  function addCut(parentId: string | null, kind: OutlineNodeKind, rows: Array<{ id: string; momentId: string; title: string }>, spentId: string | null, book?: { id: string; title: string; parentId: string | null }): void {
    let list = outlineNodesRef.current.filter(n => n.id !== spentId)
    if (book) list = [...list, { ...freshNode(list, book.parentId, 'book', { title: book.title }), id: book.id }]
    const under = book?.id ?? parentId
    for (const row of rows) {
      list = [...list, { ...freshNode(list, under, kind, { title: row.title }), id: row.id }]
      if (row.momentId !== row.id) list = [...list, { ...freshNode(list, row.id, 'moment', { freeDraft: true, order: -1 }), id: row.momentId }]
    }
    commitOutline(list, true)
    outlineHistory.reset(list)
  }
  // The other way: rows whose text was joined again go, and the node they were in keeps it, in the hidden free draft of that id (null: the project's).
  function joinRows(ownerId: string | null, goneIds: string[], momentId: string): void {
    const gone = new Set(goneIds)
    const list = outlineNodesRef.current.filter(n => !gone.has(n.id) && !(n.freeDraft && n.parentId !== null && gone.has(n.parentId)))
    const next = list.some(n => n.id === momentId) ? list : [...list, { ...freshNode(list, ownerId, 'moment', { freeDraft: true, order: -1 }), id: momentId }]
    commitOutline(next, true)
    outlineHistory.reset(next)
  }

  // A step of the desk's keys on a page's tree (lib/desk/treeMoves.ts), as one change: nodes added (each after one it is beside; null: first), taken away with
  // what is under them, changed, and put elsewhere. `texts`: words were moved on the server with it, so Undo does not go back past it (as after a cut).
  function stepOutline(step: OutlineStep, texts = false): void {
    let list = outlineNodesRef.current
    const gone = new Set<string>()
    for (const id of step.remove ?? []) for (const x of collectDescendantIds(id, list)) gone.add(x)
    if (gone.size) list = list.filter(n => !gone.has(n.id))
    // Among what is shown under its parent (a hidden free draft has no place).
    const put = (nodes: OutlineNode[], id: string, parentId: string | null, after: string | null): OutlineNode[] => {
      const beside = nodes.filter(n => n.parentId === parentId && !n.freeDraft && n.id !== id).sort((a, b) => a.order - b.order)
      const found = after === null ? -1 : beside.findIndex(n => n.id === after)
      const at = after === null ? 0 : found < 0 ? beside.length : found + 1
      const order = new Map([...beside.slice(0, at).map(n => n.id), id, ...beside.slice(at).map(n => n.id)].map((x, i) => [x, i]))
      return nodes.map(n => (n.id === id ? { ...n, parentId, order: order.get(id)! } : n.parentId === parentId && order.has(n.id) ? { ...n, order: order.get(n.id)! } : n))
    }
    for (const a of step.add ?? []) {
      list = [...list, { ...freshNode(list, a.parentId, a.kind, a.patch), id: a.id }]
      if (a.after !== undefined) list = put(list, a.id, a.parentId, a.after)
    }
    for (const p of step.patch ?? []) list = list.map(n => (n.id === p.id ? { ...n, ...p.patch } : n))
    for (const p of step.place ?? []) list = put(list, p.id, p.parentId, p.after)
    commitOutline(list, true)
    if (texts) outlineHistory.reset(list)
  }

  // History's Restore: the outline or the plot as it was in one of its snapshots, as one change (undone at once, saved like any other edit,
  // and so kept in the history itself).
  function restoreOutline(nodes: OutlineNode[]) { commitOutline(withWriting(nodes), true) }
  function restorePlot(nodes: PlotNode[]) { commitPlot(nodes, true) }

  // Project settings: the Setting element's levels in use, and the hue each starts a new place with (ST3). Saved at once; not part of Undo.
  async function setSettingLevels(patch: { settingLevels?: MapLevel[]; settingLevelHues?: Partial<Record<MapLevel, number>> }) {
    const projectId = activeProjectIdRef.current, project = activeProjectRef.current
    if (!projectId || !project) return
    const shown = { ...project, settings: { ...project.settings, ...patch } }
    activeProjectRef.current = shown
    setActiveProject(shown)
    const index = await apiUpdateProject(projectId, patch)
    if (activeProjectIdRef.current !== projectId) return
    activeProjectRef.current = index
    setActiveProject(index)
    setProjects(prev => prev.map(p => (p.projectId === projectId ? index : p)))
  }

  // The desk: the structure guide laid over the project's books (null: none). Shown at once, kept by the server.
  async function setGuide(guideId: string | null) {
    const projectId = activeProjectIdRef.current, project = activeProjectRef.current
    if (!projectId || !project) return
    const shown = { ...project, settings: { ...project.settings, guideId } }
    activeProjectRef.current = shown
    setActiveProject(shown)
    setProjects(prev => prev.map(p => (p.projectId === projectId ? shown : p)))
    const index = await apiUpdateProject(projectId, { guideId: guideId ?? '' })
    if (activeProjectIdRef.current !== projectId) return
    activeProjectRef.current = index
    setActiveProject(index)
    setProjects(prev => prev.map(p => (p.projectId === projectId ? index : p)))
  }

  // (R3) The areas of a character this project does not use (ids of the Character element's fieldsets and fields): left off every sheet. Shown at once, kept by the server.
  async function setCharacterAreasOff(characterAreasOff: string[]) {
    const projectId = activeProjectIdRef.current, project = activeProjectRef.current
    if (!projectId || !project) return
    const shown = { ...project, settings: { ...project.settings, characterAreasOff } }
    activeProjectRef.current = shown
    setActiveProject(shown)
    setProjects(prev => prev.map(p => (p.projectId === projectId ? shown : p)))
    const index = await apiUpdateProject(projectId, { characterAreasOff })
    if (activeProjectIdRef.current !== projectId) return
    activeProjectRef.current = index
    setActiveProject(index)
    setProjects(prev => prev.map(p => (p.projectId === projectId ? index : p)))
  }

  // Project settings: a level of the outline switched on, or off with what is in it going up into what it was in. The server moves it, in
  // one change of the project, so everything waiting is saved first; Undo does not go back past it. Gives back the chapters whose texts were joined or moved.
  async function switchLevel(kind: OutlineNodeKind, on: boolean): Promise<DraftChapter[]> {
    const projectId = activeProjectIdRef.current, project = activeProjectRef.current
    if (!projectId || !project) return []
    await saveNow()
    const take = (index: ProjectIndex) => {
      activeProjectRef.current = index
      setActiveProject(index)
      setProjects(prev => prev.map(p => (p.projectId === projectId ? index : p)))
    }
    if (on) {
      const index = await apiUpdateProject(projectId, { outlineLevels: OUTLINE_KIND_ORDER.filter(k => k === kind || project.settings.outlineLevels.includes(k)) })
      if (activeProjectIdRef.current === projectId) take(index)
      return []
    }
    const after = await switchLevelOff(projectId, kind)
    if (activeProjectIdRef.current !== projectId) return []
    const before = outlineIndex(outlineNodesRef.current), { nodes } = after.outline
    outlineNodesRef.current = nodes
    setOutlineNodes(nodes)
    plotNodesRef.current = after.plot.nodes
    setPlotNodes(after.plot.nodes)
    take(after.project)
    resetHistories(nodes, after.plot.nodes, after.project)
    if (pickedId) {
      const there = new Set(nodes.map(n => n.id))
      showPick(projectId, before.chain(pickedId).find(n => there.has(n.id))?.id ?? null)
    }
    refreshBars()
    void refreshLog(projectId, 'outline')
    void refreshLog(projectId, 'plot')
    return after.drafts
  }

  function updateOutlineNode(nodeId: string, patch: Partial<OutlineNode>) {
    commitOutline(outlineNodesRef.current.map(n => (n.id === nodeId ? { ...n, ...patch } : n)), false)
  }

  // Sets a series', book's, arc's or chapter's own colour (a colour code): its hue is held within its range of its parent's (the node's own choice, 30
  // to 360, else its kind's default: a series 90, a book 90, an arc 60, a chapter 30; never wider than its parent's), and the own hues under it are
  // pulled back inside their ranges (nothing elsewhere moves).
  function setNodeHue(nodeId: string, code: number) {
    const prev = outlineNodesRef.current
    const target = prev.find(n => n.id === nodeId)
    if (!target || !HUED_KINDS.has(target.kind)) return
    const map = new Map(prev.map(n => [n.id, n]))
    const value = fitToParent(Math.round(code), hueCentre(target, map, projectHueRef.current), levelRange(target, map, projectRangeRef.current))
    const next = prev.map(n => (n.id === nodeId ? { ...n, themeHue: value } : n))
    commitOutline(reconcileHues(next, projectHueRef.current, nodeId, projectRangeRef.current), false)
  }

  // Sets how far a series', book's, arc's or chapter's colour may sit from its parent's hue (30, 60, 90, 120, 180 or 360 degrees either side; held to
  // its parent's range), for it and all its siblings (the nodes of its kind under the same parent). Each one's own hue is pulled into the new window,
  // and what is under it follows. At 360 there is no parent to follow: a node that was inheriting keeps the hue it was showing as its own.
  function setNodeHueRange(nodeId: string, range: number) {
    const prev = outlineNodesRef.current
    const target = prev.find(n => n.id === nodeId)
    if (!target || !HUED_KINDS.has(target.kind)) return
    const map = new Map(prev.map(n => [n.id, n]))
    // (The siblings share a parent, so one cap holds for all.)
    const value = Math.min(range, rangeCapOf(target, map, projectRangeRef.current))
    const siblings = new Set(hueSiblings(target, map).map(n => n.id))
    const next = prev.map(n => {
      if (!siblings.has(n.id)) return n
      const own = ownHue(n)
      const hue = own != null ? fitToParent(Math.round(own), hueCentre(n, map, projectHueRef.current), value) : value >= 360 ? Math.round(levelHue(n, map, projectHueRef.current)) : null
      return { ...n, hueRange: value, themeHue: hue }
    })
    // What is under each of them is held in its turn (nothing else is touched).
    commitOutline([...siblings].reduce((nodes, id) => reconcileHues(nodes, projectHueRef.current, id, projectRangeRef.current), next), false)
  }

  // Turns Inherit on (the node has no colour of its own: it shows, and follows, its parent's) or off (the hue it was showing becomes its own).
  function setNodeInherit(nodeId: string, on: boolean) {
    const prev = outlineNodesRef.current
    const target = prev.find(n => n.id === nodeId)
    if (!target || !HUED_KINDS.has(target.kind)) return
    const map = new Map(prev.map(n => [n.id, n]))
    // At 360 there is no parent hue to follow.
    if (on && levelRange(target, map, projectRangeRef.current) >= 360) return
    const patch = on ? { themeHue: null, color: null } : { themeHue: Math.round(levelHue(target, map, projectHueRef.current)) }
    const next = prev.map(n => (n.id === nodeId ? { ...n, ...patch } : n))
    commitOutline(reconcileHues(next, projectHueRef.current, nodeId, projectRangeRef.current), false)
  }

  // After the project's colour or range changed: the plot categories' own hues are held inside their ranges of it, and what is under them follows.
  function reconcilePlotFromProject() {
    const prev = plotNodesRef.current
    const next = reconcilePlotHues(prev, null, projectRangeRef.current, projectHueRef.current)
    if (next.some((n, i) => n !== prev[i])) commitPlot(next, false)
  }

  // Sets the project's own colour (held within its range of the app theme's hue), pulling the books' hues (and so their descendants') and the plot
  // categories' back inside their ranges. Picking a colour is not inheriting.
  function setProjectHue(code: number) {
    const wrapped = fitToParent(Math.round(code), appHueRef.current, projectRangeRef.current)
    projectHueRef.current = wrapped
    updateProjectSettings({ themeHue: wrapped, hueInherit: false }, false)
    const prev = outlineNodesRef.current
    const next = reconcileHues(prev, wrapped, undefined, projectRangeRef.current)
    if (next.some((n, i) => n !== prev[i])) commitOutline(next, false)
    reconcilePlotFromProject()
  }

  // Sets how far the project's colour may sit from the app theme's hue. Its own hue is pulled into the new window; at 360 a project that was
  // inheriting keeps the hue it was showing as its own. What is under it is held to the new range.
  function setProjectHueRange(range: number) {
    const settings = activeProjectRef.current?.settings
    if (!settings) return
    const inheriting = settings.hueInherit ?? false
    const shown = projectHueRef.current
    projectRangeRef.current = range
    if (range >= 360 && inheriting) {
      updateProjectSettings({ hueRange: range, hueInherit: false, themeHue: Math.round(shown) }, false)
    } else if (!inheriting) {
      const hue = fitToParent(Math.round(shown), appHueRef.current, range)
      projectHueRef.current = hue
      updateProjectSettings({ hueRange: range, themeHue: hue }, false)
    } else {
      updateProjectSettings({ hueRange: range }, false)
    }
    const prev = outlineNodesRef.current
    const next = reconcileHues(prev, projectHueRef.current, undefined, range)
    if (next.some((n, i) => n !== prev[i])) commitOutline(next, false)
    reconcilePlotFromProject()
  }

  // Turns the project's Inherit on (its colour is the app theme's own hue, whichever time of day it is) or off (the hue it was showing becomes its own).
  function setProjectInherit(on: boolean) {
    if (on && projectRangeRef.current >= 360) return
    if (on) {
      projectHueRef.current = appHueRef.current
      updateProjectSettings({ hueInherit: true }, false)
    } else {
      updateProjectSettings({ hueInherit: false, themeHue: Math.round(projectHueRef.current) }, false)
    }
    const prev = outlineNodesRef.current
    const next = reconcileHues(prev, projectHueRef.current, undefined, projectRangeRef.current)
    if (next.some((n, i) => n !== prev[i])) commitOutline(next, false)
    reconcilePlotFromProject()
  }

  function collectDescendantIds(nodeId: string, nodes: OutlineNode[]): Set<string> {
    const ids = new Set<string>([nodeId])
    let changed = true
    while (changed) {
      changed = false
      for (const n of nodes) {
        if (n.parentId != null && ids.has(n.parentId) && !ids.has(n.id)) { ids.add(n.id); changed = true }
      }
    }
    return ids
  }

  function deleteOutlineNode(nodeId: string) {
    const prev = outlineNodesRef.current
    const toRemove = collectDescendantIds(nodeId, prev)
    commitOutline(prev.filter(n => !toRemove.has(n.id)), true)
  }

  // Drag and drop: place a node under `parentId`, before its child `beforeId` (last when null).
  // `patch`: changed in the same step (a loose scene put into a chapter is loose no more).
  function moveOutlineNodeInto(nodeId: string, parentId: string | null, beforeId: string | null, patch?: Partial<OutlineNode>) {
    const next = moveNodeTo(outlineNodesRef.current, nodeId, parentId, beforeId)
    // A free draft dropped among the outline becomes an ordinary moment.
    if (next) commitOutline(next.map(n => (n.id === nodeId ? { ...n, ...(n.freeDraft ? { freeDraft: false } : {}), ...patch } : n)), true)
  }

  // Delete a series but keep its books (they stay where the series was, no longer grouped).
  function deleteSeries(seriesId: string) {
    commitOutline(dissolveSeries(outlineNodesRef.current, seriesId), true)
  }

  // --- plot node mutators ---
  function focusPlotNode(nodeId: string | null) {
    setFocusedPlotNodeId(nodeId)
  }

  function addPlotNode(parentId: string | null, kind: PlotNodeKind, title?: string, afterId?: string, level?: MapLevel) {
    const id = newId('plot')
    const prev = plotNodesRef.current
    // A place (ST3) is at a level (the next one down in use, when none is given) and starts at its level's hue; the backend makes its map, and its
    // outline on its parent's map, when it is saved.
    const settings = activeProjectRef.current?.settings
    const parentNode = parentId ? prev.find(n => n.id === parentId) : undefined
    const placeLevel = kind === 'place' ? level ?? firstLevelUnder(parentNode, levelsInUse(settings)) : undefined
    const node: PlotNode = {
      id, kind, parentId, order: nextOrderAmong(prev, parentId),
      title: title ?? (kind === 'place' ? 'New place' : ''), body: '',
      sourceFieldId: null, customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null,
      // A new category starts at the hue it is measured from (the project's); a subcategory or cluster shows its parent's until it has its own.
      ...(kind === 'category' ? { hue: projectHueRef.current } : {}),
      ...(placeLevel ? { level: placeLevel, element: 'setting' as const, hue: settingLevelHue(settings, placeLevel) } : {}),
    }
    commitPlot(afterId ? insertAfter(prev, node, afterId, n => n.parentId === parentId) : [...prev, node], true)
    return id
  }

  // A category of the writer's own in an element (Character, Items, ...: beside the admin's there; Custom: the writer's plots), at the end of the
  // top level. Returns its id.
  function addElementCategory(element: PlotElement): string {
    const id = newId('plot')
    const prev = plotNodesRef.current
    const node: PlotNode = {
      id, kind: 'category', parentId: null, order: nextOrderAmong(prev, null), title: '', body: '', hue: projectHueRef.current,
      sourceFieldId: null, customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null, ...(element !== 'custom' ? { element } : {}),
    }
    commitPlot([...prev, node], true)
    return id
  }

  // A character made from the Plot (SL5a): the character first (it is the cast's), then its plotline under `parentId`, titled with its name. Undo takes
  // the plotline back; the character stays, and its plotline comes back under Character the next time the plot is read. Returns the plotline's id.
  // (`name`: the desk makes one already named, from a line typed in the Plot tab or from words of the text.)
  async function addCharacter(parentId: string, name = 'New character'): Promise<string | null> {
    const projectId = activeProjectIdRef.current
    if (!projectId) return null
    // (R3) A new character is rolled at once: a body, a face, hair and clothes to start from.
    const doc = await createCharacter(projectId, { name: name.trim() || 'New character', creatorLook: newLook(characterLibraryNow()) })
    notifyCastChanged()
    if (activeProjectIdRef.current !== projectId) return null
    const id = newId('plot')
    const prev = plotNodesRef.current
    const node: PlotNode = {
      id, kind: 'plotline', parentId, order: nextOrderAmong(prev, parentId), title: doc.name, body: '', characterId: doc.id,
      sourceFieldId: null, customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null,
    }
    commitPlot([...prev, node], true)
    return id
  }

  // An item made from the Plot (SL5b), the same way: the item first, then its plotline under `parentId`. Returns the plotline's id.
  async function addItem(parentId: string, name = 'New item'): Promise<string | null> {
    const projectId = activeProjectIdRef.current
    if (!projectId) return null
    const doc = await createItem(projectId, { name: name.trim() || 'New item' })
    notifyItemsChanged()
    if (activeProjectIdRef.current !== projectId) return null
    const id = newId('plot')
    const prev = plotNodesRef.current
    const node: PlotNode = {
      id, kind: 'plotline', parentId, order: nextOrderAmong(prev, parentId), title: doc.name, body: '', itemId: doc.id,
      sourceFieldId: null, customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null,
    }
    commitPlot([...prev, node], true)
    return id
  }

  // A place made from the Plot (ST3): a place under `parentId` (a place, or null: a top place of Setting) at `level` (the next one down in use, when
  // none is given). It is saved at once, and the backend makes its map, and its outline on its parent's map (storage/setting_places.py). Returns its id.
  async function addPlace(parentId: string | null, title = 'New place', level?: MapLevel): Promise<string | null> {
    if (!activeProjectIdRef.current) return null
    const parent = parentId ? plotNodesRef.current.find(n => n.id === parentId) : undefined
    return addPlotNode(parent?.kind === 'place' ? parent.id : null, 'place', title, undefined, level)
  }

  // A place set at another level from its card (R0 FX3). A place is at its map's level, so its map is set first (the server starts a map with nothing
  // on it over as a map of that level, and keeps one with something on it); a place whose map is not made yet (it has not been saved) only says its
  // level. The place here follows as an edit like any other, its colour too while that is still its level's own. False: nothing was changed.
  async function setPlaceLevel(nodeId: string, level: MapLevel): Promise<boolean> {
    const projectId = activeProjectIdRef.current
    const target = plotNodesRef.current.find(n => n.id === nodeId)
    if (!projectId || !target || target.kind !== 'place' || (target.level ?? 'local') === level) return false
    if (target.mapId) await apiSetMapLevel(projectId, target.mapId, level)
    if (activeProjectIdRef.current !== projectId) return false
    const settings = activeProjectRef.current?.settings
    const own = target.hue != null && target.hue !== settingLevelHue(settings, target.level ?? 'local')
    commitPlot(plotNodesRef.current.map(n => (n.id === nodeId ? { ...n, level, ...(own ? {} : { hue: settingLevelHue(settings, level) }) } : n)), true)
    return true
  }

  // The plot saved as it is, so what the maps changed (a map made, renamed or set at another level in the map editor) comes back in the places
  // (the backend keeps them in step when the plot is saved).
  function syncPlaces() {
    const projectId = activeProjectIdRef.current
    if (!projectId) return
    void plotSave.saveNow({ projectId, schemaVersion: plotSchemaVersion, nodes: plotNodesRef.current })
  }

  // A character's or an item's plotline is titled with its name: when the cast or the items change (one renamed in its tiles), the plotlines follow
  // here at once, with nothing to undo or save (the backend titles them the same way).
  function followNames(field: 'characterId' | 'itemId' | 'mapId', names: Map<string, string>) {
    const prev = plotNodesRef.current
    let changed = false
    const next = prev.map(n => {
      const ref = n[field]
      const name = ref ? names.get(ref)?.trim() : undefined
      if (!name || n.title === name) return n
      changed = true
      return { ...n, title: name }
    })
    if (!changed) return
    plotNodesRef.current = next
    setPlotNodes(next)
  }

  // (R3) A character's plotline follows its look (characters/sheet/sync.ts): its plotpoints of the look are made, renamed or taken away as the look says.
  // Nothing to undo (the look's own change is undone in the character's editor, and the plot follows again); it is saved with the plot.
  function followSheet(apply: (nodes: PlotNode[]) => PlotNode[]) {
    const prev = plotNodesRef.current
    const next = apply(prev)
    if (next === prev) return
    plotNodesRef.current = next
    setPlotNodes(next)
    const projectId = activeProjectIdRef.current
    if (projectId) plotSave.schedule({ projectId, schemaVersion: plotSchemaVersion, nodes: next })
  }
  // What a plotpoint of a character's sheet says of itself: the parts the story states, a lock by hand, how long it holds.
  function setPlotTrait(pointId: string, patch: Partial<PlotTrait>) {
    const point = plotNodesRef.current.find(n => n.id === pointId)
    if (!point || point.kind !== 'plotpoint') return
    commitPlot(plotNodesRef.current.map(n => (n.id === pointId ? { ...n, trait: { form: '', ...n.trait, ...patch } } : n)), true)
  }
  // A plotpoint the writer writes in an area of a character, for a form (a name said in a later form, a want that changes).
  function addSheetPoint(lineId: string, fieldId: string, form: string, text: { title?: string; body?: string } = {}): string | null {
    const made = addValue(plotNodesRef.current, lineId, fieldId)
    if (!made.id) return null
    commitPlot(made.nodes.map(n => (n.id === made.id ? { ...n, ...text, trait: { form } } : n)), true)
    return made.id
  }

  // A place the server made (a shape drawn on a map made a place, ST4b), taken into the plot as it is there: nothing to undo or save (the server's plot
  // has it already; the next save sends it back the same).
  function adoptPlace(node: PlotNode) {
    const prev = plotNodesRef.current
    if (prev.some(n => n.id === node.id)) return
    const next = [...prev, node]
    plotNodesRef.current = next
    setPlotNodes(next)
  }

  // Add a plot preset (see plotPreset.ts): its category, subcategories and clusters are made together as one step, so one Undo takes them all back.
  // Returns the new category's id.
  function addPlotPreset(preset: PresetContent): string {
    const added = nodesFromPreset(plotNodesRef.current, preset, newId, projectHueRef.current)
    commitPlot(added.nodes, true)
    return added.id
  }

  function updatePlotNodeField(nodeId: string, field: 'title' | 'body', value: string) {
    if (plotNodesRef.current.find(n => n.id === nodeId)?.locked) return // the admin's (SL4)
    commitPlot(plotNodesRef.current.map(n => (n.id === nodeId ? { ...n, [field]: value } : n)), false)
  }

  // Set a category's, subcategory's or cluster's colour (a colour code). It is held within its range of its parent's hue (the node's own choice, 30 to 360,
  // else its kind's default: 90, 60, 30; never wider than its parent's): a category's parent is the project, a subcategory's its category
  // and a cluster's its subcategory (`parentCode`: the parent's hue as shown). Whatever is under the node is then pulled back inside its range, top down.
  function setPlotHue(nodeId: string, code: number, parentCode?: number) {
    const prev = plotNodesRef.current
    const target = prev.find(n => n.id === nodeId)
    if (target?.kind === 'place') { commitPlot(prev.map(n => (n.id === nodeId ? { ...n, hue: Math.round(code) } : n)), false); return }
    if (!target || (target.kind !== 'category' && target.kind !== 'subcategory' && target.kind !== 'cluster')) return
    const rounded = Math.round(code)
    const byId = new Map(prev.map(n => [n.id, n]))
    const range = plotRange(target, byId, projectRangeRef.current)
    const parent = plotParentOf(target, byId)
    const shown = target.kind === 'category' ? projectHueRef.current : parent ? shownPlotHue(parent, byId, projectHueRef.current) : parentCode
    const value = shown != null ? fitToParent(rounded, hueOfCode(shown), range) : rounded
    commitPlot(reconcilePlotHues(prev.map(n => (n.id === nodeId ? { ...n, hue: value } : n)), nodeId, projectRangeRef.current, projectHueRef.current), false)
  }

  // Sets how far a category's, subcategory's or cluster's colour may sit from its parent's hue (held to its parent's range), for it and all its siblings
  // (the nodes of its kind under the same parent). Each one's own hue is pulled into the new window and what is under it follows. At 360 a node that
  // was inheriting keeps the hue it was showing as its own.
  function setPlotHueRange(nodeId: string, range: number) {
    const prev = plotNodesRef.current
    const target = prev.find(n => n.id === nodeId)
    if (!target || (target.kind !== 'category' && target.kind !== 'subcategory' && target.kind !== 'cluster')) return
    const byId = new Map(prev.map(n => [n.id, n]))
    const value = Math.min(range, plotRangeCap(target, byId, projectRangeRef.current))
    const parent = plotParentOf(target, byId)
    const centre = parent ? shownPlotHue(parent, byId, projectHueRef.current) : projectHueRef.current
    const siblings = new Set(plotHueSiblings(target, byId).map(n => n.id))
    const next = prev.map(n => {
      if (!siblings.has(n.id)) return n
      const hue = n.hue != null ? fitToParent(n.hue, hueOfCode(centre), value) : value >= 360 ? Math.round(shownPlotHue(n, byId, projectHueRef.current)) : null
      return { ...n, hueRange: value, hue }
    })
    commitPlot([...siblings].reduce((nodes, id) => reconcilePlotHues(nodes, id, projectRangeRef.current, projectHueRef.current), next), false)
  }

  // Turns Inherit on (no colour of its own: it shows, and follows, its parent's) or off (the hue it was showing becomes its own).
  function setPlotInherit(nodeId: string, on: boolean) {
    const prev = plotNodesRef.current
    const target = prev.find(n => n.id === nodeId)
    if (target?.kind === 'place') {
      const hue = on ? null : Math.round(shownPlaceHue(target, new Map(prev.map(n => [n.id, n]))))
      commitPlot(prev.map(n => (n.id === nodeId ? { ...n, hue } : n)), false)
      return
    }
    if (!target || (target.kind !== 'category' && target.kind !== 'subcategory' && target.kind !== 'cluster')) return
    const byId = new Map(prev.map(n => [n.id, n]))
    if (on && plotRange(target, byId, projectRangeRef.current) >= 360) return
    const hue = on ? null : Math.round(shownPlotHue(target, byId, projectHueRef.current))
    commitPlot(reconcilePlotHues(prev.map(n => (n.id === nodeId ? { ...n, hue } : n)), nodeId, projectRangeRef.current, projectHueRef.current), false)
  }

  // A keyword is kept once, trimmed; it never starts with @ (in the keyword box, @ starts a link: PlotChipField.tsx).
  function addPlotKeyword(nodeId: string, keyword: string) {
    const trimmed = keyword.trim()
    if (!trimmed || trimmed.startsWith('@')) return
    commitPlot(plotNodesRef.current.map(n => (n.id === nodeId && !n.keywords.includes(trimmed) ? { ...n, keywords: [...n.keywords, trimmed] } : n)), true)
  }

  function removePlotKeyword(nodeId: string, keyword: string) {
    commitPlot(plotNodesRef.current.map(n => (n.id === nodeId ? { ...n, keywords: n.keywords.filter(k => k !== keyword) } : n)), true)
  }

  // A keyword edited in place: it keeps its place; edited into one the node already has, the two become one. A blank or @ edit changes nothing.
  function renamePlotKeyword(nodeId: string, from: string, to: string) {
    const trimmed = to.trim()
    if (!trimmed || trimmed === from || trimmed.startsWith('@')) return
    commitPlot(plotNodesRef.current.map(n => {
      if (n.id !== nodeId || !n.keywords.includes(from)) return n
      return { ...n, keywords: n.keywords.includes(trimmed) ? n.keywords.filter(k => k !== from) : n.keywords.map(k => (k === from ? trimmed : k)) }
    }), true)
  }

  // A keyword edited into a link (@ while editing it): the keyword goes and the link is made on both ends, as one step.
  function keywordToLink(nodeId: string, keyword: string, otherId: string) {
    const without = plotNodesRef.current.map(n => (n.id === nodeId ? { ...n, keywords: n.keywords.filter(k => k !== keyword) } : n))
    commitPlot(linkNodes(without, nodeId, otherId), true)
  }

  // Link two plot nodes, or take the link away: both ends change (plotLinks.ts).
  function addPlotLink(nodeId: string, otherId: string) {
    commitPlot(linkNodes(plotNodesRef.current, nodeId, otherId), true)
  }

  function removePlotLink(nodeId: string, otherId: string) {
    commitPlot(unlinkNodes(plotNodesRef.current, nodeId, otherId), true)
  }

  // --- fields and their values (plotFields.ts) ---
  const outlineMap = () => new Map(outlineNodesRef.current.map(n => [n.id, n]))

  // A new field goes after `afterFieldId` (in its set), or at the end of the set `setId` (null: loose).
  function addPlotField(ownerId: string, name = '', afterFieldId?: string, setId?: string | null): string | null {
    const made = addField(plotNodesRef.current, ownerId, name, undefined, afterFieldId, setId)
    if (made.id) commitPlot(made.nodes, true)
    return made.id
  }
  // Fieldsets: named groups of a node's fields (a set's fields stay loose if it is deleted).
  function addPlotFieldset(ownerId: string, name = '', afterSetId?: string): string | null {
    const made = addFieldset(plotNodesRef.current, ownerId, name, undefined, afterSetId)
    if (made.id) commitPlot(made.nodes, true)
    return made.id
  }
  // The admin's fields and fieldsets on an element (PE3) are never changed here (the server puts them back as the admin has them anyway).
  const ownerOf = (ownerId: string) => plotNodesRef.current.find(n => n.id === ownerId)
  const adminField = (ownerId: string, fieldId: string) => ownerOf(ownerId)?.customFieldDefs.find(d => d.id === fieldId)?.locked === true
  const adminSet = (ownerId: string, setId: string | null) => setId !== null && (ownerOf(ownerId)?.customFieldSets ?? []).some(s => s.id === setId && s.locked === true)
  function renamePlotFieldset(ownerId: string, setId: string, name: string) {
    if (adminSet(ownerId, setId)) return
    commitPlot(renameFieldset(plotNodesRef.current, ownerId, setId, name), false)
  }
  function movePlotFieldset(ownerId: string, setId: string, beforeId: string | null) {
    commitPlot(moveFieldset(plotNodesRef.current, ownerId, setId, beforeId), true)
  }
  function removePlotFieldset(ownerId: string, setId: string) {
    if (adminSet(ownerId, setId)) return
    commitPlot(deleteFieldset(plotNodesRef.current, ownerId, setId), true)
  }
  // List a field under a set (null: take it out), at the end of that group or before `beforeFieldId`.
  function setPlotFieldSet(ownerId: string, fieldId: string, setId: string | null, beforeFieldId: string | null = null, atEnd = false) {
    if (adminField(ownerId, fieldId) || adminSet(ownerId, setId)) return
    const next = setFieldSet(plotNodesRef.current, ownerId, fieldId, setId, beforeFieldId, atEnd)
    if (next !== plotNodesRef.current) commitPlot(next, true)
  }
  function renamePlotField(ownerId: string, fieldId: string, name: string) {
    if (adminField(ownerId, fieldId)) return
    commitPlot(renameField(plotNodesRef.current, ownerId, fieldId, name), false)
  }
  function removePlotField(ownerId: string, fieldId: string) {
    if (adminField(ownerId, fieldId)) return
    commitPlot(deleteField(plotNodesRef.current, ownerId, fieldId, outlineMap()), true)
  }
  // Choice fields (plotAnswers.ts): the kind of a field (while it has no values), its options, and a node's answers.
  function setPlotFieldKind(ownerId: string, fieldId: string, kind: PlotFieldKind) {
    if (adminField(ownerId, fieldId)) return
    const next = setFieldKind(plotNodesRef.current, ownerId, fieldId, kind)
    if (next !== plotNodesRef.current) commitPlot(next, true)
  }
  function addPlotOption(ownerId: string, fieldId: string, label: string): string | null {
    if (adminField(ownerId, fieldId)) return null
    const made = addOption(plotNodesRef.current, ownerId, fieldId, label)
    if (made.id) commitPlot(made.nodes, true)
    return made.id
  }
  function renamePlotOption(ownerId: string, fieldId: string, optionId: string, label: string) {
    if (adminField(ownerId, fieldId)) return
    commitPlot(renameOption(plotNodesRef.current, ownerId, fieldId, optionId, label), false)
  }
  function movePlotOption(ownerId: string, fieldId: string, optionId: string, beforeId: string | null) {
    const next = moveOption(plotNodesRef.current, ownerId, fieldId, optionId, beforeId)
    if (next !== plotNodesRef.current) commitPlot(next, true)
  }
  // Takes the answers that use the option with it (the editor asks first when they are placed).
  function removePlotOption(ownerId: string, fieldId: string, optionId: string) {
    if (adminField(ownerId, fieldId)) return
    commitPlot(removeOption(plotNodesRef.current, ownerId, fieldId, optionId), true)
  }
  function togglePlotOption(holderId: string, fieldId: string, optionId: string, on: boolean) {
    const next = toggleOption(plotNodesRef.current, holderId, fieldId, optionId, on)
    if (next !== plotNodesRef.current) commitPlot(next, true)
  }
  function choosePlotOption(holderId: string, fieldId: string, optionId: string | null) {
    const next = chooseOption(plotNodesRef.current, holderId, fieldId, optionId)
    if (next !== plotNodesRef.current) commitPlot(next, true)
  }
  function setPlotTextAnswer(holderId: string, fieldId: string, text: string) {
    const next = setTextAnswer(plotNodesRef.current, holderId, fieldId, text)
    if (next !== plotNodesRef.current) commitPlot(next, false)
  }
  // A Time field's answer (ST9): titled with the moment written out in its calendar.
  function setPlotTimeAnswer(holderId: string, fieldId: string, time: TimeMoment, answerId: string | null = null) {
    const next = setTimeAnswer(plotNodesRef.current, holderId, fieldId, time, formatMoment(activeProjectRef.current?.settings.timeSystems ?? [], time), answerId)
    if (next !== plotNodesRef.current) commitPlot(next, true)
  }
  function setPlotFieldMany(ownerId: string, fieldId: string, many: boolean) {
    if (adminField(ownerId, fieldId)) return
    const next = setFieldMany(plotNodesRef.current, ownerId, fieldId, many)
    if (next !== plotNodesRef.current) commitPlot(next, true)
  }
  // The Timeline element's eras (ST10), kept on its node.
  function setTimelineEras(eras: TimeEra[]) {
    if (!plotNodesRef.current.some(n => n.id === TIMELINE_NODE_ID)) return
    commitPlot(plotNodesRef.current.map(n => (n.id === TIMELINE_NODE_ID ? { ...n, eras: eras.slice(0, TIMELINE_MAX_ERAS) } : n)), true)
  }
  // A plotpoint's time, or a plotline's or a place's span (ST9).
  function setPlotTime(nodeId: string, patch: { time?: TimeMoment | null; span?: TimeSpan | null }) {
    if (plotNodesRef.current.find(n => n.id === nodeId)?.locked) return
    commitPlot(plotNodesRef.current.map(n => (n.id === nodeId ? { ...n, ...patch } : n)), true)
  }
  // Takes an answer away, with its places (the editor asks first when it is placed).
  function removePlotAnswer(id: string) {
    const next = removeAnswer(plotNodesRef.current, id)
    if (next !== plotNodesRef.current) commitPlot(next, true)
  }
  function addPlotValue(holderId: string, fieldId: string, afterId?: string): string | null {
    const made = addValue(plotNodesRef.current, holderId, fieldId, undefined, afterId)
    if (made.id) commitPlot(made.nodes, true)
    return made.id
  }
  function updatePlotValue(id: string, patch: { title?: string; body?: string }) {
    commitPlot(updateValue(plotNodesRef.current, id, patch), false)
  }
  function removePlotValue(id: string) {
    commitPlot(deleteValue(plotNodesRef.current, id, outlineMap()), true)
  }
  function movePlotValue(id: string, toFieldId: string) {
    commitPlot(moveValue(plotNodesRef.current, id, toFieldId, outlineMap()), true)
  }
  // The desk (D7): who knows of a placed plotpoint, said by two switches and a pick of characters; and a plotline ticked onto a book, an arc or a
  // chapter, or off it, with all that is inside (desk/plot/ticks.ts).
  function setPlotKnows(pointId: string, placementId: string, to: { reader?: boolean; characters?: boolean; knownBy?: string[] }) {
    const next = setPlacementKnows(plotNodesRef.current, pointId, placementId, to)
    if (next !== plotNodesRef.current) commitPlot(next, true)
  }
  function tickPlot(lineId: string, nodeId: string) {
    const next = pressTick(outlineNodesRef.current, lineId, nodeId)
    if (next !== outlineNodesRef.current) commitOutline(next, true)
  }

  function unplacePlotpoint(pointId: string, placementId: string) {
    const next = unplace(plotNodesRef.current, pointId, placementId)
    if (next !== plotNodesRef.current) commitPlot(next, true)
  }

  // A plotline assigned to a book, an arc or a chapter, or a plotpoint to a chapter or its lowest used level (which gives the chapter its
  // plotline, when that does not reach it yet), and taken away again (bookcase/plot/assigning.ts).
  function assignPlot(plotId: string, outlineId: string) {
    const plot = plotNodesRef.current.find(n => n.id === plotId)
    const ix = outlineIndex(outlineNodesRef.current)
    if (!plot || !takes(ix, plot, outlineId)) return
    if (plot.kind === 'plotpoint') {
      const placed = placeValue(plotNodesRef.current, plotId, outlineId, outlineMap())
      if (placed !== plotNodesRef.current) commitPlot(placed, true)
    }
    const line = isLine(plot) ? plot : plotNodesRef.current.find(n => n.id === plot.parentId && isLine(n))
    const at = isLine(plot) ? ix.byId.get(outlineId) : chapterOf(ix, outlineId)
    if (!line || !at || (plot.kind === 'plotpoint' && relevantLines(ix, at.id).includes(line.id))) return
    const next = assignLine(outlineNodesRef.current, line.id, at.id)
    if (next !== outlineNodesRef.current) commitOutline(next, true)
  }
  function unassignPlot(plotId: string, outlineId: string) {
    const plot = plotNodesRef.current.find(n => n.id === plotId)
    if (plot?.kind === 'plotpoint') { for (const p of placementsOf(plot)) if (p.targetId === outlineId) unplacePlotpoint(plotId, p.id); return }
    const next = dropLine(outlineNodesRef.current, plotId, outlineId)
    if (next !== outlineNodesRef.current) commitOutline(next, true)
  }
  // A node of the plot moved in its tree (bookcase/plot/plotMove.ts).
  function movePlotNode(id: string, parentId: string | null, beforeId: string | null, shown?: string[]) {
    const next = movePlot(plotNodesRef.current, id, parentId, beforeId, shown)
    if (next !== plotNodesRef.current) commitPlot(reconcilePlotHues(next, parentId, projectRangeRef.current, projectHueRef.current), true)
  }

  // Point at a plotpoint for a few seconds (opened from the outline, the draft or a search).
  function highlightPlotpoint(id: string | null) {
    setHighlightedPointId(id)
    if (id) window.setTimeout(() => setHighlightedPointId(cur => (cur === id ? null : cur)), 4000)
  }

  // Ensures a top-level "Unassigned" category (and an "Unassigned"
  // subcategory under it) exist, creating whichever are missing. Returns
  // the subcategory's id -- the landing spot for rescued plotlines.
  function ensureUnassignedBucket(nodes: PlotNode[]): { nodes: PlotNode[]; subcategoryId: string } {
    let working = nodes
    const blank = { body: '', sourceFieldId: null, customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null }
    let category = working.find(n => n.parentId === null && n.kind === 'category' && n.title === 'Unassigned')
    if (!category) {
      category = { id: newId('plot'), kind: 'category', parentId: null, order: nextOrderAmong(working, null), title: 'Unassigned', ...blank }
      working = [...working, category]
    }
    let subcategory = working.find(n => n.parentId === category!.id && n.kind === 'subcategory' && n.title === 'Unassigned')
    if (!subcategory) {
      subcategory = { id: newId('plot'), kind: 'subcategory', parentId: category.id, order: nextOrderAmong(working, category.id), title: 'Unassigned', ...blank }
      working = [...working, subcategory]
    }
    return { nodes: working, subcategoryId: subcategory.id }
  }

  function collectPlotDescendantIds(nodeId: string, nodes: PlotNode[]): Set<string> {
    const ids = new Set<string>([nodeId])
    let changed = true
    while (changed) {
      changed = false
      for (const n of nodes) {
        if (n.parentId != null && ids.has(n.parentId) && !ids.has(n.id)) { ids.add(n.id); changed = true }
      }
    }
    return ids
  }

  // Deleting a category/subcategory/cluster does NOT delete its plotlines: they go to an "Unassigned"
  // category/subcategory instead. Nested subcategories and clusters are removed with their
  // parent; a plotline keeps its own plotpoints (only its parentId changes).
  function deletePlotNode(nodeId: string) {
    if (plotNodesRef.current.find(n => n.id === nodeId)?.locked) return // the admin's (SL4)
    if (plotNodesRef.current.find(n => n.id === nodeId)?.kind === 'element') return // the seven elements stay (PE1)
    let prev = plotNodesRef.current
    const target = prev.find(n => n.id === nodeId)
    if (!target) return
    // A category, subcategory or cluster goes with its fields (and so do the ones nested in it): assigned references stay as their plotline's own values.
    if (target.kind === 'category' || target.kind === 'subcategory' || target.kind === 'cluster') {
      for (const id of collectPlotDescendantIds(nodeId, prev)) {
        const owner = prev.find(n => n.id === id)
        if (owner && !isLine(owner) && owner.kind !== 'plotpoint') for (const def of owner.customFieldDefs) prev = deleteField(prev, id, def.id, outlineMap())
      }
    }

    // Only plotpoints that are not placed can be deleted, so a plotline holding a
    // placed one cannot be deleted either until its placements are taken away.
    const outlineById = new Map(outlineNodesRef.current.map(n => [n.id, n]))
    if (target.kind === 'plotpoint' && isPlaced(target, outlineById)) return
    if (isLine(target)
      && prev.some(n => n.parentId === target.id && n.kind === 'plotpoint' && isPlaced(n, outlineById))) return

    let next: PlotNode[]
    let removed: Set<string>
    if (target.kind === 'place') {
      // A place goes with its plotpoints; the places in it move up to its parent, after its siblings (ST3). Its map goes in the map editor's
      // delete (plotParts.tsx deleteWorldThing); the backend gives the places that moved up their outlines on their new parent's map.
      removed = new Set([nodeId, ...prev.filter(n => n.parentId === nodeId && n.kind === 'plotpoint').map(n => n.id)])
      let order = nextOrderAmong(prev, target.parentId)
      next = prev.filter(n => !removed.has(n.id)).map(n => (n.parentId === nodeId ? { ...n, parentId: target.parentId, order: order++ } : n))
    } else if (target.kind === 'plotline' || target.kind === 'plotpoint') {
      removed = collectPlotDescendantIds(nodeId, prev)
      next = prev.filter(n => !removed.has(n.id))
    } else {
      removed = new Set<string>([nodeId])
      const rescue: string[] = []
      const queue = [nodeId]
      while (queue.length > 0) {
        const current = queue.shift()!
        for (const n of prev) {
          if (n.parentId !== current || removed.has(n.id) || rescue.includes(n.id)) continue
          if (n.kind === 'plotline') rescue.push(n.id)
          else { removed.add(n.id); queue.push(n.id) }
        }
      }
      let working = prev
      let bucketId: string | undefined
      if (rescue.length > 0) {
        const bucket = ensureUnassignedBucket(working)
        working = bucket.nodes
        bucketId = bucket.subcategoryId
      }
      next = working
        .filter(n => !removed.has(n.id))
        .map(n => (bucketId && rescue.includes(n.id) ? { ...n, parentId: bucketId } : n))
    }
    commitPlot(next, true)
    const left = forgetLines(outlineNodesRef.current, removed)
    if (left !== outlineNodesRef.current) commitOutline(left, true)
    if (focusedPlotNodeId != null && removed.has(focusedPlotNodeId)) setFocusedPlotNodeId(null)
  }

  // A project asked for from elsewhere (Learning, Portfolio) opens once the list has it.
  useOpenProjectRequest(projects.map(p => p.projectId), id => { void openProject(id) })
  // A course's project open in the Writer: activity on it counts as that course's learning time (LUI L6).
  useActivityTime(hasOpenProject ? activeProject?.courseId ?? null : null, 'writer')

  return {
    projects, projectsStatus, projectsError, projectOutlines, projectProgress, shelfBars, refreshBars, savedAt,
    activeProjectId, activeProject, hasOpenProject,
    outlineNodes, outlineStatus, outlineError, warnings,
    saveStatus, saveCountdown, saveNow, history, updateTimeSystems, renameProject, describeProject, setDraftSettings, switchLevel, setSettingLevels, setGuide, setCharacterAreasOff,
    books, activeChapterId, pickedId, pickOutline, openChapter,
    projectHue, projectHueOf, appHue, levelHueOf, levelFillOf, hueSliderOf, plotHueSliderOf, projectHueSlider,
    loadProjects, createProject, openProject, backToShelves, deleteProject,
    addOutlineNode, addFreeDraft, addCut, joinRows, stepOutline, restoreOutline, restorePlot, updateOutlineNode, deleteOutlineNode, deleteSeries, moveOutlineNodeInto,

    plotNodes, plotStatus, plotError,
    focusedPlotNodeId, focusedPlotNode, plotChildrenByParentId, plotNodeById,
    focusPlotNode, addPlotNode, addElementCategory, addCharacter, addItem, addPlace, setPlaceLevel, syncPlaces, adoptPlace, followNames, followSheet, setPlotTrait, addSheetPoint, addPlotPreset, updatePlotNodeField, deletePlotNode,
    addPlotKeyword, removePlotKeyword, renamePlotKeyword, keywordToLink, addPlotLink, removePlotLink,
    addPlotField, renamePlotField, removePlotField,
    setPlotFieldKind, addPlotOption, renamePlotOption, movePlotOption, removePlotOption, togglePlotOption, choosePlotOption, setPlotTextAnswer, setPlotTimeAnswer, setPlotFieldMany, setPlotTime, setTimelineEras, removePlotAnswer,
    addPlotFieldset, renamePlotFieldset, movePlotFieldset, removePlotFieldset, setPlotFieldSet,
    addPlotValue, updatePlotValue, removePlotValue, movePlotValue, setPlotKnows, tickPlot,
    assignPlot, unassignPlot, movePlotNode, unplacePlotpoint, highlightedPointId, highlightPlotpoint, plotDragId, setPlotDragId,
  }
}

export type WriterWorkspace = ReturnType<typeof useWriterWorkspace>
// What `stepOutline` is given.
export interface OutlineStep {
  add?: Array<{ id: string; kind: OutlineNodeKind; parentId: string | null; after?: string | null; patch?: Partial<OutlineNode> }>
  remove?: string[]
  patch?: Array<{ id: string; patch: Partial<OutlineNode> }>
  place?: Array<{ id: string; parentId: string | null; after: string | null }>
}

// What one Undo / Redo acts on: the outline, the plot, or the project's settings.
export type HistoryScope = 'outline' | 'plot' | 'settings'
// How the project's text looks and what typing does (Project settings).
interface DraftSettingsValue { draftFormat?: PreviewFormat; smartTyping?: boolean; spelling?: boolean }
const draftSettingsOf = (s: ProjectSettings): DraftSettingsValue => ({ draftFormat: pageFormat(s, undefined), smartTyping: s.smartTyping !== false, spelling: s.spelling !== false })
interface ProjectSettingsValue extends DraftSettingsValue { timeSystems: TimeSystem[]; themeHue: number | null; hueInherit?: boolean; hueRange?: number | null; title: string; description?: string }
