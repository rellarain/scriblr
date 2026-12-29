import { DEFAULT_UI_SETTINGS, defaultThemeSettings } from '../theme/defaults'
import { addHue, assignHue } from '../theme/themeHues'
import { ZONE_KEYS, type ThemeSettings } from '../theme/types'
import { enableZone } from '../theme/zones'
import type { OutlineNode, OutlineTree, PlotNode, PlotTree, ProjectIndex, ProjectSummaryResponse, Publication } from '../api/types'
import type { DraftMark } from '../api/marksApi'
import type { ProjectNote } from '../api/notesApi'
import type { DraftChapter, ProjectAnalytics } from '../types'
import type { Holding, ReaderState } from '../api/reader'
import { createMockSocial } from './mockSocial'
import { READER_BOOKS, READERS, bookDetailFixture, readerFixture, recommendationsFixture } from './readerFixtures'
import { createMockPresets, previewElements, previewPresets } from './mockPresets'
import { createMockCharacters, seedCharacters } from './mockCharacters'
import { createMockItems, mockItemKinds, seedItems } from './mockItems'
import { createMockMaps, seedMaps } from './mockMaps'
import { createMockMapBiomes } from './mockMapBiomes'
import { consoleIds, createMockChannels } from './mockChannels'
import { createMockFeedback } from './mockFeedback'
import { createMockSupport } from './mockSupport'
import { createMockMapShapes } from './mockMapShapes'
import { starterLibrary } from '../assets/Interfaces/writer/characters/creator/starterSet'
import type { AccountPlan, AccountProfile, CharacterLibrary, CreatorLayer } from '../api/types'
import { mockAccount, profileOf } from './mockAccount'
import { createMockNotifications } from './mockNotices'
import { createMockLearning, emptyProgress } from './mockLearning'
import { localSlot } from '../assets/Interfaces/learning/learningTime'
import { mondayOf } from '../schedule/roleCalendar'
import { facetsFixture, localDay, planFixture, plannerFixture, ribbonFixture, writerScheduleFixture } from './scheduleFixtures'
import { emptyPlan, type SchedulePlan, type WriterSchedule } from '../api/scheduleApi'
import type { Planner } from '../lib/facets'

// A pretend backend for the design system's previews: the real Writer (useWriterWorkspace and everything under it) talks to
// `/api/...` with fetch, so the previews run the real app against this in-memory project. The labels are the app's own (a book,
// an arc, a chapter ...); the text in them is lorem ipsum.

const LOREM = [
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit.',
  'Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
  'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.',
  'Duis aute irure dolor in reprehenderit in voluptate velit esse.',
  'Excepteur sint occaecat cupidatat non proident, sunt in culpa.',
  'Curabitur pretium tincidunt lacus, nulla gravida orci a odio.',
]
const lorem = (i: number, count = 1) => Array.from({ length: count }, (_, k) => LOREM[(i + k) % LOREM.length]).join(' ')
const words = (text: string) => text.split(/\s+/).filter(Boolean).length

export const FIXTURE_PROJECT_ID = 'prj-lorem'

// The account theme the previews run on: every time of day on (so the theme panel shows the day bar and four cards), at the times of a
// typical day, with two more hues in the list and Night and Dusk using them.
const PREVIEW_STARTS = { dawn: 330, day: 420, dusk: 1080, night: 1260 } as const
export function previewTheme(): ThemeSettings {
  let theme = defaultThemeSettings()
  for (const zone of ['dawn', 'dusk', 'night'] as const) theme = enableZone(theme, zone)
  theme = addHue(addHue(theme, 120), 60)
  theme = assignHue(assignHue(theme, 'night', 'accent', 'h5'), 'dusk', 'alert', 'h6')
  const zones = { ...theme.zones }
  for (const zone of ZONE_KEYS) zones[zone] = { ...zones[zone], startMinute: PREVIEW_STARTS[zone] }
  return { ...theme, zones }
}
export const FIXTURE_IDS = { series: 's1', book: 'b1', otherBook: 'b2', chapter: 'c1', secondChapter: 'c2' } as const

const NOW = '2026-01-15T09:00:00.000Z'
// A local time some days back, for the History tab's timeline (today's and yesterday's changes, whenever the preview is opened).
const atLocal = (daysBack: number, hm: string): string => { const d = new Date(`${localDay()}T${hm}:00`); d.setDate(d.getDate() - daysBack); return d.toISOString() }

function node(id: string, kind: OutlineNode['kind'], parentId: string | null, order: number, over: Partial<OutlineNode> = {}): OutlineNode {
  return {
    id, kind, parentId, order, title: '', synopsis: '', draftRef: null, flag: null, color: null, chapterCountTarget: null, plotlineIds: [],
    wordCountGoal: null, ...over,
  }
}

