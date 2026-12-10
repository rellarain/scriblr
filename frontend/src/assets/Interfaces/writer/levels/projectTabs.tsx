import { DraftIcon, EyeIcon, GearIcon, HelpIcon, OutlineIcon, PlotIcon } from '../../../icons'
import { ProjectSaveCluster } from './WorkspaceSaveCluster'
import PlotView from '../PlotView'
import ProjectEditor from '../ProjectEditor'
import type { HistoryScope, WriterWorkspace } from '../useWriterWorkspace'
import OutlineConsole from '../outline/OutlineConsole'
import HelpTile from '../../../../components/help/HelpTile'
import { HELP_TARGETS } from '../../../../channels/helpTargets'
import { useTabbedLevel, type LevelTab } from './LevelTabs'
import { DraftConsole, ReviewConsole } from './projectConsoles'

const PROJECT_HELP_FALLBACK = 'The project is four consoles: Plot (what the story holds, its characters, items and places among the plot\'s elements), Outline (its series, books, arcs and chapters as nested cards, a chapter opening into its acts, scenes and moments), Draft (pick a chapter and write it moment by moment, with its plotlines beside the page) and Review (pick the project, a book or a chapter: its analytics, exports, timeline and Compare; a book\'s history and revision passes; a chapter\'s revisions and its formatted copy). Open two or more to set them side by side. Its Settings, the gear, holds the project\'s time systems, the Draft\'s settings, its summary and its plan (goals, routines, processes, tasks and the activity log).'

// What the Review console is told: which of the formatted copy's tools is open (the Writer's own, kept across chapters).
export interface PagesTool { pagesComponent: string; onPagesComponent: (key: string) => void }

// The project's tabs (the four consoles, R2: wui-v1.md, The four consoles): Plot, Outline, Draft and Review, each a console in a tile of the
// level's grid, side by side when more than one is open (the Plot tree and the Outline's cards on the light surface of an editor, R3 and R4); then Settings and Help, each a column on the level's right (the shell's round 3, SC1).
// Opening a book goes to Outline, a chapter to Draft, a chapter's formatted copy to Review (useWriterWorkspace: requestTab).
export function projectTabs(w: WriterWorkspace, pages: PagesTool): LevelTab[] {
  return [
    { id: 'plot', label: 'Plot', Icon: PlotIcon, fill: true, surface: true, iconSize: 20, console: true, render: () => <PlotView w={w} /> },
    { id: 'outline', label: 'Outline', Icon: OutlineIcon, fill: true, surface: true, iconSize: 20, console: true, render: () => <OutlineConsole w={w} /> },
    { id: 'draft', label: 'Draft', Icon: DraftIcon, fill: true, surface: false, iconSize: 20, console: true, render: () => <DraftConsole w={w} /> },
    {
      id: 'review', label: 'Review', Icon: EyeIcon, fill: true, surface: false, iconSize: 20, console: true,
      render: () => <ReviewConsole w={w} pagesComponent={pages.pagesComponent} onPagesComponent={pages.onPagesComponent} />,
    },
    { id: 'settings', label: 'Settings', Icon: GearIcon, band: 'settings', render: () => <ProjectEditor w={w} /> },
    { id: 'help', label: 'Help', Icon: HelpIcon, band: 'help', render: () => <HelpTile target={HELP_TARGETS.writerProject} fallback={PROJECT_HELP_FALLBACK} /> },
  ]
}

// What each console edits, for the header's Undo and Redo (Settings holds the Summary, which edits the project's settings): the Draft its page's
// text (R5); Review its revision flags, made and changed in the formatted copy's flag pane and the notes tabs (review/flagHistory.ts).
const PROJECT_SCOPES: Record<string, HistoryScope | 'draft' | 'flags'> = { plot: 'plot', outline: 'outline', draft: 'draft', review: 'flags', settings: 'settings' }

// The project level's tabs and quick actions (Save, the project's own).
export function useProjectTabs(w: WriterWorkspace, size: 'min' | 'mid' | 'max', pages: PagesTool = { pagesComponent: 'reaction', onPagesComponent: () => {} }) {
  return useTabbedLevel({
    storageKey: 'scriblr.writer.project', tabs: projectTabs(w, pages), size, defaultOpen: ['plot'], flush: w.flushAll,
    save: focused => <ProjectSaveCluster w={w} scope={focused ? PROJECT_SCOPES[focused] : undefined} />,
  })
}
