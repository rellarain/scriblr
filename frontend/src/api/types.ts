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
}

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
  plotlineIds: string[]
  wordCountGoal: number | null
  // Book-only: the outline to fill besides the chapters, and whether the book's goals have dates (Book details: "Deadlines").
  sceneCountTarget?: number | null
  momentCountTarget?: number | null
  goalsDated?: boolean
  // Book and arc: the day it is to be done by (YYYY-MM-DD), for a book whose goals have dates.
  dueDate?: string | null
  // Book-only: which of the project's time systems its scenes use.
  timeSystemId?: string | null
  // Book-only: the preview's layout (none = the defaults).
  previewFormat?: PreviewFormat | null
  // Scene-only (see backend OutlineNode): where/when/what instead of a
  // title and synopsis. Absent on trees saved before these fields existed.
  // `timeValue` is one number per unit of the book's time system.
  location?: string
  timeValue?: Record<string, number>
  action?: string
  // When the node was created (absent on nodes made before this existed).
  createdAt?: string | null
  // The moment placed directly under a chapter for free drafting (no acts or scenes).
  freeDraft?: boolean
}

export interface OutlineTree {
  schemaVersion: number
  nodes: OutlineNode[]
}

export type PlotNodeKind = 'category' | 'subcategory' | 'cluster' | 'plotline' | 'plotpoint'
export const PLOT_KIND_ORDER: PlotNodeKind[] = ['category', 'subcategory', 'cluster', 'plotline', 'plotpoint']

// Any kind strictly deeper than parentKind -- mirrors childKindOptions above.
export function plotChildKindOptions(parentKind: PlotNodeKind): PlotNodeKind[] {
  return PLOT_KIND_ORDER.slice(PLOT_KIND_ORDER.indexOf(parentKind) + 1)
}

// What a field holds: 'points' (absent or null: the usual field, a list of plotpoints), 'multi' (any of its options), 'dropdown' (one of them) or
// 'text' (a short text). Each plotline (and the node that defines the field) answers a choice field with plotpoints of its own: one for each
// option ticked (title = the option's label, `optionId` set), the one picked, or one whose title is the text.
export type PlotFieldKind = 'points' | 'multi' | 'dropdown' | 'text'
// One choice of a multi-select or dropdown field.
export interface PlotFieldOption { id: string; label: string }
// A field a node defines. `setId` is the fieldset (a PlotFieldSet of the same node) it is listed under; absent or null = a loose field.
export interface PlotCustomFieldDef { id: string; name: string; setId?: string | null; kind?: PlotFieldKind | null; options?: PlotFieldOption[] }
// A named group of the fields a node defines (on a category, subcategory, cluster or plotline); it shows on every plotline under the node as its fields do.
export interface PlotFieldSet { id: string; name: string }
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
  awareness?: Awareness | null
}
export type Awareness = 'front' | 'back' | 'mid' | 'off'
// One place a plotpoint is put in the outline: a chapter, act, scene or moment. A plotpoint can have many (at most one to a target), each
// standing alone. `awareness` is set only on a moment.
export interface PlotPlacement {
  id: string
  targetId: string
  paragraphIndex: number | null
  awareness: Awareness | null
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
  kind: TimeUnitKind
  names: string[]
}

// How a project's scenes structure their Time (see backend TimeSystem).
export interface TimeSystem {
  id: string
  name: string
  units: TimeUnit[]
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
  // The project's own colour (a hue, 0-360), the root of the Writer's level colours; null = the app theme's default.
  themeHue?: number | null
  // The project's colour follows the app theme's hue (its own themeHue is kept, not shown), and how far from that hue (degrees either side) it may sit.
  hueInherit?: boolean
  hueRange?: number | null
}

export interface ProjectIndex {
  schemaVersion: number
  projectId: string
  title: string
  createdAt: string
  updatedAt: string
  settings: ProjectSettings
  manifest: ProjectManifest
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
}

