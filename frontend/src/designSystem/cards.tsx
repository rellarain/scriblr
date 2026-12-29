import { useEffect, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react'
import ScheduleTile from '../schedule/global/ScheduleTile'
import { requestTimeline } from '../schedule/global/openRequest'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'
import RUI from '../assets/Interfaces/RUI'
import LUI from '../assets/Interfaces/LUI'
import { DESK, openArticle, openCourse, openLesson, openModule, type LearningPath } from '../assets/Interfaces/learning/learningPath'
import { BorrowDialog, PlanDialog } from '../assets/Interfaces/reader/ReaderDialogs'
import { ReviewDialog } from '../assets/Interfaces/reader/ReviewDialog'
import type { ReaderCtx } from '../assets/Interfaces/reader/readerContext'
import { loadReader, useReader } from '../assets/Interfaces/reader/readerStore'
import * as Icons from '../assets/icons'
import { ReactionHeartIcon, type IconProps } from '../assets/icons'
import TileArea from '../components/tiles/TileArea'
import { useRailSlots } from '../components/tiles/consoleTiles'
import { useContainerSize } from '../components/tiles/useContainerWidth'
import { SaveCluster } from '../components/SaveCluster'
import { ColorRange } from '../components/ColorRange'
import HueSlider from '../assets/Interfaces/writer/HueSlider'
import { clampHueToWindow, fillColorCss } from '../theme/bookColors'
import Bookcase from '../assets/Interfaces/writer/bookcase/Bookcase'
import type { LeftTab, RightTab } from '../assets/Interfaces/writer/desk/deskLayout'
import OpenShelf from '../assets/Interfaces/writer/bookcase/OpenShelf'
import { NO_BARS } from '../assets/Interfaces/writer/bookcase/shelfBars'
import BookScope from '../assets/Interfaces/writer/BookScope'
import PlotPresetsConsole from '../assets/Interfaces/admin/plot/PlotPresetsConsole'
import MapsConfigConsole from '../assets/Interfaces/admin/maps/MapsConfigConsole'
import DesignerConsole from '../assets/Interfaces/admin/creator/DesignerConsole'
import ChannelsConsole from '../assets/Interfaces/admin/channels/ChannelsConsole'
import { ChannelManagementPage, VotingPage } from '../assets/Interfaces/admin/office/StatementPages'
import InboxSection from '../assets/Interfaces/admin/office/inbox/InboxSection'
import ChatsSection from '../assets/Interfaces/helper/ChatsSection'
import QueueSection from '../assets/Interfaces/helper/QueueSection'
import SettingsSection from '../assets/Interfaces/helper/SettingsSection'
import { useHelperChats } from '../assets/Interfaces/helper/useHelperChats'
import { BoardPage, MyWorkPage, NodePlanPage, TimelinePage } from '../assets/Interfaces/admin/plan/PlanPages'
import { AllotmentPage, DepartmentsPage, HirePage, RosterPage, SlaPage } from '../assets/Interfaces/admin/office/StaffPages'
import { ChannelTile, DepartmentTile, DeskTile, SiteTile, StaffTile, TeamTile, UserTile } from '../assets/Interfaces/admin/office/OfficeTiles'
import UserNotifications from '../assets/Interfaces/user/UserNotifications'
import HelpTile from '../components/help/HelpTile'
import { HELP_TARGETS } from '../channels/helpTargets'
import InstructorConsole from '../assets/Interfaces/admin/instructor/InstructorConsole'
import CharactersConsole from '../assets/Interfaces/writer/characters/CharactersConsole'
import ItemsConsole from '../assets/Interfaces/writer/items/ItemsConsole'
import MapsConsole from '../assets/Interfaces/writer/maps/MapsConsole'
import { shelfGroups } from '../assets/Interfaces/writer/outlineTree'
import { Shelf } from '../assets/Interfaces/writer/Shelf'
import SplitArea from '../assets/Interfaces/writer/SplitArea'
import { useWriterWorkspace, type WriterWorkspace } from '../assets/Interfaces/writer/useWriterWorkspace'
import { setKv, setTheme as setAccountTheme } from '../settings/settingsStore'
import LevelPanel from '../assets/Interfaces/writer/levels/LevelPanel'
import { defaultProjectHue } from '../assets/Interfaces/writer/levelHues'
import { useThemeState } from '../theme/useTheme'
import SkyToggle from '../theme/SkyToggle'
import ThemeSettingsPanel from '../theme/ThemeSettingsPanel'
import { CARD_META } from './cardMeta'
import type { CreatorBodySliders, CreatorLook, OutlineNode, PlotNode } from '../api/types'
import { seedCharacters } from './mockCharacters'
import { syncSheets } from '../assets/Interfaces/writer/characters/sheet/sync'
import { fieldId as sheetField } from '../assets/Interfaces/writer/characters/sheet/areas'
import { storyPoints } from '../assets/Interfaces/writer/characters/story'
import { CreatorArt } from '../assets/Interfaces/writer/characters/creator/CreatorArt'
import { AVERAGE_BODY } from '../assets/Interfaces/writer/characters/creator/figure'
import { starterItems, starterLibrary } from '../assets/Interfaces/writer/characters/creator/starterSet'
import { ItemArt } from '../assets/Interfaces/writer/characters/creator/ItemArt'
import { renderLook } from '../assets/Interfaces/writer/characters/creator/render'
import MarkupCard from './MarkupCard'
import { FIXTURE_IDS, FIXTURE_PROJECT_ID, createMockBackend, installMockBackend, previewTheme } from './mockBackend'
import type { CardDef } from './Preview'

// The design system's cards: each one a real part of the app, run against the pretend backend (mockBackend.ts). The labels are the app's
// own; the text inside fields, cards and notes is lorem ipsum.

// ---------------------------------------------------------------- the Writer

// The real Writer, as the bookcase or with its project open over it.
function PreviewBookcase({ open }: { open: boolean }) {
  const w = useWriterWorkspace()
  const opened = useRef(false)
  useEffect(() => {
    if (!open || opened.current || w.projects.length === 0) return
    opened.current = true
    void w.openProject(FIXTURE_PROJECT_ID, FIXTURE_IDS.chapter)
  })
  return <Bookcase w={w} />
}

// The global Schedule's tile (roadmap GS9), as it stands in the bookcase: wide with no project open (the schedule or the timeline in focus), or a
// column beside the open project.
const SCHEDULE_PROJECTS = [{ id: FIXTURE_PROJECT_ID, title: 'Lorem ipsum project', hue: 210 }]
function GlobalScheduleCard({ view }: { view: string }) {
  const column = view === 'column'
  useEffect(() => { if (view === 'timeline') requestTimeline() }, [view])
  return (
    <div className="bk bkStill" style={{ position: 'relative', height: '100%' }}>
      <section className="bkCase" style={{ left: 0, top: 0, width: column ? 360 : '100%', height: '100%' }} aria-label="Schedule">
        <ScheduleTile projects={SCHEDULE_PROJECTS} open={column ? FIXTURE_PROJECT_ID : null} />
      </section>
    </div>
  )
}

// An open project's desk: the shelf of the real Writer with the tabs given on its two sides, on what the view is about.
interface TileView { left?: LeftTab; right?: RightTab; pick?: string; plot?: string; kv?: Record<string, unknown>; press?: string }
function ShelfCardBody({ w, at }: { w: WriterWorkspace; at: TileView }) {
  const [ref, size] = useContainerSize<HTMLDivElement>({ width: 1180, height: 700 })
  const box = useRef<HTMLDivElement>(null)
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    if (at.pick) w.pickOutline(at.pick)
    if (at.plot) w.focusPlotNode(at.plot)
    if (at.press) box.current?.querySelector<HTMLElement>(at.press)?.click()
  })
  const style = { left: 0, top: 0, width: size.width, height: size.height, '--wr-level-fill': fillColorCss(w.projectHue) } as CSSProperties
  return (
    <div ref={ref} className="bk bkStill">
      <BookScope code={w.projectHue} flow>
        <section ref={box as never} className="bkShelf bkShelf--open wrLevel" style={style} aria-label="Lorem ipsum project">
          <OpenShelf w={w} width={size.width} height={size.height} pen="" bars={w.shelfBars[FIXTURE_PROJECT_ID] ?? NO_BARS} onClose={() => {}} onQuiet={() => {}} />
        </section>
      </BookScope>
    </div>
  )
}
function TileCard({ at }: { at: TileView }) {
  // The desk's tabs are there before the shelf reads them.
  const ready = useRef(false)
  if (!ready.current) {
    ready.current = true
    setKv(`scriblr.writer.desk.layout.${FIXTURE_PROJECT_ID}`, { left: at.left ?? 'outline', right: at.right ?? 'plot' })
    for (const [key, value] of Object.entries(at.kv ?? {})) setKv(key, value)
  }
  return <WithWorkspace>{w => <ShelfCardBody w={w} at={at} />}</WithWorkspace>
}

