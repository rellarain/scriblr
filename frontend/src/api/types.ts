// TypeScript types mirroring the backend's camelCase JSON exactly
// (backend/app/storage/schema.py, backend/app/models/__init__.py).

export type OutlineNodeKind = 'series' | 'book' | 'arc' | 'chapter' | 'act' | 'scene' | 'moment'
export const OUTLINE_KIND_ORDER: OutlineNodeKind[] = ['series', 'book', 'arc', 'chapter', 'act', 'scene', 'moment']

// Any kind strictly deeper than parentKind -- a node's parent must be
// strictly shallower (not necessarily adjacent), so this is exactly the set
// of valid kinds for a new child of a node of this kind.
export function childKindOptions(parentKind: OutlineNodeKind): OutlineNodeKind[] {
  return OUTLINE_KIND_ORDER.slice(OUTLINE_KIND_ORDER.indexOf(parentKind) + 1)
}

// The kinds of flag (backend schema.FlagType): on a draft passage, the project, or an outline or plot node. Before WUI v1, Edit was Change
// and Delete was Remove; the backend reads the old names as the new ones.
export const FLAG_KINDS = ['review', 'add', 'remove', 'merge', 'change', 'simplify', 'expand'] as const
export type FlagType = typeof FLAG_KINDS[number]
export interface NodeFlag {
  type: FlagType
  note: string
}

// How a book's chapters are laid out in the preview (backend PreviewFormat).
export interface PreviewFormat {
  fontFamily: 'serif' | 'sans' | 'mono'
  fontSize: number
  fontStyle: 'normal' | 'italic'
  fontWeight: 'normal' | 'bold'
  textAlign: 'left' | 'justify'
  lineSpacing: number
  // The width of this many spaces in the book's font (it was `paragraphIndent`, in em, before project format 5).
  paragraphIndentSpaces: number
  paragraphSpacing: number
  // The desk's Read view (D1; nothing reads them yet): the page, and a book's front and back pages.
  page?: PageSetup | null
  matter?: BookMatter | null
}
// The page a text is set on in Read (backend PageSetup). Margins are in inches; none = what the size gives.
export const PAGE_SIZES = ['5x8', '5.25x8', '5.5x8.5', '6x9', 'a5', 'a4', 'letter'] as const
export type PageSize = typeof PAGE_SIZES[number]
export type RunningHead = 'none' | 'author' | 'title' | 'chapter'
export interface PageSetup {
  size: PageSize
  marginInside: number | null
  marginOutside: number | null
  marginTop: number | null
  marginBottom: number | null
  chapterNewPage: boolean
  chapterSink: 'top' | 'third' | 'half'
  chapterHead: 'number-title' | 'number' | 'title'
  dropCap: boolean
  runningLeft: RunningHead
  runningRight: RunningHead
  pageNumber: 'none' | 'foot-centre' | 'foot-outside' | 'head-outside'
}
// A book's front and back pages (backend BookMatter): each switched on and, where it has words of its own, filled in.
export interface BookMatter {
  titlePage: boolean
  copyright: boolean
  copyrightText: string
  dedication: boolean
  dedicationText: string
  contents: boolean
  about: boolean
  aboutText: string
}

// How far a chapter has come, in order.
export type ChapterStatus = 'idea' | 'outlined' | 'drafted' | 'revised'
// The desk's (D1; the bookcase keeps ChapterStatus until the desk is turned on): how far a unit has come, read from the work; Done is only ever said
// by the writer. The desk's upgrade reads an idea as empty and outlined as sketched (backend desk_rules.py; lib/desk/unitStatus.ts).
export const UNIT_STATUSES = ['empty', 'sketched', 'drafted', 'revised', 'done'] as const
export type UnitStatus = typeof UNIT_STATUSES[number]

export interface OutlineNode {
  id: string
  kind: OutlineNodeKind
  parentId: string | null
  order: number
  title: string
  synopsis: string
  draftRef: string | null
  flag: NodeFlag | null
  color: string | null
  // A level's own hue, 0-360 (or a neutral swatch): a book's colour, and the series, arc and chapter hues.
  themeHue?: number | null
  // How far (degrees either side of its parent's hue) the colour may sit: 30, 60, 90, 120, 180 or 360; none = the kind's default.
  hueRange?: number | null
  chapterCountTarget: number | null
  // Series-only: how many books it is to have.
  bookCountTarget?: number | null
  // The plotlines that matter to a book, an arc or a chapter (they go down to what is inside it), and the ones from above an arc or a chapter
  // switches off.
  plotlineIds: string[]
  plotlineOffIds?: string[]
  // A book's word goal, or a chapter's own (none = an estimate from its book's, lib/wordGoals.ts).
  wordCountGoal: number | null
  // How far a chapter has come, when said by hand (none = worked out). The desk says it of any level that holds text, in its own words
  // (lib/desk/unitStatus.ts reads either as the other).
  status?: ChapterStatus | UnitStatus | null
  // The desk (D1): a scene written before it has a chapter: of the project, out of numbering, goals and exports until it is placed.
  loose?: boolean
  // Book-only: the outline to fill besides the chapters, and whether the book's goals have dates (Book details: "Deadlines").
  sceneCountTarget?: number | null
  momentCountTarget?: number | null
  goalsDated?: boolean
  // Book and arc: the day it is to be done by (YYYY-MM-DD), for a book whose goals have dates.
  dueDate?: string | null
  // Book-only: the preview's layout (none = the defaults).
  previewFormat?: PreviewFormat | null
  // Scene-only (see backend OutlineNode): where/when/what instead of a
  // title and synopsis. Absent on trees saved before these fields existed.
  // ST9: a scene's time, in any of the project's systems.
  location?: string
  time?: TimeMoment | null
  // Where it happens: plotlines of the Setting element, one on a scene, any number on a chapter or a book (beside their scenes'); `location` is then
  // a scene's typed place that is none of them yet. And a chapter's or a book's own times.
  placeIds?: string[]
  times?: TimeMoment[]
  action?: string
  // When the node was created (absent on nodes made before this existed).
  createdAt?: string | null
  // The moment placed for free drafting (no acts or scenes): under a chapter (its free draft), under a book (the book's) or, while the
  // project has no outline, at the root (the project's). Its draft is kept under its parent's id, or its own at the root.
  freeDraft?: boolean
}

export interface OutlineTree {
  schemaVersion: number
  nodes: OutlineNode[]
}

// An element (the plot elements as a level, PE1) is a node of its own at the top: one for each of the seven in every project (writer/plotElements.ts).
// A place (ST3, setting-timeline-v1.md) is a node of the Setting element: Setting is a tree of places, each at a map level with a map of its own
// (writer/settingLevels.ts).
export type PlotNodeKind = 'element' | 'category' | 'subcategory' | 'cluster' | 'plotline' | 'place' | 'plotpoint'
// The element a category belongs to (the Shelf level's Plot elements, SL3: writer/plotElements.ts): the six the admin sets up, and Custom.
// ST9: Timeline, the eighth, shows the others in time order and holds the time systems; nothing is written under it.
export type PlotElement = 'character' | 'items' | 'setting' | 'timeline' | 'style' | 'conflict' | 'theme' | 'custom'
// What a writer may add under the admin's locked node (SL4): plotlines, and clusters when the admin allows them.
export type WriterAddKind = 'cluster' | 'plotline'
export const PLOT_KIND_ORDER: PlotNodeKind[] = ['category', 'subcategory', 'cluster', 'plotline', 'plotpoint']

// Any kind strictly deeper than parentKind -- mirrors childKindOptions above.
// (An element is never a parent by `parentId` but of its values; its categories are its by their `element`.)
export function plotChildKindOptions(parentKind: PlotNodeKind): PlotNodeKind[] {
  if (parentKind === 'element') return ['category']
  return PLOT_KIND_ORDER.slice(PLOT_KIND_ORDER.indexOf(parentKind) + 1)
}

