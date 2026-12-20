import { useActivityTime } from '../learning/useActivityTime'
import { useOpenProjectRequest } from './openProjectRequest'
import { requestTab } from './levels/levelNav'
import { reviewChapterCopy } from './review/reviewNav'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  BookProgress, FlagType, NodeFlag, OutlineNode, OutlineNodeKind, PlotFieldKind, PlotNode, PlotNodeKind, PresetContent, PreviewFormat, ProjectIndex, ProjectSettings, TimeSystem,
} from '../../../api/types'
import { OUTLINE_KIND_ORDER } from '../../../api/types'
import type { DraftChapter, SettingsLogEntry } from '../../../types'
import { getBookProgress, getProjectShelf } from '../../../api/bookProgressApi'
import { BOOKCASE } from '../../../features'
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
import { createCharacter } from '../../../api/charactersApi'
import { createItem } from '../../../api/itemsApi'
import { createMap } from '../../../api/mapsApi'
import { notifyItemsChanged } from './items/itemStore'
import { notifyCastChanged } from './characters/castStore'
import { booksOf, buildChildIndex, chaptersOfBook, dissolveSeries, moveNodeTo, nearestOfKind } from './outlineTree'
import {
  addOption, chooseOption, moveOption, removeAnswer, removeOption, renameOption, setFieldKind, setTextAnswer, toggleOption,
} from './plotAnswers'
import { linkNodes, syncLinks, unlinkNodes } from './plotLinks'
import { cycleAwareness, followParagraphs, isPlaced, movePlacement, pinPlacement, placeValue, placementsOf, retargetPlacements, unplace } from './plotPlacement'
import { elementOf } from './plotElements'
import { nodesFromPreset } from './plotPreset'
import {
  addField, addFieldset, addValue, deleteField, deleteFieldset, deleteValue, migratePlot, moveField, moveFieldset, moveValue, renameField,
  renameFieldset, setFieldSet, syncReferences, updateValue,
} from './plotFields'
import { combineCountdown, combineSaveStatus, useAutosave } from '../../../lib/useAutosave'
import { getOutlineSnapshot, getPlotSnapshot, getProjectSettingsLog, listOutlineHistory, listPlotHistory } from '../../../api/historyFetch'
import { newestFirst, nextSetting, nextSnapshot, sameValue, type LogEntry } from '../../../lib/logUndo'
import { useUndoHistory } from '../../../lib/useUndoHistory'
import { insertAfter } from '../../../lib/siblingOrder'
import { effectiveRange, fillColorCss, hueOfCode, outlineSat } from '../../../theme/bookColors'
import { useThemeState } from '../../../theme/useTheme'
import { autoPickHue, defaultProjectHue, fitToParent, hueCentre, hueSiblings, levelHue, levelRange, levelTint, ownHue, rangeCapOf, reconcileHues } from './levelHues'
import type { HueSliderValue } from './HueSlider'
import { plotHueSiblings, plotParentOf, plotRange, plotRangeCap, reconcilePlotHues, shownPlotHue } from './plotHues'

type AsyncStatus = 'idle' | 'loading' | 'error'

// The longest name a project can have (the backend refuses a longer one; the name fields stop at it).
export const PROJECT_NAME_MAX = 100
// The longest description of a project (the Shelf level's Summary tile, SL1; backend PROJECT_DESCRIPTION_MAX).
export const PROJECT_DESCRIPTION_MAX = 2000
// The outline kinds that carry a colour of their own (levelHues.ts): acts, scenes and moments show their chapter's.
const HUED_KINDS = new Set<OutlineNodeKind>(['series', 'book', 'arc', 'chapter'])

// Which Writer level has the focus: the Dash ('shelves') or the open project ('shelf'), whose Plot, Outline, Draft and Review consoles show its
// book and chapter (the four consoles, R2: the Book and Draft levels are gone).
export type WuiConsole = 'shelves' | 'shelf'
// 'shelves' keeps the project (and its book/chapter) open while the dashboard has the focus.
type ProjectView = 'shelves' | 'project'
// The project level's tabs (levels/projectTabs.tsx), asked for by name when something opens a book or a chapter.
const PROJECT_LEVEL = 'scriblr.writer.project'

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

// The Writer as a bookcase: the outline node last chosen in a project, kept with the user's settings.
const PICK_KEY = (projectId: string) => `scriblr.writer.bookcase.pick.${projectId}`