export interface CreateProjectRequest {
  title: string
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
export interface PresetContent extends PresetNodeBase { subcategories: PresetSubcategory[] }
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

export interface PresetCatalog { schemaVersion: number; presets: PresetEntry[] }

// What a save sends: the drafts in order. Published copies are kept by the server; a preset left out is deleted.
export interface PresetDraftList { presets: Array<{ id: string; draft: PresetContent }> }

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

// ---- Training: the courses (authored; training.json) and one learner's progress (training-progress.json); mirrors backend/app/storage/training_schema.py
// A curriculum is a collection of courses. A quiz (in a lesson), a test (in a module) and an exam (in a course) are an assessment with a pass mark.
// Its questions and the text between them are `text`, in the markup (each `????` line with its permanent id).
export interface TrainingAssessment { id: string; title: string; description: string; passMark: number; text: string }
export interface TrainingExercise { id: string; title: string; description: string }
export interface TrainingLesson { id: string; title: string; description: string; body: string; exercises: TrainingExercise[]; quizzes: TrainingAssessment[] }
export interface TrainingModule { id: string; title: string; description: string; lessons: TrainingLesson[]; tests: TrainingAssessment[] }
export interface TrainingProject { id: string; title: string; description: string; exerciseIds: string[] }
export interface TrainingCourse {
  id: string; title: string; description: string
  // Its own colour (a hue); null = its first curriculum's.
  hue: number | null
  modules: TrainingModule[]; projects: TrainingProject[]; exams: TrainingAssessment[]
}
export interface TrainingCurriculum { id: string; title: string; description: string; hue: number | null; courseIds: string[] }
export interface TrainingContent { schemaVersion: number; curricula: TrainingCurriculum[]; courses: TrainingCourse[] }
// What a save of the courses sends.
export type TrainingContentDraft = Pick<TrainingContent, 'curricula' | 'courses'>
export interface TrainingAttempt { score: number; passed: boolean; at: string }
export interface TrainingProgress {
  schemaVersion: number
  // Course id -> when enrolled.
  enrolled: Record<string, string>
  // Course, module, lesson, exercise or project id -> when marked complete.
  completed: Record<string, string>
  // Assessment id -> its latest results, oldest first.
  attempts: Record<string, TrainingAttempt[]>
}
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
export interface ReaderCharacter { id: string; name: string; portrait: CharacterPortrait; figure?: CharacterFigure | null; fields: ReaderCharacterField[]; relationships: ReaderCharacterLink[] }
// `figureModels` are the copies of models the shown characters' figures are drawn from (key -> copy); `biomes` the biomes the shown maps are drawn with.
export interface BookExtras {
  bookId: string; reach: number; maps: MapDoc[]; characters: ReaderCharacter[]; figureModels?: Record<string, FigureModel>; biomes?: Record<string, MapBiome>
  lockedMaps: number; lockedCharacters: number
}

// ---- Maps (the setting) ----
export type MapKind = 'world' | 'town' | 'interior'
// What a map holds, from the largest to the smallest (a star system holds planets, a nation its states ...).
export type MapLevel = 'intergalactic' | 'galactic' | 'planetary' | 'continental' | 'national' | 'regional' | 'local' | 'architectural' | 'interior'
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
export interface MapShapePoint { x: number; y: number; smooth: boolean; hx: number | null; hy: number | null }
// An orbit is the path a planet or a moon goes round on (its `ellipse`; no points), on a space map.
export type MapShapeType = 'line' | 'region' | 'biome' | 'orbit'
// `halo` draws no line: a ring in the map's halo colour round the shape, so a marker reads over any land.
export type MapLineStyle = 'solid' | 'dashed' | 'dotted' | 'road' | 'wall' | 'fence' | 'halo'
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
  // More rings of a closed shape, filled with its outline by the even-odd rule: a ring inside is a hole, a ring apart is another piece.
  holes?: MapShapePoint[][]
  // How rough its edge is drawn (0-100: a seeded wobble of the outline, the same for the fill, the heights and picking), and the seed.
  rough?: number; seed?: number
  // The library shape it was placed from ("marker:castle", "land:island" ...), so the legend can name markers.
  kind?: string | null
  // An orbit's path (orbits only); for a planet or a moon, the orbit it goes round on and where on it.
  ellipse?: MapEllipse | null
  orbit?: MapOrbitRef | null
  // A wall's doors, windows and arches (lines only), each on one piece of it.
  openings?: MapOpening[]
}
// A door, a window or an arch in a wall: on piece `seg` (from point `seg` to the next), its middle `t` along it (0-1), `width` cells wide; a door swings to
// one side of the wall or (`flip`) the other.
export type MapOpeningKind = 'door' | 'window' | 'arch'
export interface MapOpening { id: string; seg: number; t: number; width: number; kind: MapOpeningKind; flip: boolean }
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
  order: number
  width: number
  height: number
  // What one cell is, in `unit` (km, mi, m, ft, or a custom unit such as paces).
  cellSize: number
  unit: string
  // How far a traveller goes in a day, in `unit` (null = not set).
  pace: number | null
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
  // What readers may see of the map (absent = nothing).
  reader?: ReaderShare
  // A version of another map as it is later in the story: the map it is a version of, and the outline chapter or scene from which it is the true one (absent = not a version).
  versionOf?: string | null
  appliesFrom?: string | null
  // The paths of characters over the map.
  journeys?: MapJourney[]
  updatedAt: string
  // A floor of a building (a map inside an architectural map); none = not a floor.
  floor?: MapFloor | null
}
// Where a character is from a point of the story (an outline chapter or scene, `at`; '' = not placed yet), in cells.
export interface MapJourneyStop { id: string; x: number; y: number; at: string; note: string }
export interface MapJourney { id: string; characterId: string; color: string | null; stops: MapJourneyStop[] }
export const MAP_MAX_JOURNEYS = 40
export const MAP_MAX_STOPS = 200
export interface MapSummary {
  id: string; title: string; kind?: MapKind; level: MapLevel; parentId: string | null; order: number; width: number; height: number; updatedAt: string
  versionOf?: string | null; appliesFrom?: string | null
  floor?: MapFloor | null
}
export interface MapCreate { title?: string; level?: MapLevel; units?: MapUnits; width?: number; height?: number; cellSize?: number; unit?: string; parentId?: string | null; base?: MapBase; floor?: MapFloor | null }
export const MAP_MAX_SIDE = 512