// What a field holds: 'points' (absent or null: the usual field, a list of plotpoints), 'multi' (any of its options), 'dropdown' (one of them) or
// 'text' (a short text). Each plotline (and the node that defines the field) answers a choice field with plotpoints of its own: one for each
// option ticked (title = the option's label, `optionId` set), the one picked, or one whose title is the text.
// ST9: 'time': each answer is a moment (a plotpoint of the node with `time`), one or several (`many`).
export type PlotFieldKind = 'points' | 'multi' | 'dropdown' | 'text' | 'time'
// One choice of a multi-select or dropdown field.
export interface PlotFieldOption { id: string; label: string }
// A field a node defines. `setId` is the fieldset (a PlotFieldSet of the same node) it is listed under; absent or null = a loose field.
// `locked`: the admin's, on an element (PE3): shown, never changed by the writer.
// `shows` (R3, on the Character element's built-in fields): the part of a look this area is (lib/sheet/areas.ts); none = an area of words.
export interface PlotCustomFieldDef { id: string; name: string; setId?: string | null; kind?: PlotFieldKind | null; options?: PlotFieldOption[]; locked?: boolean; many?: boolean; shows?: string | null }
// What a plotpoint of a character's sheet says of itself (R3): the form it belongs to ('' = the first), whether it follows the look (its title and body are written
// from what was picked), the parts of its area the story states (none = every part), a lock by hand, and how long it holds when not as its area does.
export interface PlotTrait { form: string; made?: boolean; stated?: string[] | null; lock?: boolean; holds?: 'on' | 'here' | null }
// A named group of the fields a node defines (on a category, subcategory, cluster or plotline); it shows on every plotline under the node as its fields do.
export interface PlotFieldSet { id: string; name: string; locked?: boolean }
export interface PlotNode {
  id: string
  kind: PlotNodeKind
  parentId: string | null
  order: number
  title: string
  body: string
  // How a plotpoint was placed before it could be placed many times: one outline node and a paragraph of it. They are read into
  // `placements` when a plot opens (and by the backend), and then left empty.
  assignedMomentId?: string | null
  assignedParagraphIndex?: number | null
  sourceFieldId: string | null
  customFieldDefs: PlotCustomFieldDef[]
  // The fieldsets this node defines, in order (absent in a plot saved before there were fieldsets).
  customFieldSets?: PlotFieldSet[]
  customFieldValues: Record<string, string>
  keywords: string[]
  // Category, subcategory, cluster and plotline: the ids of the other such nodes it is linked to (kept on both ends: plotLinks.ts).
  links?: string[]
  // ST9: a plotpoint's own time (a Time field's answer is a plotpoint with one), and a plotline's or a place's span.
  time?: TimeMoment | null
  span?: TimeSpan | null
  // ST10: on the Timeline element, its eras.
  eras?: TimeEra[] | null
  flag: NodeFlag | null
  // Category and subcategory only: the colour hue, 0-360 (null = the theme's hue for a
  // category, its category's hue for a subcategory).
  hue?: number | null
  // How far (degrees either side of its parent's hue) the colour may sit (30, 60, 90, 120, 180 or 360); none = the kind's default.
  hueRange?: number | null
  // Plotpoints are the values of fields. `fieldId` is the field (a PlotCustomFieldDef id, defined
  // on a category, subcategory or plotline) a value belongs to; `refId` marks a plotline's reference
  // to a value defined on its category or subcategory (title and body are read from that original);
  // `placements` are the places it is put in the outline (it is placed once it has one).
  fieldId?: string | null
  refId?: string | null
  // An answer to a multi-select or dropdown field: the option (a PlotFieldOption id of that field) it answers with.
  optionId?: string | null
  placements?: PlotPlacement[]
  // Before placements each had their own: set only while placed on a moment (see assignedMomentId).
  // Element node only (PE3): the admin's description and keywords, locked, shown before the writer's own (`body` is then the writer's notes).
  adminBody?: string | null
  adminKeywords?: string[]
  // Category: the element it belongs to (none = Custom, where every category from before there were elements stays). Element node: the element it is.
  element?: PlotElement | null
  // The admin's (SL4): a category, subcategory or cluster of a published element preset, put back as the admin has it whenever the plot is read
  // or saved; the writer keeps its colour and adds only `writerAdds` under it.
  locked?: boolean
  writerAdds?: WriterAddKind[]
  awareness?: Awareness | null
  // Plotline only: the character it is (SL5a). Every character has one in the Character element, titled with its name (the backend keeps them so).
  characterId?: string | null
  // Plotline only: the item it is (SL5b), in the Items element, titled with the item's name.
  itemId?: string | null
  // Place (ST3): its map (the backend keeps one for every place; the place's name and level follow it while the old map editor is in use).
  // The Setting element's node: the element's map, the one its top places are on.
  mapId?: string | null
  // Place only: the map level it is at.
  level?: MapLevel | null
  // On a plotpoint of a character's sheet (R3).
  trait?: PlotTrait | null
}
export type Awareness = 'front' | 'back' | 'mid' | 'off'
// One place a plotpoint is put in the outline: a chapter, or an act, a scene or a moment where that is its lowest level in use. A plotpoint can have many (at most one to a target), each standing alone. `awareness` is set only on a moment.
// A pin is on one sentence of a moment's draft: `sentenceIndex` of paragraph `paragraphIndex` (an older paragraph pin is on its first).
export interface PlotPlacement {
  id: string
  targetId: string
  paragraphIndex: number | null
  sentenceIndex?: number | null
  awareness: Awareness | null
  // The desk (D1): two plain switches in place of `awareness` (none = it is known), and which characters know (character plotline ids, of those
  // named in the scene). lib/desk/knows.ts reads either.
  readerKnows?: boolean | null
  charactersKnow?: boolean | null
  knownBy?: string[]
}
export interface PlotTree {
  schemaVersion: number
  nodes: PlotNode[]
}

// One publication of a chapter: a frozen copy of its draft, in outline order.
export interface PublicationSection { momentId: string; body: string }
export interface Publication {
  id: string
  chapterId: string
  publishedAt: string
  wordCount: number
  title: string
  sections: PublicationSection[]
}

export interface ProjectPriority { id: string; label: string; order: number }
export interface ProjectRoutine {
  id: string
  label: string
  daysOfWeek: number[]
  targetWordCount: number | null
}

export interface ProjectManifest {
  outline: string
  plot: string
  draftMoments: string[]
  revisionChapters: string[]
}

export type TimeUnitKind = 'number' | 'named' | 'clock'

export interface TimeUnit {
  id: string
  label: string
  // 'clock' only in a file from before ST9 (the upgrade makes it hours and minutes).
  kind: TimeUnitKind
  names: string[]
  // ST9: how many of the next smaller unit one of it holds (none on the smallest); a named unit's names each their own (`lengths`); the number its
  // count starts at inside the one above (days 1, hours 0; the largest counts on from it both ways).
  holds?: number | null
  lengths?: number[]
  start?: number
}

// ST9: a leap rule: `unit` (its name `name`, or every value) holds `add` more of the next smaller unit when the count of `per` is a multiple of
// `every`, unless of `skip` too (but still when of `keep`).
export interface TimeLeap { unit: string; name?: number | null; add: number; per: string; every: number; skip?: number | null; keep?: number | null }
// ST9: weekdays: names cycling over a unit, from one known moment and the name it has.
export interface TimeCycle { unit: string; names: string[]; at: Record<string, number>; index: number }
// ST9: where a system meets another ("Venus 1/1/1 is Earth 3/4/1884").
export interface TimeAnchor { system: string; at: Record<string, number>; equals: Record<string, number> }
// ST9: a point in time: its system and one value per unit (a named unit's an index into its names).
export interface TimeMoment { system: string; values: Record<string, number> }
// ST9: a plotline's or a place's span.
export interface TimeSpan { start?: TimeMoment | null; end?: TimeMoment | null }
// ST10: an era on the Timeline (a reign, a war): a named span in one calendar, a band over every lane; eras may overlap.
export interface TimeEra { id: string; name: string; start: TimeMoment; end?: TimeMoment | null; hue?: number | null }
export const TIMELINE_MAX_ERAS = 60

// How a project's scenes structure their Time (see backend TimeSystem).
// A time system's link to another (SL7): its largest unit's value `at` is the other's largest unit's value `equals`, one step for one step.
export interface TimeLink {
  systemId: string
  at: number
  equals: number
}

export interface TimeSystem {
  id: string
  name: string
  units: TimeUnit[]
  // Before ST9 (the upgrade makes it an anchor).
  link?: TimeLink | null
  // ST9: where it meets another; its smallest unit in the project's base unit; the smallest unit a moment is told apart by (none: its smallest);
  // the id's pattern ('' = its units in order); leap rules; weekdays.
  anchor?: TimeAnchor | null
  baseLength?: number
  precision?: string | null
  pattern?: string
  leaps?: TimeLeap[]
  cycle?: TimeCycle | null
}

export interface ProjectSettings {
  wordCountTarget: number | null
  bookCountTarget: number | null
  bookWordCountTarget: number | null
  chapterWordCountTarget: number | null
  priorities: ProjectPriority[]
  routines: ProjectRoutine[]
  outlineLevels: OutlineNodeKind[]
  plotLevels: PlotNodeKind[]
  readLevels: OutlineNodeKind[]
  timeSystems: TimeSystem[]
  // ST9: the unit every system's smallest unit is measured in (the hour).
  timeBase?: string
  // What the project is about (the Shelf level's Summary tile, SL1); a project from before it has none.
  description?: string
  // The project's own colour (a hue, 0-360), the root of the Writer's level colours; null = the app theme's default.
  themeHue?: number | null
  // The project's colour follows the app theme's hue (its own themeHue is kept, not shown), and how far from that hue (degrees either side) it may sit.
  hueInherit?: boolean
  hueRange?: number | null
  // How the project's text looks while it is drafted and read (a book may have its own), and what typing does.
  draftFormat?: PreviewFormat | null
  smartTyping?: boolean
  spelling?: boolean
  // The Setting element's levels in use (ST3: the levels a new place is offered at) and the hue each starts a new place with (none: the default).
  settingLevels?: MapLevel[]
  settingLevelHues?: Partial<Record<MapLevel, number>>
  // The desk (D1): the structure guide laid over each of the project's books (lib/desk/guides.ts); none = no guide.
  guideId?: string | null
  // R3: the areas of a character this project does not use (ids of the Character element's fieldsets and fields).
  characterAreasOff?: string[]
}

// The desk's own memory of a project (backend DeskState; D1), so that it opens where the writing stopped: the node whose text the cursor was in
// (none: the project's own text) and how far into it, and the line the writer left for next time.
export interface StoppedAt { nodeId: string | null; offset: number; at: string }
export interface DeskState { stoppedAt: StoppedAt | null; next: string }

export interface ProjectIndex {
  schemaVersion: number
  projectId: string
  title: string
  createdAt: string
  updatedAt: string
  settings: ProjectSettings
  manifest: ProjectManifest
  // A Learning course's project (LUI L5): made at enrolment, off the plan's shelves until it is shelved once the course is complete.
  courseId?: string | null
  shelved?: boolean
}

export interface ProjectSummaryResponse {
  index: ProjectIndex
  outline: OutlineTree | null
  plot: PlotTree | null
  warnings: string[]
}

// One project as the shelves show it: its index, its outline nodes and the progress bars of its books (GET /projects/overview).
export interface ProjectOverview {
  index: ProjectIndex
  outline: OutlineNode[]
  progress: Record<string, BookProgress>
  // The shelf's two bars (the Writer as a bookcase): the words written of the words planned, and the plotlines with plotpoints.
  words?: Measure
  plotlines?: Array<{ id: string; title: string; hue: number | null; total: number; placed: number }>
}

export interface CreateProjectRequest {
  title: string
  // One of the writer's project templates to start from.
  templateId?: string
}

// The Resources article/quiz builder (AUI): the channel list (the app's one
// Interface > Console > Component > Feature tree, see channels/channelTree.ts),
// plus per-node Guide/Tutorials/FAQ content and (console/component/feature
// only) an Exam/Test/Quiz question bank.
export type ResourceNodeKind = 'interface' | 'console' | 'component' | 'feature'

