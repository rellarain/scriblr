import { ChannelTile, DepartmentTile, DeskTile, SiteTile, StaffTile, TeamTile, UserTile } from './admin/office/OfficeTiles'
import { BoardPage, MyWorkPage, NodePlanPage, TimelinePage } from './admin/plan/PlanPages'
import { SlaPage } from './admin/office/StaffPages'
import RoleSchedule from '../../schedule/RoleSchedule'
import HelpTile from '../../components/help/HelpTile'
import { HELP_TARGETS } from '../../channels/helpTargets'
import { Suspense, lazy, useState, type ComponentType } from 'react'
import {
  LibraryIcon, PeopleIcon, BuildingIcon, BriefcaseIcon, HomeIcon, GanttIcon, GlobeIcon, FilterIcon, DeskIcon, ClipboardIcon, UserIcon,
  EnvelopeIcon, CalendarIcon, HelpIcon, ConfigurationIcon, InfoIcon, PlotIcon, MapIcon, GraduationCapIcon, TreeIcon, ListIcon, GridViewIcon, ClockIcon,
  MannequinIcon, type IconProps,
} from '../icons'
import TileArea, { type AreaTile } from '../../components/tiles/TileArea'
import { consoleTile, useOneTile, useRailSlots } from '../../components/tiles/consoleTiles'
import { oneTileEach, type AuiMode } from '../../lib/auiSize'

// The article and quiz builder (and the Markdown renderer behind it) is loaded when its console is opened.
const ResourcesConsole = lazy(() => import('./admin/resources/ResourcesConsole'))
// The Learning builder, loaded when the Instructor console is opened.
const InstructorConsole = lazy(() => import('./admin/instructor/InstructorConsole'))
// The plot presets page, loaded when Configuration > Plot is opened.
const PlotPresetsConsole = lazy(() => import('./admin/plot/PlotPresetsConsole'))
const MapsConfigConsole = lazy(() => import('./admin/maps/MapsConfigConsole'))
// The channel list's editor, loaded when Configuration > Channels is opened.
const ChannelsConsole = lazy(() => import('./admin/channels/ChannelsConsole'))
// The Designer: the character creator's library (docs/requirements/wui-v1.md, The character creator; roadmap slices C4 and C5), loaded when its console is opened.
// The older character designer was taken out on 2026-12-04; the console came back with C4 as the creator's editor.
const DesignerConsole = lazy(() => import('./admin/creator/DesignerConsole'))

// The consoles of scrilbrPlan.md's "Admin Page (AUI)" section, as the user has since reshaped them (2026-11-15: the Manager and Director consoles merged
// into Office, and a Project Plan console in place of the Processor; 2026-11-16: the Office's pages became seven tiles with tabs, Voting in its Desk and
// Channel Management in its Channel).
// Resources -- not in that doc -- is built separately
// below, since it isn't this shape: one console, no per-page children, just
// the article/quiz builder). This is a full structural skeleton -- every
// named component present and selectable, placeholder body text
// throughout -- not a rebuild of the old ad hoc feedback/presets/users
// sections (which didn't match the doc; the parts of that pipeline the
// doc actually keeps, Tone/Sorting/Explicate, moved to HUI's Inbox
// Console instead, since the doc assigns them there).
type AuiSectionKey = 'dashboard' | 'projectPlan' | 'organizer' | 'office' | 'configuration' | 'designer' | 'resources'

type AuiSubSectionKey =
  | 'notifications' | 'dashboardSchedule' | 'dashboardHelp'
  | 'projectNodePlan' | 'projectMyWork' | 'projectTimeline' | 'projectBoard' | 'projectPlanHelp'
  | 'bookclubManagement' | 'organizerHelp'
  | 'officeSite' | 'officeDepartment' | 'officeTeam' | 'officeChannel' | 'officeDesk' | 'officeStaff' | 'officeUser' | 'officeHelp'
  | 'configOverview' | 'configPlot' | 'configMaps' | 'configChannels' | 'configSla' | 'configHelp'
  | 'designerLibrary' | 'designerHelp'

interface AuiSubSection {
  key: AuiSubSectionKey
  label: string
  Icon: ComponentType<IconProps>
  body: string
}

interface AuiSectionDef {
  key: AuiSectionKey
  label: string
  Icon: ComponentType<IconProps>
  subSections: AuiSubSection[]
}

