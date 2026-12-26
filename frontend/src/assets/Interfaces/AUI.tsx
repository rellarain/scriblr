import { ChannelTile, DepartmentTile, DeskTile, SiteTile, StaffTile, TeamTile, UserTile } from './admin/office/OfficeTiles'
import PanelHead, { consoleHelpColumn, usePanelHead, type PanelHeadControl } from '../../shell/PanelHead'
import { BoardPage, ClaimPage, DonePage, NodePlanPage, OutboxPage, TimelinePage } from './admin/plan/PlanPages'
import { SlaPage } from './admin/office/StaffPages'
import InboxSection from './admin/office/inbox/InboxSection'
import AdminSettings, { type RailConsole } from './admin/AdminSettings'
import { InboxMeter, OutboxMeter } from './admin/RailMeter'
import { useAuiCounts } from './admin/auiCounts'
import { moveBefore, shownInRail, useInboxPages, useRailSetup, type InboxPage } from './admin/railSetup'
import HelpTile from '../../components/help/HelpTile'
import { HELP_TARGETS } from '../../channels/helpTargets'
import { Suspense, lazy, useState, type ComponentType, type ReactNode } from 'react'
import {
  LibraryIcon, PeopleIcon, BuildingIcon, BriefcaseIcon, GanttIcon, GlobeIcon, FilterIcon, DeskIcon, ClipboardIcon, UserIcon,
  EnvelopeIcon, ConfigurationIcon, InfoIcon, PlotIcon, MapIcon, GraduationCapIcon, TreeIcon, GridViewIcon, ClockIcon, CheckboxIcon,
  MannequinIcon, OutboxIcon, InboxIcon, GearIcon, BookOpenIcon, type IconProps, OutlineIcon,
} from '../icons'
import TileArea, { type AreaTile } from '../../components/tiles/TileArea'
import { consoleTile, useRailSlots, type ConsolePage } from '../../components/tiles/consoleTiles'
import type { SplitNode } from '../../components/tiles/splitTree'

// The article and quiz builder (and the Markdown renderer behind it) is loaded when Instructor > Resources is opened.
const ResourcesConsole = lazy(() => import('./admin/resources/ResourcesConsole'))
// The Learning builder, loaded when Instructor > Courses is opened.
const InstructorConsole = lazy(() => import('./admin/instructor/InstructorConsole'))
// The plot presets page, loaded when Configuration > Plot is opened.
const PlotPresetsConsole = lazy(() => import('./admin/plot/PlotPresetsConsole'))
const MapsConfigConsole = lazy(() => import('./admin/maps/MapsConfigConsole'))
// The channel list's editor, loaded when Configuration > Channels is opened.
const ChannelsConsole = lazy(() => import('./admin/channels/ChannelsConsole'))
// The dictionary of words, phrases and clauses, loaded when Configuration > Dictionary is opened.
const DictionaryConsole = lazy(() => import('./admin/dictionary/DictionaryConsole'))
// The structure guides the admin offers every writer (the Writer as a desk, D11), loaded when Configuration > Guides is opened.
const GuidesConsole = lazy(() => import('./admin/guides/GuidesConsole'))
// The Designer: the character creator's library (docs/requirements/wui-v1.md, The character creator; roadmap slices C4 and C5), loaded when its console is opened.
// The older character designer was taken out on 2026-12-04; the console came back with C4 as the creator's editor.
const DesignerConsole = lazy(() => import('./admin/creator/DesignerConsole'))