// Everything the Writer interface needs: the project list (with each
// project's outline, for the sidebar shelves), the open project's outline
// and plot trees with debounced/immediate autosave, and the navigation state
// (which book/chapter is selected and which console shows).
export function useWriterWorkspace() {
  const [projects, setProjects] = useState<ProjectIndex[]>([])
  const [projectsStatus, setProjectsStatus] = useState<AsyncStatus>('idle')
  const [projectsError, setProjectsError] = useState<string | undefined>(undefined)
  // Every project's outline nodes, loaded once for the sidebar shelves and the Shelves dashboard (the open project's entry is
  // its live outline, see `projectOutlines` below).
  const [loadedOutlines, setLoadedOutlines] = useState<Record<string, OutlineNode[]>>({})
  // The bars on each project's spines (per project id, then book id).
  const [projectProgress, setProjectProgress] = useState<Record<string, Record<string, BookProgress>>>({})
  // The two bars of each project's shelf (the Writer as a bookcase): its words, and its plotlines with how far each is placed.
  const [shelfBars, setShelfBars] = useState<Record<string, ShelfBars>>({})

  const [activeProjectId, setActiveProjectId] = useState<string | null>(null)
  const [activeProject, setActiveProject] = useState<ProjectIndex | null>(null)
  const hasOpenProject = activeProjectId != null && activeProject != null
  const activeProjectRef = useRef<ProjectIndex | null>(null)
  activeProjectRef.current = activeProject

  const [outlineNodes, setOutlineNodes] = useState<OutlineNode[]>([])
  const [outlineSchemaVersion, setOutlineSchemaVersion] = useState<number>(2)
  const [outlineStatus, setOutlineStatus] = useState<AsyncStatus>('idle')
  const [outlineError, setOutlineError] = useState<string | undefined>(undefined)
  const [warnings, setWarnings] = useState<string[]>([])

  // --- navigation: what is selected, and which console shows it ---
  const [view, setView] = useState<ProjectView>('project')
  const [activeBookId, setActiveBookId] = useState<string | null>(null)
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null)
  // The Writer as a bookcase: the node of the outline chosen in the Outline tile (a series, a book, an arc, a chapter or what is in one), which the Draft and
  // the Plot follow. Kept for each project.
  const [pickedId, setPickedId] = useState<string | null>(null)

  // --- plot tree (Shelf console's Project Plot) ---
  const [plotNodes, setPlotNodes] = useState<PlotNode[]>([])
  const [plotSchemaVersion, setPlotSchemaVersion] = useState<number>(1)
  const [plotStatus, setPlotStatus] = useState<AsyncStatus>('idle')
  const [plotError, setPlotError] = useState<string | undefined>(undefined)
  const [focusedPlotNodeId, setFocusedPlotNodeId] = useState<string | null>(null)
  // The plotlines ticked in the Plot tool's contents (for the compare view); kept while browsing, reset with the project.
  const [plotSelection, setPlotSelection] = useState<string[]>([])
  // The plotpoint a plot-outline click points at in the Draft level (shown highlighted for a moment).
  const [highlightedPointId, setHighlightedPointId] = useState<string | null>(null)
  // The plotpoint being dragged from the Plot tab's Plotpoints tile onto an Outline card (or back).
  // The plotpoint being dragged (from the plot editor's field lists, the tray, or a card of the outline), and, when it is one of its placements that is
  // dragged (a tile in the outline: dropping it moves that placement), which.
  const [plotDrag, setPlotDragState] = useState<{ pointId: string; placementId: string | null } | null>(null)
  const setPlotDragId = useCallback((id: string | null, placementId: string | null = null) => setPlotDragState(id ? { pointId: id, placementId } : null), [])

  const activeProjectIdRef = useRef<string | null>(null)
  const outlineNodesRef = useRef<OutlineNode[]>([])
  const plotNodesRef = useRef<PlotNode[]>([])
  activeProjectIdRef.current = activeProjectId

  outlineNodesRef.current = outlineNodes
  plotNodesRef.current = plotNodes

  // --- derived outline data ---
  const childrenByParentId = useMemo(() => buildChildIndex(outlineNodes), [outlineNodes])
  const projectRoot = useMemo(() => outlineNodes.find(n => n.parentId === null), [outlineNodes])
  const books = useMemo(() => booksOf(outlineNodes), [outlineNodes])
  const activeBook = useMemo(() => books.find(b => b.id === activeBookId), [books, activeBookId])
  const activeBookChapters = useMemo(
    () => (activeBookId ? chaptersOfBook(outlineNodes, activeBookId) : []),
    [outlineNodes, activeBookId],
  )
  const activeChapter = useMemo(
    () => outlineNodes.find(n => n.id === activeChapterId && n.kind === 'chapter'),
    [outlineNodes, activeChapterId],
  )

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
  // The node's colour as CSS (its brightness).
  const levelTintOf = (node: OutlineNode): string => levelTint(node, hueNodes, projectHue)
  // The same colour as a panel's flat fill (the accent's saturation and lightness).
  const levelFillOf = (node: OutlineNode): string => fillColorCss(levelHue(node, hueNodes, projectHue), outlineSat(node.kind))
  // The hue a node's own hue must stay near (the one its parent shows).
  const hueCentreOf = (node: OutlineNode): number | null => hueCentre(node, hueNodes, projectHue)
  // How far a node's colour may sit from its parent's hue, in degrees either side (its own choice, else its kind's default, held to its parent's).
  const levelRangeOf = (node: OutlineNode): number => levelRange(node, hueNodes, projectRange)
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

  const activeConsole: WuiConsole = !hasOpenProject || view === 'shelves' ? 'shelves' : 'shelf'

  // A selected book/chapter that no longer exists (deleted, or the project
  // changed) falls back one level instead of leaving the interface on a
  // dead selection.
  useEffect(() => {
    if (!hasOpenProject) return
    if (activeChapterId && !activeChapter) setActiveChapterId(null)
    if (activeBookId && !activeBook) {
      setActiveBookId(null)
      setActiveChapterId(null)
    }
  }, [hasOpenProject, activeBook, activeBookId, activeChapter, activeChapterId])

  // The sidebar/dashboard copy of every outline, the open project's being the live one (derived, not copied into state by an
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

  // The open project's bars follow what is saved (the outline, the plot, the draft) and where the user is. A saved draft asks for them itself.
  const [barsAsked, setBarsAsked] = useState(0)
  const refreshBars = useCallback(() => setBarsAsked(n => n + 1), [])
  // Changes when something of the project was saved.
  const savedAt = `${outlineSave.lastSavedAt ?? ''}/${plotSave.lastSavedAt ?? ''}/${barsAsked}`
  useEffect(() => {
    const id = activeProjectId
    if (!id) return
    let cancelled = false
    if (BOOKCASE) {
      getProjectShelf(id).then(({ progress, words, plotlines }) => {
        if (cancelled) return
        setProjectProgress(prev => ({ ...prev, [id]: progress }))
        setShelfBars(prev => ({ ...prev, [id]: { words, plotlines } }))
      }, () => {})
    } else getBookProgress(id).then(next => { if (!cancelled) setProjectProgress(prev => ({ ...prev, [id]: next })) }, () => {})
    return () => { cancelled = true }
  }, [activeProjectId, view, outlineSave.lastSavedAt, plotSave.lastSavedAt, barsAsked])

  // --- undo and redo (lib/useUndoHistory.ts) ---
  // One history per document, each step a committed edit; Save and autosave stay level-wide. An Undo or Redo is shown as an unsaved
  // edit (it goes through the same commit and autosave as any change) and is not recorded again. The histories start afresh when
  // a project is opened and when the book or chapter changes (leaving the page).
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
  // What the project is about (the Shelf level's Summary tile, SL1): saved after a pause like the name, cut to its limit; it may be blank.
  function describeProject(text: string) {
    updateProjectSettings({ description: text.slice(0, PROJECT_DESCRIPTION_MAX) }, false)
  }
  // How the project's text looks and what typing does (the Writer as a bookcase: Project settings, Draft formatting).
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
    // The Writer as a bookcase: the plotpoints follow (onto a lower level that appeared, up from one that went).
    if (BOOKCASE && !sameShape(before, next)) {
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

  // The Writer as a bookcase: an outline from before something that has been written in since (a text cut into chapters, say) is not gone back to: the words would
  // be left without their place.
  async function losesWords(projectId: string, nodes: OutlineNode[]): Promise<boolean> {
    if (!BOOKCASE) return false
    const has = new Set(nodes.map(n => n.id)), gone = outlineNodesRef.current.filter(n => !has.has(n.id))
    if (gone.length === 0) return false
    const { nodes: words } = await getWordCounts(projectId)
    return gone.some(n => (words?.[n.id] ?? 0) > 0)
  }

  // The Writer as a bookcase: an earlier outline does not take away where text is written (the hidden free drafts): those whose owner is in it stay.
  function withWriting(nodes: OutlineNode[]): OutlineNode[] {
    if (!BOOKCASE) return nodes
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
  // A fresh start for all three: a project was opened, or the page changed.
  function resetHistories(outline: OutlineNode[], plot: PlotNode[], project: ProjectIndex | null) {
    logCursors.current = { outline: null, plot: null, settings: null }
    outlineHistory.reset(outline)
    plotHistory.reset(plot)
    if (project) settingsHistory.reset({ timeSystems: project.settings.timeSystems, themeHue: project.settings.themeHue ?? null, hueInherit: project.settings.hueInherit ?? false, hueRange: project.settings.hueRange ?? null, title: project.title, description: project.settings.description ?? '', ...draftSettingsOf(project.settings) })
    else settingsHistory.clear()
  }
  // Changing the page (the project, level, book or chapter) saves what is waiting, whatever the autosave setting, and starts the histories afresh.
  // (In the bookcase a book or a chapter is only chosen, with everything staying on the screen: there the page is the project.)
  const pageKey = BOOKCASE ? activeProjectId ?? '' : `${activeProjectId ?? ''}/${view}/${activeBookId ?? ''}/${activeChapterId ?? ''}`
  const firstPage = useRef(true)
  useEffect(() => {
    if (firstPage.current) { firstPage.current = false; return }
    flushAll()
    resetHistories(outlineNodesRef.current, plotNodesRef.current, activeProjectRef.current)
  }, [pageKey])

  const saveStatus = combineSaveStatus(outlineSave, plotSave, settingsSave)
  const saveCountdown = combineCountdown(outlineSave, plotSave, settingsSave)

  // --- projects ---
  async function loadProjects() {
    setProjectsStatus('loading')
    setProjectsError(undefined)
    try {
      // One request fills the list, the sidebar shelves (each project's books), the dashboard's counts and the spines' bars;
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

  // Opens a project at the project level, or straight into one of its books.
  async function openProject(id: string, bookId?: string) {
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
      setPlotSelection([])
      resetHistories(nodes, plot, summary.index)
      if (migrated) void plotSave.saveNow({ projectId: id, schemaVersion: summary.plot?.schemaVersion ?? 1, nodes: plot })

      setActiveChapterId(null)
      setPickedId(null)
      setView('project')
      if (bookId && nodes.some(n => n.id === bookId && n.kind === 'book')) {
        setActiveBookId(bookId)
        requestTab(PROJECT_LEVEL, 'outline')
      } else {
        setActiveBookId(null)
      }
      if (BOOKCASE) {
        const kept = bookId ?? getKv<string | null>(PICK_KEY(id))
        if (kept && nodes.some(n => n.id === kept && !n.freeDraft)) showPick(nodes, id, kept)
      }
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
    setPlotSelection([])
    resetHistories([], [], null)

    setView('project')
    setActiveBookId(null)
    setActiveChapterId(null)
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
  // Gives the dashboard the focus without closing the open project: its book and
  // chapter stay selected (the levels below simply stop showing).
  function showDash() {
    flushAll()
    setView('shelves')
  }

  function showProject() {
    flushAll()
    setView('project')
  }

  // Opens a book in the project's Outline console.
  function openBook(bookId: string) {
    flushAll()
    setActiveBookId(bookId)
    setActiveChapterId(null)
    setView('project')
    requestTab(PROJECT_LEVEL, 'outline')
  }

  function showPick(nodes: OutlineNode[], projectId: string | null, id: string | null) {
    setPickedId(id)
    setActiveBookId(id ? nearestOfKind(nodes, id, 'book')?.id ?? null : null)
    setActiveChapterId(id ? nearestOfKind(nodes, id, 'chapter')?.id ?? null : null)
    if (projectId) setKv(PICK_KEY(projectId), id)
  }
  function pickOutline(id: string | null) {
    flushAll()
    showPick(outlineNodesRef.current, activeProjectIdRef.current, id)
  }

  // Selects a chapter without opening anything (the edge tabs pick which chapter the Outline, Draft and Review consoles show).
  function selectChapter(chapterId: string) {
    flushAll()
    // The outline as it is now (a chapter made a moment ago, by Make chapters, is not in this render's outline yet).
    const book = nearestOfKind(outlineNodesRef.current, chapterId, 'book')
    if (book) setActiveBookId(book.id)
    setActiveChapterId(chapterId)
  }

  // Opens a chapter in the project's Draft console.
  function openChapter(chapterId: string) {
    selectChapter(chapterId)
    setView('project')
    requestTab(PROJECT_LEVEL, 'draft')
  }

  // The open chapter's draft, in the Draft console.
  function showDraft() {
    flushAll()
    if (!activeChapterId) return
    setView('project')
    requestTab(PROJECT_LEVEL, 'draft')
  }

  // The open chapter's formatted copy, in the Review console.
  // The open chapter's formatted copy, in the Review console (its own pick moved to the chapter).
  function showPreview() {
    flushAll()
    if (!activeChapterId) return
    reviewChapterCopy(activeProjectId, activeChapterId)
    setView('project')
    requestTab(PROJECT_LEVEL, 'review')
  }

  function backToBook() {
    if (activeBookId) openBook(activeBookId)
  }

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
      location: '', timeValue: {}, action: '',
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

  // The Writer as a bookcase: where the text of a node with no lower level is kept, a hidden free draft made when it is first written (`ownerId` null: the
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

  // Make chapters (the Draft console, R5): a book with a chapter for each part of the project's free draft, each chapter with a free-draft moment
  // of the id given (its text is put under it), as one change. Returns the book's and the chapters' ids.
  function addBookOfChapters(title: string, chapters: Array<{ title: string; momentId: string }>): { bookId: string; chapterIds: string[] } {
    let list = outlineNodesRef.current
    const book = freshNode(list, null, 'book', { title })
    list = [...list, book]
    const chapterIds: string[] = []
    for (const c of chapters) {
      const chapter = freshNode(list, book.id, 'chapter', { title: c.title })
      list = [...list, chapter]
      chapterIds.push(chapter.id)
      list = [...list, { ...freshNode(list, chapter.id, 'moment', { freeDraft: true }), id: c.momentId, order: -1 }]
    }
    commitOutline(list, true)
    return { bookId: book.id, chapterIds }
  }

  // History's Restore: the outline or the plot as it was in one of its snapshots, as one change (undone at once, saved like any other edit,
  // and so kept in the history itself).
  function restoreOutline(nodes: OutlineNode[]) { commitOutline(withWriting(nodes), true) }
  function restorePlot(nodes: PlotNode[]) { commitPlot(nodes, true) }

  // The Writer as a bookcase (Project settings): a level of the outline switched on, or off with what is in it going up into what it was in. The server moves it, in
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
      showPick(nodes, projectId, before.chain(pickedId).find(n => there.has(n.id))?.id ?? null)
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
    const node = prev.find(n => n.id === nodeId)
    const toRemove = collectDescendantIds(nodeId, prev)

    // Placements on what is being deleted: those inside a chapter fall back to the chapter (the plotpoint is placed there, unless it already
    // is), the rest are taken away.
    const plots = plotNodesRef.current
    const inner = node && (node.kind === 'act' || node.kind === 'scene' || node.kind === 'moment')
    const chapter = inner && node.parentId ? nearestOfKind(prev, node.parentId, 'chapter') : undefined
    const retargeted = BOOKCASE ? plots : retargetPlacements(plots, toRemove, chapter?.id ?? null, new Map(prev.map(n => [n.id, n])))
    if (retargeted !== plots) commitPlot(retargeted, true)

    commitOutline(prev.filter(n => !toRemove.has(n.id)), true)
  }

  // Drag and drop: place a node under `parentId`, before its child `beforeId` (last when null).
  function moveOutlineNodeInto(nodeId: string, parentId: string | null, beforeId: string | null) {
    const next = moveNodeTo(outlineNodesRef.current, nodeId, parentId, beforeId)
    // A free draft dropped among the outline becomes an ordinary moment.
    if (next) commitOutline(next.map(n => (n.id === nodeId && n.freeDraft ? { ...n, freeDraft: false } : n)), true)
  }

  // Delete a series but keep its books (they stay where the series was, no longer grouped).
  function deleteSeries(seriesId: string) {
    commitOutline(dissolveSeries(outlineNodesRef.current, seriesId), true)
  }

  function toggleNodeFlag(nodeId: string, flagType: FlagType) {
    commitOutline(outlineNodesRef.current.map(n => {
      if (n.id !== nodeId) return n
      const nextFlag: NodeFlag | null = n.flag?.type === flagType ? null : { type: flagType, note: n.flag?.note ?? '' }
      return { ...n, flag: nextFlag }
    }), true)
  }

  // --- plot node mutators ---
  function focusPlotNode(nodeId: string | null) {
    setFocusedPlotNodeId(nodeId)
  }

  // Tick or untick one plotline, or several at once (a group's plotlines): `on` forces the state, else it flips.
  function togglePlotSelection(ids: string | string[], on?: boolean) {
    const list = Array.isArray(ids) ? ids : [ids]
    setPlotSelection(prev => {
      const set = new Set(prev)
      const turnOn = on ?? !list.every(id => set.has(id))
      for (const id of list) { if (turnOn) set.add(id); else set.delete(id) }
      return [...set]
    })
  }

  function addPlotNode(parentId: string | null, kind: PlotNodeKind, title?: string, afterId?: string) {
    const id = newId('plot')
    const prev = plotNodesRef.current
    const node: PlotNode = {
      id, kind, parentId, order: nextOrderAmong(prev, parentId),
      title: title ?? '', body: '',
      sourceFieldId: null, customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null,
      // A new category starts at the hue it is measured from (the project's); a subcategory or cluster shows its parent's until it has its own.
      ...(kind === 'category' ? { hue: projectHueRef.current } : {}),
    }
    commitPlot(afterId ? insertAfter(prev, node, afterId, n => n.parentId === parentId) : [...prev, node], true)
    return id
  }

  // A character made from the Plot (SL5a): the character first (it is the cast's), then its plotline under `parentId`, titled with its name. Undo takes
  // the plotline back; the character stays, and its plotline comes back under Character the next time the plot is read. Returns the plotline's id.
  async function addCharacter(parentId: string): Promise<string | null> {
    const projectId = activeProjectIdRef.current
    if (!projectId) return null
    const doc = await createCharacter(projectId, { name: 'New character' })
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
  async function addItem(parentId: string): Promise<string | null> {
    const projectId = activeProjectIdRef.current
    if (!projectId) return null
    const doc = await createItem(projectId, { name: 'New item' })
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

  // A place made from the Plot (SL5c): a map first (the project's defaults), then its plotline under `parentId`. Returns the plotline's id.
  // `parentId` null: with the other places, in a category of Setting (made when there is none).
  async function addPlace(parentId: string | null, title = 'New place'): Promise<string | null> {
    const projectId = activeProjectIdRef.current
    if (!projectId) return null
    const doc = await createMap(projectId, { title })
    if (activeProjectIdRef.current !== projectId) return null
    const id = newId('plot')
    let prev = plotNodesRef.current
    if (parentId === null) {
      const byId = new Map(prev.map(n => [n.id, n]))
      const home = prev.find(n => n.kind === 'plotline' && n.parentId && elementOf(n, byId) === 'setting')?.parentId ?? prev.find(n => n.kind === 'category' && n.element === 'setting')?.id
      parentId = home ?? newId('plot')
      if (!home) prev = [...prev, { id: parentId, kind: 'category', parentId: null, order: nextOrderAmong(prev, null), title: 'Places', element: 'setting', body: '', sourceFieldId: null, customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null }]
    }
    const node: PlotNode = {
      id, kind: 'plotline', parentId, order: nextOrderAmong(prev, parentId), title: doc.title, body: '', mapId: doc.id,
      sourceFieldId: null, customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null,
    }
    commitPlot([...prev, node], true)
    return id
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
  function movePlotField(ownerId: string, fieldId: string, beforeId: string | null) {
    commitPlot(moveField(plotNodesRef.current, ownerId, fieldId, beforeId), true)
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
  // One placement's awareness, stepped to the next (a placement on a moment has one).
  function cyclePlotAwareness(pointId: string, placementId: string) {
    const next = cycleAwareness(plotNodesRef.current, pointId, placementId)
    if (next !== plotNodesRef.current) commitPlot(next, true)
  }

  // A plotpoint is placed on a chapter (from the plot editor), or on an act, scene or moment (from the outline), as many times as it
  // likes but once to a target: each place is a placement holding that outline node's id (the backend treats it as an opaque id). On a moment
  // a placement has an awareness (front-stage at first). Dragging a placement's tile to another node moves that placement; the x on a tile takes
  // it away. The plotpoint itself stays, in the tray.
  // A plotpoint is placed only on a scene or a moment (the four consoles, R1 and R4): any other target is refused.
  // (In the Writer as a bookcase: on a chapter, or the lowest level used under one.)
  const takesPlotpoints = (outlineNodeId: string) => { if (BOOKCASE) return takes(outlineIndex(outlineNodesRef.current), { kind: 'plotpoint' }, outlineNodeId); const kind = outlineMap().get(outlineNodeId)?.kind; return kind === 'scene' || kind === 'moment' }
  function placePlotpoint(pointId: string, outlineNodeId: string) {
    if (!takesPlotpoints(outlineNodeId)) return
    const next = placeValue(plotNodesRef.current, pointId, outlineNodeId, outlineMap())
    if (next !== plotNodesRef.current) commitPlot(next, true)
  }
  function movePlotpointPlacement(pointId: string, placementId: string, outlineNodeId: string) {
    if (!takesPlotpoints(outlineNodeId)) return
    const next = movePlacement(plotNodesRef.current, pointId, placementId, outlineNodeId, outlineMap())
    if (next !== plotNodesRef.current) commitPlot(next, true)
  }
  function unplacePlotpoint(pointId: string, placementId: string) {
    const next = unplace(plotNodesRef.current, pointId, placementId)
    if (next !== plotNodesRef.current) commitPlot(next, true)
  }

  // The Writer as a bookcase: a plotline assigned to a book, an arc or a chapter, or a plotpoint to a chapter or its lowest used level (which gives the chapter its
  // plotline, when that does not reach it yet), and taken away again (bookcase/plot/assigning.ts).
  function assignPlot(plotId: string, outlineId: string) {
    const plot = plotNodesRef.current.find(n => n.id === plotId)
    const ix = outlineIndex(outlineNodesRef.current)
    if (!plot || !takes(ix, plot, outlineId)) return
    if (plot.kind === 'plotpoint') placePlotpoint(plotId, outlineId)
    const line = plot.kind === 'plotline' ? plot : plotNodesRef.current.find(n => n.id === plot.parentId && n.kind === 'plotline')
    const at = plot.kind === 'plotline' ? ix.byId.get(outlineId) : chapterOf(ix, outlineId)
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

  // A placement on a moment pinned to one of its paragraphs (or unpinned, null), from the Draft; and the pins following paragraphs that the
  // Draft's paragraph tools moved, split or joined (`follow` from paragraphs.ts).
  function pinPlotpointParagraph(pointId: string, placementId: string, paragraph: number | null) {
    const next = pinPlacement(plotNodesRef.current, pointId, placementId, paragraph, outlineMap())
    if (next !== plotNodesRef.current) commitPlot(next, true)
  }
  // A plotpoint dropped on a sentence of a moment's draft (the Draft console, R5): pinned to that sentence. The placement dragged (none for one
  // fresh from the plot pane) moves to the moment, or the one the plotpoint has there already takes the pin, or a new one is made: one change.
  function pinPlotpointSentence(pointId: string, placementId: string | null, momentId: string, paragraph: number, sentence: number) {
    const map = outlineMap()
    if (map.get(momentId)?.kind !== 'moment') return
    let nodes = plotNodesRef.current
    const placementsNow = () => { const point = nodes.find(n => n.id === pointId); return point ? placementsOf(point) : [] }
    const here = () => placementsNow().find(p => p.targetId === momentId)
    const dragged = placementId ? placementsNow().find(p => p.id === placementId) : undefined
    if (dragged && dragged.targetId !== momentId) nodes = here() ? unplace(nodes, pointId, dragged.id) : movePlacement(nodes, pointId, dragged.id, momentId, map)
    else if (!dragged && !here()) nodes = placeValue(nodes, pointId, momentId, map)
    const target = here()
    if (!target) return
    nodes = pinPlacement(nodes, pointId, target.id, paragraph, map, sentence)
    if (nodes !== plotNodesRef.current) commitPlot(nodes, true)
  }
  function followPlotParagraphs(follow: Parameters<typeof followParagraphs>[1]) {
    const next = followParagraphs(plotNodesRef.current, follow)
    if (next !== plotNodesRef.current) commitPlot(next, true)
  }

  // Point the Draft level at a plotpoint for a few seconds (a click in the plot outline).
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

  // Deleting a category/subcategory/cluster does NOT cascade-delete its plotlines --
  // per scrilbrPlan.md, orphaned plotlines get assigned to an "Unassigned"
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
        if (owner && owner.kind !== 'plotline' && owner.kind !== 'plotpoint') for (const def of owner.customFieldDefs) prev = deleteField(prev, id, def.id, outlineMap())
      }
    }

    // Only plotpoints that are not placed can be deleted, so a plotline holding a
    // placed one cannot be deleted either until its placements are taken away.
    const outlineById = new Map(outlineNodesRef.current.map(n => [n.id, n]))
    if (target.kind === 'plotpoint' && isPlaced(target, outlineById)) return
    if (target.kind === 'plotline'
      && prev.some(n => n.parentId === target.id && n.kind === 'plotpoint' && isPlaced(n, outlineById))) return

    let next: PlotNode[]
    let removed: Set<string>
    if (target.kind === 'plotline' || target.kind === 'plotpoint') {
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
    if (BOOKCASE) {
      const left = forgetLines(outlineNodesRef.current, removed)
      if (left !== outlineNodesRef.current) commitOutline(left, true)
    }
    if (focusedPlotNodeId != null && removed.has(focusedPlotNodeId)) setFocusedPlotNodeId(null)
    setPlotSelection(prev => (prev.some(id => removed.has(id)) ? prev.filter(id => !removed.has(id)) : prev))
  }

  // A project asked for from elsewhere (Learning, Portfolio) opens once the list has it.
  useOpenProjectRequest(projects.map(p => p.projectId), id => { void openProject(id) })
  // A course's project open in the Writer: activity on it counts as that course's learning time (LUI L6).
  useActivityTime(hasOpenProject ? activeProject?.courseId ?? null : null, 'writer')

  return {
    projects, projectsStatus, projectsError, projectOutlines, projectProgress, shelfBars, refreshBars, savedAt,
    activeProjectId, activeProject, hasOpenProject,
    outlineNodes, outlineStatus, outlineError, warnings, saving: outlineSave.saving, saveError: outlineSave.error,
    saveStatus, saveCountdown, saveNow, flushAll, history, updateTimeSystems, renameProject, describeProject, setDraftSettings, switchLevel,
    childrenByParentId, projectRoot, books, activeBook, activeBookChapters, activeChapter,
    activeConsole, activeBookId, activeChapterId, pickedId: pickedId && outlineNodes.some(n => n.id === pickedId) ? pickedId : null, pickOutline,
    projectHue, projectHueOf, projectRange, appHue, levelHueOf, levelTintOf, levelFillOf, levelRangeOf, hueSliderOf, plotHueSliderOf, projectHueSlider, hueCentreOf, setNodeHue, setNodeHueRange, setNodeInherit,
    setProjectHue, setProjectHueRange, setProjectInherit, setPlotHueRange, setPlotInherit,
    loadProjects, createProject, openProject, backToShelves, deleteProject,
    showDash, showProject, openBook, selectChapter, openChapter, showDraft, showPreview, backToBook,
    addOutlineNode, addFreeDraft, addCut, joinRows, addBookOfChapters, restoreOutline, restorePlot, updateOutlineNode, deleteOutlineNode, deleteSeries, moveOutlineNodeInto, toggleNodeFlag,

    plotNodes, plotStatus, plotError, plotSaving: plotSave.saving, plotSaveError: plotSave.error,
    focusedPlotNodeId, focusedPlotNode, plotChildrenByParentId, plotNodeById,
    plotSelection, setPlotSelection, togglePlotSelection,
    focusPlotNode, addPlotNode, addCharacter, addItem, addPlace, followNames, addPlotPreset, updatePlotNodeField, setPlotHue, deletePlotNode,
    addPlotKeyword, removePlotKeyword, renamePlotKeyword, keywordToLink, addPlotLink, removePlotLink,
    addPlotField, renamePlotField, movePlotField, removePlotField,
    setPlotFieldKind, addPlotOption, renamePlotOption, movePlotOption, removePlotOption, togglePlotOption, choosePlotOption, setPlotTextAnswer, removePlotAnswer,
    addPlotFieldset, renamePlotFieldset, movePlotFieldset, removePlotFieldset, setPlotFieldSet,
    addPlotValue, updatePlotValue, removePlotValue, movePlotValue, cyclePlotAwareness,
    assignPlot, unassignPlot, movePlotNode, placePlotpoint, movePlotpointPlacement, unplacePlotpoint, pinPlotpointParagraph, pinPlotpointSentence, followPlotParagraphs, highlightedPointId, highlightPlotpoint, plotDragId: plotDrag?.pointId ?? null, plotDragPlacementId: plotDrag?.placementId ?? null, setPlotDragId,
  }
}

export type WriterWorkspace = ReturnType<typeof useWriterWorkspace>

// What one Undo / Redo acts on: the outline, the plot, or the project's settings.
export type HistoryScope = 'outline' | 'plot' | 'settings'
// How the project's text looks and what typing does: kept by the bookcase's Project settings only.
interface DraftSettingsValue { draftFormat?: PreviewFormat; smartTyping?: boolean; spelling?: boolean }
const draftSettingsOf = (s: ProjectSettings): DraftSettingsValue => (BOOKCASE ? { draftFormat: pageFormat(s, undefined), smartTyping: s.smartTyping !== false, spelling: s.spelling !== false } : {})
interface ProjectSettingsValue extends DraftSettingsValue { timeSystems: TimeSystem[]; themeHue: number | null; hueInherit?: boolean; hueRange?: number | null; title: string; description?: string }