export interface ResourceNode {
  id: string
  kind: ResourceNodeKind
  parentId: string | null
  order: number
  name: string
}

export interface ResourceTutorial {
  id: string
  title: string
  body: string
}

export interface ResourceFaqEntry {
  id: string
  question: string
  answer: string
  source: 'authored' | 'feedback'
  sourceMessageId: string | null
}

export interface ResourceContent {
  guide: string
  tutorials: ResourceTutorial[]
  faq: ResourceFaqEntry[]
}

// An Exam, Test or Quiz of a console, component or feature: its questions written in the markup (lib/markup), each `????` line with its
// permanent id. Not taken: articles and lessons pull its questions in as practice.
export interface ResourceAssessment {
  text: string
}

export interface ResourcesFile {
  schemaVersion: number
  nodes: ResourceNode[]
  content: Record<string, ResourceContent>
  assessments: Record<string, ResourceAssessment>
  // The version of the app's screens merged into `nodes` (backend storage/channels.py).
  screensVersion?: number
}

export interface PromotableFeedbackMessage {
  id: string
  text: string
}

// Plot presets: global (not per project) ready-made plot categories, configured in Admin > Configuration > Plot and offered by the Plot
// sidebar's "+ Preset". A preset is a category with its description, keywords, fields, and subcategories and clusters that have the same.
// A named group of field names on a preset's node: it becomes a fieldset on the node made from it, holding those fields.
export interface PresetFieldset { name: string; fields: PresetField[] }
// A field of a preset that is not a plain list of plotpoints: a multi-select, dropdown or short-text field, with the labels of its options
// (none for a short text). A plain field is just its name.
export interface PresetChoiceField { name: string; kind: 'multi' | 'dropdown' | 'text'; options: string[] }
export type PresetField = string | PresetChoiceField
export interface PresetNodeBase {
  name: string
  description: string
  keywords: string[]
  // The loose fields, in order; each becomes a field on the node made from this one.
  fields: PresetField[]
  // Fieldsets (a name and the field names in it), listed after the loose fields (absent in a preset saved before there were fieldsets).
  fieldsets?: PresetFieldset[]
}
export interface PresetCluster extends PresetNodeBase { id: string }
export interface PresetSubcategory extends PresetNodeBase { id: string; clusters: PresetCluster[] }
// A preset's category and what is under it (its id is its PresetEntry's).
export interface PresetContent extends PresetNodeBase {
  subcategories: PresetSubcategory[]
  // The element it is for (SL4): none is a preset for Custom (the Writer's + Preset); one of the six makes it that element's category, which
  // stands locked in every project once published, with what writers may add under it.
  element?: PlotElement | null
  writerAdds?: WriterAddKind[]
}
export type PresetCard = PresetContent | PresetSubcategory | PresetCluster

// One numbered, frozen copy of a preset.
export interface PublishedPreset { version: number; publishedAt: string; content: PresetContent }

export interface PresetEntry {
  id: string
  // What the admin edits (autosaved).
  draft: PresetContent
  // What the Writer offers; null until published, and again after Unpublish.
  published: PublishedPreset | null
  // Earlier published versions, newest first (the current one is `published`).
  history: PublishedPreset[]
  // The version the next publish gets.
  nextVersion: number
}

// The admin's card for one of the six built-in elements (the plot elements as a level, PE3): the description, keywords, fields and fieldsets
// every project's element gets, locked, once published. Versioned as a preset is; its content has no name (the element's) and no subcategories.
export interface ElementEntry {
  element: PlotElement
  draft: PresetContent
  published: PublishedPreset | null
  history: PublishedPreset[]
  nextVersion: number
}

// `elements`: one card for each built-in element the admin has saved one for (absent before there were any).
export interface PresetCatalog { schemaVersion: number; presets: PresetEntry[]; elements?: ElementEntry[] }

// What a save sends: the drafts in order. Published copies are kept by the server; a preset left out is deleted. The elements' cards given
// replace their drafts; one left out is kept.
export interface PresetDraftList { presets: Array<{ id: string; draft: PresetContent }>; elements?: Array<{ element: PlotElement; draft: PresetContent }> }

// What the Writer's selector reads.
export interface PublishedPresetOut { id: string; version: number; publishedAt: string; content: PresetContent }
export interface PublishedPresetList { presets: PublishedPresetOut[] }

// One progress bar of a book's spine on the shelf: `done` of `total` (a total of 0 = nothing to measure against yet).
export interface Measure { done: number; total: number }

export interface BookProgress {
  plotting: Measure // the book's plotlines that have plotpoints
  outlining: Measure // chapters with acts, scenes or moments below them
  planning: Measure // synopsis, word-count goal, chapter target and time system set
  assignment: Measure // plotpoints placed on a moment
  revision: Measure // chapters with a manual revision
  published: Measure // chapters published at least once
  words: Measure // draft words against the word-count goal (total 0 = no goal)
}

// ---- Learning: the courses (written in AUI's Instructor; training.json) and one learner's progress (training-progress.json); mirrors
// backend/app/storage/training_schema.py (schema 3, the LUI round's shape, lui-v1.md). A course has modules (each with a test), lessons (an
// introduction, articles and a quiz), articles (the reading, exercises and an optional practice on the course project), one project (every
// article's practice) and one exam (its test bank). A quiz, a test and the exam are banks of questions in the markup (each `????` line with its
// permanent id, unique within its text), of which a sitting draws `draw` (0: all, shuffled; the exam: at least one an article).
export interface TrainingAssessment { id: string; title: string; description: string; passMark: number; text: string; draw: number }
export interface TrainingExercises { id: string; text: string }
export type PracticeArea = 'outline' | 'plot' | 'draft' | 'world' | 'reader'
// At least `count` of `what` in `area`, inside what is titled `within` (none: anywhere), with `fields` filled (world) or as keywords (plot).
export interface PracticeCheck { id: string; area: PracticeArea; what: string; count: number; within: string; fields: string[] }
export interface TrainingPractice { id: string; text: string; checks: PracticeCheck[] }
export interface TrainingArticle { id: string; title: string; description: string; body: string; exercises: TrainingExercises; practice: TrainingPractice | null }
export interface TrainingLesson { id: string; title: string; description: string; intro: string; requires: string[]; articles: TrainingArticle[]; quizzes: TrainingAssessment[] }
export interface TrainingModule { id: string; title: string; description: string; requires: string[]; lessons: TrainingLesson[]; tests: TrainingAssessment[] }
export interface TrainingProject { id: string; title: string; description: string }
export interface TrainingCourse {
  id: string; title: string; description: string
  // Its own colour (a hue); null = its first curriculum's.
  hue: number | null
  // The courses that must be complete first; hours before another try at a failed test or exam (0: none).
  requires: string[]; waitHours: number
  // What a question covers where it isn't where it was written: `<owner id>#<question id>` -> articles, lessons or modules of this course.
  covers: Record<string, string[]>
  modules: TrainingModule[]; projects: TrainingProject[]; exams: TrainingAssessment[]
  // The staff roles it is needed for (LUI L8), and how many months it lasts for them (0: for good; past it, the post-test passed again recertifies).
  roles?: StaffRole[]; recertifyMonths?: number
}
export type StaffRole = 'helper' | 'admin' | 'instructor' | 'designer' | 'organizer' | 'manager' | 'director' | 'planner'
// `service`: Learning follows the plan (UUI U1): writer curricula show with Writer or Both, reader ones with Reader or Both, user ones on every plan.
export type CurriculumService = 'user' | 'writer' | 'reader'
export interface TrainingCurriculum { id: string; title: string; description: string; hue: number | null; service: CurriculumService; courseIds: string[] }
export interface TrainingContent { schemaVersion: number; curricula: TrainingCurriculum[]; courses: TrainingCourse[] }
// What a save of the courses sends.
export type TrainingContentDraft = Pick<TrainingContent, 'curricula' | 'courses'>
// `answers`: the answers given in that sitting (LUI L7, so an approved dispute can re-score it; none on attempts kept before).
export interface TrainingAttempt { score: number; passed: boolean; at: string; answers?: TrainingAnswerIn[] }
// The latest answer to a question: what it earned (0-1; null for free writing, which has no score), when, and what was given.
export interface TrainingAnswer { credit: number | null; at: string; text: string }
// An article, lesson or module that wrong answers point to: when, the check that flagged it, and how many answers were wrong. "refresh": an article the
// pre-test found partly known.
export interface TrainingReview { at: string; source: string; wrong: number; kind: 'review' | 'refresh' }
// A course's pre-test: taken once, before the first article, or skipped; the articles it tested out of and those it found to refresh.
export interface TrainingPretest { at: string; skipped: boolean; score: number | null; testedOut: string[]; refresh: string[] }
// One question's answer as a check sends it: `<owner id>#<question id>` (a pulled-in question keeps its own), its credit and what was given.
export interface TrainingAnswerIn { key: string; credit: number | null; text: string }
export interface TrainingProgress {
  schemaVersion: number
  // Course id -> when enrolled.
  enrolled: Record<string, string>
  // Course, module, lesson, article or practice id -> when marked complete.
  completed: Record<string, string>
  // Assessment id -> its latest results, oldest first.
  attempts: Record<string, TrainingAttempt[]>
  // `<owner id>#<question id>` -> the latest answer to it (an article's exercises, a quiz, a test or the exam).
  answers: Record<string, TrainingAnswer>
  // Article, lesson or module id -> why it is to review (LUI L3).
  review: Record<string, TrainingReview>
  // Course id -> its pre-test (LUI L4).
  pretests: Record<string, TrainingPretest>
  // A writing course's id -> its Writer project, made at enrolment; a reading course's id -> the Reader book its practice is on (LUI L5).
  projects: Record<string, string>
  books: Record<string, string>
  // Course id -> local day -> the 10-minute slots with activity that day, on its Learning pages and in the Writer on its project (LUI L6).
  time: Record<string, Record<string, TrainingTimeDay>>
  // The learner's disputes of answers marked wrong, oldest first (LUI L7).
  disputes: TrainingDispute[]
}
// A dispute (LUI L7): the question (its key), the check it was answered in, the answer and what it earned, why it should count; then the
// instructor's decision (approved: the share it now earns; the instructor's words; how many attempts were re-scored).
export interface TrainingDispute {
  id: string
  key: string
  checkId: string
  answer: string
  credit: number
  rationale: string
  at: string
  status: 'waiting' | 'approved' | 'declined'
  decidedBy: string | null
  decidedByName: string
  decidedAt: string | null
  awarded: number | null
  explanation: string
  rescored: number
}
export interface TrainingDisputeIn { key: string; checkId: string; answer: string; credit: number; rationale: string }
export interface TrainingDecision { approve: boolean; credit: number; explanation: string }
export interface TrainingTimeDay { learning: number[]; writer: number[] }
export type TrainingTimeWhere = 'learning' | 'writer'
// A course's practice checked on its project or book: each check's count against what it needs.
export interface PracticeCheckResult { id: string; have: number; need: number; met: boolean }
export interface PracticeResult { practiceId: string; checks: PracticeCheckResult[]; met: boolean }
export interface PracticeOut { state: TrainingState; results: PracticeResult[]; projectId: string | null; bookId: string | null }
export interface TrainingState { content: TrainingContent; progress: TrainingProgress }