// The Office's help: its tiles show no explanations of their own.
const OFFICE_HELP = [
  'The Office has seven tiles. Each lists its parts as tabs in its title bar, and a tile about one of several things (a department, a team, a console, a staff member, a user) has a picker at the top. The open tab and the choice are remembered on this computer. Parts with nothing to show yet say what they will hold.',
  'Site: the departments (add, rename, delete an empty one, and set the director).',
  'Department: its details (name, director and counts), its roster, its schedule (everyone\'s helper time this week or next, as each set it), and its teams (add, rename, delete an empty one, and set the manager).',
  'Team: Assignment sets the roles of its admins on each console; Allotment their helper hours; Schedule their helper time this week or next; Members adds people to the team, takes them off it and sets the manager.',
  'Channel: Helper-checked feedback is Channel Management for the console picked: correct the subject, verb and tone of each message in voting, ask the writer a question or leave staff a comment.',
  'Desk: the Inbox is where feedback arrives, from writers, and from helpers through their Outboxes: Check confirms or corrects what each message is about, what should happen and its tone, and checks it, so it goes into voting; Verbs keeps the verbs writers choose from. Voting gives a yes, no or pass with a note on each statement in voting (advice for the planner); Toning sets the tone of each message; Explication what it is about and what should happen.',
  'Admin/Helper: Training records the training a person finished on an interface or a console; Promote and Demote raise or lower their support tier on a console, make a helper an admin or an admin a helper (who then leads nothing), and make them the manager of their team or the director of their department; Term marks someone as left (never deleted) or rehires them; Allot hours gives them 5, 10, 20 or 30 helper hours a week.',
  'User: Hire makes the user picked a helper or an admin, in a team.',
].join('\n\n')

// The Designer's help: the editor shows few explanations of its own.
const DESIGNER_HELP = [
  "The Designer keeps the character creator's library: the parts writers pick from as tiles (faces, hair, clothes and accessories), each drawn on one grey base body that the writers' sliders stretch and the poses move.",
  'Parts: the library on the left, by group and category; + in a category makes a new part, and a search finds one by name. The stage shows the part on the base body, with its widths (dashed) and joints (rings), and its points: filled where a point is pinned to another area, dimmed on the side a mirrored part copies. Other parts shows the starter character wearing it; Close up shows where the part is; Preview body puts it on another build or age.',
  "The panel on the right is the part: its name, category and layer; its colour slot (writers pick the colour, and the shadow tone follows it); its shadow shapes; the area it follows; the fit on a slim, a heavy and a child's body; and the tile writers will see.",
  "Poses: drag the joint at a bone's end to turn the bone (the elbow turns the upper arm); the bones keep their lengths, those below turn with it, and each bends only as far as a body can; Mirror moves both sides at once. A bone picked has its bend in degrees and how long it looks where it comes toward the viewer; the arrow keys bend it a degree at a time.",
  "Expressions: drag the face's landmarks (the brows' ends, the lids, the lids closing over the iris, the mouth's corners and lips); every eye, brow and mouth follows its landmarks by its pins, each by its weight. Mirror moves both sides alike; the arrow keys move the landmark picked. The expression shows on four starter faces.",
  "Items: the kinds of item writers choose from, in their order (drag a grip to move one; rename it, take it off, or add one: an item keeps a kind taken off), and the pictures of each. A picture is drawn on its square, a grid in tenths (Snap keeps points on it): each shape takes the item's colour, which the writer picks from the picture's colours (the first its own), or a fixed colour of its own, as its base or its shadow. Mirror copies the shape picked across the middle; Sizes shows it as writers will see it.",
  "Changes are a draft until they are published: Publish to writers gives writers the part or the pose, Publish all every change of its tab, and Put back forgets its changes. A part or pose taken out stays for writers until that is published.",
].join('\n\n')