// Something that needs the Writer's workspace, shown once the project has opened.
function WithWorkspace({ children }: { children: (w: WriterWorkspace) => ReactNode }) {
  const w = useWriterWorkspace()
  const latest = useRef(w)
  latest.current = w
  const opened = useRef(false)
  useEffect(() => {
    const s = latest.current
    if (!opened.current && s.projects.length > 0) { opened.current = true; void s.openProject(FIXTURE_PROJECT_ID, FIXTURE_IDS.book) }
  })
  return w.hasOpenProject && w.outlineNodes.length > 0 ? <>{children(w)}</> : <p className="wrMuted">Loading…</p>
}

// ---------------------------------------------------------------- static cards

// A level panel (the real LevelPanel) to hold a static card: in the app theme's own colour, or in a hue.
function LevelFrame({ level, title, hue, children }: { level: 'dash' | 'project' | 'outline'; title: string; hue?: 'project' | number; children: ReactNode }) {
  const { settings, activeZone } = useThemeState()
  const themeHue = settings.zones[activeZone].palette.theme.h
  const code = hue === 'project' ? defaultProjectHue(themeHue) : hue
  return (
    <LevelPanel level={level} size="max" title={title} hue={code} onPromote={() => {}} onSetSize={() => {}}>
      <div className="wrTabPane">{children}</div>
    </LevelPanel>
  )
}

const TILES = [
  { id: 'schedule', title: 'Agenda', Icon: Icons.CalendarIcon },
  { id: 'checklist', title: 'Checklist', Icon: Icons.CheckboxIcon },
  { id: 'analytics', title: 'Analytics', Icon: Icons.BarChartIcon },
  { id: 'scratchpad', title: 'Scratchpad', Icon: Icons.PencilIcon },
  { id: 'help', title: 'Help', Icon: Icons.HelpIcon },
]
const LOREM = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore.'

function SplitGridCard() {
  return (
    <LevelFrame level="dash" title="Tiles on a split grid">
      <SplitArea
        gridId="design-system.split" label="Tiles" bar
        tiles={TILES.map(t => ({ ...t, children: <p className="wrMuted" style={{ opacity: 0.9 }}>{LOREM}</p> }))}
      />
    </LevelFrame>
  )
}

function ControlsCard() {
  const [seg, setSeg] = useState<'draft' | 'preview'>('draft')
  return (
    <LevelFrame level="project" title="Buttons, inputs and alerts" hue="project">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <span className="wrLabel">Buttons</span>
        <div className="wrChipRow">
          <button type="button" className="wrSmallBtn">Small button</button>
          <button type="button" className="wrSmallBtn wrSmallBtn--accent">Accent button</button>
          <button type="button" className="wrSmallBtn" disabled>Disabled</button>
          <button type="button" className="wrIconBtn" aria-label="Write"><Icons.PencilIcon size={16} /></button>
          <span className="wrTabBar"><button type="button" className="wrTabBtn wrTabBtn--on" aria-label="Schedule"><Icons.CalendarIcon size={18} /></button><button type="button" className="wrTabBtn" aria-label="Checklist"><Icons.CheckboxIcon size={18} /></button></span>
          <span className="wrSegmented" role="group" aria-label="Chapter view">
            <button type="button" className={seg === 'draft' ? 'wrSegBtn wrSegBtn--active' : 'wrSegBtn'} onClick={() => setSeg('draft')}><Icons.PencilIcon size={16} /><span className="wrSegLabel">Draft</span></button>
            <button type="button" className={seg === 'preview' ? 'wrSegBtn wrSegBtn--active' : 'wrSegBtn'} onClick={() => setSeg('preview')}><Icons.EyeIcon size={16} /><span className="wrSegLabel">Preview</span></button>
          </span>
        </div>
        <span className="wrLabel">Inputs</span>
        {/* A plain field is drawn in the ink, on a surface (an editor's tab); on a level's own fill the app dresses it as the level's recess. */}
        <div className="wrTabPane wrTabPane--surface" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <input className="wrField" aria-label="Field" placeholder="Field placeholder" defaultValue="" />
          <textarea className="wrField" aria-label="Notes" rows={2} defaultValue={LOREM} />
        </div>
        <div className="wrChipRow"><span className="wrChip">Chip lorem</span><span className="wrChip wrChip--small">Chip ipsum</span></div>
        <span className="wrLabel">Alerts and hints</span>
        <p className="wrError">Save failed. Lorem ipsum dolor sit amet.</p>
        <p className="wrHint">Hint text: lorem ipsum dolor sit amet.</p>
        <p className="wrMuted">Muted text: lorem ipsum dolor sit amet.</p>
        <span className="wrLabel">Save, undo, redo and autosave</span>
        <div className="wrSaveDemo">
          <SaveCluster status={{ state: 'saved', dirty: false, saving: false, error: undefined, lastSavedAt: Date.UTC(2026, 0, 15, 15, 42) }} onSave={() => {}} buttonClassName="wrSmallBtn" />
          <SaveCluster
            status={{ state: 'unsaved', dirty: true, saving: false, error: undefined, lastSavedAt: null }} onSave={() => {}} buttonClassName="wrSmallBtn"
            history={{ canUndo: true, canRedo: true, onUndo: () => {}, onRedo: () => {} }}
            autosave={{ mode: 300, onChange: () => {}, nextSaveAt: Date.now() + 150_000, wait: 300_000 }}
          />
        </div>
      </div>
    </LevelFrame>
  )
}