function outlineNodes(): OutlineNode[] {
  const out: OutlineNode[] = [
    node('s1', 'series', null, 0, { title: 'Lorem ipsum series', themeHue: 110 }),
    node('b1', 'book', 's1', 0, { title: 'Lorem ipsum dolor', synopsis: lorem(0), themeHue: 28, chapterCountTarget: 12, wordCountGoal: 60000, plotlineIds: ['line1'] }),
    node('b2', 'book', 's1', 1, { title: 'Sit amet consectetur', themeHue: 200, wordCountGoal: 80000 }),
    node('a1', 'arc', 'b1', 0, { title: 'Lorem ipsum arc', themeHue: 10 }),
    node('a2', 'arc', 'b1', 1, { title: 'Dolor sit arc', themeHue: 60 }),
    node('c1', 'chapter', 'a1', 0, { title: 'Lorem ipsum dolor', synopsis: lorem(1), themeHue: 350 }),
    node('c2', 'chapter', 'a1', 1, { title: 'Sit amet consectetur', synopsis: lorem(2), themeHue: 25, wordCountGoal: 4000, plotlineIds: ['line2'] }),
    node('c3', 'chapter', 'a2', 0, { title: 'Adipiscing elit sed', synopsis: lorem(3), themeHue: 40 }),
    node('c4', 'chapter', 'a2', 1, { title: 'Eiusmod tempor', themeHue: 80 }),
    node('c5', 'chapter', 'b1', 2, { title: 'Incididunt ut labore' }),
  ]
  // The first two chapters have an outline: acts, scenes and moments.
  for (const [ci, chapter] of [['c1', 0], ['c2', 1]] as const) {
    for (let a = 0; a < 2; a += 1) {
      const act = `${ci}-act${a}`
      out.push(node(act, 'act', ci, a, { title: `Lorem ${chapter + a + 1} ipsum act` }))
      for (let s = 0; s < 2; s += 1) {
        const scene = `${act}-sc${s}`
        out.push(node(scene, 'scene', act, s, { title: `Lorem ${s + 1} dolor`, placeIds: s === 0 ? ['place1'] : [], time: { system: 'standard', values: { year: 1884, month: 9, day: 12 + s } } }))
        for (let m = 0; m < 2; m += 1) {
          out.push(node(`${scene}-m${m}`, 'moment', scene, m, { title: lorem(a + s + m + chapter).split(' ').slice(0, 4).join(' ') }))
        }
      }
    }
  }
  return out
}

function plotNodes(moments: string[]): PlotNode[] {
  const base = { body: '', sourceFieldId: null, customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null, fieldId: null, refId: null, placements: [] }
  const p = (id: string, kind: PlotNode['kind'], parentId: string | null, order: number, over: Partial<PlotNode> = {}): PlotNode =>
    ({ ...base, id, kind, parentId, order, title: '', ...over } as PlotNode)
  return [
    p('cat1', 'category', null, 0, { title: 'Category lorem', hue: 200, body: lorem(2), keywords: ['lorem', 'ipsum'] }),
    p('cat2', 'category', null, 1, { title: 'Category ipsum', hue: 300, keywords: ['ipsum', 'labore', 'dolore'] }),
    p('sub1', 'subcategory', 'cat1', 0, { title: 'Subcategory dolor', hue: 230, links: ['line1'], body: lorem(1), keywords: ['dolor', 'sit', 'amet', 'tempor', 'magna'] }),
    p('clu1', 'cluster', 'sub1', 0, { title: 'Cluster elit', hue: 170, body: lorem(0), keywords: ['elit', 'sed', 'do', 'eiusmod'] }),
    p('geo', 'category', null, 2, { title: 'Places', element: 'setting' }),
    p('place1', 'plotline', 'geo', 0, { title: 'The lorem quay', body: lorem(4) }),
    // Setting's places (ST3), each with its map (mockMaps.ts): the Known World, Port Veyra on it, and the Lantern Inn in the town.
    p('pl_world', 'place', null, 3, { title: 'The Known World', level: 'continental', mapId: 'map_world', body: lorem(2), keywords: ['glass', 'salt'] }),
    p('pl_town', 'place', 'pl_world', 0, { title: 'Port Veyra', level: 'local', mapId: 'map_town', body: lorem(1), keywords: ['harbour'] }),
    p('pl_inn', 'place', 'pl_town', 0, { title: 'The Lantern Inn', level: 'architectural', mapId: 'map_inn', body: lorem(0) }),
    p('line1', 'plotline', 'clu1', 0, { title: 'Plotline sit amet', body: lorem(3), customFieldDefs: [{ id: 'f1', name: 'Beats' }], keywords: ['amet', 'elit', 'tempor'], links: ['line2', 'sub1'] }),
    p('line2', 'plotline', 'cat2', 0, { title: 'Plotline consectetur', body: lorem(0), customFieldDefs: [{ id: 'f2', name: 'Beats' }], keywords: ['consectetur', 'adipiscing'], links: ['line1'] }),
    p('pp1', 'plotpoint', 'line1', 0, { title: 'Plotpoint lorem ipsum', body: lorem(0), fieldId: 'f1' }),
    // Placed twice: on two moments, each with its own awareness.
    p('pp2', 'plotpoint', 'line1', 1, {
      title: 'Plotpoint dolor sit', body: lorem(1), fieldId: 'f1',
      placements: [
        { id: 'pl-pp2a', targetId: moments[0], paragraphIndex: null, awareness: 'front' },
        { id: 'pl-pp2b', targetId: moments[2], paragraphIndex: null, awareness: 'mid' },
      ],
    }),
    p('pp3', 'plotpoint', 'line1', 2, { title: 'Plotpoint amet elit', body: lorem(2), fieldId: 'f1', placements: [{ id: 'pl-pp3a', targetId: moments[3], paragraphIndex: null, awareness: 'back' }] }),
    p('pp4', 'plotpoint', 'line2', 0, { title: 'Plotpoint sed eiusmod', body: lorem(3), fieldId: 'f2', placements: [{ id: 'pl-pp4a', targetId: moments[9], paragraphIndex: null, awareness: 'front' }] }),
  ]
}