// ---- what readers see of maps and characters ----
// `revealAt` is a chapter number of the published edition (null = from the start). `reveals` holds the same for a part: a map's symbols, labels and shapes (by id), a
// character's fields (by key). `fields` are the fields of a character that are shown: CHARACTER_SHARE_FIELDS, and "field:<id>" for a field of the author's own.
export interface ReaderShare { published: boolean; revealAt: number | null; reveals: Record<string, number>; fields: string[] }
export const NO_SHARE: ReaderShare = { published: false, revealAt: null, reveals: {}, fields: [] }
export const shareOf = (doc: { reader?: ReaderShare }): ReaderShare => doc.reader ?? NO_SHARE
export const CHARACTER_SHARE_FIELDS = [
  ['role', 'Role'], ['age', 'Age'], ['occupation', 'Occupation'], ['aliases', 'Other names'], ['summary', 'In a sentence'],
  ['appearance', 'Appearance'], ['height', 'Height'], ['build', 'Build'], ['skin', 'Skin'], ['hair', 'Hair'], ['eyes', 'Eyes'], ['face', 'Face'], ['voice', 'Voice'], ['bearing', 'Bearing'],
  ['style', 'How they dress'], ['marks', 'Distinguishing marks'], ['personality', 'Personality'], ['goal', 'What they want'],
  ['motivation', 'Why they want it'], ['fear', 'What they fear'], ['flaw', 'Their flaw'], ['strength', 'Their strength'], ['background', 'History'], ['possessions', 'Possessions'], ['relationships', 'Relationships'],
] as const
// A link between a plot node ("plot:<id>"), a character ("char:<id>") and a place ("place:<mapId>/<symbolId>"): one record for both ends.
export interface WorldLink { a: string; b: string }
export interface ExtrasChapter { n: number; chapterId: string; title: string }
export interface ExtrasWarning { kind: 'map' | 'place' | 'character'; targetId: string; name: string; revealAt: number; sceneId: string; sceneTitle: string; chapter: number }
export interface BookExtrasInfo { bookId: string; title: string; chapters: ExtrasChapter[]; warnings: ExtrasWarning[] }
export interface ReaderCharacterField { key: string; label: string; value: string }
export interface ReaderCharacterLink { targetId: string; targetName: string; label: string; description: string }
export interface ReaderCharacter { id: string; name: string; portrait?: LegacyPortrait; creatorLook?: CreatorLook | null; fields: ReaderCharacterField[]; relationships: ReaderCharacterLink[] }
// `biomes` are the biomes the shown maps are drawn with.
export interface BookExtras {
  bookId: string; reach: number; maps: MapDoc[]; characters: ReaderCharacter[]; biomes?: Record<string, MapBiome>
  lockedMaps: number; lockedCharacters: number
}