// One colour in the hue card: its own hue, the range it chose and whether it inherits.
interface DemoHue { hue: number; range: number; inherit: boolean }

function HueCard() {
  const app = 300
  const [project, setProject] = useState<DemoHue>({ hue: 200, range: 180, inherit: false })
  const [book, setBook] = useState<DemoHue>({ hue: 230, range: 90, inherit: false })
  const [arc, setArc] = useState<DemoHue>({ hue: 260, range: 60, inherit: true })
  const [chapter, setChapter] = useState<DemoHue>({ hue: 280, range: 30, inherit: false })
  const [theme, setTheme] = useState(120)
  const shown = (v: DemoHue, centre: number) => (v.inherit ? centre : v.hue)
  const projectHue = shown(project, app)
  const bookHue = shown(book, projectHue)
  const arcHue = shown(arc, bookHue)
  // A colour in the card: the hue it shows, its range (held to the parent's: `max`), the Inherit toggle and the range button.
  const row = (label: string, v: DemoHue, set: (next: DemoHue) => void, centre: number, max: number) => (
    <HueSlider
      label={label} hue={shown(v, centre)} centre={centre} range={Math.min(v.range, max)} maxRange={max} inherit={v.inherit}
      onChange={hue => set({ ...v, hue, inherit: false })}
      onRange={range => set({ ...v, range, hue: clampHueToWindow(centre, shown(v, centre), range), inherit: range >= 360 ? false : v.inherit })}
      onInherit={on => set({ ...v, hue: on ? v.hue : centre, inherit: on })}
    />
  )
  return (
    <LevelFrame level="outline" title="Hue slider and colour range" hue={bookHue}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <span className="wrLabel">The project, measured from the app theme's hue ({app}°): up to 180° either side</span>
        {row('Project colour', project, setProject, app, 360)}
        <span className="wrLabel">A book, within 90° of the project (its range goes up to 180°, the project's)</span>
        {row('Book colour', book, setBook, projectHue, project.range)}
        <span className="wrLabel">An arc that inherits its book's colour: no thumb</span>
        {row('Arc colour', arc, setArc, bookHue, Math.min(book.range, project.range))}
        <span className="wrLabel">A chapter, within 30° of its arc</span>
        {row('Chapter colour', chapter, setChapter, arcHue, Math.min(arc.range, book.range, project.range))}
        <span className="wrLabel">Colour range (the theme editor: hue 0 to 360)</span>
        <ColorRange label="Hue" value={theme} onChange={setTheme} sat={30} light={50} />
      </div>
    </LevelFrame>
  )
}

const bar = (done: number, total: number) => ({ done, total })
// Sample bars for the shelf card: one book part-way, one barely begun, with the second book's planning complete.
const SHELF_PROGRESS = {
  [FIXTURE_IDS.book]: { plotting: bar(3, 4), outlining: bar(5, 5), planning: bar(2, 4), assignment: bar(6, 12), revision: bar(1, 5), published: bar(0, 5), words: bar(42000, 80000) },
  [FIXTURE_IDS.otherBook]: { plotting: bar(1, 4), outlining: bar(2, 5), planning: bar(4, 4), assignment: bar(0, 0), revision: bar(0, 0), published: bar(0, 0), words: bar(3000, 60000) },
}

function ShelfCard() {
  const nodes = [...createMockBackend().projects.values()][0].outline.nodes
  const [active, setActive] = useState<string | null>(FIXTURE_IDS.book)
  return (
    <LevelFrame level="dash" title="Book shelf">
      {/* The board as the app shows it: in a project's tile (the small shelves on All Interfaces), which is a level's fill with the level's ink. Bare on a
          level's body its name took the zone's ink, dark by dawn and day. */}
      <div className="wrProjectTile" style={{ '--wr-fill': fillColorCss('var(--color-theme-h)') } as CSSProperties}>
        <Shelf label="Lorem ipsum project" meta="2 books" groups={shelfGroups(nodes)} progress={SHELF_PROGRESS} activeBookId={active} onOpenBook={setActive} onOpen={() => {}} />
      </div>
    </LevelFrame>
  )
}

// The plot presets page as it sits in the admin panel (Configuration > Plot), or the Plot tile's tree with its "+ Category" and "+ Preset" buttons (press
// + Preset to see the list), which offers the presets published on the page.
function PlotPresetsCard({ view }: { view: string }) {
  if (view === 'tree') return <TileCard at={{ right: 'plot' }} />
  return (
    <div className="aUI" style={{ position: 'relative', width: '100%', height: '100%', flex: '0 0 auto', ['--aui-w' as string]: '100%' }}>
      <div className="aUIPanel shellScope shellScope--a1" style={{ height: '100%', overflow: 'auto', boxSizing: 'border-box', padding: 14 }}>
        <PlotPresetsConsole />
      </div>
    </div>
  )
}

// The Instructor console as it sits in the admin panel, against the pretend Learning API.
function InstructorCard() {
  return (
    <div className="aUI" style={{ position: 'relative', width: '100%', height: '100%', flex: '0 0 auto', ['--aui-w' as string]: '100%' }}>
      <div className="aUIPanel shellScope shellScope--a1" style={{ height: '100%', overflow: 'auto', boxSizing: 'border-box', padding: 14 }}>
        <InstructorConsole />
      </div>
    </div>
  )
}

// The Maps console as it sits in the Project level's Maps tab (on the tab's surface), against the pretend Maps API.
// Admin > Configuration > Maps as it sits in the admin panel: the Biomes and Shapes tabs, against the pretend biomes and shapes APIs.
// Admin > Configuration > Channels as it sits in the admin panel, against the pretend channel list.
function ChannelsCard() {
  return (
    <div className="aUI" style={{ position: 'relative', width: '100%', height: '100%', flex: '0 0 auto', ['--aui-w' as string]: '100%' }}>
      <div className="aUIPanel shellScope shellScope--a1" style={{ height: '100%', overflow: 'hidden', boxSizing: 'border-box', padding: 14 }}>
        <ChannelsConsole />
      </div>
    </div>
  )
}

// The feedback pipeline, one screen per view, all on the same pretend store (mockFeedback.ts): what is sent in the Help tile shows
// up in the Inbox, a checked message in Voting, a question asked in the Inbox under the writer's Notifications.
const FEEDBACK_VIEWS = [{ id: 'help', label: 'Help tile' }, { id: 'conversation', label: 'Helper chat' }, { id: 'queue', label: 'Queue console' }, { id: 'schedule', label: 'Helper schedule' }, { id: 'inbox', label: 'Inbox' }, { id: 'voting', label: 'Voting' }, { id: 'channels', label: 'Channel Management' }, { id: 'notifications', label: 'Notifications' }]
// The Helper panel's Conversation on the chat already in progress in the pretend store (chat-2, Dana's).
function HelperChatCard() {
  const helper = useHelperChats()
  const { selectChat } = helper
  useEffect(() => { selectChat('chat-2') }, [selectChat])
  return <div className="hUI shellScope shellScope--a2" style={{ position: 'relative', width: 'min(300px, 100%)', height: '100%' }}><div className="hUIMain" style={{ height: '100%', display: 'flex', padding: 12 }}>{helper.selectedChatId ? <ChatsSection helper={helper} /> : null}</div></div>
}

// Helper > Settings as the owner (universal access), who has 30 helper hours a week.
function ScheduleCard() {
  return <div className="hUI shellScope shellScope--a2" style={{ position: 'relative', width: 'min(300px, 100%)', height: '100%' }}><div className="hUIMain" style={{ height: '100%', display: 'flex' }}><SettingsSection /></div></div>
}

function FeedbackCard({ view }: { view: string }) {
  const pane = (cls: string, width: string, child: ReactNode) => (
    <div className={cls} style={{ position: 'relative', width, height: '100%', flex: '0 0 auto', ['--aui-w' as string]: '100%' }}>
      <div className={`${cls}Panel`} style={{ height: '100%', overflow: 'hidden', boxSizing: 'border-box', padding: 14, display: 'flex', flexDirection: 'column' }}>{child}</div>
    </div>
  )
  if (view === 'help') return pane('aUI', 'min(380px, 100%)', <HelpTile target={HELP_TARGETS.writerDraft} fallback="Resources and assistance using the Draft console here." />)
  if (view === 'conversation') return <HelperChatCard />
  if (view === 'queue') return <div className="hUI shellScope shellScope--a2" style={{ position: 'relative', width: 'min(300px, 100%)', height: '100%' }}><div className="hUIMain" style={{ height: '100%', display: 'flex' }}><QueueSection /></div></div>
  if (view === 'schedule') return <ScheduleCard />
  if (view === 'inbox') return pane('aUI', 'min(520px, 100%)', <InboxSection />)
  if (view === 'voting') return pane('aUI', '100%', <VotingPage />)
  if (view === 'channels') return pane('aUI', '100%', <ChannelManagementPage />)
  return pane('aUI', 'min(520px, 100%)', <UserNotifications />)
}

// The Project Plan's four pages on the same pretend store as the feedback card (mockFeedback.ts).
const PLAN_VIEWS = [{ id: 'plan', label: 'Plan' }, { id: 'mine', label: 'My work' }, { id: 'timeline', label: 'Timeline' }, { id: 'board', label: 'Board' }]
function ProjectPlanCard({ view }: { view: string }) {
  const page = view === 'mine' ? <MyWorkPage /> : view === 'timeline' ? <TimelinePage /> : view === 'board' ? <BoardPage /> : <NodePlanPage />
  return (
    <div className="aUI" style={{ position: 'relative', width: '100%', height: '100%', flex: '0 0 auto', ['--aui-w' as string]: '100%' }}>
      <div className="aUIPanel shellScope shellScope--a1" style={{ height: '100%', overflow: 'hidden', boxSizing: 'border-box', padding: 14, display: 'flex', flexDirection: 'column', containerType: 'inline-size' }}>{page}</div>
    </div>
  )
}

// The staff pages on the shared pretend store (mockFeedback.ts).
const STAFF_VIEWS = [{ id: 'roster', label: 'Roster' }, { id: 'details', label: 'Departments' }, { id: 'allotment', label: 'Allotment' }, { id: 'hire', label: 'Hire/Term' }, { id: 'sla', label: 'SLA' }]
function StaffCard({ view }: { view: string }) {
  const page = view === 'details' ? <DepartmentsPage /> : view === 'allotment' ? <AllotmentPage /> : view === 'hire' ? <HirePage /> : view === 'sla' ? <SlaPage /> : <RosterPage />
  return (
    <div className="aUI" style={{ position: 'relative', width: '100%', height: '100%', flex: '0 0 auto', ['--aui-w' as string]: '100%' }}>
      <div className="aUIPanel shellScope shellScope--a1" style={{ height: '100%', overflow: 'hidden', boxSizing: 'border-box', padding: 14, display: 'flex', flexDirection: 'column' }}>{page}</div>
    </div>
  )
}

// The Office's tiles, one at a time, each in a tile of its own with its tabs in the title bar, on the shared pretend store (mockFeedback.ts).
const OFFICE_VIEWS = [
  { id: 'site', label: 'Site' }, { id: 'department', label: 'Department' }, { id: 'team', label: 'Team' }, { id: 'channel', label: 'Channel' },
  { id: 'desk', label: 'Desk' }, { id: 'staff', label: 'Admin/Helper' }, { id: 'user', label: 'User' },
]
const OFFICE_CARD: Record<string, [ComponentType<{ host: HTMLElement | null }>, ComponentType<IconProps>]> = {
  site: [SiteTile, Icons.GlobeIcon], department: [DepartmentTile, Icons.BuildingIcon], team: [TeamTile, Icons.PeopleIcon], channel: [ChannelTile, Icons.FilterIcon],
  desk: [DeskTile, Icons.DeskIcon], staff: [StaffTile, Icons.ClipboardIcon], user: [UserTile, Icons.UserIcon],
}
function OfficeCard({ view }: { view: string }) {
  const slots = useRailSlots()
  const [Tile, Icon] = OFFICE_CARD[view] ?? OFFICE_CARD.desk
  const title = OFFICE_VIEWS.find(v => v.id === view)?.label ?? 'Desk'
  return (
    <div className="aUI" style={{ position: 'relative', width: '100%', height: '100%', flex: '0 0 auto', ['--aui-w' as string]: '100%' }}>
      <div className="aUIPanel shellScope shellScope--a1" style={{ height: '100%', overflow: 'hidden', boxSizing: 'border-box', padding: 14, display: 'flex', flexDirection: 'column' }}>
        <TileArea
          gridId={`ds.office.${view}`} label="Office tiles"
          tiles={[{ id: view, title, Icon, titleExtras: <span ref={slots.ref(view)} className="gtRailSlot" />, children: <Tile host={slots.host(view)} />, className: 'gtTile--even' }]}
        />
      </div>
    </div>
  )
}

function MapBiomesCard() {
  return (
    <div className="aUI" style={{ position: 'relative', width: '100%', height: '100%', flex: '0 0 auto', ['--aui-w' as string]: '100%' }}>
      <div className="aUIPanel shellScope shellScope--a1" style={{ height: '100%', overflow: 'auto', boxSizing: 'border-box', padding: 14 }}>
        <MapsConfigConsole />
      </div>
    </div>
  )
}

// Admin > Designer: the Parts tab opened on the blazer (changed since it was published: its shadows have names), the Poses tab, the Expressions tab and the Items
// tab opened on the lantern (changed: its shapes have names).
const DESIGNER_VIEWS = [{ id: 'parts', label: 'Parts' }, { id: 'poses', label: 'Poses' }, { id: 'hands', label: 'Hands' }, { id: 'expressions', label: 'Expressions' }, { id: 'items', label: 'Items' }]
function CreatorEditorCard({ view }: { view: string }) {
  return (
    <div className="aUI" style={{ position: 'relative', width: '100%', height: '100%', flex: '0 0 auto', ['--aui-w' as string]: '100%' }}>
      <div className="aUIPanel shellScope shellScope--a1" style={{ height: '100%', boxSizing: 'border-box', padding: 14 }}>
        <DesignerConsole startAt={view === 'items' ? 'item.lantern' : 'outer.blazer'} startTab={view === 'poses' || view === 'hands' || view === 'expressions' || view === 'items' ? view : 'parts'} />
      </div>
    </div>
  )
}

// The Maps console, with the project's outline for the map over the story (M3).
function MapsCard() {
  return (
    <div style={{ width: '100%', height: '100%', boxSizing: 'border-box', padding: 'var(--space-4)', background: 'var(--surface-side)', color: 'var(--ink)', overflow: 'hidden' }}>
      <WithWorkspace>{w => <MapsConsole projectId={FIXTURE_PROJECT_ID} outline={w.outlineNodes} />}</WithWorkspace>
    </div>
  )
}

// The Characters console (the cast and the open character's sheet, R3) against the pretend Characters API, with the sample project's outline and plot: the
// lineup stands on its chapters, and the sample cast have their plotlines.
function CharactersCard() {
  return (
    <div style={{ width: '100%', height: '100%', boxSizing: 'border-box', padding: 'var(--space-4)', background: 'var(--surface-side)', color: 'var(--ink)', overflow: 'hidden' }}>
      <WithWorkspace>{w => <CastWithSheets w={w} />}</WithWorkspace>
    </div>
  )
}
// The sample cast's plotlines and their plotpoints, as the app makes them (a plotline with each character, its plotpoints of the look as the look says:
// sheet/sync.ts), with a few placed, one locked and three written, so the sheet shows how each stands in the story.
function CastWithSheets({ w }: { w: WriterWorkspace }) {
  const follow = w.followSheet, outline = w.outlineNodes
  const seeded = useRef(false)
  useEffect(() => {
    if (seeded.current) return
    seeded.current = true
    follow(nodes => (nodes.some(n => n.id === 'pl_ada') ? nodes : castPlot(nodes, outline)))
  }, [follow, outline])
  // (Inside the Writer's own scope, as on the desk: a plotpoint's card is the Writer's, and its rules are written under `.wr`.)
  return <div className="wUI wr" style={{ display: 'contents' }}><CharactersConsole projectId={FIXTURE_PROJECT_ID} outline={w.outlineNodes} w={w} /></div>
}
function castPlot(nodes: PlotNode[], outline: OutlineNode[]): PlotNode[] {
  const base = { body: '', sourceFieldId: null, customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null, fieldId: null, refId: null, placements: [] }
  const cast = seedCharacters()
  const lines = [
    { ...base, id: 'cat_cast', kind: 'category', parentId: null, order: 90, title: 'The crew', element: 'character', hue: 150 },
    ...cast.map((c, i) => ({ ...base, id: `pl_${c.id.slice(4)}`, kind: 'plotline', parentId: 'cat_cast', order: i, title: c.name, characterId: c.id, keywords: i === 0 ? ['Marsh', 'the navigator'] : [] })),
  ] as PlotNode[]
  let n = 0
  let out = syncSheets([...nodes, ...lines], cast, starterLibrary(), storyPoints(outline), () => `shp${(n += 1)}`)
  const put = (area: string, form: string, patch: (p: PlotNode) => Partial<PlotNode>) => {
    out = out.map(p => (p.parentId === 'pl_ada' && p.trait?.made && p.trait.form === form && p.fieldId === sheetField(area) ? { ...p, ...patch(p) } : p))
  }
  const on = (target: string, told = true) => (p: PlotNode): Partial<PlotNode> => ({ placements: [{ id: `at-${p.id}`, targetId: target, paragraphIndex: null, awareness: null, ...(told ? {} : { readerKnows: false }) }] })
  put('hair-colour', '', on('c1')); put('eyes', '', on('c1')); put('outerwear', '', on('c1')); put('hairstyle', 's1', on('c2')); put('limbs', 's2', on('c4')); put('marks', 's2', on('c4', false))
  put('height', '', p => ({ trait: { ...p.trait!, lock: true } }))
  const written = (id: string, area: string, title: string, body = '', form = ''): PlotNode => ({ ...base, id, kind: 'plotpoint', parentId: 'pl_ada', order: 200 + out.length, title, body, fieldId: sheetField(area), trait: { form } } as PlotNode)
  return [...out, written('shw1', 'role', 'Navigator'), written('shw2', 'in-a-sentence', 'Charts coasts nobody else will sail.'), written('shw3', 'what-they-want', 'To finish her mother\u2019s map', 'The northern coast was left blank on it; she means to fill it in.')]
}

// The character creator's renderer: the starter set's bare body at a few of the sliders, and a portrait crop (the colours are the character's own, the same in every zone).
// Characters at the sliders, each with its own face, hair, clothes and colours (the starter set's parts, C2b and C2c).
type FigureLook = [string, Partial<CreatorBodySliders>, CreatorLook['parts'], CreatorLook['colours']]
const FIGURES: FigureLook[] = [
  ['Average', {}, { hair: ['hair.sidepart'], top: ['top.shirt'], bottom: ['bottom.trousers'], shoes: ['shoes.sneakers'] }, { skin: '#c68e6a', hair: '#3a2a20', cloth1: '#e9dfc8', cloth2: '#2f4a5a', cloth3: '#4a3121' }],
  ['Heavier', { build: 1, waist: 1.2 }, { head: ['head.round'], hair: ['hair.receding'], facialHair: ['facial.full'], top: ['top.hoodie'], bottom: ['bottom.cargo'], shoes: ['shoes.boots'] }, { skin: '#e3b896', hair: '#7a4a2a', cloth1: '#7b8440', cloth2: '#c9b38c', cloth3: '#4a3121' }],
  ['Slighter', { build: -1, shoulders: 0.85 }, { hair: ['hair.bob'], eyes: ['eyes.doe'], dress: ['dress.sundress'], shoes: ['shoes.flats'], accessory: ['accessory.roundglasses'] }, { skin: '#9a6a46', hair: '#1f1a1a', eyes: '#3b2a1e', cloth1: '#e3b23c', cloth3: '#a5492f', metal: '#c9a54a' }],
  ['Taller', { height: 1 }, { hair: ['hair.afro'], nose: ['nose.broad'], mouth: ['mouth.full'], top: ['top.turtleneck'], bottom: ['bottom.slim'], outer: ['outer.longcoat'], shoes: ['shoes.boots'], accessory: ['accessory.scarf'] }, { skin: '#5e3c28', hair: '#1f1a1a', lips: '#8a5546', cloth1: '#2f2c2b', cloth2: '#3d4652', cloth3: '#8d5a3b', accent: '#b5322e' }],
  ['Child', { age: 'child' }, { hair: ['hair.pigtails'], marks: ['marks.freckles'], top: ['top.tee'], bottom: ['bottom.shorts'], shoes: ['shoes.sneakers'] }, { skin: '#f6ddc9', hair: '#b45a2c', eyes: '#4f6b3d', cloth1: '#7fa7c9', cloth2: '#7b8440', cloth3: '#a5492f' }],
]
// Faces from the starter set, as portrait crops.
const FACES: Array<[string, CreatorLook['parts'], CreatorLook['colours']]> = [
  ['Long waves', { hair: ['hair.longwavy'], eyes: ['eyes.almond'] }, { skin: '#d9a07a', hair: '#3a2a20' }],
  ['Box braids', { hair: ['hair.boxbraids'], eyes: ['eyes.large'], mouth: ['mouth.heart'] }, { skin: '#7d5236', hair: '#1f1a1a', lips: '#a5525a' }],
  ['Top bun', { hair: ['hair.topbun'], eyes: ['eyes.monolid'], brows: ['brows.straight'] }, { skin: '#efcfb3', hair: '#1f1a1a' }],
  ['Mohawk', { hair: ['hair.mohawk'], head: ['head.square'], marks: ['marks.scar'] }, { skin: '#b07f57', hair: '#8f3c25' }],
  ['Van Dyke', { hair: ['hair.slicked'], facialHair: ['facial.vandyke'], nose: ['nose.roman'] }, { skin: '#e3b896', hair: '#9a958f' }],
  ['Locs', { hair: ['hair.locs'], eyes: ['eyes.hooded'], head: ['head.oblong'] }, { skin: '#43291c', hair: '#3a2a20' }],
  ['Curly bob', { hair: ['hair.curlybob'], eyes: ['eyes.cat'], marks: ['marks.mole'] }, { skin: '#f6ddc9', hair: '#c9a46a', eyes: '#3f6b9a' }],
  ['Older', { hair: ['hair.thinning'], marks: ['marks.forehead'], brows: ['brows.bushy'] }, { skin: '#d9a07a', hair: '#e6e2da' }],
]
function CharacterFigureCard() {
  const lib = starterLibrary()
  const look = (body: Partial<CreatorBodySliders>, parts: CreatorLook['parts'] = {}, colours: CreatorLook['colours'] = {}, pose = 'standing'): CreatorLook =>
    ({ body: { ...AVERAGE_BODY, ...body }, parts, colours, pose, expression: 'neutral' })
  const cell = { margin: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--space-2)' } as const
  const caption = { fontSize: 'var(--text-small)', fontWeight: 700, color: 'var(--ink)' } as const
  const row = { display: 'flex', alignItems: 'flex-end', gap: 'var(--space-4)', flexWrap: 'wrap' } as const
  // One scale for all, each standing on the same ground line (the average figure's box with room above, moved to each one's feet).
  const average = renderLook(lib, look({})).box
  const room = average.h * 1.1
  const standing = (l: CreatorLook) => { const b = renderLook(lib, l).box; return { ...average, h: room, y: b.y + b.h - room } }
  // The poses on one box wide enough for an arm held out.
  const posed = { x: average.x - 40, y: average.y - 10, w: average.w + 80, h: room }
  const [, , poseParts, poseColours] = FIGURES[0]
  return (
    <div style={{ width: '100%', height: '100%', boxSizing: 'border-box', padding: 'var(--space-4)', background: 'var(--surface-side)', color: 'var(--ink)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      <div style={row}>
        {FIGURES.map(([name, body, parts, colours]) => (
          <figure key={name} style={cell}><CreatorArt library={lib} look={look(body, parts, colours)} label={name} box={standing(look(body, parts, colours))} style={{ height: 400, width: 140 }} /><figcaption style={caption}>{name}</figcaption></figure>
        ))}
        <figure style={cell}><CreatorArt library={lib} look={look({}, FIGURES[0][2], FIGURES[0][3])} crop="portrait" label="Portrait crop" style={{ height: 140, width: 140 }} /><figcaption style={caption}>Portrait crop</figcaption></figure>
      </div>
      <div style={row}>
        {lib.poses.map(p => (
          <figure key={p.id} style={cell}><CreatorArt library={lib} look={look({}, poseParts, poseColours, p.id)} label={p.name} box={posed} style={{ height: 300, width: 150 }} /><figcaption style={caption}>{p.name}</figcaption></figure>
        ))}
      </div>
      <div style={row}>
        {FACES.map(([name, parts, colours]) => (
          <figure key={name} style={cell}><CreatorArt library={lib} look={look({}, parts, colours)} crop="portrait" label={name} style={{ height: 120, width: 120 }} /><figcaption style={caption}>{name}</figcaption></figure>
        ))}
      </div>
    </div>
  )
}

// The starter item pictures (C2d), by kind as the item's picture tiles offer them, each in its own colour; one picture in each of its colours; and the sizes the lists use.
const KIND_NAMES: Array<[string, string]> = [['weapon', 'Weapons'], ['tool', 'Tools'], ['clothing', 'Clothing'], ['jewel', 'Jewels'], ['document', 'Documents'], ['vehicle', 'Vehicles'], ['treasure', 'Treasure'], ['other', 'Other']]
function ItemPicturesCard() {
  const items = starterItems()
  const label = { fontSize: 'var(--text-small)', fontWeight: 700, color: 'var(--ink)' } as const
  const tile = { margin: 0, width: 96, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--space-1)', padding: 'var(--space-2)', background: 'var(--paper-soft)', color: 'var(--paper-ink)', borderRadius: 'var(--radius-button)', fontSize: 'var(--text-small)', textAlign: 'center' } as const
  const satchel = items[0]
  return (
    <div style={{ width: '100%', height: '100%', boxSizing: 'border-box', padding: 'var(--space-4)', background: 'var(--surface-side)', color: 'var(--ink)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', overflow: 'hidden' }}>
      {KIND_NAMES.map(([kind, name]) => (
        <section key={kind} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <span style={label}>{name}</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            {items.filter(p => p.kind === kind).map(p => <figure key={p.id} style={tile}><ItemArt picture={p} label="" size={64} /><figcaption style={{ color: 'var(--paper-ink)', fontWeight: 600 }}>{p.name}</figcaption></figure>)}
          </div>
        </section>
      ))}
      <section style={{ display: 'flex', alignItems: 'flex-end', gap: 'var(--space-5)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <span style={label}>{satchel.name} in each of its colours</span>
          <div style={{ display: 'flex', gap: 'var(--space-2)' }}>{satchel.colors.map(c => <ItemArt key={c} picture={satchel} colour={c} label="" size={52} />)}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <span style={label}>Sizes: 132, 52, 40, 20</span>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 'var(--space-3)' }}>{[132, 52, 40, 20].map(n => <ItemArt key={n} picture={items[1]} label="" size={n} />)}</div>
        </div>
      </section>
    </div>
  )
}

// The Items console as it sits in the Project level's Items tab (on the tab's surface), against the pretend Items API.
function ItemsCard() {
  return (
    <div style={{ width: '100%', height: '100%', boxSizing: 'border-box', padding: 'var(--space-4)', background: 'var(--surface-side)', color: 'var(--ink)', overflow: 'hidden' }}>
      <ItemsConsole projectId={FIXTURE_PROJECT_ID} />
    </div>
  )
}

function IconsCard() {
  const icons = Object.entries(Icons).filter(([name, v]) => /Icon$/.test(name) && typeof v === 'function' && name !== 'ReactionHeartIcon')
  return (
    <LevelFrame level="dash" title="Icons">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, overflow: 'auto' }}>
        <span className="wrLabel">Reactions: like 1-3, dislike 1-3</span>
        <div className="wrChipRow" style={{ gap: 14 }}>
          {([1, 2, 3] as const).map(l => <ReactionHeartIcon key={`l${l}`} kind="like" level={l} size={32} />)}
          {([1, 2, 3] as const).map(l => <ReactionHeartIcon key={`d${l}`} kind="dislike" level={l} size={32} />)}
        </div>
        <span className="wrLabel">{icons.length} icons</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(88px, 1fr))', gap: 10 }}>
          {icons.map(([name, Icon]) => {
            const I = Icon as (props: { size?: number }) => ReactNode
            return (
              <div key={name} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, fontSize: 10, textAlign: 'center' }}>
                <I size={24} /><span>{name.replace(/Icon$/, '')}</span>
              </div>
            )
          })}
        </div>
      </div>
    </LevelFrame>
  )
}