export interface FixtureProject {
  index: ProjectIndex
  outline: OutlineTree
  plot: PlotTree
  drafts: Record<string, DraftChapter>
  publications: Record<string, Publication[]>
  marks: DraftMark[]
  notes: ProjectNote[]
}

// Something noted on a passage of the first chapter.
const mark = (id: string, kind: DraftMark['kind'], momentId: string, start: number, end: number, over: Partial<DraftMark> = {}): DraftMark => ({
  id, kind, chapterId: 'c1', momentId, start, end, snippet: '', stale: false, text: '', value: 0, plotpointId: null, published: true, createdAt: NOW, resolvedAt: null, ...over,
})

function buildProject(id: string): FixtureProject {
  const nodes = outlineNodes()
  const moments = nodes.filter(n => n.kind === 'moment').map(n => n.id)
  const drafts: Record<string, DraftChapter> = {}
  for (const chapterId of ['c1', 'c2']) {
    const chapterMoments = moments.filter(m => m.startsWith(`${chapterId}-`))
    drafts[chapterId] = {
      schemaVersion: 2, chapterId, updatedAt: NOW,
      moments: Object.fromEntries(chapterMoments.map((m, i) => {
        const body = lorem(i, 3)
        return [m, { body, wordCount: words(body), updatedAt: NOW }]
      })),
    }
  }
  return {
    index: {
      schemaVersion: 2, projectId: id, title: 'Lorem ipsum project', createdAt: NOW, updatedAt: NOW,
      settings: {
        wordCountTarget: 120000, bookCountTarget: 3, bookWordCountTarget: 60000, chapterWordCountTarget: 3000,
        priorities: [], routines: [], outlineLevels: ['series', 'book', 'arc', 'chapter', 'act', 'scene', 'moment'],
        plotLevels: ['category', 'subcategory', 'cluster', 'plotline', 'plotpoint'], readLevels: ['chapter'], timeSystems: [], themeHue: null,
      },
      manifest: { outline: 'outline', plot: 'plot', draftMoments: [], revisionChapters: [] },
    },
    outline: { schemaVersion: 2, nodes },
    plot: { schemaVersion: 1, nodes: plotNodes(moments) },
    drafts,
    publications: {},
    marks: [
      mark('k1', 'note', moments[0], 0, 56, { text: lorem(4) }), mark('k2', 'footnote', moments[0], 57, 122, { text: lorem(2) }), mark('k3', 'reaction', moments[1], 0, 65, { value: 2 }),
      mark('k4', 'pin', moments[2], 0, 66, { plotpointId: 'pp2' }),
    ].map(m => ({ ...m, snippet: drafts.c1.moments[m.momentId].body.slice(m.start, m.end) })),
    notes: [0, 1].map(i => ({ id: `n${i}`, title: lorem(i + 1).split(' ').slice(0, 4).join(' '), body: lorem(i + 2), order: i, createdAt: NOW, updatedAt: NOW, became: '' })),
  }
}

// Sample bars for the shelf: each book a different way along, one complete.
const m = (done: number, total: number) => ({ done, total })
function SAMPLE_PROGRESS(nodes: OutlineNode[]): Record<string, unknown> {
  const samples = [
    { plotting: m(3, 4), outlining: m(5, 5), planning: m(2, 4), assignment: m(6, 12), revision: m(1, 5), published: m(0, 5), words: m(42000, 80000) },
    { plotting: m(1, 4), outlining: m(2, 5), planning: m(4, 4), assignment: m(0, 0), revision: m(0, 0), published: m(0, 0), words: m(3000, 60000) },
    { plotting: m(4, 4), outlining: m(5, 5), planning: m(4, 4), assignment: m(12, 12), revision: m(5, 5), published: m(5, 5), words: m(95000, 90000) },
  ]
  return Object.fromEntries(nodes.filter(n => n.kind === 'book').map((b, i) => [b.id, samples[i % samples.length]]))
}