// ---- Maps (the setting) ----
export type MapKind = 'world' | 'town' | 'interior'
// What a map holds, from the largest to the smallest (a star system holds planets, a nation its states ...).
export type MapLevel = 'dimensional' | 'intergalactic' | 'galactic' | 'planetary' | 'continental' | 'national' | 'regional' | 'local' | 'architectural' | 'interior'
// Metric and imperial convert into each other; custom (paces, leagues, cells ...) keeps its unit as written.
export type MapUnits = 'metric' | 'imperial' | 'custom'
export type MapLayerKind = 'terrain' | 'shapes' | 'symbols' | 'labels' | 'notes'
// The palette of a map from before levels (kept unused in the file once the map is traced into biome shapes).
export interface MapTerrain { id: string; name: string; color: string; builtIn: boolean }
export interface MapLayer { id: string; name: string; kind: MapLayerKind; visible: boolean; locked: boolean }
// A biome: what colours the land (or a floor, or space). `color` is how it looks at sea level; `levels` the levels it is offered on (none = its group's);
// a retired biome is no longer offered, and maps that use it keep its colour. The admin's list is published to every project; a project adds its own ("own_" ids).
// `planet` and `star`: the kinds of planet and star of the space levels (a planet's or star's shape takes one as its biome).
export type MapBiomeGroup = 'land' | 'water' | 'material' | 'space' | 'planet' | 'star'
export interface MapBiome { id: string; name: string; color: string; group: MapBiomeGroup; levels: MapLevel[]; retired: boolean }
export interface PublishedBiomes { version: number; publishedAt: string; biomes: MapBiome[] }
export interface MapBiomeCatalog { schemaVersion: number; seedVersion: number; draft: MapBiome[]; published: PublishedBiomes | null; history: PublishedBiomes[]; nextVersion: number }
export const MAP_MAX_PROJECT_BIOMES = 64
export const MAP_MAX_BIOMES = 128
// What lies under every biome shape: a biome and its height (in the map's height unit: metres, feet on an imperial map).
export interface MapBase { biome: string; height: number }
// The look of a map from before levels (kept as stored, no longer used).
export type MapThemeName = 'parchment' | 'modern' | 'night' | 'blueprint'
// A stamp from before shape libraries (only in old map files: the server turns each into a marker shape with the same id).
export interface MapSymbol { id: string; layerId: string; kind: string; x: number; y: number; size: number; color: string | null; name: string; mapIds: string[] }
// A place as the project lists it: `key` is what a scene stores (`mapId/placeId`), `path` the maps it is inside and its name.
export interface MapPlace { key: string; mapId: string; placeId: string; name: string; path: string; kind: string; mapTitle: string; mapIds: string[] }
// A line of text centred on a point; `size` is its height in cells.
export interface MapLabel { id: string; layerId: string; text: string; x: number; y: number; size: number }
// A point of a line or of a region's outline, in cells. A smooth point is a curve through it; (hx, hy) is its handle, where the curve leaves it relative to
// the point (it arrives on the other side), or null for the handle the neighbouring points make.
// `weld` (ST4b): the points of any shapes that share it are one point, moved together; a run of them is a piece two shapes share.
export interface MapShapePoint { x: number; y: number; smooth: boolean; hx: number | null; hy: number | null; weld?: string | null }
// A shape's line of symmetry (ST4b): through (x, y), in cells, at `angle` degrees (0 runs across, 90 down; kept 0 up to 180).
export interface MapMirror { x: number; y: number; angle: number }
// An orbit is the path a planet or a moon goes round on (its `ellipse`; no points), on a space map.
export type MapShapeType = 'line' | 'region' | 'biome' | 'orbit'
// `halo` draws no line: a ring in the map's halo colour round the shape, so a marker reads over any land.
// `canyon` and `bridge` (ST5): a gorge cut into the land, and a bridge over water or a gorge.
export type MapLineStyle = 'solid' | 'dashed' | 'dotted' | 'road' | 'wall' | 'fence' | 'halo' | 'canyon' | 'bridge'
// `glow`: a soft light inside the edge (a nebula, a territory of space).
export type MapPattern = 'solid' | 'hatch' | 'cross' | 'dots' | 'glow'
export type MapHeightMode = 'none' | 'raise' | 'lower' | 'set'
// How a biome shape's height change spreads over it (see mapHeights.ts), and the political areas a region can be.
export type MapProfile = 'plateau' | 'hill' | 'peak' | 'basin'
export type MapPolitical = 'nation' | 'state' | 'municipality'
export const MAP_MAX_SLOPE = 64
export const MAP_MAX_HEIGHT_RANGE = 100000
export const MAP_MAX_ROUGH = 100
export const MAP_MAX_HOLES = 64
// A line (a river, a road, a border, a wall, a fence), a region (a closed outline, filled over the land) or a biome shape (a closed outline on the biomes
// layer: the land itself, in its biome's colour, lifted or sunk by its height). `color` is the line's (null = the ink), `width` is in cells; a region's
// `fill` is null for the line colour, with how solid it is and a pattern over it. A region or biome shape with a `name` is a place; `mapIds` open from it.
export interface MapShape {
  id: string; layerId: string; type: MapShapeType; points: MapShapePoint[]
  style: MapLineStyle; color: string | null; width: number
  fill: string | null; opacity: number; pattern: MapPattern
  // A biome shape's biome (null = keeps the biome under it), and what it does to the height under it (by `height`, in the map's height unit).
  biome?: string | null; heightMode?: MapHeightMode; height?: number
  // How the height change spreads (absent = plateau), and how far in from the edge the slope reaches, in cells (0 = the whole shape for a hill).
  profile?: MapProfile; slope?: number
  // A region that is a nation, a state or province, or a municipality (null or absent = an ordinary region).
  political?: MapPolitical | null
  name?: string; mapIds?: string[]
  // The map whose outline this shape is (ST3): a place's outline is a shape on its parent's map.
  outlineOf?: string | null
  // More rings of a closed shape, filled with its outline by the even-odd rule: a ring inside is a hole, a ring apart is another piece.
  holes?: MapShapePoint[][]
  // Its line of symmetry (ST4b; none = not symmetric): each side is the mirror image of the other.
  mirror?: MapMirror | null
  // A line that refines one this map takes from the map above (ST5: its id there), which is then not drawn here.
  refines?: string | null
  // How rough its edge is drawn (0-100: a seeded wobble of the outline, the same for the fill, the heights and picking), and the seed.
  rough?: number; seed?: number
  // The library shape it was placed from ("marker:castle", "land:island" ...), so the legend can name markers.
  kind?: string | null
  // An orbit's path (orbits only); for a planet or a moon, the orbit it goes round on and where on it.
  ellipse?: MapEllipse | null
  orbit?: MapOrbitRef | null
  // A wall's doors, windows and arches, each on one piece of it: on a line, or (ST6) on a room's edge.
  openings?: MapOpening[]
  // ST6: a room's walls (a closed shape whose edges are walls), a wall line's material and height, or a thick wall shape's (a closed shape in the wall style).
  wall?: MapWall | null
  // ST6: how far below the surface it lies (the map's height unit; 0 = on it): a tunnel or a cave on the map below, or a road or a river under the land.
  depth?: number
  // ST7: a line that is a river (its widths, how it is drawn, its stretches) or a road (its surface, what is at its crossings); a water shape that fills a
  // hollow of the land to a level.
  river?: MapRiver | null
  road?: MapRoad | null
  lake?: MapLake | null
  // ST8: a contour shape (a biome shape with no biome: its outline is a line of the land at its height) or a spot height (its middle is a point at it).
  contour?: MapContour | null
  // Its changes over the story (M3): built, changed (a new shape from then on), ruined or gone, each from a point of the story.
  history?: MapPlaceChange[]
  // Drawn faded and broken: a ruined place on the map shown at a point (that view's only; never saved).
  ruined?: boolean
  // A line that is a route (M4): the places it runs from and to, and the ways it can be travelled.
  route?: MapRoute | null
}
// The ways to travel a route, and a route: the ids of the places (shapes of the map) at its start and end ('' = none) and the ways it can be travelled (one at least).
export type MapTravelMode = 'foot' | 'cart' | 'horse' | 'ship'
export interface MapRoute { start: string; end: string; modes: MapTravelMode[] }
// How far each way goes in a day, in the map's unit, beside the day's travel on foot (`pace`); none = about so many times a walker's.
export interface MapTravel { cart?: number | null; horse?: number | null; ship?: number | null }
// A change of a place at a point of the story (`at`, an outline chapter or scene): built there (not there before), changed (`points`, its shape from then on;
// none = as before), ruined or gone; with a few words ("the fire").
export type MapPlaceState = 'built' | 'changed' | 'ruined' | 'gone'
// ST10: at a point of the story (`at`, an outline chapter or scene; '' when at a moment) or at a moment (`time`, which wins). A place's span is its outline's
// changes `span-start` and `span-end` (kept by the server from the place).
export interface MapPlaceChange { id: string; at: string; state: MapPlaceState; note: string; points: MapShapePoint[]; time?: TimeMoment | null }
// A door, a window or an arch in a wall: on piece `seg` (from point `seg` to the next), its middle `t` along it (0-1), `width` cells wide; a door swings to
// one side of the wall or (`flip`) the other.
// ST6: also a gate or a secret door, on a room's edge too; its state from the start of the story and its changes from points of the story on (Timeline
// moments in ST10), and the map it opens (a cellar, another building).
export type MapOpeningKind = 'door' | 'window' | 'arch' | 'gate' | 'secret'
export type MapOpeningState = 'open' | 'closed' | 'locked' | 'bricked'
export interface MapOpeningChange { id: string; at: string; state: MapOpeningState; time?: TimeMoment | null }
export interface MapOpening {
  id: string; seg: number; t: number; width: number; kind: MapOpeningKind; flip: boolean
  state?: MapOpeningState; changes?: MapOpeningChange[]; mapId?: string | null
}
// What a wall is built of (ST6), how high (in the map's height unit), and a room's wall thickness in cells (a wall line's is its width).
export type MapWallMaterial = 'stone' | 'brick' | 'timber' | 'plaster' | 'iron'
export interface MapWall { material: MapWallMaterial; height: number; thickness: number }
// ST7: a river flows from its first point (its source) to its last (its mouth), `source` and `mouth` cells wide there, drawn as a tapering line or a
// ribbon with banks; each stretch (from `start` to `end`, fractions of its length from the source) runs at a pace, with its speed in km/h if given.
export type MapRiverPace = 'still' | 'slow' | 'steady' | 'fast' | 'rapids' | 'falls'
export interface MapRiverStretch { id: string; start: number; end: number; pace: MapRiverPace; speed?: number | null }
export interface MapRiver { source: number; mouth: number; ribbon?: boolean; stretches?: MapRiverStretch[] }
// ST7: a lake that fills a hollow: its water level (the map's height unit) and the point it was filled from (cells).
export interface MapLake { level: number; x: number; y: number }
// ST8: a contour's height (the map's height unit), and whether it is a spot height.
export interface MapContour { height: number; spot?: boolean }
// ST7: a road's surface, and what is at its `n`th crossing of a river (counted along the road) when it is not a bridge.
export type MapRoadSurface = 'paved' | 'cobbled' | 'gravel' | 'dirt' | 'trail'
export type MapCrossingKind = 'bridge' | 'ford' | 'ferry' | 'none'
export interface MapRoadCrossing { river: string; n: number; kind: MapCrossingKind }
export interface MapRoad { surface: MapRoadSurface; crossings?: MapRoadCrossing[] }
// A floor of a building (a map inside an architectural map): its place among the floors (-3 to 20; 0 = the ground floor) and its own name ('' = from its place).
export interface MapFloor { order: number; name: string }
// The path of an orbit: its centre and two radii in cells, turned `turn` degrees clockwise (-180 to 180) about the centre.
export interface MapEllipse { cx: number; cy: number; rx: number; ry: number; turn: number }
// Where a body is on an orbit: the orbit's id and the angle along it (degrees, 0 = the orbit's own right, clockwise).
export interface MapOrbitRef { id: string; angle: number }
// A shape of a library: a line, region or biome shape in a box of 1 by 1 (`w` by `h` cells when placed at its own size), with what it is drawn with
// (heights in metres). The admin's default shapes are offered to every project by level (none = every level); "My shapes" are a writer's own.
export type MapShapeCategory = 'land' | 'space' | 'building' | 'marker'
export interface MapLibraryShape {
  id: string; name: string; category: MapShapeCategory; levels: MapLevel[]; type: MapShapeType
  w: number; h: number; points: MapShapePoint[]; holes: MapShapePoint[][]
  style: MapLineStyle; color: string | null; width: number; fill: string | null; opacity: number; pattern: MapPattern
  biome: string | null; heightMode: MapHeightMode; height: number; profile: MapProfile; slope: number; rough: number
}
export interface PublishedMapShapes { version: number; publishedAt: string; shapes: MapLibraryShape[] }
export interface MapShapeCatalog { schemaVersion: number; seedVersion: number; draft: MapLibraryShape[]; published: PublishedMapShapes | null; history: PublishedMapShapes[]; nextVersion: number }
export const MAP_MAX_LIBRARY_SHAPES = 300
// One of a writer's own shapes, kept in the app for every project, with the project it came from.
export interface MyMapShape extends MapLibraryShape { projectId: string; projectTitle: string; savedAt: string }
export const MAP_MAX_MY_SHAPES = 300
// Where a place's map sits on the map it is inside (ST5): its square (0, 0) is at (x, y) there, and one of its squares is `scale` squares there.
// Pinned when the place gets its outline (fitted into the outline's bounds); `parent` is the map it was pinned on.
export interface MapFrame { parent: string; x: number; y: number; scale: number }
export interface MapDoc {
  schemaVersion: number
  id: string
  title: string
  level: MapLevel
  // 2 = biome shapes over `base` (every map once it is opened by this build); 1 = painted cells (from before levels: the server traces them).
  mapFormat: number
  base: MapBase
  units: MapUnits
  parentId: string | null
  // Where it sits on the map it is inside, if it is a place's map (ST5; kept by the server).
  frame?: MapFrame | null
  order: number
  width: number
  height: number
  // What one cell is, in `unit` (km, mi, m, ft, or a custom unit such as paces).
  cellSize: number
  unit: string
  // How far a traveller goes in a day, in `unit` (null = not set): on foot; and by cart, on horseback and by ship (M4).
  pace: number | null
  travel?: MapTravel | null
  layers: MapLayer[]
  labels: MapLabel[]
  shapes: MapShape[]
  // Stamps from before shape libraries: only in old map files (the server turns them into marker shapes).
  symbols?: MapSymbol[]
  // From before levels, kept as stored by the server (a save leaves them as they were): the old kind, look, palette and painted cells.
  kind?: MapKind
  theme?: MapThemeName
  terrains?: MapTerrain[]
  cells?: number[]
  legacyGrid?: number[] | null
  scaleBar: boolean
  compass: boolean
  legend: boolean
  // The height that reads lightest (the same depth darkest), in the map's height unit (null or absent = the level's); contour lines and relief shading.
  heightRange?: number | null
  contours?: boolean
  relief?: boolean
  // ST8: the step between contour shapes (a new one is a step above the one round it), in the map's height unit (none = the level's).
  heightStep?: number | null
  // What readers may see of the map (absent = nothing).
  reader?: ReaderShare
  // A version of another map as it is later in the story: the map it is a version of, and the outline chapter or scene from which it is the true one (absent = not a version).
  versionOf?: string | null
  appliesFrom?: string | null
  // The paths of characters over the map.
  journeys?: MapJourney[]
  // ST10: what an upgrade did to the map (its versions folded into its shapes' changes), shown until it is closed.
  notice?: string
  updatedAt: string
  // A floor of a building (a map inside an architectural map); none = not a floor.
  floor?: MapFloor | null
}
// Where a character is from a point of the story (an outline chapter or scene, `at`; '' = not placed yet), in cells.
export interface MapJourneyStop { id: string; x: number; y: number; at: string; note: string; time?: TimeMoment | null }
export interface MapJourney { id: string; characterId: string; color: string | null; stops: MapJourneyStop[] }
export const MAP_MAX_JOURNEYS = 40
export const MAP_MAX_STOPS = 200
export interface MapSummary {
  id: string; title: string; kind?: MapKind; level: MapLevel; parentId: string | null; order: number; width: number; height: number; updatedAt: string
  versionOf?: string | null; appliesFrom?: string | null
  floor?: MapFloor | null
}
export interface MapCreate { title?: string; level?: MapLevel; units?: MapUnits; width?: number; height?: number; cellSize?: number; unit?: string; parentId?: string | null; base?: MapBase; floor?: MapFloor | null }
export const MAP_MAX_SIDE = 2400
// A map at a glance (ST4, GET /maps/outlines/all): its size and level, and the outline of each place on it (the shape, and the map it opens).
export interface PlaceOutline { shapeId: string; mapId: string; type: MapShapeType; points: MapShapePoint[] }
export interface MapOutlines { mapId: string; level: MapLevel; width: number; height: number; frame?: MapFrame | null; outlines: PlaceOutline[] }

