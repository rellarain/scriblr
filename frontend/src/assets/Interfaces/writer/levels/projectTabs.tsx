import { GearIcon, HelpIcon, OutlineIcon, PlotIcon } from '../../../icons'
import WorkspaceSaveCluster from './WorkspaceSaveCluster'
import PlotView from '../PlotView'
import ProjectEditor from '../ProjectEditor'
import type { HistoryScope, WriterWorkspace } from '../useWriterWorkspace'
import { ShelfOutlineConsole } from '../shelf/ShelfConsoles'
import HelpTile from '../../../../components/help/HelpTile'
import { HELP_TARGETS } from '../../../../channels/helpTargets'
import { useTabbedLevel, type LevelTab } from './LevelTabs'

const PROJECT_HELP_FALLBACK = 'The Shelf level is everything about the open project as a whole, in two consoles: Plot (what the story holds, its characters, items and places among the plot\'s elements) and Outline (its series, books, arcs and chapters, and the outline templates). Its Settings, the gear, holds the project\'s time systems, its summary, its plan (goals, routines, processes, tasks and the activity log) and its analytics.'

// The Shelf level's tabs (the WUI levels redesign, SL1: wui-v1.md, The Shelf level's consoles): the Plot and Outline consoles, each a split grid of
// its own tiles with its rail of tile tabs in its tile's title bar; then Settings and Help, each a column on the level's right (the shell's round 3,
// SC1). The Project console's Summary, Plan and Analytics are in Settings now (SC2: ProjectEditor.tsx). The characters, items and places are plotlines of the Plot's
// Character, Items and Setting elements (SL5a, SL5b, SL5c), opened on their own tiles there.
export function projectTabs(w: WriterWorkspace): LevelTab[] {
  return [
    { id: 'plot', label: 'Plot', Icon: PlotIcon, fill: true, surface: false, titleSlot: true, iconSize: 20, console: true, render: c => <PlotView w={w} titleSlot={c.titleSlot} columns={c.size === 'max' ? 'auto' : 'one'} /> },
    {
      id: 'outline', label: 'Outline', Icon: OutlineIcon, fill: true, surface: false, titleSlot: true, iconSize: 20, console: true,
      render: c => <ShelfOutlineConsole w={w} size={c.size} titleSlot={c.titleSlot} columns={c.size === 'max' ? 'auto' : 'one'} />,
    },
    { id: 'settings', label: 'Settings', Icon: GearIcon, band: 'settings', render: () => <ProjectEditor w={w} /> },
    { id: 'help', label: 'Help', Icon: HelpIcon, band: 'help', render: () => <HelpTile target={HELP_TARGETS.writerProject} fallback={PROJECT_HELP_FALLBACK} /> },
  ]
}

// What each tab edits, for Undo and Redo (Settings holds the Summary, which edits the project's settings).
const PROJECT_SCOPES: Record<string, HistoryScope> = { plot: 'plot', outline: 'outline', settings: 'settings' }

// The Project level's tabs and quick actions (Save, the project's own).
export function useProjectTabs(w: WriterWorkspace, size: 'min' | 'mid' | 'max') {
  return useTabbedLevel({
    storageKey: 'scriblr.writer.project', tabs: projectTabs(w), size, defaultOpen: ['plot'], flush: w.flushAll,
    save: focused => <WorkspaceSaveCluster w={w} scope={focused ? PROJECT_SCOPES[focused] : undefined} />,
  })
}