// ---- characters (the cast) ----
// A character looks the way its portrait says: the choices a head-and-shoulders card is drawn from (ids of the portrait library, colours and a few sliders). No images are stored.
// The look of the old figure is kept in the file as it was, but nothing draws it any more: it is passed back to the server untouched.
export type LegacyLook = Record<string, unknown>
// The portrait: how a character looks, drawn as a head-and-shoulders card from these choices (front view, flat colour; no images are stored). An id names an entry of the
// portrait library (an id this build does not know is kept, and the library draws a default for it); a colour is #rrggbb, and a null one follows the hair (the brows, the
// facial hair) or the skin (the lips); a slider is a number within its range (`PORTRAIT_RANGES`, the same as the server's).
export interface CharacterPortrait {
  version: number
  age: string; build: string; chest: string
  headShape: string; headWidth: number; ears: string; skin: string; expression: string
  eyes: string; eyeColor: string; eyeSize: number; eyeSpacing: number; eyeTilt: number
  brows: string; browColor: string | null
  nose: string; noseSize: number; noseWidth: number
  mouth: string; mouthSize: number; lipColor: string | null
  // How wide the shoulders and the neck are (1 is the build's own).
  shoulderWidth: number; neckWidth: number
  hairLength: string; hairTexture: string; hairStyle: string; hairFront: string; hairline: string; hairlineHeight: string; hairEdges: string; hairEnds: string; hairPlacement: string
  hairColor: string; highlightColor: string | null; greying: string
  facialHair: string; facialHairColor: string | null
  top: string; topColor: string; tileColor: string
  // Jewellery worn at the neck.
  necklace: string; necklaceColor: string
  // The fantasy elements: ears, horns, the style of the eyes (and the colour of the second) and how many there are, a crown, a hood, and a thing held in a hand raised at the
  // shoulder (on the picture's left or right).
  fantasyEars: string; horns: string; hornColor: string
  eyeStyle: string; eyeColor2: string; eyeCount: string
  crown: string; crownColor: string; hood: string; hoodColor: string
  heldItem: string; heldSide: string; itemColor: string
}
// The figure of a character (the art mannequin, phase 6): what the writer chose on a frozen copy of a published model. The copy itself is `FigureModel`, kept once in the
// project under a key (a hash of its content) that `model` names, so the same model version used by several characters is one entry and never changes when the admin
// publishes again. Everything else is the writer's own choices: the sliders away from rest (a pose and an expression are values), the form on each axis and the member of
// each family (`objectId.axisId` / `class:classId` -> form or member id), the objects not worn, the colour of each slot, the character's own palette (null: the model's
// starter palette), the card colour, the side hanging things fall to, the objects and groups Randomise leaves alone, layer offsets, the writer's own styles (`mine`, the
// same shape as the model's presets) and the genre Randomise stays within. A value, form or colour the copy does not have is ignored when it is drawn.
export interface FigureColour { src: 'colour' | 'swatch'; id: string; l?: number | null; a?: number | null }
export interface CharacterFigure {
  model: string
  values: Record<string, number>
  forms: Record<string, string>
  hidden: string[]
  colours: Record<string, FigureColour>
  palette: ModelSwatch[] | null
  tile: string
  fall: ModelFallSide
  locks: string[]
  zoff: Record<string, number>
  mine: ModelPreset[]
  genre: string | null
  // The styles that are on (one that only holds parts of a colour sets nothing else, so nothing else tells it from a style that is off), and the order a style gave the shapes of an
  // object (object id to shape ids, back to front). Both are empty when nothing is chosen.
  on?: string[]
  order?: Record<string, string[]>
  // Made from the character's portrait by Convert: Back to the old portrait drops it again.
  converted?: boolean
  // The angle the character is seen from (phase A4), in whole degrees 0..359 (0 the front, 180 the back, 90 the right profile; 0 when it is missing). Every picture of the character uses it.
  angle?: number
}
// How a character is drawn in one chapter or scene they are tagged on (phase A4): the angle they are seen from there (null: their own).
export interface SceneLook { angle: number | null }
// Convert (phase 6c-4): the portrait of a character frozen in an edition of a book, and what Convert sends to keep a conversion (the figure for the character, for each captured
// story look that holds a portrait and for each edition card).
export interface FrozenPortrait { bookId: string; n: number; portrait: CharacterPortrait; hasFigure: boolean; converted: boolean }
export interface ConvertBody { figure: CharacterFigure; states: Record<string, CharacterFigure>; editions: Array<{ bookId: string; n: number; figure: CharacterFigure }> }
export interface FigureModel { id: string; modelId: string; version: number; name: string; publishedAt: string | null; content: ModelContent }
export interface FigureModelCreate { modelId: string; version?: number; name?: string; content?: ModelContent }
export const FIGURE_MAX_MINE = 40
export const FIGURE_MAX_LOCKS = 300
export const FIGURE_MAX_ON = 120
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
export interface RelationshipChange { id: string; at: string; label: string; note: string }
export interface CharacterRelationship { id: string; targetId: string; kind: RelationshipKind; family: FamilyRole | null; label: string; description: string; changes: RelationshipChange[] }
// What is true of the character from a point of the story until the next state.
export interface CharacterState {
  id: string; at: string; storyTime: string; mood: string; goal: string; where: string; note: string; inventory: string[]
  // The old look captured with the state (no longer shown), and how the character looks in this state: a copy of the portrait (none = not captured).
  snapshot?: LegacyLook | null
  portrait?: CharacterPortrait | null
  // The same for a figure: the choices (the model copy is the character's own, in the project's figure models).
  figure?: CharacterFigure | null
}
export interface ArcStage { id: string; name: string; note: string; at: string | null }
export interface LifeEvent { id: string; when: string; title: string; note: string }
export interface CharacterDoc {
  schemaVersion: number; id: string; name: string; order: number; portrait: CharacterPortrait
  // The art mannequin: a character with a figure is drawn from it, one without from the portrait.
  figure?: CharacterFigure | null
  look?: LegacyLook; updatedAt: string
  profile: CharacterProfile; possessions: CharacterPossession[]; relationships: CharacterRelationship[]; states: CharacterState[]; arc: ArcStage[]; events: LifeEvent[]
  // The chapters and scenes of the outline the character is tagged on.
  appearances: string[]
  // How the character is drawn in some of those (by outline node id; the server drops a look for a node they are no longer tagged on).
  sceneLooks?: Record<string, SceneLook>
  // What readers may see of the character (absent = nothing).
  reader?: ReaderShare
}
export interface CharacterSummary { id: string; name: string; order: number; updatedAt: string; portrait: CharacterPortrait; figure?: CharacterFigure | null }

// ---- items (the library of things that change hands) ----
export const ITEM_KINDS = ['weapon', 'tool', 'clothing', 'jewel', 'document', 'vehicle', 'treasure', 'other'] as const
export const ITEM_MAX_HOLDINGS = 200
// Who has an item from a point of the story: a character ("char:<id>"), a place ("place:<mapId>/<symbolId>") or nobody known (empty); `at` is an outline chapter or scene (empty: from the start).
export interface ItemHolding { id: string; holder: string; at: string; note: string }
export interface ItemDoc {
  schemaVersion: number; id: string; name: string; order: number; kind: string; description: string; notes: string
  // A colour for the item's tag, "#rrggbb" or empty.
  color: string
  holdings: ItemHolding[]
  updatedAt: string
}
export interface ItemSummary { id: string; name: string; kind: string; order: number; updatedAt: string }
export interface ItemCreate { name?: string; kind?: string }
export interface CharacterCreate { name?: string; portrait?: CharacterPortrait; figure?: CharacterFigure | null; look?: LegacyLook }