// AUI's consoles, as its rail holds them (the shell round, SH4: shell-v1.md, AUI's rail, from the user's 12/6 drawing): the Outbox (the work
// you claimed or were given) and the Inbox (the work no one has claimed yet, and your finished work) at the top, each a meter; then the
// Office, the Project Plan, the Designer, the Instructor (with Resources in it) and Configuration; the Organizer, which is not on the
// drawing's rail, hidden until it is shown from Settings; and Settings at the rail's foot. The Dashboard folded away: its notifications are
// UUI's, its schedule (admin work) the Clock's Schedule drawer. Each console of pages is a tile holding its pages as tiles (their rail in
// its title bar, 2026-11-15/16); every console has its own Help button.
type AuiConsoleKey = 'outbox' | 'inbox' | 'office' | 'projectPlan' | 'designer' | 'instructor' | 'configuration' | 'organizer' | 'settings'

interface PageDef { key: string; label: string; Icon: ComponentType<IconProps>; body?: string }
interface ConsoleDef { key: AuiConsoleKey; label: string; Icon: ComponentType<IconProps>; help: string; pages: PageDef[] }

// The Office's help: its tiles show no explanations of their own.
const OFFICE_HELP = [
  'The Office has seven tiles. Each lists its parts as tabs in its title bar, and a tile about one of several things (a department, a team, a console, a staff member, a user) has a picker at the top. The open tab and the choice are remembered on this computer. Parts with nothing to show yet say what they will hold.',
  'Site: the departments (add, rename, delete an empty one, and set the director).',
  'Department: its details (name, director and counts), its roster, its schedule (everyone\'s helper time this week or next, as each set it), and its teams (add, rename, delete an empty one, and set the manager).',
  'Team: Assignment sets the roles of its admins on each console; Allotment their helper hours; Schedule their helper time this week or next; Members adds people to the team, takes them off it and sets the manager.',
  'Channel: Helper-checked feedback is Channel Management for the console picked: correct the subject, verb and tone of each message in voting, ask the writer a question or leave staff a comment.',
  'Desk: Voting gives a yes, no or pass with a note on each statement in voting (advice for the planner); Toning sets the tone of each message; Explication what it is about and what should happen. Feedback arrives in the Inbox (at the top of the rail) to be checked first.',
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

const CONSOLES: ConsoleDef[] = [
  {
    key: 'inbox', label: 'Inbox', Icon: InboxIcon,
    help: 'The Inbox: work no one has claimed yet, and your finished work.\n\nFeedback: what writers sent from their Help tiles and helpers from their Outboxes, to check (Check confirms or corrects what each message is about, what should happen and its tone, and puts it into voting in the Office\'s Desk), the verbs writers choose from (Verbs), and Learning\'s disputes waiting for an instructor (Disputes).\n\nTo claim: plan work no one has claimed. Done: the work you finished, to put into use. Claiming, assigning and work orders come with the Admin round. Settings chooses which pages show.',
    pages: [
      { key: 'inboxFeedback', label: 'Feedback', Icon: EnvelopeIcon },
      { key: 'inboxClaim', label: 'To claim', Icon: ClipboardIcon },
      { key: 'inboxDone', label: 'Done', Icon: CheckboxIcon },
    ],
  },
  {
    key: 'office', label: 'Office', Icon: BriefcaseIcon, help: OFFICE_HELP,
    // Seven tiles, each with its parts as tabs in its title bar (the user, 2026-11-16; admin/office/OfficeTiles.tsx).
    pages: [
      { key: 'officeSite', label: 'Site', Icon: GlobeIcon },
      { key: 'officeDepartment', label: 'Department', Icon: BuildingIcon },
      { key: 'officeTeam', label: 'Team', Icon: PeopleIcon },
      { key: 'officeChannel', label: 'Channel', Icon: FilterIcon },
      { key: 'officeDesk', label: 'Desk', Icon: DeskIcon },
      { key: 'officeStaff', label: 'Admin/Helper', Icon: ClipboardIcon },
      { key: 'officeUser', label: 'User', Icon: UserIcon },
    ],
  },
  {
    key: 'projectPlan', label: 'Project Plan', Icon: GanttIcon,
    help: 'Resources and assistance using the Project Plan console here.\n\nPlan: each part of the app, its feedback statements to accept or veto, and its procedures, processes, tasks and routines. Timeline: the dated items as bars. Board: the items by status. Your own work is in the Outbox, and work to claim in the Inbox.',
    pages: [
      { key: 'projectNodePlan', label: 'Plan', Icon: TreeIcon },
      { key: 'projectTimeline', label: 'Timeline', Icon: GanttIcon },
      { key: 'projectBoard', label: 'Board', Icon: GridViewIcon },
    ],
  },
  {
    // The character creator's library (admin/creator/): one tile with tabs in its title bar, its parts, poses, expressions and item pictures (with the list of item kinds).
    key: 'designer', label: 'Designer', Icon: MannequinIcon, help: DESIGNER_HELP,
    pages: [{ key: 'designerLibrary', label: 'Library', Icon: MannequinIcon }],
  },
  {
    // The Learning builder (admin/instructor/), with Resources, the help article and quiz builder, beside it (shell-v1.md: Resources inside Instructor).
    key: 'instructor', label: 'Instructor', Icon: GraduationCapIcon,
    help: "Instructor: the Learning builder. Courses: the curricula, courses, modules, lessons and articles (with their exercises and practice), each course's quiz, test and exam, and Figures: the open course's question statistics, progress and qualified helpers.\n\nResources: the help articles and quizzes the Help of every console shows, written in the article and quiz builder.",
    pages: [
      { key: 'instructorCourses', label: 'Courses', Icon: GraduationCapIcon },
      { key: 'instructorResources', label: 'Resources', Icon: InfoIcon },
    ],
  },
  {
    key: 'configuration', label: 'Configuration', Icon: ConfigurationIcon,
    help: 'Resources and assistance using the Configuration console here.',
    pages: [
      { key: 'configOverview', label: 'Overview', Icon: ConfigurationIcon, body: 'Site-wide configuration settings will live here.' },
      { key: 'configPlot', label: 'Plot', Icon: PlotIcon },
      { key: 'configMaps', label: 'Maps', Icon: MapIcon },
      { key: 'configChannels', label: 'Channels', Icon: TreeIcon },
      { key: 'configSla', label: 'SLA', Icon: ClockIcon },
      { key: 'configDictionary', label: 'Dictionary', Icon: BookOpenIcon },
      { key: 'configGuides', label: 'Guides', Icon: OutlineIcon },
    ],
  },
  {
    key: 'organizer', label: 'Organizer', Icon: LibraryIcon, help: 'Resources and assistance using the Organizer console here.',
    pages: [{ key: 'bookclubManagement', label: 'Bookclub Management', Icon: LibraryIcon, body: 'Manage bookclubs here.' }],
  },
]

const OUTBOX_HELP = 'The Outbox: the work you claimed or were given (Mine), and work that came up to you because it is late under its SLA (Came up to me). Its meter counts them, the late ones in the alert colour.'
const PANEL_HELP = "The Admin panel: its consoles open from the rail, one to a column. Its Settings: the rail's side, which consoles it shows and in what order, the panel's width, and which pages the Inbox shows and counts."

// The consoles in AUI's rail, in their first order: App.tsx keeps which are open (one to a column of the panel) and which the rail shows
// (railSetup.ts). Settings is the panel header's (the shell's round 2, SR5: shell/PanelHead.tsx), not a console.
export const AUI_CONSOLE_IDS: AuiConsoleKey[] = ['outbox', 'inbox', 'office', 'projectPlan', 'designer', 'instructor', 'configuration', 'organizer']
// The consoles Settings can show, hide and move: all of them.
export const AUI_RAIL_IDS = AUI_CONSOLE_IDS

// The Office's tiles, each drawn with the slot in its title bar where its tabs go.
const OFFICE_TILES: Partial<Record<string, ComponentType<{ host: HTMLElement | null }>>> = {
  officeSite: SiteTile, officeDepartment: DepartmentTile, officeTeam: TeamTile, officeChannel: ChannelTile,
  officeDesk: DeskTile, officeStaff: StaffTile, officeUser: UserTile,
}

// Which Inbox page each of its pages is (railSetup.ts INBOX_PAGES, its filters).
const INBOX_PAGE: Record<string, InboxPage> = { inboxFeedback: 'feedback', inboxClaim: 'claim', inboxDone: 'done' }

// The space between the tiles of an Admin console and round them, to the console's edge (the user, 2026-11-15).
const AUI_GUTTER = 10

// A row of the given consoles, so those open sit side by side, one to a column.
function rowOf(ids: string[]): SplitNode {
  return ids.slice(0, -1).reduceRight<SplitNode>((rest, id, i) => ({ dir: 'row', ratio: 1 / (ids.length - i), a: { id }, b: rest }), { id: ids[ids.length - 1] })
}
const ROW = rowOf(AUI_CONSOLE_IDS)

function consoleHelp(text: string) {
  return (
    <HelpTile
      target={HELP_TARGETS.admin}
      fallback={<div className="aUISection aUIPage">{text.split('\n\n').map((para, i) => <p key={i}>{para}</p>)}</div>}
    />
  )
}

// `consoles` are the consoles open and how to open and close them (App.tsx keeps them, one to a column of the panel); without it AUI keeps them
// itself (the design system's previews). `single` holds each console to one of its tiles (a console under two columns wide). `barHost` is
// AUI's rail (the shell round, 2026-12-06): its console tabs are drawn there instead of in a title row of its own.
function AUI({ consoles, single = false, barHost, head }: {
  consoles?: { open: readonly string[]; set: (id: string, open: boolean) => void }
  single?: boolean
  barHost?: HTMLElement | null
  // The panel's header (its help and settings, SR5): App.tsx keeps it; without it AUI keeps its own (the previews).
  head?: PanelHeadControl
}) {
  const ownHead = usePanelHead('aui.local')
  const panelHead = head ?? ownHead
  const slots = useRailSlots()
  const [rail, setRail] = useState<HTMLElement | null>(null)
  const [setup, changeSetup] = useRailSetup(AUI_RAIL_IDS)
  const [inboxPages] = useInboxPages()
  const counts = useAuiCounts()
  const close = consoles ? (id: string) => () => consoles.set(id, false) : () => undefined

  function pageBody(page: PageDef): ReactNode {
    const OfficeTile = OFFICE_TILES[page.key]
    if (OfficeTile) return <OfficeTile host={slots.host(`office.${page.key}`)} />
    return page.key === 'inboxFeedback' ? <InboxSection />
      : page.key === 'inboxClaim' ? <ClaimPage />
      : page.key === 'inboxDone' ? <DonePage />
      : page.key === 'projectNodePlan' ? <NodePlanPage />
      : page.key === 'projectTimeline' ? <TimelinePage />
      : page.key === 'projectBoard' ? <BoardPage />
      : page.key === 'instructorCourses' ? <Suspense fallback={null}><InstructorConsole /></Suspense>
      : page.key === 'instructorResources' ? <Suspense fallback={null}><ResourcesConsole /></Suspense>
      : page.key === 'configPlot' ? <Suspense fallback={null}><PlotPresetsConsole /></Suspense>
      : page.key === 'configMaps' ? <Suspense fallback={null}><MapsConfigConsole /></Suspense>
      : page.key === 'configChannels' ? <Suspense fallback={null}><ChannelsConsole /></Suspense>
      : page.key === 'configSla' ? <SlaPage />
      : page.key === 'configDictionary' ? <Suspense fallback={null}><DictionaryConsole /></Suspense>
      : page.key === 'configGuides' ? <Suspense fallback={null}><GuidesConsole /></Suspense>
      : page.key === 'designerLibrary' ? <Suspense fallback={null}><DesignerConsole host={slots.host('designer.tabs')} /></Suspense>
      : <p>{page.body}</p>
  }

  const pagesOf = (c: ConsoleDef): ConsolePage[] => c.pages
    .filter(p => c.key !== 'inbox' || inboxPages.includes(INBOX_PAGE[p.key]))
    .map(page => ({
      id: page.key, label: page.label, Icon: page.Icon, children: pageBody(page),
      // an Office tile's tabs, and the Designer's, go in its title bar
      titleExtras: OFFICE_TILES[page.key] ? <span ref={slots.ref(`office.${page.key}`)} className="gtRailSlot" />
        : page.key === 'designerLibrary' ? <span ref={slots.ref('designer.tabs')} className="gtRailSlot" /> : undefined,
    }))

  const outboxLabel = `Outbox, your work: ${counts.cameUp + counts.mine}${counts.late ? `, ${counts.late} late` : ''}`
  const inboxCount = (inboxPages.includes('feedback') ? counts.toCheck + counts.disputes : 0) + (inboxPages.includes('claim') ? counts.toClaim : 0)
  const inboxLabel = `Inbox: ${inboxCount} not claimed`
  const byKey = new Map<string, AreaTile>()
  byKey.set('outbox', { id: 'outbox', title: 'Outbox', Icon: OutboxIcon, rail: { label: outboxLabel, Icon: OutboxMeter, tall: true }, help: consoleHelp(OUTBOX_HELP), onClose: close('outbox'), children: <OutboxPage /> })
  for (const c of CONSOLES) {
    const tile = consoleTile(slots, { panel: 'aui', id: c.key, title: c.label, Icon: c.Icon, gutter: AUI_GUTTER, single, help: consoleHelp(c.help), onClose: close(c.key), pages: pagesOf(c) })
    byKey.set(c.key, c.key === 'inbox' ? { ...tile, rail: { label: inboxLabel, Icon: InboxMeter, tall: true } } : tile)
  }
  const railConsoles: RailConsole[] = AUI_RAIL_IDS.map(id => ({
    id, label: id === 'outbox' ? 'Outbox' : CONSOLES.find(c => c.key === id)!.label, Icon: id === 'outbox' ? OutboxIcon : id === 'inbox' ? InboxIcon : CONSOLES.find(c => c.key === id)!.Icon,
  }))
  // In the rail's order, without those hidden.
  const tiles = shownInRail(setup).map(id => byKey.get(id)!).filter(Boolean)
  const ids = tiles.map(t => t.id)
  // A console's Help opens in the panel's column (PC3), while the console is open.
  const helpColumn = consoleHelpColumn(panelHead)
  const helped = tiles.find(t => t.id === helpColumn.open && (!consoles || consoles.open.includes(t.id)))

  return (
    <section className="aUI" aria-label="Admin panel">
      <div className="aUIPanel">
        <div className="aUIContent aUIContent--tiles">
          <PanelHead
            name="Admin" head={panelHead} empty={consoles !== undefined && consoles.open.length === 0}
            extra={barHost === undefined ? <span ref={setRail} className="gtRailSlot" /> : undefined}
            settings={<AdminSettings consoles={railConsoles} />} help={consoleHelp(PANEL_HELP)} consoleHelp={helped && { title: helped.title, body: helped.help }}
          >
            <TileArea
              gridId="aui.panel" label="Admin panel consoles" bar barHost={barHost === undefined ? rail : barHost} tiles={tiles} defaultTree={consoles ? ROW : undefined} columns={consoles ? 'row' : 'auto'}
              minimized={consoles ? ids.filter(id => !consoles.open.includes(id)) : undefined}
              onMinimizedChange={consoles ? (id, minimized) => consoles.set(id, !minimized) : undefined}
              onReorderTabs={(id, beforeId) => changeSetup(s => moveBefore(s, id, beforeId))} helpColumn={helpColumn}
            />
          </PanelHead>
        </div>
      </div>
    </section>
  )
}

export default AUI