const SECTIONS: AuiSectionDef[] = [
  {
    key: 'dashboard', label: 'Dashboard', Icon: HomeIcon,
    subSections: [
      { key: 'notifications', label: 'Notifications', Icon: EnvelopeIcon,
        body: 'View admin notifications here.' },
      { key: 'dashboardSchedule', label: 'Schedule', Icon: CalendarIcon,
        body: '' },
      { key: 'dashboardHelp', label: 'Help', Icon: HelpIcon,
        body: 'Resources and assistance using the Dashboard console here.\n\nSchedule: your admin work: the Project Plan items assigned to you on their start and due days, and blocks of your own (repeating or not). Your helper time is in Helper > Schedule; everyone\'s shows on the Schedule tab of their department and team in the Office.' },
    ],
  },
  {
    key: 'projectPlan', label: 'Project Plan', Icon: GanttIcon,
    subSections: [
      { key: 'projectNodePlan', label: 'Plan', Icon: TreeIcon,
        body: 'The plan of each part of the app: its feedback statements to accept or veto, and its procedures, processes, tasks and routines.' },
      { key: 'projectMyWork', label: 'My work', Icon: ListIcon,
        body: 'What is assigned to you or claimed by you, what you could claim, and what you finished.' },
      { key: 'projectTimeline', label: 'Timeline', Icon: GanttIcon,
        body: 'The dated items as bars, by part of the app.' },
      { key: 'projectBoard', label: 'Board', Icon: GridViewIcon,
        body: 'The items by status; drag a card to move it along.' },
      { key: 'projectPlanHelp', label: 'Help', Icon: HelpIcon,
        body: 'Resources and assistance using the Project Plan console here.' },
    ],
  },
  {
    key: 'organizer', label: 'Organizer', Icon: LibraryIcon,
    subSections: [
      { key: 'bookclubManagement', label: 'Bookclub Management', Icon: LibraryIcon,
        body: 'Manage bookclubs here.' },
      { key: 'organizerHelp', label: 'Help', Icon: HelpIcon,
        body: 'Resources and assistance using the Organizer console here.' },
    ],
  },
  {
    key: 'office', label: 'Office', Icon: BriefcaseIcon,
    // Seven tiles, each with its parts as tabs in its title bar (the user, 2026-11-16; admin/office/OfficeTiles.tsx).
    subSections: [
      { key: 'officeSite', label: 'Site', Icon: GlobeIcon, body: '' },
      { key: 'officeDepartment', label: 'Department', Icon: BuildingIcon, body: '' },
      { key: 'officeTeam', label: 'Team', Icon: PeopleIcon, body: '' },
      { key: 'officeChannel', label: 'Channel', Icon: FilterIcon, body: '' },
      { key: 'officeDesk', label: 'Desk', Icon: DeskIcon, body: '' },
      { key: 'officeStaff', label: 'Admin/Helper', Icon: ClipboardIcon, body: '' },
      { key: 'officeUser', label: 'User', Icon: UserIcon, body: '' },
      { key: 'officeHelp', label: 'Help', Icon: HelpIcon,
        body: OFFICE_HELP },
    ],
  },
  {
    key: 'configuration', label: 'Configuration', Icon: ConfigurationIcon,
    // Empty placeholder for now -- real site-settings content belongs here eventually.
    subSections: [
      { key: 'configOverview', label: 'Overview', Icon: ConfigurationIcon,
        body: 'Site-wide configuration settings will live here.' },
      { key: 'configPlot', label: 'Plot', Icon: PlotIcon,
        body: 'Set up the plot presets the Writer offers: ready-made categories with their description, keywords, fields, subcategories and clusters.' },
      { key: 'configMaps', label: 'Maps', Icon: MapIcon,
        body: 'Set the biomes every project draws its maps with: their colours, names, groups and the map levels they are offered on.' },
      { key: 'configChannels', label: 'Channels', Icon: TreeIcon,
        body: 'The interfaces, consoles, components and features that feedback, plans, chats and guides point at.' },
      { key: 'configSla', label: 'SLA', Icon: ClockIcon,
        body: 'The time plan work has per priority before it goes up to a manager or director.' },
      { key: 'configHelp', label: 'Help', Icon: HelpIcon,
        body: 'Resources and assistance using the Configuration console here.' },
    ],
  },
  {
    // The character creator's library (admin/creator/): one tile with tabs in its title bar, its parts, poses, expressions and item pictures (with the list of item kinds).
    key: 'designer', label: 'Designer', Icon: MannequinIcon,
    subSections: [
      { key: 'designerLibrary', label: 'Library', Icon: MannequinIcon,
        body: 'Draw the parts writers pick from on the base body, make the poses and the expressions, draw the item pictures and keep the list of item kinds, and publish them as tiles.' },
      { key: 'designerHelp', label: 'Help', Icon: HelpIcon,
        body: DESIGNER_HELP },
    ],
  },
]

// Not one of the Section/subSection tiles above: Resources is a single tile, the article/quiz builder
// (admin/resources/ResourcesConsole.tsx) -- real backend persistence, its own Interface > Console >
// Component > Feature tree, not a per-page settings editor.

// The Office's tiles, each drawn with the slot in its title bar where its tabs go.
const OFFICE_TILES: Partial<Record<AuiSubSectionKey, ComponentType<{ host: HTMLElement | null }>>> = {
  officeSite: SiteTile, officeDepartment: DepartmentTile, officeTeam: TeamTile, officeChannel: ChannelTile,
  officeDesk: DeskTile, officeStaff: StaffTile, officeUser: UserTile,
}
function officeTile(key: AuiSubSectionKey, host: HTMLElement | null) {
  const Tile = OFFICE_TILES[key]
  return Tile ? <Tile host={host} /> : null
}

// The space between the tiles of an Admin console and round them, to the console's edge (the user, 2026-11-15).
const AUI_GUTTER = 10