// The account's saved theme in a preview is the one in mockBackend.ts, with every time of day on (the store is not loaded from the mock backend here).
function useFourZones() {
  useEffect(() => { setAccountTheme(previewTheme()) }, [])
}

function ThemeSettingsCard() {
  useFourZones()
  return <div className="uiPvPanel" style={{ flex: '1 1 auto', overflow: 'auto', padding: 12 }}><ThemeSettingsPanel /></div>
}

// The Reader at a page, or one of its dialogs standing over it (the real RUI, run against the mock library).
const READER_PATHS: Record<string, string> = { nook: '/read', library: '/read/library', catalog: '/read/library/catalog', book: '/read/book/lorem-ipsum/cover', pages: '/read/book/lorem-ipsum/pages/3', face: '/read/book/lorem-ipsum/face', card: '/read/book/lorem-ipsum/card', delta: '/read/book/sit-amet/cover' }
function ReaderDialogHost({ kind }: { kind: 'plan' | 'borrow' | 'review' }) {
  const data = useReader()
  useEffect(() => { void loadReader() }, [])
  const book = data.bookById(kind === 'review' ? 'lorem-ipsum' : 'consectetur')
  const ctx: ReaderCtx = { data, today: new Date().toISOString().slice(0, 10), openBook: () => {}, openLibrary: () => {}, openPages: () => {}, borrow: () => {}, openPlan: () => {}, review: () => {} }
  return (
    <main className="rUI wr rdRoot">
      {data.status === 'ready' && kind === 'plan' && <PlanDialog ctx={ctx} onClose={() => {}} />}
      {data.status === 'ready' && kind === 'borrow' && book && <BorrowDialog ctx={ctx} book={book} onClose={() => {}} />}
      {data.status === 'ready' && kind === 'review' && book && <ReviewDialog ctx={ctx} book={book} onClose={() => {}} />}
    </main>
  )
}
function ReaderCard({ view }: { view: string }) {
  return (
    <div className="uiPvReader">
      {view === 'plan' || view === 'borrow' || view === 'review'
        ? <ReaderDialogHost kind={view} />
        : <MemoryRouter key={view} initialEntries={[READER_PATHS[view] ?? '/read']}><RUI /></MemoryRouter>}
    </div>
  )
}