// The two bars of a project's shelf: its words, and its plotlines with how far each is placed.
function shelfOf(p: FixtureProject) {
  const points = (line: string) => p.plot.nodes.filter(n => n.parentId === line && n.kind === 'plotpoint')
  const lines = p.plot.nodes.filter(n => n.kind === 'plotline' && points(n.id).length > 0)
  return {
    words: m(45000, 140000),
    plotlines: lines.map(l => ({ id: l.id, title: l.title, hue: l.id === 'line1' ? 170 : 300, total: points(l.id).length, placed: points(l.id).filter(x => (x.placements ?? []).length > 0).length })),
  }
}

function analytics(p: FixtureProject): ProjectAnalytics {
  const counts: Record<string, number> = {}
  const parentOf = new Map(p.outline.nodes.map(n => [n.id, n.parentId]))
  for (const chapter of Object.values(p.drafts)) {
    for (const [momentId, m] of Object.entries(chapter.moments)) {
      for (let id: string | null = momentId; id; id = parentOf.get(id) ?? null) counts[id] = (counts[id] ?? 0) + m.wordCount
    }
  }
  const nodes = p.outline.nodes
  return {
    totals: { bookCount: nodes.filter(n => n.kind === 'book').length, chapterCount: nodes.filter(n => n.kind === 'chapter').length, sceneCount: nodes.filter(n => n.kind === 'scene').length, momentCount: nodes.filter(n => n.kind === 'moment').length, totalWordCount: counts.s1 ?? 0 },
    goals: { wordCountTarget: p.index.settings.wordCountTarget, bookCountTarget: p.index.settings.bookCountTarget, bookWordCountTarget: p.index.settings.bookWordCountTarget, chapterWordCountTarget: p.index.settings.chapterWordCountTarget },
    perBook: nodes.filter(n => n.kind === 'book').map(b => ({ nodeId: b.id, title: b.title, wordCount: counts[b.id] ?? 0, chapterCount: nodes.filter(n => n.kind === 'chapter').length, chapterCountTarget: b.chapterCountTarget })),
    perChapter: nodes.filter(n => n.kind === 'chapter').map(c => ({ nodeId: c.id, title: c.title, bookId: 'b1', wordCount: counts[c.id] ?? 0 })),
    nodeWordCounts: counts,
    flaggedNodes: [],
  }
}

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const notFound = (): Response => json({ detail: 'Not found' }, 404)