// ---- the local account (UUI U1) ----
// A plan opens interfaces and sets limits (backend account_store.py): Free, Reader, Writer or Both, with a Writer step (0 = Writer, 1 = Writer+ …:
// 3 project shelves a step, and 5 maps, 30 characters and 100 items a project) and a Reader step (10 borrowing credits a month, kept up to 3 months).
export type PlanKind = 'free' | 'reader' | 'writer' | 'both'
export interface AccountPlan { kind: PlanKind; writerStep: number; readerStep: number }
export type AccountInterface = 'uui' | 'vui' | 'lui' | 'wui' | 'rui' | 'hui' | 'aui'
export type AccountService = 'user' | 'writer' | 'reader'
export type AccountRole = 'writer' | 'reader' | 'helper' | 'admin'
export interface AccountLimits { shelves: number; maps: number; characters: number; items: number; creditsPerMonth: number; creditsKept: number }
export interface ProjectUse { projectId: string; title: string; maps: number; characters: number; items: number }
// The author profile (U2): a link the About the author page and HUI's Chat › User show.
export interface AuthorLink { name: string; url: string }
export interface AccountView {
  name: string; email: string; picture: string | null; orgId: string
  // The pen name, else the name (the header card); the author profile (exports, HUI's Chat › User).
  displayName: string; penName: string; bio: string; links: AuthorLink[]
  hasPassword: boolean; passwordChangedAt: string | null; passkeys: Array<{ id: string; name: string; addedAt: string }>
  plan: AccountPlan; planName: string; roles: AccountRole[]; opens: AccountInterface[]; learning: AccountService[]
  limits: AccountLimits; usage: { projects: number; perProject: ProjectUse[] }
}
export interface AccountProfile { name: string; email: string; penName: string; bio: string; links: AuthorLink[] }
// What the browser needs to make a passkey (WebAuthn), from `POST /api/account/passkeys/challenge`; good for five minutes.
export interface PasskeyChallenge { challenge: string; rpName: string; userId: string; userName: string; userDisplayName: string; excludeCredentialIds: string[] }
// A passkey the browser made, as it is kept: its id, public key (base64url) and algorithm, and the client data that names the challenge.
export interface NewPasskey { name: string; credentialId: string; publicKey: string; algorithm: number; clientDataJSON: string }

// ---- characters (the cast) ----
// A character looks the way its look from the character creator says (`CreatorLook`, below); no image is stored. The older portrait card's choices (the portrait builder,
// taken out in C3c) and the look of the figure before it are kept in the file as they were and passed back untouched: a character whose look has not been made yet is
// drawn in the look its portrait becomes (`lookOfPortrait`).
export type LegacyLook = Record<string, unknown>
export type LegacyPortrait = Record<string, unknown>
export const CHARACTER_MAX_FIELDS = 30
export const CHARACTER_MAX_RELATIONSHIPS = 80
export const CHARACTER_MAX_STATES = 300
export const CHARACTER_MAX_STAGES = 20
export const CHARACTER_MAX_EVENTS = 100
export const CHARACTER_MAX_POSSESSIONS = 80
export const CHARACTER_MAX_CHANGES = 20
export interface CharacterField { id: string; label: string; value: string }
// Who the character is: identity, personality and psychology, background, and fields of the author's own.
export interface CharacterProfile {
  role: string; age: string; occupation: string; aliases: string; summary: string; personality: string
  goal: string; motivation: string; fear: string; flaw: string; strength: string; background: string
  // How the character looks, in words: a paragraph, and the things a stranger would notice.
  appearance: string; height: string; build: string; skin: string; hair: string; eyes: string; face: string; voice: string; bearing: string; style: string; marks: string
  fields: CharacterField[]
}
export interface CharacterPossession { id: string; name: string; description: string }
export type RelationshipKind = 'family' | 'friend' | 'ally' | 'rival' | 'enemy' | 'romance' | 'mentor' | 'other'
// For a family link: who the other character is to this one.
export type FamilyRole = 'parent' | 'child' | 'spouse' | 'sibling'
// How a relationship changes at a point of the story (`at` is an outline chapter or scene).
export interface RelationshipChange { id: string; at: string; label: string; note: string; time?: TimeMoment | null }
// R3: a relationship is kept on both characters. `label` is what the other is to this one, `back` what this one is to the other (the other's `label`), and `pair` the id
// the two records share (the backend keeps the other end in step when one is saved).
export interface CharacterRelationship { id: string; targetId: string; kind: RelationshipKind; family: FamilyRole | null; label: string; description: string; changes: RelationshipChange[]; back?: string; pair?: string }
// What is true of the character from a point of the story until the next state.
// One area's part of a look (R3, lib/sheet/areas.ts): only the keys its area has.
export interface LookChange {
  parts?: Partial<Record<CreatorCategory, string[]>>; colours?: Partial<Record<CreatorSlot, string | null>>; partColours?: Record<string, string>
  body?: Partial<CreatorBodySliders>; pose?: string; expression?: string; emotion?: CreatorLookEmotion | null
}
// A form of the character (R3; a state before it): its `name`, whether it stands `outside` the story, and its `changes` by area. Its look is the first form's (the
// character's own look) with the changes of the forms before it and its own (lib/sheet/forms.ts). One from before may still hold a whole copy (`creatorLook`).
export interface CharacterState {
  id: string; at: string; storyTime: string; mood: string; goal: string; where: string; note: string; inventory: string[]
  name?: string; outside?: boolean; changes?: Record<string, LookChange>
  // ST10: at a moment instead of its point (`at` '' then).
  time?: TimeMoment | null
  // The oldest look captured with the state (no longer shown), and an older captured portrait (read as the look it becomes).
  snapshot?: LegacyLook | null
  portrait?: LegacyPortrait | null
  // How the character looks from this point, in the character creator (a copy of the look; none = not captured).
  creatorLook?: CreatorLook | null
}
export interface ArcStage { id: string; name: string; note: string; at: string | null; time?: TimeMoment | null }
// `when` is the words from before ST10; `time` its moment.
export interface LifeEvent { id: string; when: string; title: string; note: string; time?: TimeMoment | null }
export interface CharacterDoc {
  schemaVersion: number; id: string; name: string; order: number; portrait?: LegacyPortrait
  // How the character looks, made in the character creator (none until it is made: it starts from the portrait).
  creatorLook?: CreatorLook | null
  look?: LegacyLook; updatedAt: string
  profile: CharacterProfile; possessions: CharacterPossession[]; relationships: CharacterRelationship[]; states: CharacterState[]; arc: ArcStage[]; events: LifeEvent[]
  // The chapters and scenes of the outline the character is tagged on.
  appearances: string[]
  // (R3) When they were born: their age at a point of the story is worked out from it.
  born?: TimeMoment | null
  // What readers may see of the character (absent = nothing).
  reader?: ReaderShare
}
export interface CharacterSummary { id: string; name: string; order: number; updatedAt: string; portrait?: LegacyPortrait; creatorLook?: CreatorLook | null }

// ---- items (the library of things that change hands) ----
// The kinds an item starts with; writers choose from the admin's list (`/api/item-kinds`), and an item keeps a kind the list has dropped.
export const ITEM_KINDS = ['weapon', 'tool', 'clothing', 'jewel', 'document', 'vehicle', 'treasure', 'other'] as const
export const ITEM_MAX_HOLDINGS = 200
export const ITEM_MAX_HOLDERS = 12
export const ITEM_MAX_STATES = 100
export const ITEM_MAX_AMOUNT = 1_000_000
export interface ItemKind { id: string; name: string }
// Who has an item from a point of the story: `holders` are one or more characters ("char:<id>", together), or one place ("place:<mapId>/<symbolId>"), or one other item it
// is inside ("item:<id>"); none is nobody known. `at` is an outline chapter or scene (empty: from the start). A counted item says how many in `amount`.
export interface ItemHolding { id: string; holders: string[]; at: string; note: string; amount: number | null; time?: TimeMoment | null }
// How an item is from a point of the story on (broken, mended): a few words and, if wanted, a colour.
// How an item is from a point on: a few words, and if wanted a colour and a picture of its own (an item picture of the creator's library; empty or missing: the item's).
export interface ItemState { id: string; at: string; text: string; color: string; picture?: string; time?: TimeMoment | null }
export interface ItemDoc {
  schemaVersion: number; id: string; name: string; order: number; kind: string; description: string; notes: string
  // Its colour, "#rrggbb", or empty (its picture's own colour, or none).
  color: string
  // Its picture: an item picture of the character creator's library (empty or missing: none).
  picture?: string
  // Worn: an accessory or a garment of the creator's library this item is (the satchel is the Shoulder bag); a character wears it while they have the item (empty: not worn).
  wornAs?: string
  // A number of things (30 silver coins): each holding then says how many.
  counted: boolean
  holdings: ItemHolding[]
  states: ItemState[]
  // The chapters and scenes where a word the Draft took for its name is not it (not listed to record again).
  setAside: string[]
  updatedAt: string
}
export interface ItemSummary { id: string; name: string; kind: string; order: number; updatedAt: string }
export interface ItemCreate { name?: string; kind?: string }
export interface CharacterCreate { name?: string; portrait?: LegacyPortrait; look?: LegacyLook; creatorLook?: CreatorLook | null }


