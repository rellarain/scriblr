import { BagIcon, FolderIcon, GearIcon, HelpIcon, MapIcon, OutlineIcon, PeopleIcon, PlotIcon } from '../../../icons'
import WorkspaceSaveCluster from './WorkspaceSaveCluster'
import PlotView from '../PlotView'
import ProjectEditor from '../ProjectEditor'
import type { HistoryScope, WriterWorkspace } from '../useWriterWorkspace'
import CharactersConsole from '../characters/CharactersConsole'
import ItemsConsole from '../items/ItemsConsole'
import MapsConsole from '../maps/MapsConsole'
import { ShelfOutlineConsole, ShelfProjectConsole, openNode } from '../shelf/ShelfConsoles'
import HelpTile from '../../../../components/help/HelpTile'
import { HELP_TARGETS } from '../../../../channels/helpTargets'
import { useTabbedLevel, type LevelTab } from './LevelTabs'

const PROJECT_HELP_FALLBACK = 'The Shelf level is everything about the open project as a whole, in three consoles: Project (its summary, and its plan: goals, routines, processes, tasks and the activity log), Plot (what the story holds) and Outline (its series, books, arcs and chapters, and the outline templates), with its characters, items and maps, and its own settings.'

// The scenes of the project, with their locations, for the Maps console (the places, and the old-locations tool).
function scenesOf(nodes: WriterWorkspace['outlineNodes']) {
  return nodes.filter(n => n.kind === 'scene').map(n => ({ id: n.id, title: n.title, location: n.location ?? '' }))
}

// The Shelf level's tabs (the WUI levels redesign, SL1: wui-v1.md, The Shelf level's consoles): the Project, Plot and Outline consoles, each a split grid of
// its own tiles with its rail of tile tabs in its tile's title bar; then Characters, Items and Maps (until SL5 moves them into Plot's elements), Settings and Help.
export function projectTabs(w: WriterWorkspace): LevelTab[] {
  return [
    {
      id: 'project', label: 'Project', Icon: FolderIcon, fill: true, surface: false, titleSlot: true, iconSize: 20, console: true,
      render: c => <ShelfProjectConsole w={w} titleSlot={c.titleSlot} columns={c.size === 'max' ? 'auto' : 'one'} />,
    },
    { id: 'plot', label: 'Plot', Icon: PlotIcon, fill: true, surface: false, titleSlot: true, iconSize: 20, console: true, render: c => <PlotView w={w} titleSlot={c.titleSlot} columns={c.size === 'max' ? 'auto' : 'one'} /> },
    {
      id: 'outline', label: 'Outline', Icon: OutlineIcon, fill: true, surface: false, titleSlot: true, iconSize: 20, console: true,
      render: c => <ShelfOutlineConsole w={w} size={c.size} titleSlot={c.titleSlot} columns={c.size === 'max' ? 'auto' : 'one'} />,
    },
    {
      id: 'characters', label: 'Characters', Icon: PeopleIcon, fill: true, console: true,
      render: () => {
        const id = w.activeProjectId
        if (!id) return <p className="wrMuted">Open a project to build its cast.</p>
        return <CharactersConsole key={id} projectId={id} outline={w.outlineNodes} plotNodes={w.plotNodes} onOpenPlot={w.focusPlotNode} onOpenScene={sceneId => openNode(w, 'outline', sceneId)} />
      },
    },
    {
      id: 'items', label: 'Items', Icon: BagIcon, fill: true, console: true,
      render: () => {
        const id = w.activeProjectId
        if (!id) return <p className="wrMuted">Open a project to keep its items.</p>
        return <ItemsConsole key={id} projectId={id} outline={w.outlineNodes} plotNodes={w.plotNodes} onOpenPlot={w.focusPlotNode} onOpenScene={sceneId => openNode(w, 'outline', sceneId)} />
      },
    },
    {
      id: 'maps', label: 'Maps', Icon: MapIcon, fill: true, console: true,
      render: () => {
        const id = w.activeProjectId
        if (!id) return <p className="wrMuted">Open a project to map its setting.</p>
        return <MapsConsole key={id} projectId={id} projectTitle={w.activeProject?.title ?? ''} scenes={scenesOf(w.outlineNodes)} onSetLocation={(sceneId, location) => w.updateOutlineNode(sceneId, { location })} plotNodes={w.plotNodes} onOpenPlot={w.focusPlotNode} outline={w.outlineNodes} onOpenScene={sceneId => openNode(w, 'outline', sceneId)} />
      },
    },
    { id: 'settings', label: 'Settings', Icon: GearIcon, end: true, surface: true, render: () => <ProjectEditor w={w} /> },
    { id: 'help', label: 'Help', Icon: HelpIcon, render: () => <HelpTile target={HELP_TARGETS.writerProject} fallback={PROJECT_HELP_FALLBACK} /> },
  ]
}

// What each tab edits, for Undo and Redo (the Project console's Summary edits the project's settings; the other tabs have nothing to undo).
const PROJECT_SCOPES: Record<string, HistoryScope> = { project: 'settings', plot: 'plot', outline: 'outline', settings: 'settings' }

// The Project level's tabs and quick actions (Save, the project's own).
export function useProjectTabs(w: WriterWorkspace, size: 'min' | 'mid' | 'max') {
  return useTabbedLevel({
    storageKey: 'scriblr.writer.project', tabs: projectTabs(w), size, defaultOpen: ['project'], flush: w.flushAll,
    save: focused => <WorkspaceSaveCluster w={w} scope={focused ? PROJECT_SCOPES[focused] : undefined} />,
  })
}