// The in-memory project and the routes the Writer uses. Saves change the copy in memory only.
export function createMockBackend() {
  const projects = new Map<string, FixtureProject>([[FIXTURE_PROJECT_ID, buildProject(FIXTURE_PROJECT_ID)]])
  // The Reader's account: borrowing, buying and the plan change it; the rest of its actions answer with it as it stands.
  let reader: ReaderState = readerFixture()
  let account = mockAccount()
  const notices = createMockNotifications()
  const socialRoute = createMockSocial(() => reader, next => { reader = next })
  // The plot presets the admin page edits and the Plot sidebar's "+ Preset" offers.
  const presets = createMockPresets(previewPresets(), previewElements())
  // Learning: the sample courses, two enrolled in and one article and its practice done, so the Desk's Continue and a course's Home have something on them.
  const training = createMockLearning(undefined, {
    ...emptyProgress(),
    enrolled: { scenes: '2026-11-02T12:00:00.000Z', close: '2026-11-01T12:00:00.000Z' },
    completed: { 'scenes-a1': '2026-11-03T12:00:00.000Z', 'scenes-a1-pr': '2026-11-03T12:00:00.000Z' },
    // this week's Monday (whenever the preview is opened), so the Desk's Time this week has bars: 1 h 10 min on Scenes that turn, 30 min of it
    // in the Writer, and 20 min on Close reading
    time: (() => {
      const monday = mondayOf(localSlot().date)
      return { scenes: { [monday]: { learning: [54, 55, 56, 57, 58], writer: [58, 59, 60] } }, close: { [monday]: { learning: [96, 97], writer: [] } } }
    })(),
  })
  // The Maps console's maps, which its edits change in memory only.
  const maps = createMockMaps(seedMaps())
  // The admin's biome list (Configuration > Maps) and each project's own biomes.
  const biomes = createMockMapBiomes()
  const channels = createMockChannels()
  // The feedback pipeline (Help tiles, the Inbox, the Office's Voting and Channel Management, Assignment).
  const channelNode = (id: string) => (channels.channels().body as { nodes: Array<{ id: string; kind: string }> }).nodes.find(n => n.id === id)
  const feedback = createMockFeedback({ planSeed: true, isTrainable: id => ['interface', 'console'].includes(channelNode(id)?.kind ?? '') })
  // Support chats, with one waiting and one in progress for the cards.
  const support = createMockSupport({
    isNode: id => !!channelNode(id), isConsole: id => channelNode(id)?.kind === 'console',
    staffKind: id => feedback.staffKind(id), actingAs: id => feedback.actingAs(id), people: () => feedback.staffPeople(), tierFor: (pid, q) => feedback.tierFor(pid, q), consoles: () => consoleIds((channels.channels().body as { nodes: Parameters<typeof consoleIds>[0] }).nodes), send: (d, u, n, by, chat) => feedback.sendHeld(d, u, n, by, chat), seed: true,
  })
  const libraryShapes = createMockMapShapes()
  // The Characters console's cast, which its edits change in memory only.
  const cast = createMockCharacters(seedCharacters())
  // The Items console's library, which its edits change in memory only.
  const library = createMockItems(seedItems())
  // The Schedule console's planner, which its edits change in memory only.
  let planner: Planner = plannerFixture(localDay())
  // The global Schedule's plans and the writer's pledge, library and own items (roadmap GS9), changed in memory only.
  const plans = new Map<string, SchedulePlan>([[FIXTURE_PROJECT_ID, planFixture(localDay())]])
  let writerSchedule: WriterSchedule = writerScheduleFixture(localDay(), FIXTURE_PROJECT_ID)

  function readerRoute(method: string, rest: string[], body: unknown): Response {
    const b = (body ?? {}) as { bookId?: string; credits?: number; extraCredits?: number }
    if (method === 'PUT' && rest[0] === 'plan') {
      const extra = b.extraCredits ?? 0
      reader = { ...reader, plan: { extraCredits: extra }, planPriceCents: 600 + 200 * extra, creditsPerMonth: 1 + extra }
    } else if (method === 'POST' && rest[0] === 'borrow' && b.bookId) {
      const credits = b.credits ?? 1
      const h: Holding = { id: `h-${reader.holdings.length + 1}`, bookId: b.bookId, kind: 'borrowed', status: 'active', startedAt: new Date().toISOString(), dueAt: new Date(Date.now() + credits * 30 * 86_400_000).toISOString(), endedAt: null, credits, opened: false, openedAt: null, lentTo: null, lentUntil: null }
      reader = { ...reader, balance: reader.balance - credits, holdings: [...reader.holdings, h], ledger: [{ id: `l-${reader.ledger.length + 1}`, at: h.startedAt, kind: 'borrow', delta: -credits, note: `Borrowed ${credits} month${credits === 1 ? '' : 's'}`, bookId: b.bookId, holdingId: h.id }, ...reader.ledger] }
    } else if (method === 'POST' && rest[0] === 'buy' && b.bookId) {
      const h: Holding = { id: `h-${reader.holdings.length + 1}`, bookId: b.bookId, kind: 'owned', status: 'active', startedAt: new Date().toISOString(), dueAt: null, endedAt: null, credits: 0, opened: false, openedAt: null, lentTo: null, lentUntil: null }
      reader = { ...reader, holdings: [...reader.holdings, h] }
    }
    return json(reader)
  }

  async function handle(method: string, path: string, body: unknown, headers: Headers = new Headers()): Promise<Response> {
    const [bare, search = ''] = path.split('?')
    const parts = bare.split('/').filter(Boolean).map(decodeURIComponent)
    // The local account (UUI U1): the owner on Both, every interface open; a change of plan, the profile, the picture and the password are taken as
    // they are (U2), and a passkey can't be made here (no device).
    if (parts[0] === 'account') {
      if (method === 'PUT' && parts[1] === 'plan') account = { ...mockAccount(body as AccountPlan), ...profileOf(account), picture: account.picture }
      if (method === 'PUT' && parts[1] === 'profile') {
        const p = body as AccountProfile
        account = { ...account, ...p, displayName: p.penName.trim() || p.name }
      }
      if (method === 'PUT' && parts[1] === 'picture') account = { ...account, picture: (body as { picture: string | null }).picture }
      if (method === 'PUT' && parts[1] === 'password') account = { ...account, hasPassword: true, passwordChangedAt: new Date().toISOString() }
      if (parts[1] === 'passkeys') return json({ detail: 'No passkeys in the design system.' }, 422)
      return json(account)
    }
    // The notifications (UUI U4): a few of each kind, read and dismissed in place; the kinds turned on or off.
    if (parts[0] === 'notifications') { const answer = notices.route(method, parts.slice(1), body); return json(answer.body, answer.status) }
    if (parts[0] === 'project-templates') return json([{ id: 't1', name: 'Lorem in three acts', source: 'Lorem ipsum project', createdAt: NOW, parts: ['plan', 'plot', 'outline'] }])
    if (parts[0] === 'writer-schedule') {
      if (method === 'PUT' && (parts[1] === 'pledge' || parts[1] === 'library' || parts[1] === 'own')) writerSchedule = { ...writerSchedule, [parts[1]]: body }
      return json(writerSchedule)
    }
    if (parts[0] === 'user-settings') return json({ theme: previewTheme(), ui: DEFAULT_UI_SETTINGS, kv: {}, migratedFromLocal: true })
    if (parts[0] === 'resources') { const answer = channels.resources(method, parts.slice(1), body); return json(answer.body, answer.status) }
    if (parts[0] === 'channels') { const answer = channels.channels(); return json(answer.body, answer.status) }
    if (parts[0] === 'support') { const answer = support.route(method, parts.slice(1), body, new URLSearchParams(search), headers.get('X-Admin-Id') ?? ''); return json(answer.body, answer.status) }
    if (parts[0] === 'staff') { const answer = feedback.rosterRoute(method, parts.slice(1), body, headers.get('X-Admin-Id') ?? ''); return json(answer.body, answer.status) }
    if (parts[0] === 'project-plan') { const answer = feedback.planRoute(method, parts.slice(1), body, headers.get('X-Admin-Id') ?? ''); return json(answer.body, answer.status) }
    if (parts[0] === 'feedback') { const answer = feedback.route(method, parts.slice(1), body, new URLSearchParams(search), headers.get('X-Admin-Id') ?? ''); return json(answer.body, answer.status) }
    if (parts[0] === 'activity' && parts[1] === 'ribbon') return json(ribbonFixture(localDay()))
    if (parts[0] === 'training') { const answer = training.route(method, parts.slice(1), body); return json(answer.body, answer.status) }
    if (parts[0] === 'presets') { const answer = presets.route(method, parts.slice(1), body); return json(answer.body, answer.status) }
    if (parts[0] === 'map-biomes') { const answer = biomes.route(method, parts.slice(1), body); return json(answer.body, answer.status) }
    if (parts[0] === 'item-kinds') return json(mockItemKinds())
    if (parts[0] === 'character-library') return json(characterLibraryRoute(parts.slice(1), body))
    if (parts[0] === 'map-shapes') { const answer = libraryShapes.route(method, parts.slice(1), body); return json(answer.body, answer.status) }
    if (parts[0] === 'my-map-shapes') { const answer = libraryShapes.myRoute(method, parts.slice(1), body); return answer.status === 204 ? new Response(null, { status: 204 }) : json(answer.body, answer.status) }
    if (parts[0] === 'reader') return socialRoute(method, parts.slice(1), body) ?? readerRoute(method, parts.slice(1), body)
    if (parts[0] === 'library') {
      if (parts[1] === 'recommendations') return json(recommendationsFixture())
      if (parts[1] === 'readers') return json(READERS)
      if (parts[1] === 'books' && parts[3] === 'detail') return json(bookDetailFixture(parts[2]))
      if (parts[1] === 'books') {
        const q = (new URLSearchParams(search).get('q') ?? '').toLowerCase()
        const books = READER_BOOKS.filter(book => !q || `${book.title} ${book.authorName}`.toLowerCase().includes(q))
        return json({ total: books.length, books })
      }
      return notFound()
    }
    if (parts[0] !== 'projects') return notFound()
    if (parts.length === 1) return method === 'GET' ? json([...projects.values()].map(p => p.index)) : notFound()
    if (parts[1] === 'overview') {
      return json([...projects.values()].map(p => ({ index: p.index, outline: p.outline.nodes, progress: SAMPLE_PROGRESS(p.outline.nodes), ...shelfOf(p) })))
    }
    const project = projects.get(parts[1])
    if (!project) return notFound()
    const rest = parts.slice(2)
    if (rest.length === 0) {
      if (method === 'GET') {
        const summary: ProjectSummaryResponse = { index: project.index, outline: project.outline, plot: project.plot, warnings: [] }
        return json(summary)
      }
      if (method === 'PATCH') {
        project.index = { ...project.index, settings: { ...project.index.settings, ...(body as object) } }
        return json(project.index)
      }
      return notFound()
    }
    // The History tab: the outline's and the plot's snapshots (each holding the tree as it is now, so a Restore changes nothing), and three
    // revisions of the first chapter, the last compared with the chapter now as one sentence rewritten.
    if ((rest[0] === 'outline' || rest[0] === 'plot') && rest[1] === 'history') {
      const nodes = rest[0] === 'outline' ? project.outline.nodes : project.plot.nodes
      const list = rest[0] === 'outline'
        ? [{ snapshotId: 'o3', at: atLocal(0, '09:58'), summary: '+1 added, 2 modified' }, { snapshotId: 'o2', at: atLocal(1, '20:31'), summary: '4 modified' }, { snapshotId: 'o1', at: atLocal(3, '19:10'), summary: `+${nodes.length} added` }]
        : [{ snapshotId: 'p2', at: atLocal(1, '15:02'), summary: '+1 added' }, { snapshotId: 'p1', at: atLocal(3, '19:12'), summary: `+${nodes.length} added` }]
      if (rest[2]) return json({ snapshotId: rest[2], treeType: rest[0], createdAt: NOW, trigger: 'auto', nodes })
      return json(list.map(s => ({ snapshotId: s.snapshotId, treeType: rest[0], createdAt: s.at, trigger: 'auto', nodeCount: nodes.length, summary: s.summary })))
    }
    if (rest[0] === 'revision-summaries') {
      const chapter = project.outline.nodes.find(n => n.kind === 'chapter')
      if (!chapter) return json([])
      return json([
        { snapshotId: 'r1', chapterId: chapter.id, createdAt: atLocal(1, '16:20'), label: 'Before the ferry rewrite', trigger: 'manual', wordCount: 1120 },
        { snapshotId: 'r2', chapterId: chapter.id, createdAt: atLocal(0, '10:02'), label: 'Before this session', trigger: 'session', wordCount: 1186 },
        { snapshotId: 'r3', chapterId: chapter.id, createdAt: atLocal(0, '10:15'), label: 'Auto', trigger: 'auto', wordCount: 1302 },
      ])
    }
    if (rest[0] === 'revisions') {
      const chapterId = rest[1]
      if (rest[2] === 'diff') {
        const byId = new Map(project.outline.nodes.map(n => [n.id, n]))
        const inChapter = (id: string | null | undefined): boolean => !!id && (id === chapterId || inChapter(byId.get(id)?.parentId))
        const first = project.outline.nodes.find(n => n.kind === 'moment' && inChapter(n.parentId))
        const changed = new URLSearchParams(search).get('momentId') === first?.id
        return json({ ops: changed
          ? [{ op: 'equal', text: 'Lorem ipsum dolor sit amet. ' }, { op: 'delete', text: 'Consectetur adipiscing elit.' }, { op: 'insert', text: 'Sed do eiusmod tempor, ut labore et dolore.' }, { op: 'equal', text: ' Ut enim ad minim veniam.' }]
          : [{ op: 'equal', text: 'Lorem ipsum dolor sit amet.' }] })
      }
      if (rest[3] === 'revert' && method === 'POST') return json({ snapshotId: 'kept', chapterId, createdAt: NOW, label: 'Before revert', trigger: 'manual', moments: {} })
      return json({ snapshotId: rest[2], chapterId, createdAt: NOW, label: '', trigger: 'manual', moments: {} })
    }
    if (rest[0] === 'outline') {
      if (method === 'PUT') project.outline = body as OutlineTree
      return json(project.outline)
    }
    if (rest[0] === 'plot') {
      if (method === 'PUT') project.plot = body as PlotTree
      return json(project.plot)
    }
    if (rest[0] === 'map-biomes') { const answer = biomes.projectRoute(parts[1], method, body); return json(answer.body, answer.status) }
    if (rest[0] === 'maps') { const answer = maps.route(method, rest.slice(1), body); return answer.body === undefined ? new Response(null, { status: answer.status }) : json(answer.body, answer.status) }
    if (rest[0] === 'items') { const answer = library.route(method, rest.slice(1), body); return answer.body === undefined ? new Response(null, { status: answer.status }) : json(answer.body, answer.status) }
    if (rest[0] === 'characters') { const answer = cast.route(method, rest.slice(1), body); return answer.body === undefined ? new Response(null, { status: answer.status }) : json(answer.body, answer.status) }
    if (rest[0] === 'analytics') return json(analytics(project))
    if (rest[0] === 'activity' && rest[1] === 'facets') return json(facetsFixture(localDay(), FIXTURE_IDS.book))
    if (rest[0] === 'plan') {
      if (method === 'PUT') plans.set(parts[1], body as SchedulePlan)
      return json(plans.get(parts[1]) ?? emptyPlan())
    }
    if (rest[0] === 'planner') {
      if (method === 'PUT') planner = body as Planner
      return json(planner)
    }
    if (rest[0] === 'schedule') return json([])
    if (rest[0] === 'shelf') return json({ progress: SAMPLE_PROGRESS(project.outline.nodes), ...shelfOf(project) })
    if (rest[0] === 'drafts') return json(new URLSearchParams(search).getAll('chapter').map(id => project.drafts[id] ?? { schemaVersion: 2, chapterId: id, updatedAt: NOW, moments: {} }))
    if (rest[0] === 'notes') {
      if (method === 'PUT') project.notes = (body as { notes: ProjectNote[] }).notes
      return json({ notes: project.notes })
    }
    if (rest[0] === 'marks') {
      if (method === 'POST') { const made = { ...mark(`k${project.marks.length + 1}`, 'note', '', 0, 0), ...(body as object) }; project.marks = [...project.marks, made]; return json(made) }
      if (method === 'DELETE') { project.marks = project.marks.filter(x => x.id !== rest[1]); return new Response(null, { status: 204 }) }
      return json(project.marks)
    }
    if (rest[0] === 'revision-flags' && method === 'GET') return json([{
      id: 'fl1', scope: 'passage', type: 'change', note: lorem(5), chapterId: 'c1', momentId: 'c1-act0-sc0-m1', start: 66, end: 130, snippet: lorem(1), stale: false, mergeWith: null, createdAt: NOW, resolvedAt: null, outcome: '',
    }])
    if (rest[0] === 'draft' && rest[1] === 'chapter') {
      const chapterId = rest[2]
      if (rest[3] === 'moment' && method === 'PUT') {
        const text = (body as { body: string }).body
        const chapter = project.drafts[chapterId] ?? { schemaVersion: 2, chapterId, updatedAt: NOW, moments: {} }
        chapter.moments[rest[4]] = { body: text, wordCount: words(text), updatedAt: new Date().toISOString() }
        project.drafts[chapterId] = chapter
        return json({ schemaVersion: 2, momentId: rest[4], outlineNodeId: rest[4], updatedAt: NOW, wordCount: words(text), format: 'markdown', body: text })
      }
      const chapter = project.drafts[chapterId]
      return chapter ? json(chapter) : notFound()
    }
    if (rest[0] === 'publications') {
      const chapterId = rest[1]
      const list = project.publications[chapterId] ?? []
      if (method === 'POST') {
        const draft = project.drafts[chapterId]
        const sections = Object.entries(draft?.moments ?? {}).map(([momentId, m]) => ({ momentId, body: m.body }))
        const pub: Publication = { id: `pub-${list.length + 1}`, chapterId, publishedAt: new Date().toISOString(), wordCount: sections.reduce((n, s) => n + words(s.body), 0), title: 'Lorem ipsum', sections }
        project.publications[chapterId] = [pub, ...list]
        return json(pub)
      }
      return json(list)
    }
    return notFound()
  }

  const fetchStub: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url
    const path = url.replace(/^https?:\/\/[^/]+/, '')
    if (!path.startsWith('/api/')) return notFound()
    const method = (init?.method ?? 'GET').toUpperCase()
    let body: unknown
    if (typeof init?.body === 'string') { try { body = JSON.parse(init.body) } catch { body = undefined } }
    return handle(method, path.slice('/api'.length), body, new Headers(init?.headers))
  }

  return { projects, fetch: fetchStub }
}