function SkyCard() {
  useFourZones()
  return (
    <div className="header" style={{ position: 'static', display: 'flex', justifyContent: 'center', alignItems: 'center', height: 70 }}>
      <SkyToggle />
    </div>
  )
}

// ---------------------------------------------------------------- the registry

const TILE_VIEWS: Record<string, Record<string, TileView>> = {
  plot: {
    tree: { right: 'plot', plot: 'line1', pick: FIXTURE_IDS.chapter },
    notes: { right: 'notes', pick: FIXTURE_IDS.chapter },
    place: { right: 'plot', plot: 'pl_world', kv: { 'scriblr.writer.bookcase.worldTab': 'tools' } },
  },
  outline: {
    rows: { left: 'outline', pick: FIXTURE_IDS.chapter },
    book: { left: 'outline', pick: FIXTURE_IDS.book },
  },
  draft: {
    write: { pick: FIXTURE_IDS.chapter },
    read: { pick: FIXTURE_IDS.chapter, press: '.bkDTools button[aria-label="Read"]' },
  },
  settings: { page: { left: 'project', pick: FIXTURE_IDS.chapter } },
}
const viewsOf = (labels: Record<string, string>) => Object.entries(labels).map(([id, label]) => ({ id, label }))

// The sample course of designSystem/mockLearning.ts.
const TRAINING_COURSE = openCourse('scenes')
const TRAINING_LESSON = openLesson(openModule(TRAINING_COURSE, 'scenes-m1'), 'scenes-l1')
const TRAINING_PATHS: Record<string, LearningPath> = {
  desk: DESK, course: TRAINING_COURSE, module: openModule(TRAINING_COURSE, 'scenes-m1'), lesson: TRAINING_LESSON, article: openArticle(TRAINING_LESSON, 'scenes-a1'),
}
const LEARNING_VIEWS = [{ id: 'desk', label: 'Desk' }, { id: 'course', label: 'Course' }, { id: 'module', label: 'Module' }, { id: 'lesson', label: 'Lesson' }, { id: 'article', label: 'Article' }]