// ---- the character creator's library (CharacterLibrary in schema.py; app-level, `/api/character-library`) ----
// The figure is drawn front on in its own units: x from 0 to 200 with the middle at 100, y down from the crown. One base body (the average adult standing) stretches with
// the writer's sliders; parts are shapes drawn in the frame of a body area, so they follow it when it stretches or moves.
export const CREATOR_AREAS = ['head', 'neck', 'torso', 'upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot'] as const
export type CreatorArea = typeof CREATOR_AREAS[number]
// The colour a shape takes from the look; `white` and `dark` are the fixed light and dark of the palette (eye whites, pupils).
export const CREATOR_SLOTS = ['skin', 'hair', 'eyes', 'lips', 'cloth1', 'cloth2', 'cloth3', 'accent', 'metal', 'white', 'dark'] as const
export type CreatorSlot = typeof CREATOR_SLOTS[number]
export const CREATOR_CATEGORIES = ['body', 'head', 'ears', 'eyes', 'brows', 'nose', 'mouth', 'marks', 'facialHair', 'hair', 'top', 'bottom', 'dress', 'outer', 'shoes', 'accessory'] as const
export type CreatorCategory = typeof CREATOR_CATEGORIES[number]
// A point of a shape in its area's frame: across (u: 0 the middle line of the area, 1 its edge, more outside it) and along (v: 0 its start, 1 its end). A third value 1 makes
// it a corner; else the outline curves through it.
export type CreatorPoint = [number, number] | [number, number, 1]
// A point that follows something else: a place in another area's frame, or a face landmark with an offset (it moves with the expression). Or (C5b) it stays where
// it is drawn and follows the expression by a blend of landmarks' moves, each by its weight (0 to 1): a brow's middle half its inner end and half its outer end.
export type CreatorPin = { area: CreatorArea; u: number; v: number } | { landmark: string; du: number; dv: number } | { follow: Record<string, number> }
export interface CreatorShape {
  points: CreatorPoint[]
  // The flat style: a shape is the colour's base or its one shadow tone.
  tone: 'base' | 'shadow'
  // Else the part's slot and the part's layer.
  slot?: CreatorSlot
  z?: number
  // Pinned points, by their index in `points`.
  pins?: Record<string, CreatorPin>
  // Drawn only on the right (R, x over 100) or the left (L) instance of a paired part: the light comes from the upper left, so a shadow keeps to the same side of the picture.
  side?: 'R' | 'L'
  // Else the part's area: a garment is one part with shapes on the torso, the arms and the legs (a paired part's torso shapes are its right half, mirrored).
  area?: CreatorArea
  // What the admin calls it in the editor (a shadow "Down the right side"); none for most.
  name?: string
  // (FG4) Cloth. `hug`: a line between two of its points runs along the body, not straight across the picture: across, a point outside the body's edge keeps
  // its room in units all the way, and one inside it its share of the width; along, it follows a limb through its joints (two points on one arm or one leg
  // are joined along it, whichever of its areas each is in). So a garment is a few points, and fits every body.
  hug?: boolean
  // How far it hangs from the widest place above (0: it follows the body in; 1: it falls straight from there), on the torso; from the bust (else) or from the
  // hips (a skirt). Below the hips the body's side is the legs' where they are wider. `flare`: how much further out it stands for each unit it falls below the
  // bust or the hips (an A-line skirt, a coat that widens to its hem).
  hang?: number | null
  hangFrom?: 'bust' | 'hips' | null
  flare?: number | null
  // Its band of shadow down the side away from the light is made, not drawn (a base shape that hugs).
  shaded?: boolean
  // A fold of hanging cloth (a shadow shape that hugs and hangs as its garment does): it starts no higher than where the cloth comes off this body, and is
  // not drawn on a body it lies against all the way down.
  drape?: boolean
  // Drawn only while a joint of its side is turned this far from hanging (degrees; either end may be left out): the long pulls under a lifted arm.
  when?: { joint: CreatorJoint; from?: number | null; to?: number | null } | null
  // (R2) Kept inside another shape of its part (by its place in the part's shapes) while the eyes look aside: an iris inside its eye's white.
  clip?: number | null
  // (R2) A colour of its own, laid over its slot's by `mix` (1 or none: all of it): a blush is the skin with some red, a tear a pale blue.
  tint?: { color: string; mix?: number | null } | null
}
// (FG4) How heavy a garment's cloth is: thin cloth has more, smaller folds and shows the body's lines under it; heavy cloth has a few broad folds and shows none.
export const CREATOR_CLOTHS = ['thin', 'medium', 'heavy'] as const
export type CreatorCloth = typeof CREATOR_CLOTHS[number]
// (FG5) What a garment made from what it covers was made from: its kind and its choices, each by name (`creator/garment.ts` has the lists: a neckline, a
// sleeve, a top's hem, a skirt's, a dress's or a jacket's length, a trouser leg, the fit, a jacket's collar), how far a skirt flares (0 to 1), a top's hood
// and a pair of trousers' pockets.
export const CREATOR_GARMENT_KINDS = ['top', 'trousers', 'skirt', 'dress', 'outer'] as const
export type CreatorGarmentKind = typeof CREATOR_GARMENT_KINDS[number]
export interface CreatorGarment {
  kind: CreatorGarmentKind
  neck?: string; sleeve?: string; hem?: string; len?: string; leg?: string; fit?: string; collar?: string
  flare?: number; hood?: boolean; cargo?: boolean
}
export interface CreatorPart {
  id: string; name: string; category: CreatorCategory; area: CreatorArea
  // (FG3) A part the renderer makes itself, with or without shapes of its own: `hand`, a palm and five fingers bent as the pose's hand shape says.
  made?: 'hand' | null
  // (R2) A passing mark (a blush, tears, a drop of sweat): an emotion brings it, so it is not a tile of the writer's and the dice leaves it.
  passing?: boolean
  // (FG4) A garment's cloth, by its weight; none for what is not cloth. Close cloth shows the body's lines under it (the curve under a chest, a belly's).
  cloth?: CreatorCloth | null
  // (FG5) A garment's choices, kept while its shapes are as the makers left them: the admin's editor makes the garment again when one is changed, and
  // forgets them when a shape is changed by hand.
  garment?: CreatorGarment | null
  // Drawn on both sides: an arm's or a leg's on the left and the right, a head part mirrored across the middle.
  paired: boolean
  z: number
  slot: CreatorSlot
  shapes: CreatorShape[]
}
export interface CreatorSwatch { id: string; name: string; color: string }
export interface CreatorPalette { slot: CreatorSlot; swatches: CreatorSwatch[] }
export const CREATOR_JOINTS = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'] as const
export type CreatorJoint = typeof CREATOR_JOINTS[number]
// A pose: how far each segment swings out from hanging straight down, in degrees (positive away from the middle), for the right side (R) and the left (L); and how long it
// looks (1, or less where it comes toward the viewer).
// How a pose moves the trunk (FG1): the line of the shoulders and the line of the hips (degrees; positive: the picture's right side lower), the trunk's lean above the
// waist (degrees), the body's shift to a side (the figure's units), and the head's own tilt (else it follows the shoulders and the lean).
// (R2) `raise`: both shoulders raised (a shrug, a flinch) or dropped (a slump), from -1.5 to 1.5.
export const CREATOR_TORSO_MOVES = ['shoulders', 'hips', 'lean', 'shift', 'head', 'raise'] as const
export type CreatorTorsoMove = typeof CREATOR_TORSO_MOVES[number]
// The limbs a pose can bring in front of the body (an arm is drawn beside the body unless its pose says it is in front).
export const CREATOR_FRONT_LIMBS = ['armL', 'armR', 'legL', 'legR'] as const
export type CreatorFrontLimb = typeof CREATOR_FRONT_LIMBS[number]
// A hand shape (FG3): how far each joint of a hand is bent, in degrees. A finger: its knuckle (`mcp`), the two hinges after it (`pip`, `dip`), and how far it is
// spread from where it lies when the hand is flat (toward the little finger; under zero: toward the thumb). The thumb: how far it is swung out sideways from the
// first finger (`out`) and out of the palm (`fwd`), its two joints (`mcp`, `ip`), and how far its bend is turned on to face the fingers (`twist`). `cup`: how far
// the palm is cupped (0 to 1). Made once in the library; a pose names one for each hand, and a writer never sets a hand.
export const CREATOR_FINGERS = ['index', 'middle', 'ring', 'little'] as const
export type CreatorFingerId = typeof CREATOR_FINGERS[number]
export interface CreatorFinger { mcp: number; pip: number; dip: number; spread?: number }
export interface CreatorThumb { out: number; fwd: number; mcp: number; ip: number; twist?: number }
export interface CreatorHandShape { id: string; name: string; thumb: CreatorThumb; index: CreatorFinger; middle: CreatorFinger; ring: CreatorFinger; little: CreatorFinger; cup?: number }
// A pose's hand: its shape (a hand shape's id), and how it is turned to the viewer: `turn` about its own length (0 the back of the hand, 90 its thumb's side, 180
// the palm, -90 its little finger's side) and `tip` (the fingertips toward the viewer; away: under zero). With no turn it turns as its arm lies: hanging, it is
// seen from the thumb's side. `under`: drawn under the arms a pose brings in front (a hand tucked under the other arm).
export interface CreatorPoseHand { shape: string; turn?: number | null; tip?: number | null; under?: boolean }
export interface CreatorPose {
  id: string
  name: string
  angles: Partial<Record<`${CreatorJoint}${'L' | 'R'}`, number>>
  reach?: Partial<Record<`${CreatorJoint}${'L' | 'R'}`, number>>
  torso?: Partial<Record<CreatorTorsoMove, number>>
  front?: Partial<Record<CreatorFrontLimb, boolean>>
  // (FG3) Each hand's shape; a hand left out is at rest.
  hands?: Partial<Record<'L' | 'R', CreatorPoseHand>>
  // (R2) A pose of an emotion (else it is a stance): the emotion, its level (0 to 9) and its variation (A to Z), and the areas it takes in. The rest of
  // the body stays as the look's stance has it.
  emotion?: string | null; level?: number | null; variation?: string | null
  areas?: CreatorEmotionArea[]
}
// (R2) Emotions. Poses and expressions are grouped by emotion, each at a level from 0 to 9 and in a variation from A to Z. A variation's face is its own
// expressions (else variation A's) and its body its poses, which say what they take in: the arms (with the shoulders' tilt, the lean and the shoulders
// raised), the hands, the legs (with the hips' tilt and the shift). Levels that are not made are worked out between the made ones (`creator/emotions.ts`).
// An emotion has three words, for its low, middle and high levels.
export const CREATOR_EMOTION_AREAS = ['arms', 'hands', 'legs'] as const
export type CreatorEmotionArea = typeof CREATOR_EMOTION_AREAS[number]
export interface CreatorEmotion { id: string; name: string; words: string[] }
// An expression: how far each face landmark moves, in the head's frame. (R2) `gaze` is where the eyes look (the same way on the page for both eyes) and
// `teeth` how far an open mouth covers its teeth; the head's own tilt to a side (degrees, added to the pose's) and its nod (the features move down the
// head, as a share of its height; under zero: the chin up); the passing marks it brings (parts' ids); and its emotion, level and variation (else a plain face).
export interface CreatorExpression {
  id: string; name: string; moves: Record<string, [number, number]>
  tilt?: number | null; nod?: number | null; marks?: string[]
  emotion?: string | null; level?: number | null; variation?: string | null
}
// A width of the body at a height: `f` the height as a share of the body below the chin (torso), or `v` along a limb; `half` the half width of the average adult.
export interface CreatorStation { id: string; f: number; half: number }
// (`outer` and `inner`: a side's own half width where the limb's two sides differ; else both are `half`.)
export interface CreatorLimbWidth { id: string; v: number; half: number; outer?: number | null; inner?: number | null }
export interface CreatorLimb { length: number; widths: CreatorLimbWidth[] }
export interface CreatorBody {
  // The head's frame (it does not stretch), and the body below the chin (`below`, the average adult's).
  head: { top: number; chin: number; half: number }
  below: number
  neck: { f: number; half: number }
  // Down the torso, from the neck's base to the crotch.
  torso: CreatorStation[]
  // The right shoulder and hip joints: across as a share of the shoulders' or hips' half width, down as a share of the body below the chin.
  shoulder: { u: number; f: number }
  hip: { u: number; f: number }
  limbs: Record<'upperArm' | 'foreArm' | 'hand' | 'thigh' | 'shin' | 'foot', CreatorLimb>
  // The face's landmarks in the head's frame (u across, v down); the right side's, mirrored for the left.
  landmarks: Record<string, [number, number]>
}
// An item's picture (C2d): shapes on a square (x across, y down, 0 to 1), each the item's colour (the writer's, from `colors`) or a fixed one, as its base or its one
// shadow, with a name in the editor (C4d: "Glass", "Flame"). Its kind is one of the admin's item kinds (the tiles an item of that kind is offered first).
export interface CreatorItemShape { points: CreatorPoint[]; tone: 'base' | 'shadow'; color?: string; name?: string }
export interface CreatorItemPicture { id: string; name: string; kind: string; colors: string[]; shapes: CreatorItemShape[] }
export interface CharacterLibrary {
  schemaVersion: number
  seedVersion: number
  body: CreatorBody
  parts: CreatorPart[]
  palettes: CreatorPalette[]
  poses: CreatorPose[]
  // (FG3) The hand shapes poses choose from.
  hands: CreatorHandShape[]
  expressions: CreatorExpression[]
  // (R2) The emotions poses and expressions are grouped by, in the order writers see them.
  emotions: CreatorEmotion[]
  items: CreatorItemPicture[]
}
// The admin's changes over the starter set (C4, C5; `CreatorLayer` in schema.py): parts, item pictures, poses, hand shapes (FG5) and expressions added or changed (each whole, by id)
// and the ids of the ones taken out; and the list of item kinds writers choose from, in order (C4d; none: as it was). The editor's view is the library as
// published with the draft (the changes not published yet) over it.
export interface CreatorLayer {
  parts: CreatorPart[]; items: CreatorItemPicture[]; poses: CreatorPose[]; expressions: CreatorExpression[]; hands: CreatorHandShape[]; emotions: CreatorEmotion[]
  removedParts: string[]; removedItems: string[]; removedPoses: string[]; removedExpressions: string[]; removedHands: string[]; removedEmotions: string[]
  kinds?: ItemKind[] | null
}
// `kinds`: the item kinds as published (the draft's replace them).
export interface LibraryEditor { library: CharacterLibrary; kinds?: ItemKind[]; draft: CreatorLayer; publishedAt?: string | null }
// What to publish or put back, by id (and whether the list of item kinds): a kind not named is none of it, and nothing named is all of them.
export interface LibraryPick { parts?: string[]; items?: string[]; poses?: string[]; expressions?: string[]; hands?: string[]; emotions?: string[]; kinds?: boolean }
// A character's look from the creator: the sliders, the part chosen in each category (several for accessories and marks; an empty list is none, a category left out its
// default), the colour of each slot and a colour of their own for some parts (a garment's), the card's tile, the pose and the expression.
// Where a body carries its weight (FG2).
export const CREATOR_SITS = ['even', 'middle', 'hips', 'chestHips', 'top'] as const
export type CreatorSits = typeof CREATOR_SITS[number]
// Short stature, drawn as an adult: short-limbed, or small in every measure.
export const CREATOR_STATURES = ['average', 'shortLimbed', 'small'] as const
export type CreatorStature = typeof CREATOR_STATURES[number]
// (FG7) A limb that ends: where (one of five places along it: its end, the wrist or the ankle; below its joint, the elbow or the knee; at the joint; above it;
// at its root, the shoulder or the hip), what is in its place (an arm: shaped like the arm, the same with its joints showing, or a split hook; a leg: shaped,
// with its joints showing, a socket and a pylon, a running blade, or a peg), that device's colour, what is done with a sleeve or a trouser leg when nothing
// is in its place, and the end itself. `R` and `L` are the sides of the picture, as everywhere in the creator: a character's own left arm is `armR`.
export const CREATOR_LIMBS = ['armR', 'armL', 'legR', 'legL'] as const
export type CreatorLimbId = typeof CREATOR_LIMBS[number]
export const CREATOR_LIMB_PLACES = ['end', 'below', 'joint', 'above', 'root'] as const
export type CreatorLimbPlace = typeof CREATOR_LIMB_PLACES[number]
export const CREATOR_ARM_DEVICES = ['none', 'shaped', 'mechanical', 'hook'] as const
export const CREATOR_LEG_DEVICES = ['none', 'shaped', 'mechanical', 'pylon', 'blade', 'peg'] as const
export type CreatorLimbDevice = typeof CREATOR_ARM_DEVICES[number] | typeof CREATOR_LEG_DEVICES[number]
export const CREATOR_LIMB_CLOTHS = ['short', 'pinned', 'hanging', 'knotted'] as const
export type CreatorLimbCloth = typeof CREATOR_LIMB_CLOTHS[number]
export const CREATOR_LIMB_ENDS = ['plain', 'scar', 'nubs'] as const
export type CreatorLimbEnd = typeof CREATOR_LIMB_ENDS[number]
export interface CreatorLookLimb { at: CreatorLimbPlace; device?: CreatorLimbDevice; colour?: string | null; cloth?: CreatorLimbCloth; end?: CreatorLimbEnd }
export interface CreatorBodySliders {
  // -1 to 1: shorter to taller, slighter to heavier; flatter to fuller (-1 to 1). (`height` and `build` are a look's from before FG2: `cm` and `weight` take their
  // place when they are there.)
  height: number; build: number; chest: number
  // FG2, the body's real lines: its height in centimetres; its weight from -1 (very slight) to 2 (very heavy) and where it sits; its muscle from 0 to 1; its legs
  // for its height (0.9 to 1.1); how far along a pregnancy is (0 to 1); and its stature.
  cm?: number | null; weight?: number | null; sits?: CreatorSits; muscle?: number; legs?: number; pregnant?: number; stature?: CreatorStature
  // An age of the list (adult when none).
  age: string
  // 0.7 to 1.3 of the average.
  neck: number; shoulders: number; waist: number; hips: number; thighs: number; calves: number
  // (FG7) The limbs that end (a limb not named is whole).
  limbs?: Partial<Record<CreatorLimbId, CreatorLookLimb>>
}
export interface CreatorLook {
  body: CreatorBodySliders
  parts: Partial<Record<CreatorCategory, string[]>>
  colours: Partial<Record<CreatorSlot, string>>
  // A chosen part's own colour (keyed by its id): its shapes in its slot take it instead of the slot's (a jacket and boots both of the third clothes colour).
  partColours?: Record<string, string>
  // The card's tile behind the portrait, "#rrggbb" (empty: the default tile).
  tile?: string
  pose: string
  expression: string
  // (R2) The emotion shown: one of the library's, a level from 0 to 9 and a variation. With one, `pose` is the stance it is laid over and `expression`
  // is not drawn; with none, the look draws its pose and its expression as before.
  emotion?: CreatorLookEmotion | null
}
export interface CreatorLookEmotion { id: string; level: number; variation: string }