// Makes the Writer's requests land on the pretend backend (once).
let installed: ReturnType<typeof createMockBackend> | null = null
export function installMockBackend(): ReturnType<typeof createMockBackend> {
  if (!installed) {
    installed = createMockBackend()
    window.fetch = installed.fetch
  }
  return installed
}

// The character creator's library (/api/character-library): the starter set for writers, and for the Designer's preview the editor's view with a draft in which the
// blazer's two shadows are named and the lantern's shapes are (a part and a picture changed since they were published, as the mockups show them).
let previewLibrary: CharacterLibrary | null = null
const LANTERN_NAMES = ['Handle', 'Cap', 'Cap, its shadow', 'Glass', 'Glass, its shadow', 'Frame bar, left', 'Frame bar, right', 'Frame bar, middle', 'Base', 'Base, its shadow', 'Flame']
function characterLibraryRoute(rest: string[], body: unknown): unknown {
  const library = (previewLibrary ??= starterLibrary())
  if (rest[0] === 'draft') return body
  if (rest[0] === 'editor' || rest[0] === 'publish' || rest[0] === 'discard') {
    const blazer = library.parts.find(p => p.id === 'outer.blazer')
    const lantern = library.items.find(i => i.id === 'item.lantern')
    // (FG4: the blazer's side shadow is made and its folds have their names; the two it draws itself are named here.)
    const names = ['Under the lapels', 'Pocket']
    let n = 0
    const draft: CreatorLayer = {
      parts: blazer ? [{ ...blazer, shapes: blazer.shapes.map(s => (s.tone === 'shadow' && !s.name && n < names.length ? { ...s, name: names[n++] } : s)) }] : [],
      items: lantern ? [{ ...lantern, shapes: lantern.shapes.map((s, i) => ({ ...s, name: LANTERN_NAMES[i] ?? s.name })) }] : [],
      poses: [], expressions: [], hands: [], emotions: [], removedParts: [], removedItems: [], removedPoses: [], removedExpressions: [], removedHands: [], removedEmotions: [], kinds: null,
    }
    return { library, kinds: mockItemKinds().kinds, draft, publishedAt: '2026-12-04T12:00:00Z' }
  }
  return library
}