const READER_VIEWS = [{ id: 'nook', label: 'Nook' }, { id: 'library', label: 'Library' }, { id: 'catalog', label: 'Catalog' }, { id: 'book', label: 'Book' }, { id: 'face', label: 'Bookface' }, { id: 'card', label: 'Bookcard' }, { id: 'delta', label: 'Delta invite' }, { id: 'pages', label: 'Pages' }, { id: 'plan', label: 'Plan' }, { id: 'borrow', label: 'Borrow' }, { id: 'review', label: 'Review' }]

const META = new Map(CARD_META.map(m => [m.id, m]))
const card = (id: string, rest: Omit<CardDef, 'id' | 'title' | 'group' | 'summary' | 'height'>): CardDef => {
  const m = META.get(id)
  if (!m) throw new Error(`No card meta for ${id}`)
  return { id, title: m.title, group: m.group, summary: m.summary, height: m.height, ...rest }
}

export const CARDS: CardDef[] = [
  card('bookcase', { views: viewsOf({ case: 'Bookcase', open: 'A project open' }), defaults: { view: 'case', zones: ['day'] }, render: ({ view }) => <PreviewBookcase key={view} open={view === 'open'} /> }),
  card('plot-tile', { views: viewsOf({ tree: 'The Plot tab', notes: 'The Notes tab', place: 'A place\u2019s map' }), defaults: { view: 'tree', zones: ['day'] }, render: ({ view }) => <TileCard key={view} at={TILE_VIEWS.plot[view]} /> }),
  card('outline-tile', { views: viewsOf({ rows: 'A chapter chosen', book: 'A book chosen' }), defaults: { view: 'rows', zones: ['day'] }, render: ({ view }) => <TileCard key={view} at={TILE_VIEWS.outline[view]} /> }),
  card('draft-page', { views: viewsOf({ write: 'Write', read: 'Read' }), defaults: { view: 'write', zones: ['day'] }, render: ({ view }) => <TileCard key={view} at={TILE_VIEWS.draft[view]} /> }),
  card('project-settings', { defaults: { zones: ['day'] }, render: () => <TileCard at={TILE_VIEWS.settings.page} /> }),
  card('schedule', { views: viewsOf({ week: 'Schedule', timeline: 'Timeline' }), defaults: { view: 'week', zones: ['day', 'night'] }, render: ({ view }) => <GlobalScheduleCard key={view} view={view} /> }),
  card('split-tiles', { frame: 'writer', render: () => <SplitGridCard /> }),
  card('plot-presets', { frame: 'plain', views: [{ id: 'admin', label: 'Admin page' }, { id: 'tree', label: 'Plot tile', frame: 'writer' }], defaults: { view: 'admin', zones: ['day', 'night'], width: 1200 }, render: ({ view }) => <PlotPresetsCard key={view} view={view} /> }),
  card('instructor', { frame: 'plain', defaults: { zones: ['day', 'night'], width: 1200 }, render: () => <InstructorCard /> }),
  card('characters', { frame: 'plain', defaults: { zones: ['day', 'night'], width: 1200 }, render: () => <CharactersCard /> }),
  card('character-figure', { frame: 'plain', defaults: { zones: ['day', 'night'], width: 1200 }, render: () => <CharacterFigureCard /> }),
  card('creator-editor', { frame: 'plain', views: DESIGNER_VIEWS, defaults: { view: 'parts', zones: ['day', 'night'], width: 1200 }, render: ({ view }) => <CreatorEditorCard key={view} view={view} /> }),
  card('items', { frame: 'plain', defaults: { zones: ['day', 'night'], width: 1200 }, render: () => <ItemsCard /> }),
  card('item-pictures', { frame: 'plain', defaults: { zones: ['day', 'night'], width: 1200 }, render: () => <ItemPicturesCard /> }),
  card('maps', { frame: 'plain', defaults: { zones: ['day', 'night'], width: 1200 }, render: () => <MapsCard /> }),
  card('channels', { frame: 'plain', defaults: { zones: ['day', 'night'], width: 1200 }, render: () => <ChannelsCard /> }),
  card('office', { frame: 'plain', views: OFFICE_VIEWS, defaults: { view: 'desk', zones: ['day', 'night'], width: 1200 }, render: ({ view }) => <OfficeCard key={view} view={view} /> }),
  card('staff', { frame: 'plain', views: STAFF_VIEWS, defaults: { view: 'roster', zones: ['day', 'night'], width: 1200 }, render: ({ view }) => <StaffCard key={view} view={view} /> }),
  card('project-plan', { frame: 'plain', views: PLAN_VIEWS, defaults: { view: 'plan', zones: ['day', 'night'], width: 1200 }, render: ({ view }) => <ProjectPlanCard key={view} view={view} /> }),
  card('feedback', { frame: 'plain', views: FEEDBACK_VIEWS, defaults: { view: 'help', zones: ['day', 'night'], width: 1200 }, render: ({ view }) => <FeedbackCard key={view} view={view} /> }),
  card('map-biomes', { frame: 'plain', defaults: { zones: ['day', 'night'], width: 1200 }, render: () => <MapBiomesCard /> }),
  card('shelf', { defaults: { zones: ['day', 'night'] }, render: () => <ShelfCard /> }),
  card('controls', { defaults: { zones: ['day', 'night'] }, render: () => <ControlsCard /> }),
  card('hue-slider', { defaults: { zones: ['day', 'night'] }, render: () => <HueCard /> }),
  card('markup', { frame: 'plain', defaults: { zones: ['day', 'night'], width: 1200 }, render: () => <MarkupCard /> }),
  card('reader', { frame: 'plain', views: READER_VIEWS, defaults: { view: 'nook', zones: ['day', 'night'], width: 1200 }, render: ({ view }) => <ReaderCard view={view} /> }),
  card('learning', { frame: 'plain', views: LEARNING_VIEWS, defaults: { view: 'lesson', zones: ['day', 'night'], width: 1200 }, render: ({ view }) => <div className="uiPvLearning"><LUI key={view} startAt={TRAINING_PATHS[view]} /></div> }),
  card('app-shell', { frame: 'plain', defaults: { zones: ['day'], width: 1200 }, render: () => <MemoryRouter initialEntries={['/write']}><App /></MemoryRouter> }),
  card('sky-toggle', { frame: 'plain', defaults: { zones: ['dawn', 'day', 'dusk', 'night'], width: 400 }, render: () => <SkyCard /> }),
  card('theme-settings', { frame: 'plain', defaults: { zones: ['day'], width: 800 }, render: () => <ThemeSettingsCard /> }),
  card('icons', { defaults: { zones: ['day', 'night'] }, render: () => <IconsCard /> }),
]

export function ensureBackend(): void {
  installMockBackend()
  // The plot tree with the descriptions and the keywords shown, as the Plot page describes them.
  setKv('scriblr.writer.plotNavDescriptions', true)
  setKv('scriblr.writer.plotNavKeywords', true)
}