// The consoles in AUI's rail, in order (the tiles below): App.tsx reads which are open, to fold AUI's panel when none is.
export const AUI_CONSOLE_IDS = [...SECTIONS.map(s => s.key), 'resources', 'instructor', 'help']
const CONSOLE_IDS = AUI_CONSOLE_IDS

// `mode` is AUI's size (lib/auiSize.ts): small shows one console with one tile; medium one console with its tiles, or, once
// several consoles are open, each with one tile; max (the default, as in the design system's previews) everything as laid out.
// `barHost` is AUI's rail (the shell round, 2026-12-06): its console tabs are drawn there instead of in a title row of its own.
function AUI({ mode = 'max', barHost }: { mode?: AuiMode; barHost?: HTMLElement | null }) {
  const slots = useRailSlots()
  const [rail, setRail] = useState<HTMLElement | null>(null)
  const consoles = useOneTile('aui', CONSOLE_IDS)
  const single = oneTileEach(mode, consoles.open.length)
  // Each section is a console holding its pages as tiles (their rail is in its title bar). Help is a console of its own, last in the panel's rail,
  // with each section's help under its name (the sections' own Help sub-pages).
  const tiles: AreaTile[] = SECTIONS.map(section => consoleTile(slots, {
    panel: 'aui', id: section.key, title: section.label, Icon: section.Icon, gutter: AUI_GUTTER, single,
    pages: section.subSections.filter(s => s.label !== 'Help').map(page => ({
      id: page.key, label: page.label, Icon: page.Icon,
      // an Office tile's tabs go in its title bar
      titleExtras: OFFICE_TILES[page.key] ? <span ref={slots.ref(`office.${page.key}`)} className="gtRailSlot" />
        : page.key === 'designerLibrary' ? <span ref={slots.ref('designer.tabs')} className="gtRailSlot" /> : undefined,
      children: OFFICE_TILES[page.key] ? officeTile(page.key, slots.host(`office.${page.key}`))
        : page.key === 'dashboardSchedule' ? <RoleSchedule roles={['admin']} label="Admin work" />
        : page.key === 'projectNodePlan' ? <NodePlanPage />
        : page.key === 'projectMyWork' ? <MyWorkPage />
        : page.key === 'projectTimeline' ? <TimelinePage />
        : page.key === 'projectBoard' ? <BoardPage />
        : page.key === 'configPlot' ? <Suspense fallback={null}><PlotPresetsConsole /></Suspense>
        : page.key === 'configMaps' ? <Suspense fallback={null}><MapsConfigConsole /></Suspense>
        : page.key === 'configChannels' ? <Suspense fallback={null}><ChannelsConsole /></Suspense>
        : page.key === 'configSla' ? <SlaPage />
        : page.key === 'designerLibrary' ? <Suspense fallback={null}><DesignerConsole host={slots.host('designer.tabs')} /></Suspense>
        : <p>{page.body}</p>,
    })),
  }))
  tiles.push({
    id: 'resources', title: 'Resources', Icon: InfoIcon,
    children: <Suspense fallback={null}><ResourcesConsole /></Suspense>,
  })
  // The Instructor console is the Learning builder (admin/instructor/InstructorConsole.tsx): the curricula, courses, modules, lessons and what Learning
  // shows, saved through /api/training.
  tiles.push({
    id: 'instructor', title: 'Instructor', Icon: GraduationCapIcon,
    children: <Suspense fallback={null}><InstructorConsole /></Suspense>,
  })
  tiles.push({
    id: 'help', title: 'Help', Icon: HelpIcon,
    children: (
      <HelpTile
        target={HELP_TARGETS.admin}
        fallback={(
          <div className="aUISection">
            {SECTIONS.map(section => (
              <section key={section.key} className="aUIPage" aria-label={`${section.label} help`}>
                <h2>{section.label}</h2>
                {(section.subSections.find(s => s.label === 'Help')?.body ?? '').split('\n\n').map((para, i) => <p key={i}>{para}</p>)}
              </section>
            ))}
          </div>
        )}
      />
    ),
  })

  return (
    <section className="aUI" aria-label="Admin panel">
      <div className="aUIPanel">
        <div className="aUIContent aUIContent--tiles">
          {barHost === undefined && (
            <div className="aUIConsoleTitleRow">
              <h1 className="aUIConsoleTitle">Admin</h1>
              <span ref={setRail} className="gtRailSlot" />
            </div>
          )}
          <TileArea
            gridId="aui" label="Admin panel consoles" bar barHost={barHost === undefined ? rail : barHost} tiles={tiles}
            maximized={mode === 'small' ? consoles.shown : undefined} onFocusTile={consoles.focus}
          />
        </div>
      </div>
    </section>
  )
}

export default AUI
