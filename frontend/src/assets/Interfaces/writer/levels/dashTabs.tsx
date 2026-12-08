import { CalendarIcon, FolderIcon, GearIcon, HelpIcon, PencilIcon, PeopleIcon } from '../../../icons'
import { SettingsSaveCluster } from '../../../../components/SettingsSaveCluster'
import { flushSettings } from '../../../../settings/settingsStore'
import ThemeSettingsPanel from '../../../../theme/ThemeSettingsPanel'
import { Scratchpad } from '../Dashboard'
import ReadersPanel from '../ReadersPanel'
import ProjectConsole from '../plan/ProjectConsole'
import ScheduleConsole from '../schedule/ScheduleConsole'
import type { WriterWorkspace } from '../useWriterWorkspace'
import HelpTile from '../../../../components/help/HelpTile'
import { HELP_TARGETS } from '../../../../channels/helpTargets'
import { useTabbedLevel, type LevelTab } from './LevelTabs'
import { V2_FEATURES } from '../../../../features'

const DASH_HELP_FALLBACK = 'The Dash is your desk across every project: the schedule (goals, the agenda, the backlog and analytics), the project (its phases, goals and work, and the template) and a scratchpad. Pick a tab to open it; at full size each tab opens as a tile.'

export function dashTabs(w: WriterWorkspace): LevelTab[] {
  return [
    {
      id: 'schedule', label: 'Schedule', Icon: CalendarIcon, fill: true, surface: false, titleSlot: true, iconSize: 20, console: true,
      render: c => {
        const ids = w.projects.map(p => p.projectId)
        return <ScheduleConsole scope="dash" titleSlot={c.titleSlot} columns={c.size === 'max' ? 'auto' : 'one'} projectIds={ids} titles={Object.fromEntries(w.projects.map(p => [p.projectId, p.title]))} hues={Object.fromEntries(w.projects.map(p => [p.projectId, w.projectHueOf(p)]))} />
      },
    },
    // Readers' loans, sales and reviews come with publishing, in a later version (features.ts).
    ...(V2_FEATURES ? [{ id: 'readers', label: 'Readers', Icon: PeopleIcon, render: () => <ReadersPanel /> }] : []),
    { id: 'scratchpad', label: 'Scratchpad', Icon: PencilIcon, searchable: true, render: c => <Scratchpad bare query={c.query} w={w} /> },
    {
      id: 'project', label: 'Project', Icon: FolderIcon, fill: true, surface: false, titleSlot: true, iconSize: 20, console: true,
      render: c => {
        const ids = w.projects.map(p => p.projectId)
        const titles = Object.fromEntries(w.projects.map(p => [p.projectId, p.title]))
        return <ProjectConsole scope="dash" titleSlot={c.titleSlot} columns={c.size === 'max' ? 'auto' : 'one'} projectIds={ids} titles={titles} />
      },
    },
    { id: 'settings', label: 'Settings', Icon: GearIcon, band: 'settings', surface: true, render: () => <ThemeSettingsPanel /> },
    { id: 'help', label: 'Help', Icon: HelpIcon, band: 'help', render: () => <HelpTile target={HELP_TARGETS.writerDashboard} fallback={DASH_HELP_FALLBACK} /> },
  ]
}

// The Dash level's tabs, quick actions (the settings store's Save) and the tiles they open.
export function useDashTabs(w: WriterWorkspace, size: 'min' | 'mid' | 'max') {
  return useTabbedLevel({
    storageKey: 'scriblr.writer.dash', tabs: dashTabs(w), size, defaultOpen: ['schedule'], flush: () => { void flushSettings() },
    // The Dash's Undo and Redo are for the settings (its Settings tab); the other tabs keep their own things in the scratchpad and lists.
    save: focused => <SettingsSaveCluster buttonClassName="wrSmallBtn wrSaveBtn" showHistory={focused === 'settings'} />,
  })
}
