import { FolderIcon, GearIcon, HelpIcon, OutlineIcon, PlotIcon } from '../../../icons'
import WorkspaceSaveCluster from './WorkspaceSaveCluster'
import PlotView from '../PlotView'
import ProjectEditor from '../ProjectEditor'
import type { HistoryScope, WriterWorkspace } from '../useWriterWorkspace'
import { ShelfOutlineConsole, ShelfProjectConsole } from '../shelf/ShelfConsoles'
import HelpTile from '../../../../components/help/HelpTile'
import { HELP_TARGETS } from '../../../../channels/helpTargets'
import { useTabbedLevel, type LevelTab } from './LevelTabs'

const PROJECT_HELP_FALLBACK = 'The Shelf level is everything about the open project as a whole, in three consoles: Project (its summary, and its plan: goals, routines, processes, tasks and the activity log), Plot (what the story holds) and Outline (its series, books, arcs and chapters, and the outline templates), its characters, items and places among the plot\'s elements, and its own settings.'

// The Shelf level's tabs (the WUI levels redesign, SL1: wui-v1.md, The Shelf level's consoles): the Project, Plot and Outline consoles, each a split grid of
// its own tiles with its rail of tile tabs in its tile's title bar; then Settings and Help. The characters, items and places are plotlines of the Plot's
// Character, Items and Setting elements (SL5a, SL5b, SL5c), opened on their own tiles there.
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
    { id: 'settings', label: 'Settings', Icon: GearIcon, band: 'settings', surface: true, render: () => <ProjectEditor w={w} /> },
    { id: 'help', label: 'Help', Icon: HelpIcon, band: 'help', render: () => <HelpTile target={HELP_TARGETS.writerProject} fallback={PROJECT_HELP_FALLBACK} /> },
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