// ---- character models (the admin-designed assets of the art mannequin; backend schema.py "Character models") ----
export type ModelPointMode = 'c' | 's' | 'cs' | 'sc'
export type ModelLayer = 'body' | 'clothing' | 'hair'
export type ModelView = 'both' | 'front' | 'back'
// A point link, kept on the point that follows: kind 'point' = on point i of shape s plus the offset d (a weld has none); kind 'edge' = t (0..1) along the edge from point e of shape s, o units outward (a clothes point locked to the edge of a body part); kind 'center' (C1) = on the centre of shape s plus the offset d. Solved when the model is drawn.
export type ModelBindKind = 'point' | 'edge' | 'center'
// tan (phase 5b): an edge link may also leave along the direction of its edge; between two such points locked to different shapes the outline runs on smoothly from one edge to the other (a bridge).
// Shape types T5: a slider, an edge link that moves along the other shape's outline between two stops (places e + t along it); `at` where it has been posed (null: as drawn)
export interface ModelSlide { lo: number; hi: number; at: number | null }
// Joints J2: a link made a pivot point: how far the side that follows is turned from the side it follows, and the smallest and largest turn allowed (lo <= 0 <= hi).
// Joint limits (slice 9d): a pivot point's name and the joint of the body it stands for (its limits come from the table for that joint, jointLimits.ts)
export type ModelJointKind = 'neck' | 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle'
// at: where the joint turns, in the model's space at rest, when that is not the linked point (a limb's joint inside two shapes that overlap); the linked point then keeps
// its place on its own shape, and the link only says which two objects the joint joins
// follow: the shoulder blade following the arm (slice 9d): past `after` degrees either way, the part beyond the joint also turns about `at` (where the blade swings from,
// near the middle) by `share` of the turn past it, so a raised arm lifts the shoulder
export interface ModelJointFollow { at: [number, number]; after: number; share: number }
export interface ModelJoint { turn: number; lo: number; hi: number; name?: string | null; kind?: ModelJointKind | null; at?: [number, number] | null; follow?: ModelJointFollow | null }
// The body the joint limits are set for (slice 9d): the table's ranges for men or women, at an age, hypermobile or not
export interface ModelLimitsFor { sex: 'men' | 'women'; age: 'child' | 'adult' | 'elder'; hyper: boolean }
export interface ModelBind { kind: ModelBindKind; s: string; i: number; d: [number, number]; e: number; t: number; o: number; tan?: boolean; name?: string; segName?: string; slide?: ModelSlide | null; pivot?: ModelJoint | null }
// A point of a shape: c = curve, s = sharp, cs = curve then sharp, sc = sharp then curve. hi and ho are the in and out handles as offsets (absent: automatic). bind links it to another shape.
// `line: false`: the edge from this point to the next has no outline (the shape's outline is drawn along its other edges); absent: it has one.
export interface ModelPoint { x: number; y: number; m: ModelPointMode; hi?: [number, number] | null; ho?: [number, number] | null; w?: number | null; bind?: ModelBind | null; line?: false | null }
// Paint effects. A tone of a colour: a shadow (darker, a little warmer and fuller), a mid tone (half a shadow) or a highlight (toward white), by an amount t (0.02..0.8).
export type ModelTintKind = 'shadow' | 'mid' | 'highlight'
export interface ModelTint { kind: ModelTintKind; t: number }
// A gradient fill from the shape's colour to the colour of slot `to` (null: a darker tone of its own colour), in a direction.
export type ModelGradDir = 'down' | 'up' | 'left' | 'right' | 'radial'
export interface ModelGradient { dir: ModelGradDir; to: string | null }
export type ModelBlend = 'multiply' | 'screen' | 'overlay'
// Shape types T1: what a shape is (a stretch shape acts as one once every point follows another shape; a pivot circle turns the shapes hung on it; a shadow and a light are black and
// white, see-through, drawn above the rest and kept inside it)
export type ModelShapeKind = 'base' | 'stretch' | 'pivot' | 'shadow' | 'light'
// Shape types T3: what makes a shape a pivot circle (the pivot point it turns about, its turn and the admin's limits, lo <= 0 <= hi), and a pivot point
export interface ModelShapePivot { at: string; turn: number; lo: number; hi: number }
export interface ModelPivot { id: string; name: string; x: number; y: number }
// A zone (Z2): a block of the tree between the model and its groups (Head, Hair, Torso...), its groups listed back to front. A model with zones is drawn in the order of its tree.
export interface ModelZone { id: string; name: string; groups: string[] }
// Mirrors (Z3): the line a twin is reflected across when it is not the model's centre line: axis `k` of a symmetric shape.
export interface ModelMirrorLine { shape: string; k: number }
// Clones (Z4): where a clone stands: its original's middle taken to (x, y) in its own space, turned by `turn` degrees about it, flipped across first when `flip`.
export interface ModelCloneAt { x: number; y: number; turn: number; flip: boolean }
// Shape types T4: a mark on a shape, in its own drawing space, on point i or inside it (i null): an anchor pins the shape (T5: a posable point); and where a figure's first
// shape has been posed (turned about the origin, then moved; null as drawn). c (C1): the mark sits on the shape's centre and follows it (x, y are where it was set; i is null).
export type ModelMarkKind = 'anchor' | 'pose'
export interface ModelMark { id: string; kind: ModelMarkKind; x: number; y: number; i: number | null; name: string; c?: boolean }
export interface ModelPlace { dx: number; dy: number; turn: number }
// A saved pose (slice 9d): every pivot point's turn ("shape:point"; a twin's own at its original's points, keyed by the twin) and where each figure was placed (by object)
export interface ModelPose { id: string; name: string; turns: Record<string, number>; places?: Record<string, ModelPlace> }
// A shape that shows with a slider (phase 5b; a crease): fully hidden when the slider is at `hidden`, fully drawn at `shown`, in proportion between.
export interface ModelFade { slider: string; hidden: number; shown: number }
// A filled outline in the model's space (0..200 across, 0..400 down). `half` > 0 marks a symmetric outline: its first `half` points run down one half and the rest mirror them.
// mirrorOf: the shape this one is the mirror image of about the model's axis (a derived twin has no points of its own until the pair is broken). back: an outline of its own for the back view (absent: the front outline seen from behind); zBack: its depth in the back view; loose: the slider that loosens the links of its points.
// join, joinBack (slice 9c): the join set the shape is drawn in as one outline with the others in it (while the model's joins are on), and the set it is in from behind
// twinTurns (slice 9d): a twin's own turns at its original's pivot points, by point number, read as the original's are (a twin has no points of its own to hold them)
// morphs (slice 9f): body keys, for each key how far each point moves at the key's full amount ([dx, dy] per point), driven by the body sliders' morph drives; a twin moves as its original does
// (absent: the same as from the front; '': none from behind). A twin, a clone and a member take them from the shape they copy.
export interface ModelShape { id: string; name: string; closed: boolean; z: number; op: number; view: ModelView; pts: ModelPoint[]; half: number; template?: string | null; mirrorOf?: string | null; back?: ModelPoint[] | null; zBack?: number | null; loose?: string | null; copyOf?: string | null; hide?: boolean; slot?: string | null; gray?: number | null; tone?: number; derive?: ModelTint | null; shade?: ModelTint | null; grad?: ModelGradient | null; blend?: ModelBlend | null; clip?: string | null; cut?: string[]; helper?: boolean; opBy?: ModelFade | null; round?: number; outline?: number | null; rot?: number; sym?: ModelSymmetry | null; skin?: ModelSkin[]; over?: string[]; turn?: ModelTurn | null; kind?: ModelShapeKind; pivot?: ModelShapePivot | null; marks?: ModelMark[]; place?: ModelPlace | null; mirrorLine?: ModelMirrorLine | null; cloneOf?: string | null; cloneAt?: ModelCloneAt | null; join?: string | null; joinBack?: string | null; twinTurns?: Record<string, number> | null; morphs?: Record<string, Array<[number, number]>> | null }
// Skin weights (phase O1): how much each point of a shape also follows group g besides its own, one weight per point (0..1, in hundredths). A point near a joint follows both
// sides, part each, so the outline bends like skin; what the weights leave is the own group's. A shape has at most MODEL_SKIN_MAX (3); a twin is skinned as its original is.
export interface ModelSkin { g: string; w: number[] }
// How a shape turns with the figure (phase A1): `depth` how far its middle stands toward the viewer from its group's pivot, `thick` how deep it is for its width (null: its
// layer's default), `dz` per-point depth (empty, or one per point), `angles` outlines drawn at key angles (`at` a multiple of 15, never 0 or 180; `tilt` the nod of a pitch key),
// `seen` the angles it is shown between (null: from which way it faces).
export interface ModelAngleOutline { at: number; tilt: number; pts: ModelPoint[] }
export interface ModelTurn { depth: number; thick: number | null; dz: number[]; angles: ModelAngleOutline[]; seen: [number, number] | null }
// over (phase O2, on a shading shape): the other objects it lies on besides its own; it is kept inside their base shapes too, so one shadow runs down the chest and the pelvis.
// A twin takes its original's, each object swapped for its twin. At most MODEL_OVER_MAX (8).
// What one form does to one shape of its object: the outline the shape has in that form (an empty list hides the shape in the form).
export interface ModelOverride { shape: string; pts: ModelPoint[]; angles?: ModelAngleOutline[] | null }
// One form of an axis (round eyes, almond eyes): the shapes it changes with their outlines. A form with no overrides is the base outline.
// What one form does to the paint of one shape: the colour slot it is painted from, or a fixed gray (no slot), and a tone (-2..2). null leaves the shape's own value.
// round (phase D4) is the radius the shape's sharp corners are rounded to in this form; null leaves the shape's own.
// Shape editor S6: a symmetric shape's axes (n of them through cx, cy, the first at a degrees in the shape's frame), the wedge its source came from and the points inside it.
// ends (the user 2026-11-16): whether the source's first and last points are on their axes; both when left out. Without one, the outline crosses that axis between a point
// and its mirror image. The shape has 2n·m + n·(points on axes per source) points.
export interface ModelSymmetry { a: number; n: number; side: number; cx: number; cy: number; m: number; ends?: [boolean, boolean] }
export interface ModelLook { shape: string; slot: string | null; gray: number | null; tone: number | null; round?: number | null }
// own (slice 9f-3): the shapes only this form shows (the locks of a hairstyle); on a swap axis they are hidden while another form of the axis is chosen.
export interface ModelForm { id: string; name: string; ovr: ModelOverride[]; looks?: ModelLook[]; own?: string[] | null }
// A way an object can vary (eye shape, expression, style): its forms, and the one it shows unless another is chosen (initial). An object shows one form of every axis.
// roll: the chance, in percent, that Randomise changes the axis (100 every time, 0 never); optional: a file saved before it rolls every time.
// genres: the genres of the model the axis is rolled in (none: any); an axis with genres is not rolled for a figure that has no genre or another one.
// carry (phase O8): where the chosen form gives a shape an outline with as many points as the shape's own, anchors and links read that outline (clothes locked to the chest follow a fuller chest); otherwise they read the shape's own, as for any form.
// kind (slice 9f-3): a blend axis's forms only move the points of the object's shapes (keys on the shapes, see engine/forms.ts formMorphKey), so they mix with an amount and follow
// the body sliders and the angles; its first form is the base. A swap axis (absent) gives shapes outlines of their own or hides them, one form at a time. carry is kept for old
// files: a form with as many points as a shape is always carried now.
export type ModelAxisKind = 'blend' | 'swap'
export interface ModelAxis { id: string; name: string; options: ModelForm[]; initial: string; roll?: number; genres?: string[]; carry?: boolean; kind?: ModelAxisKind | null }
// slot: the colour slot a shape is painted from (a twin follows its original's, a shape that follows the template its template shape's, when none); gray: a fixed gray 0..100 used when there is no slot (an eye white, teeth); neither: the neutral gray every uncoloured model is drawn in.
// tone: steps lighter (+) or darker (-) than the colour; derive: this shape is a tone of its colour; shade: this is a shading shape, a tone of its slot's colour kept inside the base shapes of its object; grad, blend: gradient and blend mode; clip: the shape it is kept inside; cut: shapes that cut a hole in it; helper: never drawn, only used to clip or cut. A twin and a shape that follows a template take all of these from the shape they copy.
// copyOf (on a shape of a class member): the shape of the class's template it follows, with no points of its own until it has an outline of its own; hide leaves the inherited shape out of the member. classOf (on an object): the class it is a member of.
// under (phase 6b): the objects or families (class ids) this object is worn under: while any is shown it is trimmed to their outlines (a shirt does not show outside a jacket); a twin follows its original, and a member with none follows its class's template.
// fit (phase 5a): how the object fits the body when proportions change: it moves and scales with its group ('scale'), moves and turns with it but keeps its own size ('keep'), or is stretched to follow the box of the shape fitTo ('stretch'). Only the drawing changes.
export type ModelFit = 'scale' | 'keep' | 'stretch'
// Which parts of a colour an object (or a style) holds at one value (phase D3a): hue 0..359, saturation and lightness 0..100. A part that is null is free: it comes from the colour chosen for the slot.
export interface ModelHsl { h: number | null; s: number | null; l: number | null }
// drape (phase O6): how far, in percent, the object's weighted points hang back toward the way they were drawn when the body moves (a hem keeps hanging when the hips tilt); 0 leaves them where the body takes them.
export interface ModelObject { id: string; name: string; layer: ModelLayer; shapes: string[]; mirrorOf?: string | null; axes?: ModelAxis[]; classOf?: string | null; fit?: ModelFit; under?: string[]; fitTo?: string | null; hsl?: Record<string, ModelHsl>; drape?: number; wrap?: string | null; mirrorLine?: ModelMirrorLine | null; cloneOf?: string | null; cloneAt?: ModelCloneAt | null; place?: ModelPlace | null; garment?: ModelGarment | null }
// Clothes (slice 9f-5). A garment is an object drafted from a template (kind) onto the body: its layer in the stack, the part of the body it is for, its fit and ease (cm of
// girth over the body at the chest, waist, hip and upper arm, and cm the sleeve runs past the arm), its fabric (a preset name, a stiffness 0..100, a weight in g/m²), whether
// folds are placed and for which causes, how deep they are drawn, what each of its shapes is (parts: body, sleeve, leg, seat, skirt, foot, a detail...), and the folds the admin
// has kept (pts, held as drawn), moved (dx, dy) or deleted.
export type GarmentLayer = 'underwear' | 'base' | 'mid' | 'outer' | 'accessory'
export type GarmentPart = 'top' | 'bottom' | 'full' | 'feet' | 'waist' | 'head' | 'neck'
export type GarmentFit = 'tight' | 'fitted' | 'regular' | 'loose' | 'oversized' | 'custom'
export type FoldCause = 'bend' | 'hang' | 'pull' | 'gather'
export interface ModelGarmentEase { chest: number; waist: number; hip: number; arm: number; sleeve: number }
export interface ModelGarmentPart { shape: string; role: string }
export interface ModelFoldEdit { id: string; keep?: boolean; dx?: number; dy?: number; deleted?: boolean; pts?: Array<[number, number]> }
export interface ModelGarment { kind: string; layer: GarmentLayer; part: GarmentPart; fit: GarmentFit; ease: ModelGarmentEase; fabric: string; stiffness: number; weight: number; folds: boolean; causes: FoldCause[]; depth: number; parts: ModelGarmentPart[]; edits: ModelFoldEdit[] }
// Where a group is fixed to a shape of its parent (or an ancestor): on one point (i), at a spot t (0..1) along edge i, anywhere along edge i that the slider moves, or at a relative place (rx, ry) inside the shape's box.
export type ModelAnchorKind = 'point' | 'edge' | 'range' | 'inside'
export interface ModelAttach { shape: string; kind: ModelAnchorKind; i: number; t: number; slider: string | null; rx: number; ry: number }
// A group of objects that move together. parent is the group it hangs from (the rig), pivot the point it turns about (in the model's space at rest), attach where on a shape of its parent it is fixed.
// One setting of a group state (phase D3b): the slider values it puts, the objects and groups it switches off, and the form chosen on axes of the group's objects ("objectId.axisId" to a form id, "class:classId" to the member shown). Choosing one puts back whatever any other option of the state controls, then sets its own.
export interface ModelStateOption { id: string; name: string; values: Record<string, number>; hidden: string[]; forms: Record<string, string> }
// A named switch on a group (Front or Back, Open or Closed): the group shows one option at a time, and several states of a group combine.
export interface ModelState { id: string; name: string; options: ModelStateOption[] }
// cap (slice 9c): a joint cap at the pivot, this many times the limb's half width there (0.5..2), drawn with the group's shapes in their join; absent or null: none.
export interface ModelGroup { id: string; name: string; parent: string | null; objects: string[]; pivot: [number, number] | null; attach: ModelAttach | null; mirrorOf?: string | null; states?: ModelState[]; depth?: number; cap?: number | null }
export type ModelRangeUnit = '' | '°' | '%'
// A grip point (phase 5c): the spot of a hand where a held item is taken, in the model's space at rest, carried by the group `group`; angle is the way the held item points, in degrees (0 = straight down, positive toward the picture's right).
export interface ModelGrip { id: string; name: string; group: string | null; x: number; y: number; angle: number }
// depth (phase O2): a bone points toward the viewer (+) or away (-), atMin/atMax in degrees (at most 89 either way); `group` set to the twin of the bone's group poses that
// twin instead (the two sides posed apart).
export type ModelDriveKind = 'turn' | 'scale' | 'points' | 'bend' | 'length' | 'fall' | 'prop' | 'depth' | 'yaw' | 'pitch' | 'morph'
// Authored fields (phase D3c). A 'prop' drive changes one property of a feature: a whole shape, one point or one edge of a shape, or a whole object.
export type ModelFeatureKind = 'shape' | 'point' | 'edge' | 'object'
export type ModelOwnerKind = 'object' | 'group' | 'preset'
// The side hanging things fall to (phase 5b): straight down, toward the picture's left or right, or behind the figure.
export type ModelFallSide = 'down' | 'left' | 'right' | 'behind'
export type ModelScaleTarget = 'group' | 'shape' | 'model'
export type ModelScaleAxis = 'xy' | 'x' | 'y'
// One point of a points drive: how far it moves with the slider at its maximum (dx, dy) and at its minimum (dxMin, dyMin).
export interface ModelMove { i: number; dx: number; dy: number; dxMin: number; dyMin: number }
// What a slider does: turn a group about its pivot, scale a group, a shape or the whole model, move points, bend a shape along a length, change a bone's length, or let a shape fall (the runs of its points that have a weight hang from the point before them). atMin and atMax are the amount at the slider's minimum and maximum (degrees for turn and bend, percent for scale, length and fall); it is 0 (100 %) at the rest value.
// Slice 9f: a morph drive scaled by another slider: that slider's value over `at` (1 at `at`, 0 at 0), so a body key can depend on two sliders.
export interface ModelDriveBy { range: string; at: number }
export interface ModelDrive {
  kind: ModelDriveKind
  group: string | null
  target: ModelScaleTarget | null
  id: string | null
  axis: ModelScaleAxis
  shape: string | null
  moves: ModelMove[]
  sym: boolean
  pivot: [number, number] | null
  y0: number
  y1: number
  atMin: number
  atMax: number
  mirror: boolean
  // a 'prop' drive (phase D3c): the feature it changes (shape holds the shape of a shape, point or edge; id the object), the property, and the point or edge number
  feature?: ModelFeatureKind | null
  prop?: string | null
  i?: number
  // a 'morph' drive (slice 9f) moves every shape that has the body key `id` by that key, atMin/atMax in percent of it; `by` scales it by another slider
  by?: ModelDriveBy | null
}
// A slider of the model: from min to max, resting at rest (what is drawn), with what it drives. rand is the span random previews stay in; show says whether the writer's editor offers it.
export interface ModelRange { id: string; name: string; scope: string | null; min: number; rest: number; max: number; unit: ModelRangeUnit; show: boolean; rand: [number, number] | null; limit?: [number, number] | null; role?: string | null; drives: ModelDrive[] }
// A pattern (phase D4): marks (ordinary shapes, drawn by hand) kept inside a base shape and switched on and off together by hiding the pattern's id like an object's.
export interface ModelPattern { id: string; name: string; base: string; marks: string[] }
// A set of authored fields (phase D3c): sliders that change properties of one feature. The feature is a whole shape, one point or one edge of a shape (target is the shape, i the point or edge), or a whole object (target is the object). It belongs to an object, a group or a preset (a variant or a style), where the writer is offered it; a preset's is offered while that preset is on. ranges are the sliders, each with a 'prop' drive of this feature.
export interface ModelFieldset { id: string; name: string; ownerKind: ModelOwnerKind; owner: string; feature: ModelFeatureKind; target: string; i: number; ranges: string[] }
// A named set of slider values and of hidden objects (a pose, an expression, an age, a build, an outfit). kind is the slot it fills: applying one puts back whatever any other preset of its kind controls. values lists only the sliders it moves; hidden the objects and groups it hides.
// A style is a preset with a scope (an object or a group): it also keeps the forms chosen for what is in the scope ("objectId.axisId" to a form id, "class:classId" to the member shown) and only controls what the scope holds.
// A named set of choices. A variant (no scope) is a bundle over the same shapes: slider values, things hidden, the form (expression) of each object axis, the style it turns on for each object (object id to style id) and the default colour it picks for each slot (slot id to colour id). A style (an object or group as scope) keeps the same for what is in its scope, holds parts of the colour of its slots while it is on (hsl) and puts the shapes of its object in a drawing order of its own (order, back to front); its hidden may name shapes of the object.
export interface ModelPreset { id: string; name: string; kind: string; values: Record<string, number>; hidden: string[]; scope?: string | null; forms?: Record<string, string>; fall?: ModelFallSide | null; grip?: string | null; styles?: Record<string, string>; picks?: Record<string, string>; hsl?: Record<string, ModelHsl>; order?: string[] }
// A template object and the members built from it. The template is a pattern, not drawn once it has members; a family (exclusive) shows one member at a time, otherwise every member is drawn.
export interface ModelClass { id: string; name: string; template: string; exclusive: boolean }
// Colour. A genre tag (Realistic, Fantasy, Sci-fi...): a default colour says which genres it fits, so a character made for a project of that genre draws its random colours from those only.
export interface ModelGenre { id: string; name: string }
// A swatch of the starter palette a new character gets: a hue (0..359) and a saturation (0..100); brightness and opacity belong to the object that uses it.
export interface ModelSwatch { id: string; name: string; h: number; s: number }
// A default colour of a slot (an eye colour, a skin tone), exactly as #rrggbb, and the genres it fits (none: every genre). dye (slice 9f-4): a hair dye, rolled now and then over a
// natural colour of the slot, by the slot's dye chance for the genre.
export interface ModelColour { id: string; name: string; hex: string; genres: string[]; dye?: boolean }
// A step of a colour's ramp (slice 9f-4): how much lighter (l) and more saturated (s) it is, in points, and how many degrees its hue turns (h): toward gold for the light, toward red
// for the shadow.
export interface ModelRampStep { l: number; s: number; h: number }
export interface ModelRamp { light: ModelRampStep; shadow: ModelRampStep }
// A colour slot (Skin, Hair, Eye...): the default colours offered, and how bright (l) and how opaque (a), 0..100, a colour in it may be: smallest, resting and largest.
// Slice 9f-4: undertone, the degrees Cool and Warm turn a colour (0: no undertone); ramp, how its light and shadow are made (none: the standard ramp); chance, how often in
// percent Roll takes a colour made only for a genre, per genre (none: any colour that fits, evenly); dyeChance, how often a dye, per genre; follows, a slot whose colour it takes
// while it has none of its own (eyebrows: hair), and followsDye, whether it takes that slot's dye too; accentOf, the slot it is the accent of (rolled as a colour scheme with it,
// and drawn at the step of its ramp nearest that slot's lightness).
export interface ModelSlot { id: string; name: string; lMin: number; lRest: number; lMax: number; aMin: number; aRest: number; aMax: number; colours: ModelColour[]; undertone?: number; ramp?: ModelRamp | null; chance?: Record<string, number>; dyeChance?: Record<string, number>; follows?: string | null; followsDye?: boolean; accentOf?: string | null }
// Proportions and frames (phase 5a). A bone is a measured length of the skeleton: from the pivot of the group `start` to `end`, the pivot of a group or point i of a shape; a 'length' drive changes it. A frame is a named crop of the figure (a box in the model's space) with the groups and objects that are left out when seen through it.
export type ModelBoneEndKind = 'group' | 'point'
export interface ModelBoneEnd { kind: ModelBoneEndKind; id: string; i: number }
export interface ModelBone { id: string; name: string; start: string; end: ModelBoneEnd }
export interface ModelFrame { id: string; name: string; x: number; y: number; w: number; h: number; hide: string[] }
// The proportion guide (slice 9a): where the crown is, how tall a head is (a line at every head down from the crown) and named lines (the chin, the chest, the waist...) that
// shapes snap to. A model started from a body template has its body's; a blank model has none.
export interface ModelGuideLine { name: string; y: number }
export interface ModelGuide { top: number; head: number; lines: ModelGuideLine[] }
export interface ModelContent { name: string; description: string; shapes: ModelShape[]; objects: ModelObject[]; groups: ModelGroup[]; axis: number; ranges: ModelRange[]; presets?: ModelPreset[]; classes?: ModelClass[]; genres?: ModelGenre[]; palette?: ModelSwatch[]; slots?: ModelSlot[]; bones?: ModelBone[]; headBone?: string | null; frames?: ModelFrame[]; tile?: string; grips?: ModelGrip[]; fieldsets?: ModelFieldset[]; patterns?: ModelPattern[]; pivots?: ModelPivot[]; zones?: ModelZone[]; guide?: ModelGuide | null; joins?: boolean | null; limitsFor?: ModelLimitsFor | null; poses?: ModelPose[] | null }
// A body a new model can start from (slice 9a): listed with a note on the body, how many heads tall it stands and a small SVG picture of it; read with the model it starts.
export interface BodyTemplateInfo { id: string; name: string; note: string; heads: number; thumb: string }
export interface BodyTemplate extends BodyTemplateInfo { content: ModelContent }
export interface BodyTemplateList { templates: BodyTemplateInfo[] }
// A part the Body part menu adds (slice 9a): a head, a torso, an arm ... as shapes with their own points, at the size of a head of 56 units with the crown at 10.
// layer, parent, axes (slice 9f-3): the layer of the part's object, the group it hangs from when the model has one of that id (the hair from the head), and its object's
// axes of forms (the hairstyles), naming the part's own shapes.
export interface BodyPart { id: string; name: string; hint: string; shapes: ModelShape[]; layer?: ModelLayer | null; parent?: string | null; axes?: ModelAxis[] }
export interface BodyPartList { parts: BodyPart[] }
// A picture to trace (slice 9b): under a model's canvas, faded and locked, to draw over; kept beside the draft, never in the model (never published, never seen by writers).
// The box is in the model's space; the picture is a data URL.
export interface ModelTraceSettings { name: string; opacity: number; locked: boolean; shown: boolean; x: number; y: number; w: number; h: number }
export interface ModelTrace extends ModelTraceSettings { image: string }
export interface PublishedModel { version: number; publishedAt: string; content: ModelContent }
export interface ModelEntry { id: string; draft: ModelContent; published: PublishedModel | null; history: PublishedModel[]; nextVersion: number }
export interface ModelCatalog { schemaVersion: number; models: ModelEntry[] }
export interface ModelDraftList { models: Array<{ id: string; draft: ModelContent }> }
export interface PublishedModelOut { id: string; version: number; publishedAt: string; content: ModelContent }
export interface PublishedModelList { models: PublishedModelOut[] }
// The limits the admin sets for the models a writer designs for themselves (phase 7b), each between a floor and the admin's own limit (writerLimits.ts has the table).
export interface WriterModelLimits {
  points: number
  shapesPerObject: number
  objectsPerGroup: number
  shapes: number
  objects: number
  groups: number
  sliders: number
  copyKb: number
  models: number
}
