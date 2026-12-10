# Scriblr

An offline, single-user desktop app for brainstorming, outlining, drafting,
reading, and revising a book.

This README is the comprehensive reference for how the app is built: repo
layout, runtime architecture, backend storage/data model, the API surface,
and the frontend's feature areas. For day-to-day dev/build/run commands, see
[Development](#development) and [Running the desktop app](#running-the-desktop-app)
near the end.

Scriblr was simplified down from a richer original concept (multi-user SaaS,
reader roles, a deeper Plotter/Pantser/Puzzler outline model) — see
[`docs/legacy-concept/`](docs/legacy-concept/) for that archived design, kept
for reference as a plausible v2 direction, not as active code.

## Contents

- [Repo structure](#repo-structure)
- [Architecture](#architecture)
- [Backend design](#backend-design)
- [Frontend design](#frontend-design)
- [The Writer and the other interfaces](#the-writer-and-the-other-interfaces-assetsinterfaces)
- [Known stale docs](#known-stale-docs)
- [Development](#development)
- [Running the desktop app](#running-the-desktop-app)

## Repo structure

```
backend/
├── app/
│   ├── main.py              # FastAPI app factory: exception handlers, routers, SPA static fallback
│   ├── deps.py               # get_storage_root / get_app_data_storage_root (FastAPI Depends)
│   ├── api/                  # one router module per feature — see API surface below
│   ├── models/                # request/response DTOs that aren't part of the persisted schema
│   ├── fonts/                 # Noto fonts for the PDF export (SIL OFL; sources, licences and the CJK conversion in its README.md)
│   └── storage/
│       ├── paths.py            # OS app-data dir resolution, SCRIBLR_DATA_DIR override
│       ├── schema.py            # every persisted Pydantic model (SCHEMA_VERSION = 2)
│       ├── project_store.py      # the storage engine: atomic writes, locking, quarantine, migration, compaction
│       ├── tree_history.py        # shared outline/plot snapshot-diff-revert engine
│       ├── activity.py             # daily activity aggregate + unified activity log
│       ├── analytics.py             # word-count/goal/flagged-node rollups
│       ├── scrap.py                  # orphaned-moment detect/restore/permanent-delete
│       ├── presets_store.py           # global (non-project) plot-preset catalog
│       ├── user_settings_store.py      # global user settings: time-of-day theme, UI prefs, Writer UI state (kv)
│       ├── training_schema.py / training_store.py   # Learning (LUI; stored under its old name): the courses (training.json) and one learner's progress (training-progress.json)
│       ├── story_rules.py               # where plot meets the outline since project file version 11: plotpoints only on scenes and moments
│       ├── dictionary_store.py          # the install's dictionary (dictionary.json; dictionary_seed.py the starter English set): parts of speech, words, phrases, clauses
│       ├── export_content.py           # what an export holds: books, chapters, paragraphs and sentences as the formatted copy splits them, footnotes, open flags
│       ├── pdf_export.py               # a project, book or chapter as a PDF (fpdf2, HarfBuzz shaping, the bundled Noto fonts)
│       ├── epub_export.py              # ... as an EPUB 3 (a zip of XHTML, CSS and an SVG cover, put together by hand)
│       └── json_export.py              # ... as JSON (the outline and drafts; the plot, flags and chapter revisions as chosen)
├── tests/                    # pytest modules, one per feature area (+ conftest.py fixtures)
├── server_main.py            # entrypoint used by Electron / PyInstaller
├── requirements.lock          # exact dependency versions (what CI installs)
└── scriblr.spec               # PyInstaller build spec

frontend/
├── src/
│   ├── main.tsx                # entrypoint: applies the cached theme, then renders App in a BrowserRouter
│   ├── App.tsx, shell/           # the shell: the UUI bar, HUI's and AUI's rails and panels, the page for the URL (/write, /read, /learn), the drawer
│   ├── assets/Interfaces/       # the interfaces: writer/ (WUI, the Writer), reader/ (RUI), LUI (Learning; learning/), VUI (the Visitor UI), admin/ (AUI), helper/ (HUI), UUI
│   ├── api/                      # fetch client (client.ts) and one module per backend area; types.ts mirrors schema.py
│   ├── components/               # shared pieces: tiles/ (the split-tree grid), ColorRange, ...
│   ├── settings/ theme/          # the settings store (backend-backed, cached in localStorage) and the time-of-day theme engine
│   ├── dictionary/               # the dictionary store, read by Review's flagging and edited in AUI > Configuration > Dictionary
│   ├── designSystem/             # the preview app that generates docs/design-system
│   ├── lib/                       # pure helpers (nodeKeys, ...) with unit tests
│   └── test/                      # shared test setup and helpers (setup.ts, mockFetch.ts, makeWorkspace.ts, workspaceBackend.ts)
├── scripts/design-system/      # generates docs/design-system from the code (npm run design-system)
└── vite.config.ts             # dev proxy /api → 127.0.0.1:8000; Vitest config lives here too

electron/                    # desktop shell: spawns the backend as a subprocess, opens a native window
docs/
├── data-model.md              # storage design doc — now stale, see "Known stale docs" below
└── legacy-concept/              # archived original multi-user SaaS concept, not active code
```

## Architecture

Three processes, one desktop app:

- **`electron/`** opens a native window and spawns the FastAPI backend as a
  subprocess (`backend/server_main.py` in dev, or its PyInstaller-built
  executable once packaged), then points the window at it — the same way a
  browser tab would point at a URL.
- In **dev mode**, the frontend runs as its own Vite dev server; Vite proxies
  any `/api/*` request to `http://127.0.0.1:8000` (see `frontend/vite.config.ts`).
  There is no CORS middleware anywhere in the backend — it's never needed,
  since the frontend only ever reaches the backend same-origin (packaged) or
  via this dev proxy (never a real cross-origin browser request).
- In **prod / packaged mode**, there's no separate frontend server: the
  backend itself serves the built `frontend/dist` and falls back to
  `index.html` for any non-`api/*` path, so client-side routing survives a
  hard refresh on a nested route (`app/main.py`'s catch-all route, registered
  last so it only catches what the real routers didn't).
- Every non-dev launch (packaged app, `npm run start:prod`, the desktop
  shortcut) picks a **fresh, dynamically free port** for the backend each
  time, rather than a fixed one — this is what avoids the "port already in
  use" class of error a fixed dev port (8000) is prone to.
- Project data lives under the OS-standard app-data directory
  (`%APPDATA%\Scriblr` on Windows, resolved by `backend/app/storage/paths.py`,
  overridable via `SCRIBLR_DATA_DIR`), independent of wherever the app itself
  is installed.

## Backend design

### Storage model

Each project is **one file**: `<app-data-root>/projects/<project-id>/project.json`,
a single `ProjectFile` (`backend/app/storage/schema.py`) with sectioned
contents — `index`, `outline`, `plot`, `drafts`, `revisions`,
`outlineHistory`, `plotHistory`, `activity`, `schedule`, `maps`, `scrap`. This
replaced an older layout of ~10 separate shard files/dirs per project (still
described, now stale, in `docs/data-model.md`). A course's Writer project (LUI L5) is an ordinary project whose `index` carries `courseId` and
`shelved: false`: it takes no shelf (the account's shelf limit and its usage count only shelved projects) until it is shelved (`POST /api/projects/{id}/shelve`,
which Portfolio calls when the course is complete).

- **Atomic writes** (`project_store._atomic_write_json`): serialize to a temp
  file in `<project>/.tmp/`, `fsync`, then `os.replace()` onto the
  destination — atomic on both POSIX and Windows. The JSON is compact and real UTF-8 (`json.dumps`, which takes the C encoder; `json.dump` does
  not), about 40% smaller and several times faster to write than the indented ASCII it used to be; reading accepts either.
- **Locking**: a per-project-id `threading.RLock` registry
  (`_project_locks`, guarded by a module-level `threading.Lock`). `_mutate()`
  acquires the project's lock, loads the whole file, lets a callback mutate
  it in memory, writes it back. Reentrant (`RLock`, not `Lock`) because
  `_mutate` internally triggers a migration check that itself needs the
  lock. Deliberately single-process/single-user — no cross-process lock,
  since this is a local single-user desktop app.
- **Transactions** (`project_store.transaction(root, project_id)`): holds the project's lock, loads the file once, lets every store call made inside
  on that thread work on the one in-memory `ProjectFile` (later calls see earlier changes) and writes it once at the end if anything changed;
  nothing is written if the block raises. The handlers that did several things per request (`PUT` draft, outline, plot, the reverts, a manual
  revision, `PATCH` project) and the read-heavy ones (analytics, activity, export) use it, so a draft save is one load and one write, not eight
  and three.
- **The parsed project is kept in memory** (`project_store._cache`, the last 3 projects used): parsing and validating a 5 MB `project.json` costs about
  130 ms, so a read or a save starts from the kept `ProjectFile` instead of the file. An entry is good while the file has the size and modification
  time it had when the entry was made (from a read or from our own save), so a file changed behind the app's back is read again; a project with a
  quarantined section is never kept. Only `_mutate` and `transaction` change the kept copy, under the project's lock, and if a change or its write
  fails the entry is dropped. A read made outside a transaction (`_read`) returns a copy of what it hands out, so nothing outside the lock holds a
  part of it; readers not taught to share still get a `ProjectFile` of their own from the file (`_load_project_file`). At 108,000 words a draft save
  went from about 290 ms to 175 ms, `GET` outline and plot from about 190 ms to 45 ms. The test suite switches on `_VERIFY_CACHE`
  (`tests/conftest.py`; the `SCRIBLR_VERIFY_CACHE=1` environment variable does the same): every hit is compared with a fresh read, so a test fails if anything changes a kept copy on the side.
- **History storage** (`storage/tree_pack.py`): the outline and plot snapshots are stored *sparse* (a node keeps only the fields that differ from the
  model's defaults) and as a *keyframe* (every node) or a *delta* (`base` + all node ids in order + the sparse nodes that changed); a keyframe comes
  at least every 10 snapshots. Outside the store a snapshot always has its complete `nodes` (`list_tree_snapshots`, `load_tree_snapshot`,
  `last_tree_snapshot` unpack; `save_tree_snapshot` packs). Format 4 converts an older project's history on its first write (keeping the file as
  `project.json.v<N>.bak`, and, once per format version, a copy of the whole data directory at start-up: `storage/backup.py`). Measured on the
  largest real project: 10.4 MB to 0.65 MB with identical snapshots.
- **Corruption isolation** is section-level, not whole-file:
  - Unparseable whole-file JSON, or a corrupt `index` section, is **fatal**
    — the file (or just that raw value) is renamed aside into
    `quarantine/<label>.corrupt-<timestamp>.json`, and `ShardCorruptError`
    is raised (→ HTTP 409, see below).
  - A corrupt `outline` or `plot` section is quarantined and defaulted to an
    empty tree (and `activity`/`schedule`/`scrap` likewise), but **the stored value
    stays in `project.json`** through every other save until something replaces
    that section, so a build that can read it later still finds it; the specific loader (`load_outline`/`load_plot`) still
    raises `ShardCorruptError` so its caller (`GET /api/projects/{id}`) can
    surface it as a warning without failing the rest of the request.
  - A corrupt entry within `drafts` (one chapter), `revisions`, or
    `outlineHistory`/`plotHistory` is dropped individually — siblings
    survive untouched.
  - Corrupt `activity`/`schedule`/`scrap` sections default silently.
- **Guards** (`tests/test_integrity.py`):
  - Every id that becomes part of a path (a project id, a legacy per-moment file)
    goes through `storage/ids.check_id` (no `..`, separators, drive letters,
    leading dots) and is answered with HTTP 400; the SPA fallback serves only
    files inside the built frontend.
  - `ProjectFile.schemaVersion` is `PROJECT_FILE_VERSION` (11: 3 added plot clusters, 4 the packed tree histories, 5 a book's paragraph indent in
    spaces, 6 the figure models, 7 map levels and biome shapes (painted maps traced once), 8 map markers (symbols become shapes once), 9 the figure models and figures dropped
    with the old character designer (2026-12-04), 10 an item's holding names `holders` (one `holder` before), 11 the four consoles (2026-12-09):
    a plotpoint placed on a chapter or an act moves to the first scene inside it (an untitled scene is made when there is none; a placement that
    then shares a target is dropped; `storage/story_rules.py`, run once when an older file is read and written back), a series' or an arc's
    `plotlineIds` are dropped, a paragraph pin is on its paragraph's first sentence (`sentenceIndex` 0), and a revision flag may be on a plot or
    outline node; the first write of an older file keeps it once as `project.json.v<N>.bak`).
    A file from a *newer* build is read but never written over
    (`NewerSchemaError` → HTTP 409); an older one is brought up to date on its
    next write.
  - Each write first copies the file it replaces to `project.json.bak` (the last
    good copy). A section's quarantine copy is made once, and only the newest 20
    copies are kept.
  - Deleting a project moves it to `<projects>/.trash/<id>-<time>/`; trash older
    than 30 days, and temp files a killed process left in `<project>/.tmp/`, are
    removed at start-up.
  - `storage/backup.py` (`python -m app.storage.backup`) copies the whole
    app-data directory beside it (`Scriblr-backups/`, newest 5 kept): run before
    any bulk migration.
  - Electron allows one Scriblr at a time (single-instance lock), since the store
    has no cross-process lock.
- **Legacy migration** (`_ensure_migrated`/`_migrate_legacy_layout`):
  one-time, idempotent (double-checked-locking), folds the old multi-file
  layout into `project.json` on first touch after upgrade. Old files are
  **never deleted** — left on disk as a permanent safety net, matching this
  codebase's existing convention elsewhere (e.g. legacy per-moment draft/
  revision fallbacks).
- **Auto-compaction** (`consolidate_project_history`, triggered on
  `GET /api/projects/{id}` since there's no background scheduler in this
  app): once `outlineHistory` or `plotHistory` exceeds
  `TREE_HISTORY_COMPACT_THRESHOLD = 75` entries, each is independently
  pruned down to the `TREE_HISTORY_KEEP = 50` most recent (by `createdAt`).
  A compaction makes the oldest snapshot kept a keyframe. Manual chapter `revisions` are **never** pruned; a chapter's automatic *session*
  revisions are capped at 100 (oldest first), and the saved-settings map at 5,000 keys. Returns human-readable
  messages folded into the same `warnings` list as corruption warnings.

### Data model

- **Outline tree** (`OutlineNode`/`OutlineTree`) — a flat list with
  `parentId`, seven possible kinds in strict order:
  `series < book < arc < chapter < act < scene < moment`
  (`OutlineNodeKind`/`OUTLINE_KIND_ORDER` in `schema.py`). Nesting is
  flexible: a node's parent may be any strictly-shallower kind, not
  necessarily the adjacent one (e.g. a scene directly under a book). `book`
  and `chapter` are the only required/non-toggleable levels
  (`REQUIRED_OUTLINE_LEVELS`); which other levels are "in play" per project
  is configurable via `ProjectSettings.outlineLevels`. **The moment is the
  writing unit** — only `moment` nodes carry a `draftRef`, pointing at the
  id used to look up its draft content; draft shard creation is lazy (first
  save). Nodes also carry `flag` (`NodeFlag`: one of the seven kinds,
  `review|add|remove|merge|change|simplify|expand`, + note; the old `edit`
  and `delete` are read as `change` and `remove`), `color`, `chapterCountTarget`, `plotlineIds` (the plotlines that matter there: on a book or
  a chapter only, a book's inherited by its chapters; a series' or an arc's are dropped when read), `wordCountGoal`; a book's goals
  for the rest of its outline (`sceneCountTarget`, `momentCountTarget`, each 1 or more) and whether they have dates (`goalsDated`,
  "Deadlines" in the book editor's Goals and deadlines), and on a book or an arc the day it is to be done by (`dueDate`, `YYYY-MM-DD`; kept while the book's
  goals are without dates). A **free draft** is a `moment` with `freeDraft` set (never numbered, sorting first): under a chapter it is the
  chapter's (not tied to any of its moments), under a book the book's (not tied to any chapter), and at the root, while the project has no
  outline, the project's; its draft shard is keyed by its parent's id (a book's free draft under the book's id), or by its own id at the root.
- **Plot tree** (`PlotNode`/`PlotTree`) — the same flat-list-with-`parentId`
  shape, five kinds: `category < subcategory < cluster < plotline < plotpoint`
  (`PlotNodeKind`/`PLOT_KIND_ORDER`; a cluster is an optional grouping under a
  subcategory, and a plotline may sit under any of the three), and above them the **elements** (PE1): one node of kind
  `element` for each of the seven (`el-character` ... `el-custom`, titled with its name, at the top; `storage/plot_elements.py`
  `sync_element_nodes` keeps them, with no colour, links or flag, whenever the plot is read or saved; on the six built-in ones it also puts the
  admin's published card (PE3, `PresetCatalog.elements`): its description and keywords as `adminBody` and `adminKeywords`, its fields and
  fieldsets first, `locked`, with ids that follow from the element's and their names, the writer's own beside them; a locked field no longer
  published goes unless something answers it, then it stays, unlocked, as the writer's). A category keeps its `element`, and
  its element's node is the next one up in its chain of fields and values (`writer/plotFields.ts` `chainOf`). **Fields and values:** any element,
  category, subcategory, cluster or plotline defines fields (`customFieldDefs`); each field
  holds many **values**, and every value is a plotpoint (`fieldId`; title 1-50
  characters, description up to 255). **Fieldsets:** a node can group some of its
  fields in named, collapsible sets (`customFieldSets`, `{ id, name }`, the name up to 30
  characters, at most 20 per node; a field names its set with `setId`, so it is loose or
  in one set at most). **Links:** a category, subcategory, cluster or plotline can be linked to
  any other of those (never a plotpoint): `links` holds the ids of the others (at most 100),
  kept on **both** ends (`writer/plotLinks.ts`: `syncLinks` runs in `commitPlot`, so a deleted
  node leaves no link behind, and in `migratePlot` on open). Each editor's Keywords field
  (`PlotChipField.tsx`) shows them as chips after the keywords, each in the linked node's
  colour and opening it, and adds one when what is typed starts with @ (the matches listed
  with their kind and place); taking one away asks first. A keyword's text is edited in place
  there. The contents (a sixth circle), the expanded parent chips and the child rows show the
  links too. A node lists its loose fields first, then its sets, then (a
  plotline) its `Scrap` field. A set passes down to the plotlines like its fields (read-only
  there, folded or open as the writer left it, remembered per set); a plotline makes its own
  sets for its own fields; deleting a set keeps its fields, loose. A value defined on a category,
  subcategory or cluster (in its own fields or in ones it **inherits**: a subcategory has its
  category's fields, a cluster its subcategory's and its category's, shown read-only in its editor
  under its own, `FieldBlocks.tsx`'s `InheritedGroups`) is shown on every plotline under it as a **reference** (a
  plotpoint with `refId`, whose title and description are the original's, plus a
  description of the plotline's own in the reference's `body`), which that plotline
  places in the outline like its own values; deleting a category/subcategory/cluster value or field
  turns its assigned references into the plotline's own values in a plotline
  field of the same name, and deleting a plotline field sends its assigned values to
  the plotline's `Scrap` field. **Placements:** a plotpoint is put in the outline by
  its `placements` (`{ id, targetId, paragraphIndex, sentenceIndex, awareness }`, at most 100, at
  most one to a target): each is on a **scene or a moment** (dragged from an open plotline in the Plot console onto a scene's or a
  moment's card in the Outline or its box in the Draft; dropped on a sentence in the Draft it is also **pinned** to that sentence,
  `paragraphIndex` and `sentenceIndex`, counted from 0; dragged back onto the Plot tree it is taken out), and the plotpoint can have many,
  each standing alone (removed, moved or stepped on its own; the plotpoint stays in its plotline, and a counter
  says how often it is placed). A plotpoint is *placed* once it has one. Placed on a
  moment a placement has an `awareness` (`front` = audience and characters know,
  `back` = audience only, `mid` = characters only, `off` = neither), changed by clicking
  its eye. A plotpoint saved before this held one place in `assignedMomentId` (with
  `assignedParagraphIndex` and `awareness`); the backend reads that into a first
  placement when the file loads (a validator on `PlotNode`, also cutting a second
  placement on one target and any beyond 100), and the old fields are saved empty.
  The rules are in `frontend/src/assets/Interfaces/writer/plotPlacement.ts`.
  **Kinds of field:** a field holds plotpoints (no `kind`, the usual one) or is a
  `multi`-select (any of its `options`), a `dropdown` (one of them) or a short `text`.
  Its `options` are `{ id, label }` (the label up to 30 characters, at most 20 a
  field) and are set by the node that defines the field; the kind can be changed only
  while the field has no values. A choice field's values are **answers**: plotpoints of
  the node that answers (each plotline, and the category, subcategory or cluster that
  defines the field, each answer for themselves; a plotline shows the owner's answer
  read-only beside its own, and a choice field makes no references). An answer to an
  option has that option's id in `optionId` and its label as its title (renaming the
  option retitles it, removing the option removes it); an answer to a short text is a
  plotpoint titled with the text (up to 50 characters). An answer is placed, counted
  and listed under its field like any plotpoint; taking one away takes its placements
  along, so the editor asks first when it is placed. A kind the backend does not know
  is read as the usual one, labels are cut and repeated option ids dropped (nothing
  here sets the whole plot aside), and the book's *plotting* and *plotpoints placed*
  bars leave answers out. The rules are in `.../writer/plotKinds.ts` (reading a kind,
  repairing what is stored: `repairChoices`, run by `migratePlot`) and `plotAnswers.ts`
  (options and answers). `keywords` (on `plotline`
  nodes) are free-text tags used to detect keyword mentions in prose. The pure
  rules (references, deletion, migration of older plots, assignment) live in
  `frontend/src/assets/Interfaces/writer/plotFields.ts`, and run on load.
  A book has one colour, its `themeHue` (series, arcs and chapters have their own, each within its range of its parent's: see the Writer below).
- **Keyboard shortcuts** (`frontend/src/lib/nodeKeys.ts`, shared by the
  outline, plot, scratchpad and admin config editors): Enter adds a sibling,
  **Shift+Enter adds a child** (one level down; single-line fields only), Ctrl+Enter
  a sibling of the parent, Backspace/Delete in an empty node removes it, Tab moves on.
- **Drafts** — `DraftChapter`: a per-chapter map of `momentId → { body,
  wordCount, updatedAt }`. Body format is always `"markdown"` (a plain
  textarea over markdown text, no rich-text conversion layer). A book's free draft is a shard under the book's id, the project's under its
  free-draft moment's own id (see the outline tree above).
- **Revisions** — `RevisionSnapshot`: **chapter-scoped**, not per-moment —
  one snapshot captures every moment's body in a chapter at once.
  `trigger` is `"manual"` (explicit save) or `"auto"` (a rolling snapshot
  fixed at id `"auto"`, overwritten each time rather than appended, fired
  client-side after 5 minutes of inactivity on a chapter page). Diffs
  between any two snapshots (or a snapshot and the live draft) are computed
  on read via Python `difflib.SequenceMatcher`, word/whitespace-tokenized,
  and never persisted. Revert always safety-snapshots the current state
  first. Inline comments (`RevisionComment`) are anchored by moment id +
  text offset within that specific snapshot, with a lightweight
  `primary|secondary` flag.
- **Activity** — `DailyActivityLog` (per-day word-count delta + outline/
  plot/draft-revision counts) plus a unified reverse-chronological
  `ActivityLogEntry` log merging tree-history and revision events.
- **Analytics** — `ProjectAnalytics`: totals (book/chapter/scene/moment
  counts, total words), goal echoes, per-book/per-chapter word rollups,
  `nodeWordCounts` (the draft words of every outline node, moments up),
  and every flagged outline/plot node.
- **Schedule** — `ScheduleCompletionLog`: per-date list of completed
  checklist-item ids (items and routines; the backend just
  persists which ids were checked off, and counts a new tick as project
  activity).
- **Faceted activity** (`facets`, project file format 6) — `FacetActivity`:
  every change to the outline, plot, draft, revision flags and project is an
  `ActivityEvent` (local day and 10-minute slot; one per node per slot, so
  autosaves merge), kept in detail for 14 days; `daily` totals per facet
  (outline/plot nodes made, edited or deleted, net draft words and by book,
  flags applied and resolved, project items) for about a year; whole older
  months fold into `monthly` totals (kept for good, with their active days);
  and a 28-day per-slot profile feeds the header ribbon. Opening a project
  compacts it (no scheduler) and folds the older per-day saves in once.
  Trees are compared with the ones they replace (`facet_activity.tree_changes`).
- **Revision flags** — `RevisionFlag`: a flag (one of the seven kinds, a note)
  on a passage of a moment's draft (it follows the text as it is edited,
  `storage/revision_flags.py`, and goes `stale` if the text is cut; text moved as a
  whole, such as a paragraph moved by the Draft's tools, is found again in its moment,
  then the chapter, then the project, and a `stale` flag comes back when its text
  turns up once in a saved moment: `rescue`), on the
  project, or (`scope` `node`, project file version 11) on a plot or an outline node (`tree` `plot` or `outline`, and `nodeId`); a `merge`
  flag on a passage may hold `mergeWith`, a second passage
  of the same chapter that follows its own text the same way (dropped when
  the flag becomes another kind); resolving one (with an outcome note) is
  activity too, and a resolved one can be reopened (its outcome cleared).
- **Planner** — `Planner`: goals (per facet; a project, a book or a chapter;
  daily, weekly and total targets; a deadline), shifts (a day and 10-minute
  slots, repeating, paused, skipped, overridden a day at a time, with an
  aim and a target), routines (daily, weekly or after an interval of days,
  weeks or months, optionally a range), tasks (`PlanItem`: a label, a `priority`
  of `high`, `medium`, `low` or `none` (a task saved before priorities reads as
  medium), a `dueDate`, notes, an estimate in minutes, subtasks, an optional
  facet and node with an `aim` counted from `addedOn`, the shift it is on and
  the day it was done; `carried` marks one that came back from a shift that
  ended with it undone; `phaseId` tags the phase it builds to and `processId`
  the process it is a step of, `afterId` the step it follows in an ordered group), shift templates, rest days, the project's
  timeline and its **revision passes** (`RevisionPass`, up to 50: a name, a first day and an optional last day, the kinds of
  flag it works through across the whole project, and up to 12 goals (`PassGoal`: resolve its flags, change the word count by
  `words`, negative to cut, or read every chapter once); a pass is upcoming, running or done by its days, its flags are the
  open ones of its kinds and those resolved while it runs, its words the net draft change on its days, its reads the chapters
  opened in Review's formatted copy while it runs (`lib/revisionPasses.ts`); Review's book tab **Book revision history/passes**
  (`review/ReviewPasses.tsx` over `schedule/PassesCard.tsx`; it was the project Schedule console's Revision passes tile until R6) edits them,
  and a running pass's open flags are a group in the Backlog, `schedule/PassBacklog.tsx`). A project is also made of **phases** (`Phase`: a title, the
  `result` it builds to, a status of planned, active or done, and dates; it is
  on one row of the plan: the project's, or a book's or chapter's, as `level`
  and `nodeId`, in the sequence `order`, with its start pinned when `fixed`, and
  possibly a pass of a **kind** (`PhaseKind`: a recipe with a result, length and
  milestones, which a pass follows in every field not in its `overrides`)), the
  **milestones** along them (`Milestone`: the sections of a phase, each a
  deliverable (`result`) reached by finishing the work placed in it, which is
  an item's or routine's `milestoneId` and a process's or exercise's
  `milestoneIds`; tickable by hand too; pure logic in `lib/planRows.ts`,
  `planSequence.ts`, `planActions.ts`, `phaseKinds.ts` and `milestoneProgress.ts`; the Project console's **Plan** tile, `plan/PlanTimeline.tsx`, draws the rows, the phase cards and their milestone sections, with the kinds in `plan/KindsPanel.tsx`; `lib/planProjection.ts` projects when the work left would be done, from the time of each piece of work and the shifts scheduled for it),
  **processes** (`Process`: step groups done in order or in any order, several
  phases and facets, required milestones, and links to other processes that
  come before, after or go with it) and **exercises** (`Exercise`: a prompt, a
  length, a times-a-week pace and a log); goals and routines can carry a
  `phaseId` too. A phase in the **project template** has a level (the project, each book or each chapter) and a copy puts a book or chapter phase onto each book or chapter chosen (`lib/template.ts`). A phase or milestone in the **project template** (an account-level planner kept
  in the settings store as `scriblr.writer.projectTemplate`; `lib/template.ts`
  copies picked items into a project, dated from a start day, or saves a project's
  into it) has an offset and a length in days instead of dates. All of it is additive: a planner saved before
  has none, and loads with empty lists. Dates are local days.
- **Scrap** — `ScrapRegistry`: any `moment` node removed from the outline
  that had existing draft content becomes a `ScrapEntry` (captures its
  last-known chapter/book ancestry) instead of silently vanishing; it can
  be restored under a new parent or permanently deleted (which never
  touches that chapter's revision history — "like git history retaining a
  deleted file").
- **Maps** — the project's `maps` section (`MapDoc` in `schema.py`): a dict of map id to map. **Since project version 7 a map is a map of levels and biome shapes (`mapFormat` 2)**: a `level` (`intergalactic`, `galactic`, `planetary`, `continental`, `national`, `regional`, `local`, `architectural`, `interior`; defaults per level in `MAP_LEVEL_DEFAULTS`: base biome and height, height range, metric and imperial cell), `units` (`metric`, `imperial`, `custom`), a `base` (`{biome, height}`: what lies under every shape, the height in metres, feet on an imperial map) and **biome shapes** among its `shapes` (`type` `biome`, on the terrain layer, now named "Biomes"; `biome` an id or none (only changes the height), `heightMode` `none`/`set`/`raise`/`lower` and `height`, `profile` `plateau`/`hill`/`peak`/`basin` and `slope` (cells in from the edge the change spreads over, 0-64); at most 2000, apart from the 2000 lines and regions). A map has an optional `heightRange` (the height drawn lightest; none = the level's, at most 100,000) and two flags, `contours` and `relief` (off). A region can be a **political area** (`political` `nation`/`state`/`municipality`, regions only); the Biomes or Nations view is the console's, kept in local storage, not in the map. Regions and biome shapes can be **places** (`name` up to 80, `mapIds` up to 20); ids are unique across shapes (a clashing shape is given a new id). **Since project version 8 (`mapFormat` 3) there are no symbols**: a closed shape can have `holes` (extra rings, at most 64, filled even-odd: inside it a hole, apart from it another piece; lines have none), `rough` (0-100) and a `seed` (an edge wobbled at draw time, by the fill, the heights and the picking alike), and `kind` (the library shape it was placed from, such as `land:island` or `marker:castle`). A **marker** is a region with the line style `halo` and a `marker:` kind (at most 5000, counted apart from the other shapes), on a layer of kind `symbols`, now named "Markers" (lines and regions may lie there too). **Symbols become markers once** (`storage/map_markers.py`, when the project is loaded, for edition maps too, and on a `PUT` of a map before format 3 or with symbols, as an old map file sends): each the starter marker of its kind (`backend/app/seed/map_shapes.json`; an unknown kind: `marker:place`) in the square the symbol filled, keeping its id, layer, colour (`fill`), name and `mapIds`; the old symbols are kept unused as `legacySymbols`. A place's kind (`GET /maps/places/all`) is its marker's kind without `marker:`, or `area`. **Space (M4)**: a shape of `type` `orbit` is an orbit, its path in `ellipse` (`{cx, cy, rx, ry, turn}`: cells, radii at most the map's longer side, turn -180..180; no points, no name, never filled; one with no path is dropped); a closed shape on an orbit has `orbit` (`{id, angle}`, the angle 0-360; cleared when the orbit is gone). The pattern `glow` is a soft light inside a region's edge. The biome list has the groups `star` (intergalactic and galactic) and `planet` (galactic): a star's or planet's biome shape takes a kind as its biome. **Buildings (M5)**: a map can be a **floor** of the building it is inside (`floor`: `{order, name}`, order -3..20 with 0 the ground floor, the name up to 40; in the summaries too; `POST` takes it); a line can hold `openings` (at most 64: `{id, seg, t, width, kind, flip}`: on piece `seg` of the line (an opening on a piece the line has not got is dropped), its middle `t` along it 0-1, `width` 0.25-8 cells, `kind` door/window/arch, `flip` the side a door swings to); a line can be a route (M4, `route`: `{start, end, modes}`, the ids of the places at its ends and the ways it can be travelled, foot/cart/horse/ship, one at least); a map has a day's travel `pace` (on foot) and `travel` `{cart, horse, ship}` (positive numbers in its unit, or none); any shape can hold a `history` (M3, at most 50 `{id, at, state, note, points}`: from the outline chapter or scene `at`, `state` built/changed/ruined/gone, a note up to 200, and for a change its shape from then on; a change without a point is dropped); other shapes have none. Biomes are string ids: the admin's published list (`map-biomes.json` in the app data folder, `storage/map_biomes_store.py`: one draft published as a whole with versions; a published biome taken out stays as `retired`) and the project's own (`ProjectFile.mapBiomes`, ids `own_`+hash, at most 64; one a map still uses is kept as retired when left out). A reader edition freezes the biomes its maps use (`BookEdition.biomes`, sent in `BookExtras.biomes`). **Painted maps are traced once** (`storage/map_trace.py`, run when the project is loaded, for edition maps too, and on a `PUT` of a painted map, as an old map file sends): every 4-connected area of one terrain becomes an outline traced along the cell edges (outer loop clockwise), grown 0.3 cell (0.04 on local, architectural and interior maps, which keep square corners), simplified (Douglas-Peucker 0.75) and smoothed; the terrain with the most cells becomes the base, specks under 2 cells merge into a neighbour (the merge size doubles until the map holds at most 2000 shapes and 30,000 points), the shapes are drawn largest first (ids `trc_0001`...), hills and mountains become raised land (a hill profile and a peak), and the author's own terrains become project biomes; the kind becomes the level (world → planetary, town → local, interior → interior). The old fields stay in the file, unused: `kind`, `theme`, `terrains`, `cells` and `legacyGrid` (the grid the cells were painted on); a `PUT` keeps them as stored. **Before version 7** (and still in the file for traced maps): a map is a **square grid** (up to 512 by 512 cells) of terrain, with `cellSize` and a `unit` (miles, paces, feet ...), a palette `terrains` (id, name, `#rrggbb`, `builtIn`; each `kind` — world, town, interior — starts with its own set, copied into the map; at most 64), `layers` (id, name, kind terrain, shapes, symbols, labels or notes, `visible`, `locked`; at most 30; there is always a terrain layer), `parentId` (maps nest, unlimited depth; a cycle is refused, 422) and `order` among its siblings. The painted cells are `cells`, **run pairs** `[terrain index, how many, ...]` row by row that cover exactly width x height cells (`repair_map_runs`: a bad pair is dropped, an index past the palette becomes the first terrain, a surplus is cut, a shortfall is filled with the first terrain, neighbours are joined), so a 512 x 512 map of mostly one terrain is a few hundred numbers. Odd values are repaired, never refused; a map that cannot be read is quarantined (`maps.<id>`) and the others still load; deleting a map moves the maps inside it up. At most 500 maps a project. A map also holds `symbols` (stamps: `kind` is a symbol of the front end's library, `x`/`y` the centre in cells, `size` in cells wide, an optional own `color`; at most 5000) and `labels` (text, centre, `size` its height in cells; at most 1000), each on a layer of its kind (`symbols`, `labels`); an item on a layer that is gone, on a layer of another kind, or with a repeated id is dropped, positions are held to the map and sizes to 0.25-16, an unreadable item is dropped alone. And a `theme` (`parchment`, `modern`, `night`, `blueprint`; bad = modern) and three flags for what is drawn over the map: `scaleBar` and `compass` (on by default) and `legend` (off); all additive, so a map saved earlier loads with the defaults. And `shapes`: lines (rivers, roads, borders, walls, fences) and regions, each on a layer of the kind `shapes` — `type` (`line`, `region`), `points` (cells; each `smooth` or a corner, with an optional dragged handle `hx`/`hy` relative to the point, both or neither; at most 500), `style` (`solid`, `dashed`, `dotted`, `road`, `wall`, `fence`), `color` (none = the look's ink), `width` in cells (0.05-4), and for a region `fill` (none = the line colour), `opacity` (0-1) and `pattern` (`solid`, `hatch`, `cross`, `dots`); at most 2000. A shape with too few points (2 for a line, 3 for a region), on a layer that is gone or of another kind, or with a repeated id is dropped alone, points are held to the map, bad words and numbers are put right.
- **Learning** (stored under its old name, Training) — two global files (`training_schema.py`, `training_store.py`), a **curriculum being a collection of courses**. `training.json`
  (`TrainingContent`, schema v3, LUI L1) holds the authored courses and is seeded on the first load with four curricula (User, Writer, Reader, Admin, fixed ids) and no courses:
  `curricula` (title, description, hue, `service`, an ordered `courseIds`; a course may be in several curricula or none) and `courses`. A course has `requires` (other courses,
  never in a loop), `waitHours` (0-720: the wait after a failed test or exam), `covers` (what a question covers beyond where it was written: `"<owner id>#<question id>"` -> articles,
  lessons or modules of the course), `modules`, at most one `projects` entry (it gathers every article's practice), at most one `exams` entry (the test bank, taken as the
  pre-test and the post-test), and, LUI L8, `roles` (the staff roles it is needed for: helper, admin, instructor, designer, organizer, manager,
  director, planner) and `recertifyMonths` (0-60: how long it lasts for them; 0, for good; the post-test passed again recertifies, moving its
  completion to then). A module has `requires`, `lessons` and at most one test; a lesson an `intro`, `requires`, `articles` (at most 100) and at most one quiz; an
  article its `body` (the reading), its `exercises` (`{id, text}`: the questions that check it, always there) and an optional `practice` (`{id, text, checks}`: a check is
  `{area, what, count, within, fields}`, the area `outline`, `plot`, `draft`, `world` or `reader` and `what` one of that area's, `PRACTICE_WHAT`). A module or lesson requires
  only what comes before it in reading order, never its own module. A quiz, test and exam are an `Assessment` with a pass mark, its questions in `text` and a `draw` (how many
  a sitting draws, 0 = all). Everything written is Scriblr's markup. Ids are unique across the whole document and are checked on save (`curricula` name existing courses, the
  requirements and the covers, the caps and lengths); list order is display order. **A schema 2 file is upgraded once** when it is read (`_upgrade`, after the markup
  upgrade for a schema 1 file): it is backed up first (`training.before-lui.json`), a lesson's `body` becomes its `intro`, the old exercises and a project's `exerciseIds`
  go (only the first project is kept), and the placeholder courses (`*-c1` still with their seeded title and description) and the seeded Translator curriculum are cleared.
  `training-progress.json` (`TrainingProgress`) is one learner's state and is separate, so saving the courses never wipes it (it only drops what names something now gone):
  `enrolled` (course id -> date; a course that requires others can be enrolled in once they are complete, LUI L2), `completed` (a course, module, lesson, article or practice id -> date) and `attempts` (a quiz, test or exam id -> its latest 20 results,
  `passed` = the score reaches the pass mark; a pass marks the lesson, module or course it checks complete; a test or exam failed last time is refused until its
  course's wait is over), `answers` (`"<owner id>#<question id>"` -> the latest answer: its credit 0-1, null for free writing, when, and the words given) and `review`
  (an article, lesson or module id -> when, the check that flagged it and how many answers were wrong: a check's wrong answers flag what they cover, its tags or its
  home, an exercise's article, a quiz's lesson, a test's module; what it covered with only right answers is cleared; `kind` "refresh" is an article the pre-test
  found partly known) and `pretests` (a course id -> its pre-test, LUI L4: when, skipped or its score, the articles it tested out of and those to refresh), `projects`
  (a writing course id -> its Writer project, LUI L5: made when the learner enrols, made again if it is gone) and `books` (a reading course id -> the Reader book its
  practice is on), and `time` (LUI L6: a course id -> a local day -> the 10-minute slots of that day with activity on the course, `learning`
  on its Learning pages and in its checks, `writer` in the Writer on its project; `POST /api/training/time/{courseId}` adds the server's
  current local slot, once, for a course enrolled in; kept for good) and `disputes` (LUI L7: the learner's disputes of answers marked wrong, `training_disputes.py`: the question's key, the check it was answered in, the answer and its credit, why it should count, then the status, waiting, approved or declined, who decided, the credit awarded, the instructor's words and how many attempts were re-scored; at most 500, the oldest decided go first). An attempt keeps the answers of its sitting (`answers`), so an approved dispute can re-score it. **Practice is checked on the course project** (`training_practice.py`, by `POST /api/training/practice/{courseId}`): a writing course's checks count
  what its Writer project has (outline nodes of a kind; plotlines, plotpoints, plotpoints placed on a moment, nodes carrying every keyword in `fields`; draft words and
  manual revisions; characters, maps or items with every field in `fields` filled), each inside the nodes titled `within` when it is set; a reading course's checks count
  the notes or highlights in the course's book (in chapter `within` when it is set). A practice whose checks are all met is marked complete (one with no checks is marked
  by hand); the result lists each check's have, need and met. The
  exam is taken both ways: the pre-test once, before the first article (an article whose questions are all right is tested out of and done, one half right is to
  refresh, a lesson or module whose articles are all tested out of is complete); the post-test (an attempt at the exam) only once the rest of the course is
  complete (every article, quiz or its lesson, test or its module, and practice); passing it completes the course. A course enrolled in with no exam is complete
  once the rest is (`_settle`, after every change). A corrupt file is quarantined (409) and a file
  from a newer version is refused (409).
- **Markup** — Resources (`resources.json`, schema v2: a guide, tutorial bodies, FAQ answers and an assessment's `text`) and Learning (`training.json`, schema v2 and on) are
  written in Scriblr's own markup, parsed by the frontend's `lib/markup` (headings `######` largest to `#` smallest, lists `>` to `>>>>`, `"` quotes, `*` styles, `\`
  escapes, the knowledge checks `?????` to `!` (an accepted answer ending `{50%}` earns that share, one ending `{0%}` earns nothing and its `!!` is shown to whoever gives it, `!!` under it says why it counts, `! + want, cost` is a keyword check, and a text field with no `!` line is free writing, kept and never scored), and links by permanent ids: `@writer@draft@3f9c21ab` a channel node's article, `@training@course@module@lesson`
  a Learning item, `#Heading-words` a heading, `[text]` a label, opened in place with Back). Each `????` question of a quiz, test or exam gets a permanent id when it is
  saved (`????#q7f3a`, assigned by the frontend's `assignQuestionIds`; the backend only checks lengths), so `?????@writer@draft#q7f3a` or `?????@training@course@module@lesson#id`
  pulls that question into another text as practice; Learning's quizzes, tests and exams are taken in their tabs and the score goes through `POST /api/training/attempts/{assessmentId}`. **A file from before it is converted once on read** (`storage/markup_migration.py`, before the file is validated,
  only while its raw `schemaVersion` is below 2): Markdown (guides, tutorials, lesson material) by `markup_convert.markdown_to_markup` (heading sizes turned round,
  `-`/`*`/`+` items to `>`, numbered items to `>>`, indented ones to `>>>`/`>>>>`, `>` quotes to `"`, `_` to `*` at word edges, links to `text (url)`, accidental markers
  escaped), plain text (FAQ answers, descriptions) by `plain_to_markup` (escapes only), the old Resources form questions to `????#id` text with their ids kept, and where
  a lesson, module or course had several quizzes, tests or exams the extra ones merged into the first (their titles as headings, their descriptions as text). A field that
  would go over its limit keeps its old text. When the result passes the new model the file is first copied, untouched, to `<name>.before-markup.json` (`-2`, `-3`...
  when taken), then written atomically.
- **Presets** — `PresetCatalog` (`presets.json`, schema v2): a global,
  non-project-scoped catalog of ready-made plot categories. A preset is a
  category with its description, keywords, fields and fieldsets (`fieldsets`: a
  name and its fields each, at most 20 per card and 100 fields in all; a field is
  its name, or, for a multi-select, dropdown or short text, `{ name, kind, options }`
  with the labels of its options, which the new field gets ids for), its
  subcategories and their clusters (each with the same). Every `PresetEntry` has a **draft**
  (what Admin > Configuration > Plot edits; autosaved) and, once published, a
  numbered **published** copy plus up to 10 earlier versions (`history`).
  Beside the presets, `elements` holds the admin's **card for each of the six built-in elements** (PE3, `ElementEntry`: `element`, a
  draft `PresetContent` with no name or subcategories, `published`, `history`, `nextVersion`), versioned the same way; once published it
  stands, locked, in every project's element node (`storage/plot_elements.py`).
  Only published copies are offered by the Plot sidebar's **+ Preset**, which
  adds one to a project as a plain copy (no link back; later edits on either
  side never cross). Publish is per preset, refused while the draft is
  invalid (blank or duplicate name, 422 with the reasons); unpublish keeps
  the versions; discard returns the draft to the published copy (a preset
  with no published copy is cleared to a blank one that keeps its name);
  restore brings a version into the draft. The 10 original built-ins
  (Characters, Settings, Themes, Conflicts, Subplots, World-building, Plot
  Structure, Relationships, Foreshadowing, Objects and Artifacts) are seeded
  on first load as ordinary **unpublished drafts** (ids `preset-<slug>`):
  nothing is offered by `+ Preset` until it is published, and they can be
  renamed or deleted. A v1 file is upgraded on first load (each preset
  becomes an unpublished draft; the old file is kept as `presets.v1.json`).
- **Character models and figures** — the old character designer (the admin's catalog `character-models.json`, the writer's own `my-models.json` and its limits,
  the body templates and the basic model, and the figures characters were drawn from with their model copies in `ProjectFile.figureModels`) was dropped on 2026-12-04, its
  code deleted. Its app-data files are left on disk, unread. The character creator that replaces it is planned in `docs/requirements/wui-v1.md` (The character creator).

### API surface

All routes are under `/api`. Every router takes the storage root via a
FastAPI `Depends` (`get_storage_root`, or `get_app_data_storage_root` for
the one project-independent router).

| Router | Prefix | Endpoints |
|---|---|---|
| `projects` | `/api/projects` | `GET ""` list · `GET "/overview"` every project with its outline nodes and book progress, each read once (the shelves' one request) · `POST ""` create (seeds a root book node) · `GET "/{id}"` full summary (index+outline+plot+warnings; also triggers auto-compaction) · `PATCH "/{id}"` update title/settings (a title is trimmed and may not be blank or over 100 characters; a change of title, time systems or colour is logged with what it replaced, so Undo can restore it; a time system's `link` to itself or to a system not among them is dropped) · `DELETE "/{id}"` (204) · `POST "/{id}/shelve"` put a course project on a shelf (403 with no shelf free; a project already shelved is left as it is) |
| `outline` | `/api/projects/{id}/outline` | `GET`/`PUT ""` load/replace tree (PUT also detects scrap orphans, auto-snapshots, records activity) · `GET "/history"` · `GET "/history/diff"` (`from`,`to=current`) · `GET "/history/{snapshotId}"` · `POST "/history/{snapshotId}/revert"` |
| `plot` | `/api/projects/{id}/plot` | same shape as outline (`GET`/`PUT ""`, `/history`, `/history/diff`, `/history/{id}`, `/history/{id}/revert`) |
| `draft` | `/api/projects/{id}/draft/chapter/{chapterId}` | `GET ""` whole chapter · `GET "/moment/{momentId}"` · `PUT "/moment/{momentId}"` upsert (computes word count, records activity delta) · `DELETE "/moment/{momentId}"` (204). A book's free draft is read and written with the book's id as `chapterId`, the project's with its free-draft moment's own id |
| `revisions` | `/api/projects/{id}/revisions/{chapterId}` | `GET ""` list (runs a one-time legacy migration first) · `GET "/diff"` (`momentId`,`from`,`to=current`) · `GET "/{snapshotId}"` · `POST ""` manual snapshot · `POST "/auto"` rolling auto-snapshot · `POST "/{snapshotId}/revert"` (safety-snapshots first) · `POST "/{snapshotId}/notes"` · `PATCH "/{snapshotId}/notes/{noteId}"` · `DELETE "/{snapshotId}/notes/{noteId}"` (204) |
| `history` | `/api/projects/{id}` | `GET "/revision-summaries"` every chapter's revisions in one list, oldest first, each with its `chapterId` (the history timeline, `history/HistoryTab.tsx`: Review's book and chapter revision history, Settings › Plan's Activity log) |
| `activity` | `/api/projects/{id}/activity` | `GET ""` daily aggregate + unified log |
| `analytics` | `/api/projects/{id}/analytics` | `GET ""` totals/goals/rollups/flagged nodes |
| `schedule` | `/api/projects/{id}/schedule` | `GET "/{date}"` · `PUT "/{date}"` replace completed ids (a new tick is project activity) |
| `facets` | `/api/projects/{id}` · `/api/activity` | `GET "/activity/facets"` events, daily and monthly totals, and the drafting sittings of each of the last 28 days (a run of drafting slots; over an hour without any starts another) (compacts first) · `GET "/planner"` · `PUT "/planner"` (dates and shapes checked; a pass's last day not before its first, its kinds once each, a word goal with its words) · `POST "/activity/read"` `{chapterId}` (204; a chapter opened in Review's formatted copy while a revision pass with a reading goal runs: an event, facet `revision`, action `read`, kept out of the day's totals; 404 for a node that is not a chapter) · `GET /api/activity/ribbon` today's events per 10-minute slot across every project, and the 28-day average |
| `revision-flags` | `/api/projects/{id}/revision-flags` | `GET ""` (`includeResolved`) · `POST ""` `{scope, type, note}` plus, for `passage`, `chapterId`, `momentId`, `start`, `end` and a merge's `mergeWith`, and for `node`, `tree` (`plot` or `outline`) and `nodeId` (404 for a node not in that tree; 422 for a passage without its range, or `tree`/`nodeId` on another scope) · `PATCH "/{flagId}"` `{type?, note?}`, and for Undo `mergeWith` (a merge's second passage) and `resolvedAt` (null reopens) with `outcome` · `POST "/{flagId}/resolve"` `{outcome}` · `POST "/{flagId}/reopen"` (clears the outcome; an open passage is put on its text as it is now) · `DELETE "/{flagId}"` (answers with the flag as it was) · `POST "/restore"` (a whole flag put back with its id, dates and outcome; 409 while one with its id is there). The UI is Review's: the formatted copy's margin flag pane (`review/FlagPane.tsx`: a passage, the plot linked to a sentence or the outline holding it) and the revisions/notes tabs (`review/NotesTab.tsx` over `review/flagModel.ts`: edit, resolve with an outcome, reopen, delete, open where it is; the project's tab flags the whole project), both through `useRevisionFlags.ts`; Review's header Undo and Redo take back what was done there (`review/flagHistory.ts`) |
| `scrap` | `/api/projects/{id}/scrap` | `GET ""` registry · `POST "/{momentId}/restore"` · `DELETE "/{momentId}"` (204, permanent) |
| `export` | `/api/projects/{id}/export` | `GET ""` `scope` (`project`, `book`, `chapter`), `id` (the book or chapter), `format` (`pdf`, `epub`, `json`) and the format's options: a PDF `pageSize` (`6x9`, `a5`, `letter`, `a4`), `titlePage`, `contents`, `footnotes` and `marginFlags` (the open revision flags beside their lines, in the book's hue); an EPUB `cover` (the book's title and colour), `contents` and `footnotes` (at each chapter's end); JSON `plot`, `flags` and `revisions` (always the outline and the drafts). `split` makes a project of several books a zip with a file per book. A PDF or EPUB takes `author` (`pen`: the pen name, else the name; `name`; `none`) for its title page and metadata, and `about` (`end`, `front`, `none`) for an About the author page from the account's author profile (UUI U2; nothing before the account is made). The text is laid out in the book's preview formatting and split as Review's formatted copy splits it (`storage/export_content.py`); a PDF prints any script in the bundled Noto fonts (`app/fonts/`), embedding only the fallback fonts the text needs. 404 for an unknown book or chapter, 422 for a book or chapter export without its id. The download name carries the real title in `filename*`. The first routes, `GET "/book/{bookId}"` and `GET "/chapter/{chapterId}"`, are the PDF with the defaults |
| `maps` | `/api/projects/{id}/maps` | `GET ""` summaries without shapes (tree order, with `level` and `floor`) · `POST ""` `{title, level, units, width, height, cellSize, unit, parentId, base}` -> a new map of levels and biome shapes (201; 422 for a side past 512 or a missing parent; a client that sends only `kind` gets the level its kind becomes) · `GET "/places/all"` the places of every map: named markers, regions and biome shapes (`kind` the marker's kind, such as `castle`, or `area`) · `GET "/{mapId}"` the whole map (409 if it was quarantined) · `PUT "/{mapId}"` replace it (the id must match, 422; a `parentId` that is itself or inside it is refused, 422; repaired, not refused) · `DELETE "/{mapId}"` (204; the maps inside move up). Unknown id 404 |
| `map biomes` | `/api/map-biomes`, `/api/projects/{id}/map-biomes` | The admin's biome list (app data, `map-biomes.json`): `GET ""` the catalog (`draft`, `published` `{version, publishedAt, biomes}`, `history` of up to 20, `nextVersion`; a new install starts with the starter list of 29 published as v1) · `PUT ""` `{biomes}` the draft · `GET "/published"` what projects draw with (retired ones included) · `POST "/publish"` (422 with the faults: a biome with no name, two of one name; a published biome left out stays as retired) · `POST "/discard"` · `POST "/restore/{version}"` (404 unknown). A biome is `{id, name, color, group: land/water/material/space/star/planet, levels, retired}`. A list from an earlier build (`seedVersion`) gets the starter biomes added later (the kinds of star and planet, seed version 2) once, after its own. A project's own: `GET` / `PUT ""` `{biomes}` (only `own_` ids; 422 past 64; one a map uses and is left out is kept as retired). Publishing a book and the extras preview read the published list from the app data folder. |
| `world publishing` | `/api/projects/{id}`, `/api/reader` | Maps and characters for readers. A map and a character carry a `reader` share (`published`, `revealAt` = a chapter number of the published edition or none, `reveals` per label or shape id or per character field key, and for a character the public `fields`); it is saved with the document. Publishing a book freezes the published maps and the public side of the published characters into the new `BookEdition` (`maps`, `characters`), as it freezes the chapters. `GET "/reader-extras"` for each book of the project: the chapters of the next edition (the numbers a reveal uses) and the spoiler warnings (a scene whose `location` is a place of a published map, or that a published character is tagged on, in a chapter before the reveal) · `GET "/books/{bookId}/extras-preview?chapter=n"` the saved maps and characters as a reader who has reached chapter n sees them · reader: `GET "/books/{bookId}/extras"` the same for the reader, up to the chapter they last stopped at (all once finished); what is still hidden is only counted (`lockedMaps`, `lockedCharacters`) |
| `map shapes` | `/api/map-shapes`, `/api/my-map-shapes` | The admin's default shapes (app data, `map-shapes.json`, `storage/map_shapes_store.py`): `GET ""` the catalog (`schemaVersion`, `seedVersion`, `draft`, `published` `{version, publishedAt, shapes}`, `history` of up to 20, `nextVersion`; a new install publishes the starter set of `backend/app/seed/map_shapes.json` as v1, and a newer `seedVersion` adds the new starter shapes to the draft and the published list, and replaces a starter shape that a newer build changed wherever it is still in one of its earlier forms, kept in the seed file's `replaces`) · `PUT ""` `{shapes}` the draft (at most 300; an unreadable shape or a repeated id is dropped) · `GET "/published"` what projects offer · `POST "/publish"` (422 with the faults: two shapes of one category with one name) · `POST "/discard"` · `POST "/restore/{version}"` (404 unknown). A library shape is `{id (letters, digits, _ : . -), name, category: land/space/building/marker, levels (none = every level), type, w, h (its own size in cells), points and holes in a box of 1 by 1, style, color, width, fill, opacity, pattern, biome, heightMode, height (metres), profile, slope, rough}`. **My shapes** (app data, `my-map-shapes.json`, for every project): `GET ""` `{shapes}` · `POST ""` `{shape, projectId, projectTitle}` (201, a new id `my_<hex>`; 422 past 300) · `PATCH "/{id}"` `{name}` · `DELETE "/{id}"` (204); unknown id 404. |
| `map versions, journeys` | `/api/projects/{id}/maps` | A map can be a version of another (`versionOf` = the first map, never a version itself; `appliesFrom` = the outline chapter or scene from which it is the true one): `POST "/{mapId}/versions"` `{title, appliesFrom}` -> a copy of the map as it is (new id, not in the tree, `parentId` none, not published; 422 past 12 versions of a map; a version of a version is a version of the first map); a save cannot change `versionOf`; a version is not in the tree, its places are not in `GET "/places/all"` and cannot be linked, and deleting a map deletes its versions. A map holds `journeys` (one per character: `characterId`, `color`, `stops` of `{id, x, y, at, note}`, at most 40 journeys and 200 stops), repaired like the rest and never sent to readers. |
| `characters` | `/api/projects/{id}/characters` | The cast (`CharacterDoc`): a **profile** in words (role, age, appearance fields, personality, fields of your own, possessions), typed **relationships** with changes over the story, **states**, an arc, a life timeline, outline tags (`appearances`), a `reader` share, a **`creatorLook`** (`CreatorLook` in `character_library_schema.py`, none until it is made: the creator's `body` sliders (`height`, `build`, `chest` from -1 to 1, an `age` of the nine, and the widths `neck`, `shoulders`, `waist`, `hips`, `thighs`, `calves` from 0.7 to 1.3), the `parts` chosen in each category (ids of the creator's library, at most 12 a category; an empty list is none), the slot `colours`, `partColours` (a part's own colour, by its id), the card's `tile`, the `pose` and the `expression`; repaired, never refused) and a **`portrait`** (`CharacterPortrait` in `schema.py`: the older portrait builder's choices, kept as they were; the front end reads them only as the look they become, never an image). A portrait is flat: `age` (infant to elderly), `build`, `chest`, `headShape`, `ears`, `expression`, `eyes`, `brows`, `nose`, `mouth`, the hair as `hairLength` (bald to rapunzel), `hairTexture` (1A to 4C), `hairStyle`, `hairFront`, `hairline`, `hairlineHeight`, `hairEdges`, `hairEnds` (straight, in, out), `hairPlacement` (front, allleft, allright, left, right, behind: as you look at the portrait), `greying`, `facialHair`, `top` (a neckline: crew, vneck, deepv, scoop, widescoop, boat, square, sweetheart, henley, polo, mock, turtle, cowl, offshoulder, strapless), `necklace` (none, chain, choker, beads, pearls, pendant, amulet, locket, medallion, torc) and the fantasy elements `fantasyEars` (pointed, elf, longelf, goblin, bat, fin), `horns` (nubs, devil, ram, bull, long, unicorn, antlers, stag, brow), `eyeStyle` (normal, glowing, solid, twocolour, slit, goat, blank), `eyeCount` (two, one, third, four, six, cheeks, temples), `crown` (circlet, gem, diadem, tiara, laurel, flowers, spikes, royal), `hood` (hood, deep, pointed, cowl, down), `heldItem` (staff, crook, crystal, wand, book, openbook, scroll, lantern, torch, candle, goblet, flower, quill) and `heldSide` (right, left: the picture's), ids as text ("none" is the usual); colours as `#rrggbb` (`skin`, `eyeColor`, `hairColor`, `topColor`, `tileColor`, `necklaceColor`, `hornColor`, `eyeColor2`, `crownColor`, `hoodColor`, `itemColor`; `browColor`, `lipColor`, `highlightColor`, `facialHairColor` may be none = follow the hair or the skin); and the sliders `headWidth`, `eyeSize`, `eyeSpacing`, `eyeTilt`, `noseSize`, `noseWidth`, `mouthSize`, `shoulderWidth`, `neckWidth` held to `PORTRAIT_RANGES`. It is lenient like every shard: a bad id or colour becomes the default, a slider is clamped, an unknown field is dropped, and nothing raises. A character made before portraits loads with the default portrait; its old `look` (the previous art engine's choices) stays in `project.json` and is passed back untouched, unused. A state may carry a `portrait` and a `creatorLook` (captured at that point; the old `snapshot` stays too); a published edition freezes the portrait with the character. (The mannequin `figure` a character could hold, its `sceneLooks` and the model copies were dropped on 2026-12-04; an older file loses them at its first save.) `GET ""` the list · `GET "/all"` every character · `POST ""` create (`name`, optional `portrait`, `look`, `creatorLook`); the list's rows carry the `portrait` and the `creatorLook` for the cards · `GET` / `PUT` / `DELETE "/{characterId}"` · errors as for maps (404 unknown, 409 corrupt) |
| `items` | `/api/projects/{id}/items` | The library of things that change hands (`ItemDoc`: name, kind (a slug from the admin's list; one the list has dropped is kept), description, notes, its colour, its `picture` (an item picture of the character creator's library, empty for none), `wornAs` (an accessory or a garment of the creator's library the item is, worn by whoever has it; empty for none), `counted`, `states`: how it is from which outline point on, a few words, a colour and a picture; `holdings`: who has it from which outline point on, with `holders` one or more characters (`char:<id>`, up to 12), a place (`place:<mapId>/<shapeId>`), another item it is inside (`item:<id>`, never itself) or none for nobody known, a note and, for a counted item, an `amount`; `setAside`: the chapters and scenes where a word the Draft took for its name is not it, at most 500; an uncounted item is with the last holding that has started, a counted one keeps the last amount of each set of holders; who has what is worked out by the client, never stored): `GET ""` the list (id, name, kind, order) · `GET /all` every item whole · `POST ""` `{name, kind}` (422 past 400 items) · `GET/PUT/DELETE /{id}` (PUT repairs, never refuses; deleting a character takes them off every holding, deleting an item leaves what was inside it with nobody known). Stored as `items` in `project.json` (format 10 reads an older holding's one `holder` into `holders`); an item that cannot be read is set aside (409 on its own read). |
| `item kinds` | `/api/item-kinds` | The kinds of item writers choose from, in order: `GET ""` `{kinds: [{id, name}]}`, the list the admin published in the Designer's Items tab (slice C4d; kept with the character library's edits, `kinds`), else an older app-level `item-kinds.json`, else the starting eight (weapon, tool, clothing, jewel, document, vehicle, treasure, other). An item keeps a kind the list has dropped. |
| `character library` | `/api/character-library` | The character creator's library (`storage/character_library_schema.py`, `storage/character_library_store.py`): the starter set with the admin's changes over it (app-level `character-library-edits.json`: the parts and item pictures added or changed, each whole, and the ids of those taken out, as `published` and as a `draft` over that, with `publishedAt`; only the changes are kept, so a newer starter set comes in under them; a file that cannot be read is set aside and counts as none). `GET ""` what writers draw with: the base body (the head's frame, the body below the chin, widths down the torso and along each limb, the shoulder and hip joints, the face's landmarks), the parts (shapes in a body area's frame: `points` [u, v] or [u, v, 1] for a corner, `tone` base or shadow, a colour `slot`, `z`, `side` R or L, `area` when not the part's (a garment's sleeves and legs), `pins` to another area or a landmark, or `{follow: {landmark: weight}}`: where it is drawn, moved by the weighted landmarks' moves), the palettes by slot, the poses (angles per joint and side), the expressions (landmark moves) and the item pictures (`items`: a kind, the colours offered, shapes on a square in the item's colour or a fixed `color`, each with an optional `name`). The starter set (`app/seed/character_library.json`, written by the front end's `npm run creator-seed`; its face and hair taken from the portrait builder, now data in `starterFace.json`, its item pictures written by `npm run creator-items`) with the admin's published changes. The admin's editor (AUI > Designer): `GET "/editor"` `{library, kinds, draft, publishedAt}` (the library and the item kinds as published, and the draft's changes), `PUT "/draft"` the draft (`{parts, items, removedParts, removedItems}`; given back without the changes that change nothing), `POST "/publish"` and `POST "/discard"` with `{parts?, items?, poses?, expressions?, kinds?}` (ids, and `kinds: true` for the list of item kinds; a kind not named is none of it, nothing named is all of them) answering as `/editor`; the layers carry `poses`, `expressions`, `removedPoses` and `removedExpressions` too, and `kinds` (the list of item kinds in order, none until it is changed), which `/api/item-kinds` gives writers once published. A shape may have a `name` (the editor's, 40 characters). A bad part, shape, point or swatch is dropped, never refused. |
| `world links` | `/api/projects/{id}/world-links` | Links between plot nodes (`plot:<id>`), characters (`char:<id>`), places (`place:<mapId>/<shapeId>`), items (`item:<id>`) and outline chapters or scenes (`scene:<id>` (a chapter, a scene or, since M5, a moment)), one record for both ends, never between two of a kind: `GET ""` the links (one whose end is gone is left out) · `POST ""` `{a, b}` links two things that exist (422 for the same kind, a missing end, a bad ref or past 2000 links; the same link again is left as it is) · `DELETE "?a=&b="` takes it away from both ends. Stored as `worldLinks` in `project.json`. |
| `training` | `/api/training` | `GET ""` the courses and the progress · `PUT "/content"` replace the curricula and courses (progress kept, minus what is gone; 422 on a broken id/reference/limit; only an instructor, the X-Admin-Id staff member or else the owner, 403) · `PUT` / `DELETE "/enrolments/{courseId}"` (a course whose required courses are not complete is refused, 422, unless enrolled in already) · `PUT` / `DELETE "/completions/{itemId}"` (a course, module, lesson, article or practice; anything else is refused, 422) · `POST "/attempts/{assessmentId}"` `{score, answers}` (0-100; each answer `{key, credit, text}`; a test or exam failed last time 409 until its course's wait is over; the exam, as the post-test, 409 until the rest of its course is complete) · `POST "/pretests/{courseId}"` `{skip, score, answers}` (once, before the first article; 409 after; 422 for a course with no exam) · `POST "/exercises/{exercisesId}"` `{answers, done}` (an article's exercises; `done` marks the article done) · `PUT "/books/{courseId}"` `{bookId}` (the Reader book a course's practice is on) · `POST "/disputes"` `{key, checkId, answer, credit, rationale}` (a dispute of an answer marked wrong; 409 while the same answer to the question waits; 422 for an answer starting `+`) · `POST "/disputes/{id}/decision"` `{approve, credit, explanation}` (X-Admin-Id: only an active instructor on the Office roster, 403; approved: the answer is written under its question as an accepted answer, `! answer {N%}` with the rationale as `!!`, and every kept attempt that gave it re-scored, a pass marking what it checks complete; declined: written as `! answer {0%}` with the explanation; the learner gets a Notifications notice; 409 once decided) · `POST "/time/{courseId}"` `{where: learning/writer}` (activity on the course just now: the local 10-minute slot counts as its learning time, once; nothing for a course not enrolled in) · `POST "/practice/{courseId}"` check every practice of the course on its project or book; returns the state and each practice's checks (`{state, results}`). Enrolling in a writing course makes its Writer project. Every route returns the whole state; unknown id 404 |
| `presets` | `/api/presets` | `GET ""` whole catalog (drafts, published copies, history) · `PUT ""` replace the drafts, in order (published copies and history of the ids kept; an absent id is deleted; `elements`, when given, replaces each of those elements' draft cards) · `GET "/published"` what the Plot sidebar offers (the presets for Custom; an element's category, `element` set, stands locked in every project instead: `storage/plot_elements.py` syncs it into the plot on `GET /plot`, `PUT /plot`, a revert and `GET /api/projects/{id}`) · `POST "/basic"` add the basic adult that comes with the app, published (409 when it is already there; a fresh install gets it on first start: `seed_on_first_start`, marker `character-models.seeded`) · `POST "/{id}/publish"` (422 with the reasons if the draft is invalid) · `POST "/{id}/unpublish"` · `POST "/{id}/discard"` (back to the published copy, or cleared when there is none) · `POST "/{id}/restore/{version}"` · `POST "/elements/{element}/publish"`, `"/unpublish"` (409 when not published), `"/discard"`, `"/restore/{version}"` the element's card (PE3; 404 for Custom or an unknown element) — global (`presets.json`, project-independent) |
| `dictionary` | `/api/dictionary` | The parts-of-speech dictionary Review's flagging reads (the four consoles, R7; `storage/dictionary_store.py`): `{parts: [{id, name}], words: {word: [part ids, likeliest first]}, phrases: [{id, name, position: any / beforeVerb / afterVerb, slots: [{parts, repeat: one / optional / many}]}], clauses: {punctuation, conjunctions}}`. `GET ""` (a new install is seeded with the starter English set, `storage/dictionary_seed.py`: about 1,900 words, thirteen parts of speech, five phrase types and the clause rules) · `PUT "/words/{word}"` `{parts}` (a word is kept trimmed and lower case, 1 to 40 characters with no spaces; no parts takes it out; at most 50,000 words) · `DELETE "/words/{word}"` · `PUT "/rules"` `{parts, phrases, clauses}` saved together (a part taken out goes from every word; 1 to 40 parts, at most 40 phrase types of 1 to 8 slots, one of them always there) · `POST "/reset"` puts the starter set back. Every route answers with the whole dictionary; a refusal is a 422 with the reason — global (`dictionary.json`) |
| `feedback` | `/api/feedback` | The feedback pipeline (app-level `feedback.json`, version 3; a statement is a channel id plus a verb, and checked messages with the same pair are one statement). The writer's side, no admin: `GET /mine?authorId=` (what they sent, with its steps and the questions asked of them), `GET /verbs`, `POST /messages` `{author, authorId, text, senderTone, channelId, verbId, fromChannel}`, `PUT /messages/{id}/questions/{qid}/answer` `{authorId, answer}`. Staff, acting as the admin in the `X-Admin-Id` header (none: the owner, `owner`, who is always among the admins and holds every role; universal access), each answered with the whole anonymous staff bundle: `GET ""`, `PUT /messages/{id}` `{channelId?, verbId?, tone?, checked?}` (the check: Checker on Helper > Inbox; a correction: Channel manager on the console, and on the one it moves to; 409 while the message is in a helper's Outbox), `PUT /outbox/{id}` `{channelId?, verbId?, tone?}` and `POST /outbox/{id}/send` `{comment?}` (the Outbox: only the staff member holding it; sending needs a tone and puts it in the Inbox, unchecked; the bundle's `outbox` lists the acting staff member's, and its `messages` leave out everyone's held ones), `POST /messages/{id}/questions`, `POST /messages/{id}/comments`, `PUT /statements/{id}/vote` (yes, no, pass, with notes; 409 once decided), `POST /statements/{id}/decision` `{decision: accepted / vetoed / null, note}` (Planner), `PUT /admins/{id}/roles` `{scope, roles}` (checker, voter, channelManager, planner per interface or console; the owner's are refused: they hold every role), `POST` / `PATCH` / `DELETE /verb-categories[/{id}]` (Channel manager on Helper > Inbox; a verb in use is not deleted). A v1 or v2 file is moved to v3 once (names to channel ids, a backup kept); a file that cannot be read is quarantined (409) |
| `project-plan` | `/api/project-plan` | The app's own Project Plan (app-level `project-plan.json`, quarantined when it cannot be read; acts as the staff member in the `X-Admin-Id` header, else the owner, who may claim any open item; every call returns the whole plan, each item with what that staff member may do): `GET ""` · `POST /items` `{nodeId, kind: task / process / procedure / routine, title, parentId?, ordered?, priority?, start?, due?, assignee?: {kind: staff / team / department, id}, statementIds?, recurrence?}` (a task goes at the top or in a process or procedure, a process at the top or in a procedure, procedures and routines at the top; only a routine repeats) · `PATCH /items/{id}` (the fields sent; a status alone needs the assignee, the claimer or a Planner, anything else a Planner of the node's console) · `DELETE /items/{id}` (with what it holds) · `PUT /items/reorder` `{nodeId, parentId, orderedIds}` · `POST /items/{id}/claim` `{release?}`. Each assigned item carries its SLA clock (`sla`: due time, late, and who it came up to: a person's late work to their manager, an unclaimed team item to the manager, an unclaimed department item to the director; worked out on read). Linked items set what the writers of a statement see (planned, in progress, done); a channel node with plan items is not deleted |
| `staff` | `/api/staff` | The staff (app-level `staff.json`, made from the feedback admins on first use, with the owner always first on it: an admin with 30 helper hours, tier 4 on every console, never termed, and always an instructor; a person's `instructor` (LUI L7) lets them write Learning's courses and judge its disputes, set with `PATCH /people/{id}` `{instructor}`; a person's `courses` (LUI L8) are the Learning courses they finished, recorded by hand with `PUT /people/{id}/courses/{courseId}` `{finished}` (the owner's come from this machine's Learning); **role gates** (`storage/role_gates.py`): making someone an admin, an instructor, a manager, a director (here) or a planner (`PUT /api/feedback/admins/{id}/roles`) is refused, 400, while the courses named for that role are not all finished and current; the owner is never held back and hiring is not gated; quarantined when it cannot be read; changes act as the `X-Admin-Id` staff member, else the owner, and return the whole view): `GET ""` (the roster by department, then support tier (per console: 1 a helper promoted on it, 2 a helper promoted on its interface, 3 its channel support, 4 an admin with helper hours promoted on it; the highest anywhere), active above inactive, then name; departments, teams, the SLA in hours per priority) · `POST /people` `{name, kind: helper / admin, departmentId?, teamId?}` (also added to the feedback admins) · `PATCH /people/{id}` `{name?, kind?, active?, departmentId?, teamId?, allotment?: 5 / 10 / 20 / 30 / null, supports?: console ids}` (someone who leaves is kept, inactive, and leads nothing) · `PUT /people/{id}/training` `{nodeId, finished}` (training finished on an interface or a console) · `PUT /people/{id}/promotion` `{nodeId, promoted}` (their director, or the owner; the training must be finished) · `POST` / `PATCH` / `DELETE /departments[/{id}]` (director) · `POST` / `PATCH` / `DELETE /teams[/{id}]` (manager; a department or team is deleted only when empty) · `PUT /sla` `{priority: hours}` |
| `support` | `/api/support` | Support chats (app-level `support.json`, quarantined when it cannot be read; a chat is in the queue of the console its subject is in, with a tier 1 to 3, a status pending / active / closed, a stage and its events). The writer's side, no admin, each answered with the writer's chats: `GET /mine?userId=`, `POST /chats` `{userId, userName, focal, text}` (starts one in that console's queue), `POST /chats/{id}/user-messages` `{userId, text}`, `POST /chats/{id}/user-close` `{userId}`, `POST /chats/{id}/drafts/{eventId}/confirm` `{userId, userName}` (the drafted feedback becomes the writer's and waits, unchecked, in the Outbox of the staff member who drafted it). Staff, acting as the `X-Admin-Id` staff member, each answered with the staff view (waiting, mine, the others without their messages, closed): `GET ""`, `POST /chats/{id}/take`, `POST /chats/{id}/messages` `{text}`, `POST /chats/{id}/actions` `{action: greeting / checkIn / hold / stage / focal / resource / feedbackInitiated / transfer / escalation / closed, text?, nodeId?, stage?, toQueue?, draft?}` (a transfer or an escalation sends the chat back to waiting; tiers 1 to 4); the staff view also names the chat that is `next` for them. The queues, each answered with the Queue console's view: `GET /queues` (helper time, this and next week's schedule, per console queue its level, waiting count, the person's tier and switch state; for admins its people, chats in progress without messages and waiting users, and `weeks`: every active person with helper hours, this week and next), `PUT /schedule` `{blocks: [{day, start, hours}]}` (next week only, within the allotment), `PUT /switchboard` `{queue, on}` (an optional queue; a required one stays on), `PUT /levels` `{queue?, ranges?: {medium, high, urgent}}` (the queue's channel support; no queue: the default), `PUT /overrides` `{queue, level?, hours}`, `PUT /break` `{on}` (start a break, on shift only, or end it: while on one no queue is on for the person, so no new chat comes; admins see them *On break*) and `PUT /break-rate` `{minutes}` (an admin: break earned per hour worked, 0 to 30, default 10); the queue view's `me.work` is today's helper time in minutes (scheduled, worked: gone by less breaks, still ahead; break earned and used; the allowance; on a break or not). A channel node an open chat is about is not deleted |
| `resources` | `/api/resources` | The Help guides and quizzes on the channel list: `GET ""` the whole file (nodes, content, assessments) · `POST "/nodes"` `{parentId, kind, name}` (a node goes only under the kind one level up: an interface at the top, then console, component, feature; 400 otherwise) · `PUT "/nodes/{id}/name"` · `PUT "/nodes/reorder"` `{parentId, orderedIds}` · `DELETE "/nodes/{id}"` (with everything under it; 409 while feedback, a plan or a chat points at it) · `PUT "/nodes/{id}/guide"`, `"/tutorials"`, `"/faq"`, `"/assessment"` `{text}` (the questions in the markup, at most 100,000 characters; an interface holds no assessment) · `GET "/nodes/{id}/promotable-feedback"` — global (`resources.json`, quarantined when it cannot be read) |
| `channels` | `/api/channels` | `GET ""` the channel list alone (`{nodes}`): the app's one interface > console > component > feature tree with stable ids, kept as the node tree of `resources.json` and edited through the `resources` node routes (Admin > Configuration > Channels). The app's own screens (`storage/channels.py` `APP_SCREENS`) are merged in once per `SCREENS_VERSION`: missing nodes added, nothing renamed or removed |
| `calendar` | `/api/calendar` | `GET ""` / `PUT ""` `{blocks}` the user's own blocks for reading, learning and admin work on the Schedule console (UUI U5): each shaped like a writing shift (`date`, `startSlot`/`endSlot` in 10-minute slots, `recurrence`, `pauses`, `skipped`, `overrides`) with its `role` (reading, learning, admin), `kind` (session, club, study, deadline, block), `allDay` and a `note`; replaced whole (at most 1,000; 422 for a block that ends before it starts, a bad day or two with one id) — global (`calendar.json`). Writing stays in the planners and helper time in the support queues |
| `notifications` | `/api/notifications` | `GET ""` the notices not dismissed, of the kinds that are on, newest first (at most 100), with the unread count and the kinds (UUI U4); the feedback ones are worked out as it is read, from what the account sent (a question staff asked, and each step a message moves on to) · `POST ""` `[{key, kind, text, open: {page, target, label}}]` (up to 50: notices the app works out, schedule and goals, kept once under their key; a dismissed one never comes back) · `PUT "/{id}"` `{read?, dismissed?}` (404 for an unknown id) · `POST "/read"` `{kind?}` (mark all read, or all of a kind) · `PUT "/kinds"` `{feedback, schedule, requests, goals}` — global (`notifications.json`; at most 500 kept, the oldest dismissed dropped first) |
| `account` | `/api/account` | `PUT "/profile"` `{name, email, penName, bio, links: [{name, url}]}` (U2: the name the account goes by, `displayName`, is the pen name, else the name) · `PUT "/picture"` `{picture}` (a PNG, JPEG or WebP data URL up to 400,000 characters, or null) · `PUT "/password"` `{current, new}` (8 to 200 characters, kept as a salted PBKDF2-SHA256 hash; once set, changed only with the current one) · `POST "/passkeys/challenge"` (a WebAuthn challenge, good for five minutes, with the user and the keys to exclude) · `POST "/passkeys"` `{name, credentialId, publicKey, algorithm, clientDataJSON}` (kept only when the client data is a `webauthn.create` for a challenge given out, used once) · `DELETE "/passkeys/{id}"`; each refusal is a 422 with the reason · `GET ""` the local account (UUI U1), made the first time (the owner, on Both, at the smallest Writer step that holds what is kept plus one, and the Reader step that gives at least the Reader's own plan): name, email, picture, sign-in (no secrets), the plan and its name, the roles (writer and reader from the plan, helper and admin from the Office's roster), the interfaces it opens, the Learning services, the limits and what is used · `PUT "/plan"` `{kind: free/reader/writer/both, writerStep, readerStep}` (409 while more is kept than it holds) — global (`account.json`). Limits: 3 shelves (projects; a course project off the shelves uses none), 5 maps (not counting versions), 30 characters and 100 items a project for each Writer step; 10 borrowing credits a month for each Reader step, kept up to three months' worth. Past a limit, `POST` of a project, map, character or item is refused (403); nothing is limited until the account is made |
| `user_settings` | `/api/user-settings` | `GET ""` whole doc · `PUT "/theme"` · `PUT "/ui"` · `PUT "/kv/{key}"` / `DELETE "/kv/{key}"` (keys must start `scriblr.`) · `POST "/kv-import"` (one-time localStorage migration; sets only absent keys) — global (`user-settings.json`) |

Plus `GET /api/health` (inline in `main.py`, not part of a router).

### Cross-cutting concerns

- **Exception → HTTP mapping** (`main.py`): `ProjectNotFoundError` /
  `MomentNotFoundError` / `SnapshotNotFoundError` /
  `TreeSnapshotNotFoundError` / `ScrapEntryNotFoundError` /
  `OutlineNodeNotFoundError` → 404; `InvalidRestoreParentError` → 400;
  `ShardCorruptError` → 409 with `"shard corrupt and quarantined: {reason}"`.
- **`SCRIBLR_DATA_DIR`** env var overrides the app-data root everywhere
  (`paths.py`) — used by the test suite and by dev tooling to redirect
  storage away from the real user data directory.
- **Tests** (`backend/tests/`, pytest + `httpx` TestClient, storage root
  overridden to a temp dir via `conftest.py` fixtures) — one module per
  feature area: health, projects, outline, plot, draft, revisions, activity,
  analytics, schedule, scrap, export, presets, plus `test_storage.py`
  (atomic writes, quarantine, compaction) and `test_hierarchy_migration.py`
  (legacy-layout migration).

## Frontend design

- **Shell** (`frontend/src/App.tsx`, React Router; the addresses in `shell/routes.ts`): `/` is **All Interfaces** (every interface the plan opens, minimized); `/write` is the Writer (`assets/Interfaces/WUI.tsx`, its code in `writer/`),
  `/read` the Reader (`RUI`), `/learn` Learning (`LUI`, below; the old `/train` goes there), `/welcome` the Visitor UI (`VUI`), each maximized in its tile; an address the plan does not open goes to `/`. The UUI bar and the side interfaces' rails (Admin `AUI`, Helper `HUI`) are shared.
  The Writer is described in the section after next.
- **State and data**: there is no global query cache. The Writer's workspace hook (`writer/useWriterWorkspace.ts`) loads and saves the project's outline,
  plot and settings through `api/` and keeps them in React state with its own autosave and undo history; other interfaces use small stores
  (`settings/settingsStore.ts`, `reader/readerStore.ts`, the feedback pipeline's `feedback/staffStore.ts` and `feedback/mineStore.ts`). `api/client.ts`
  is a thin JSON `get/post/put/patch/delete` wrapper (same-origin `/api`, throwing `ApiError`, with optional extra headers such as the feedback's
  `X-Admin-Id`); `api/export.ts` is the one raw `fetch` + Blob download, since an export (PDF, EPUB, JSON file or zip) is a file to save, not data to read.
- **Styles** — the Writer's stylesheet, `writer/writer.scss`, is an index of one partial per area in `writer/styles/` (shared, shelves, levels,
  plot, draft level, preview, level tabs, draft console, review, ...; a few keep the names of the levels they were written for), loaded in the order the rules were written in (a later rule overrides an earlier one at equal
  specificity); tests that scan the stylesheet read the partials too (`src/test/readStyles.ts`). The space, radius and type-size scale is a set of CSS custom
  properties (`theme/_tokens.scss`), kept equal to the design system's `tokens.json` by a test, with 11px as the floor for text. The first load is split: the Reader, Learning and
  the admin article builder are `React.lazy` chunks, and React and the router are a vendor chunk of their own.
- **Testing** — Vitest (config in `vite.config.ts`) + React Testing Library + `jest-dom`. Tests of plain functions (`*.test.ts`) run in Node, which
  starts much faster than a browser stand-in; the component and hook tests (`*.test.tsx`) run in jsdom, and a `.ts` test that needs a browser says so
  with `// @vitest-environment jsdom` on its first line. `src/test/setup.ts` resets stubbed globals, browser storage and the settings store after
  every test; `mockFetch` stands in for `fetch`; `workspaceBackend` answers the routes the Writer workspace uses (and records what was saved), so
  `useWriterWorkspace` is tested through `renderHook` in files by concern (`.test`: the project list, `.navigation`, `.outline`, `.plot`, `.undo`);
  `api/` has tests of the JSON client, every route's verb, path and body, and the PDF download; `makeWorkspace` builds a partial Writer workspace
  whose keys are checked against the real `WriterWorkspace` type. `npm run typecheck`, `npm run lint` (the hooks rules) and `npm test` run in CI
  (`.github/workflows/ci.yml`, with the backend's ruff and pytest); `npm run test:coverage` reports coverage.

## Tile grids (consoles as tiles)

Every console -- the Writer's levels (the Dash's tabs, the project's four consoles), the Schedule console, the Reader's pages and the User, Admin and
Helper panels -- is **one global tile** on a grid that always **fills its own container exactly** (no gaps, no ragged
last row, like Claude Code's own resizable panes). The shared system is `frontend/src/components/tiles/`:

- **A binary split tree** (`splitTree.ts`), not a CSS grid: every branch divides its rect into two along one axis at a
  ratio, so dragging a divider resizes only its two neighbours. A leaf can be **fixed** (minimized): a fully-fixed
  subtree (`isAllFixed`) takes no room -- its sibling absorbs all of it -- but it **keeps its slot** in the tree, so
  restoring it puts it back where it was. `syncFixed` makes the tree's flags say which tiles are minimized (the grid, or
  the console, decides that; the saved flags are only what was last written). `reconcile` grafts new tiles onto an
  existing tree and prunes removed ones; `computeGeometry` turns a tree plus a pixel rect into every visible tile's and
  divider's rect in one pass.
- **`TileArea`** (`TileArea.tsx`; the Writer imports it as `writer/SplitArea.tsx`) draws the tiles, their dividers and,
  with `bar`, a tab bar. Every tile has the same **title bar**: a grip, the tile's icon, its name in capitals, the tile's
  own controls (`titleExtras`), then **Maximize** where a tile asks (`maximizable`). A tile has **no Minimize button**: its
  icon in the area's rail turns it off and on. The title bar is the drag handle (a tile's body holds fields and text). A tile's colours are the `--gt-*` variables a console sets
  (`--gt-fill`, `--gt-title-fill`, `--gt-ink`, `--gt-accent`); otherwise the theme's.
- **Dropping (`tileDrop.ts`)**: the tile under the pointer is cut into a 3x3 grid. The middle **swaps** the two tiles; the
  four edge cells put the tile **above, below, left or right** of it; a corner takes whichever of its two edges the
  pointer is nearer (the cell's own diagonal), and when the hovered tile touches that outer edge of the grid it is a **new
  row or column across the whole grid** (`insertAtGridEdge`, the new tile taking 30%), otherwise it is the edge cell
  beside it. A divider is a wedge (`insertAtDivider`). Where there is no room (`canInsertBeside`, `canInsertBelow`,
  `canInsertAt`, `canInsertAtGridEdge`) nothing is offered; in one-column mode nothing goes beside.
- **The preview**: the drag is pointer-driven (`useTileDrag` is inside `TileArea`): the dragged tile follows the pointer
  at full opacity, and the tree the drop would make (`applyDrop`, pure) is laid out *while dragging*, so the other tiles
  **slide** (0.16s) to open a **dashed, accent-tinted gap** where it will land. Hit-testing uses the layout as it was when
  the drag began, so the sliding never moves the target out from under the pointer. Escape cancels. There is no keyboard
  way to rearrange tiles; arrows move focus between title bars, and a divider is nudged with the arrow keys.
- **Two rails, console tabs and tile tabs** (`consoleTiles.tsx`): a panel or level has a rail of **console tabs** (one icon
  per console; **Settings and Help are always consoles, always last**, never tabs of a tile rail). A console that has tiles of
  its own has a rail of **tile tabs in its tile's title bar** (`TileArea`'s `barHost`, the slot `useRailSlots` hands out;
  `consoleTile()` builds such a console). A tile area always has a rail: inline above the tiles (`bar`), in a title bar
  (`barHost`), or in the level's header. A tile that its console turns on and off itself, with no icon in the rail, is `railless`.
- **Turning a tile off**: pressing its icon in the rail, dropping the tile on the **rail**, or (the Writer) pressing an open tab
  all minimize a tile into **an icon in the bar** (`TileTabBar`, `data-tile-bar=<gridId>`; the Writer draws its own bar in
  the level's header with the same attributes, `levels/LevelTabs.tsx`). Pressing the icon restores the tile to its old
  slot; **dragging the icon out** into the layout (`tileDragBus.ts` lets a bar anywhere start the drag in its area)
  restores it where it is dropped. For a grid that does not decide it itself, minimized tiles are remembered with the layout.
- **Container-based:** a grid measures its own width and height (`useContainerSize`) and reflows to one column below
  400px (`flattenOneColumn`) without touching the saved tree -- widening it returns to the saved split.
- **Remembered per user** (`useSplitLayout`, stored with `useStoredState` in the user-settings kv as
  `scriblr.tiles.<gridId>`): the tree, which tiles are minimized (`shapes`) and the maximized tile. A console can control
  minimizing (`minimized` / `onMinimizedChange`) and maximizing (`maximized` / `onMaximizedChange`) itself: the Writer's
  tabs do the first, the Reader the second. Pure logic in `tileLayout.ts` (`applyLayout`) and `tileNav.ts` (`nextFocus`).
- **Writer:** the level tabs (`useTabbedLevel`) are console tabs, a tile each; a closed tab is a minimized tile, and Settings and
  Help are not tiles but a column on the level's right (`components/SideColumn.tsx`). The project's four consoles (Plot, Outline, Draft,
  Review) have **no tiles inside them**: at Max the open ones are tiles side by side in the level's grid. The Schedule console's four tiles
  (Goals, Agenda, Backlog, Analytics; Analytics holds the activity chart with the review and the charts folded under it) have their rail in
  the console tile's title bar (a project's revision passes are Review's since R6). The side column (the Dash beside the focused project)
  is **resizable from its edge** and hidden by the UUI bar's toggle (`writer/sidebarState.ts`, `scriblr.writer.sidebar`); the project
  shelves beside the focused Dash have a width of their own (`scriblr.writer.shelvesWidth`).
- **Reader** (`reader/ReaderPanel.tsx`): a page's consoles are tiles; an icon in the header bar is a minimized console, an
  open one a tile, and Maximize makes it the full console (the others become icons; the URL names it).
- **Learning** (LUI: `assets/Interfaces/LUI.tsx`, `learning/`, `/learn`; it was Training, at `/train`, which now goes to `/learn`; it replaced the Translator, and it was the User panel's Training console): five stacked levels on the Writer's level frame (`LearningLevels.tsx` with `writer/levels/LevelPanel.tsx`, `learningPath.ts`):
  the **Desk** (tabs Continue, each course enrolled in with its next step and its time, the one worked on last first, To review, Time this week (`TimePanel.tsx`, LUI L6: the week's learning time, a bar a day against the study sessions on the Schedule, each course's time), and Catalog, every course grouped by **curriculum**, a curriculum being a collection of courses, with what each needs and a chip of its state; Schedule, Settings, Help), the open **Course**
  (Home: its details and prerequisites, progress (with the time spent) and the next step with Continue; Modules; Project (`ProjectPanel.tsx`, LUI L5): the course project, Open it in the Writer (`writer/openProjectRequest.ts`: the app switches page and the Writer opens the project once its list has it) or, for a reading course, the Reader book the practice is on; every article's practice with Met or Not yet and how many of its checks are met, a row opening its article, and Check again; Exam), its **Module** (Lessons, Test), the **Lesson** (Articles, under its introduction, and Quiz) and, deepest, the **Article**
  (Reading, Exercises, Practice: the task and each check in words, `practiceChecks.ts`, with how much the project has of it and Met or Not yet, `PracticeChecks`; Learning checks the practice on the server when the Project or a Practice opens). **Learning time** (LUI L6, `learningTime.ts`, `useActivityTime.ts`): while a course enrolled in is open, a click, key, wheel, scroll or typing in the page (its `main`, not the panels over it) sends its 10-minute block once (`learningStore.noteTime`, a quiet POST that does not make the Writer's stores read again); so does a check being taken, every minute, and the Writer while a course's project is open (`where: writer`). The deepest level on the path has the focus (Max), the one above it is Mid and the rest Min, in a side column; a level's title closes what is below it. Where you are, what you enrolled in and the
  Min/Mid toggles are kept (`scriblr.training.*`: `LEARNING_KEY_PREFIX` keeps the old name, so nothing saved before the rename is lost). The courses and the learner's progress come from the backend (`/api/training`, the Backend design's **Learning**): `learning/learningStore.ts` is an external store like the Reader's (loaded when Learning opens, each action answers with the new state), `learningContent.ts` are the pure lookups (course, module, lesson, article, project, a course's articles and practice, a course's colour, progress and results), `learningPlan.ts` what a learner can do (what is locked and what it needs, each module's and lesson's state, the next step, how far along, which course was worked on last, what to suggest; a module or lesson that needs something first is locked: a lock and what it needs, no way in) and the levels are not drawn until they have loaded (a loading line, or the error with a retry button). The Desk shows how far through each enrolled course the learner is, a course, module, lesson, article or practice with no checks has a button that marks it complete, the Exams, Test and Quiz tabs list the assessments with their pass mark and result and take them (every question on one page, Hint, Submit with check boxes earning a share, the score kept as a result, a review and Take it again), quizzes, tests and exams are taken as a sitting drawn from the bank (`LearningCheck.tsx`, `learningSitting.ts`: each question with its kind, how it did, why and what it covers; the answers kept, what wrong ones cover put on To review, on the course's Home and the Desk; a failed test or exam waits for its course's wait), an article's exercises are answered on its Exercises tab (every one answered marks it done), the Exam tab takes the exam as the pre-test (before the first article: test out of articles) and the post-test (once the rest is complete; it completes the course) (`ExamPanel.tsx`), Home shows the exam, the project and the certificate, and a lesson's introduction, an article's reading and a practice's task are markup, formatted (`components/markup`, with Copy as plain text), as every description is. The Catalog groups courses by curriculum, and the courses in none under **Other courses**. (The courses enrolled in before this was kept by the backend, `scriblr.training.enrolled`, are carried over once.)
- **User panel** (`assets/Interfaces/UUI.tsx`): the consoles are Dashboard and Account (each holds its pages as tiles,
  the rail in its title bar), then Settings and Help, one of each for the panel (every section's under its own name). Dashboard's settings are the theme tool on its own (`ThemeSettingsPanel`); Account's
  (`CustomizeControls`) are the side of each rail (Helper and Admin, left or right) and autosave plus that same theme tool embedded inline (`showHeader={false}`).
- **Designer** (`admin/creator/`, the Admin panel's Designer console, beside Configuration): the character creator's library (roadmap slices C4 and C5; the older character designer was deleted on 2026-12-04). One tile, Library (`DesignerConsole.tsx`), with tabs in its title bar over one draft (`useCreatorEditor.ts`): **Parts**, **Poses** (`PosesEditor.tsx`, `poseModel.ts`: drag the joint at a bone's end to turn it, lengths kept, limits, the bones below turning along, the mirror; a bone's bend and seen length) **Items** (`ItemsEditor.tsx`, `itemPictureModel.ts`: the list of item kinds in order, and the item pictures drawn on their square, a grid in tenths, with their colours and shapes) and **Expressions** (`ExpressionsEditor.tsx`, `expressionModel.ts`: drag the face's landmarks, one side or both; the starter face is rigged to them by `follow` pins in `writer/characters/creator/starterRig.ts`, with lid covers and a mouth opening that show only when the lids close or the lips part). The **Parts** tab (`CreatorEditor.tsx`) lists the library by group and category with each part's state, shows the part on the grey base body (`EditorStage.tsx`: the widths, the joints and the part's points; close up, with the other parts or on another body) and edits it (name, category, layer, colour slot, mirror, the area it follows; its shadow shapes, pins, fit on other bodies and the writers' tile, from `writer/characters/creator/tiles.ts`). The stage's tools draw on the base body (C4b): Select moves a shape, Draw and Shadow put down a new one's points, Points drags, puts in and takes out points and makes corners, and Pin (C4c) chooses points to pin to another area or a face landmark, where they are, or to let go; `drawModel.ts` is the pure part, turning places on the figure into an area's frame with the renderer's inverse frames (`layout.unframe`). `editorModel.ts` is the pure part (the draft over the published library, as the server lays it, the tree, the names, new parts and copies, the stage's looks); `useCreatorEditor.ts` holds the draft with undo, autosaves it and publishes or puts back a part or all of them, after which every open creator reads the library again (`reloadCharacterLibrary`). The pretend API for tests is `test/creatorEditorBackend.ts`; see the design system's Designer page.
- **Maps console** (`writer/maps/`, `MapsConsole.tsx`; since SL5c no tab of its own: a place plotline of the Plot's Setting element shows it on its map under **Map**, see the Characters console below): a list of maps with their levels (nested ones under their map; the New map form takes a level, which fills the scale, base and size from `mapLevels.ts`, a unit system, a size up to 512 x 512 and a cell scale), the open map on a canvas (`MapCanvas.tsx`; `mapRender.ts` draws the base in its biome's colour, then the biome shapes in order, each lighter or darker by the height it gives the land, `mapHeights.ts` `landHeight`, then the layers above, the area names and the grid), and beside it the Biomes panel (the base, the level's biomes to draw with, the project's own biomes), layers and the map's fields with the level and the units (`MapSide.tsx`; `mapUnits.ts` converts metric and imperial or keeps the numbers; `mapBiomes.ts` resolves a biome id, the project's own first, and keeps the published list and the project's own in a small store). There is no brush and no pen for areas (M1): biome areas and regions are shapes placed from the templates and libraries (a biome or a kind of region in the side panel says what the templates make) and reshaped by their points; only lines are drawn point by point (`LinesPanel` in `MapSide.tsx`). The pure parts are `mapModel.ts` (the map's fields, level, base, units, layer changes, the per-map undo log `MapHistory`, the tree of maps) and `mapView.ts` (fit, zoom at a point, pan, pointer to cell, distance), both with tests; `useMaps.ts` holds the list, the open draft and an undo log for each map opened, saves through `useAutosave` (a Save button, autosave off by default, the whole map in one `PUT`) and flushes before another map opens. **Generated maps** (M6: `mapGenerate.ts`, pure and seeded; `GenerateDialog.tsx`): Generate a map makes a new map from a level, a size, a share of land, how many land masses, a smooth or rough coast, the biomes to use, a number of rivers and a seed: value noise and a bump for each land mass on a grid of about 128 samples across, the sea level set for the share of land, lakes filled and the largest masses kept, then the coast traced by marching squares and simplified (Douglas-Peucker), patches of the other biomes, hills and mountains (raised, a hill and a peak) from a second noise field and the height, and rivers run downhill as thin freshwater areas; all biome shapes on the Environment layer over a saltwater base, saved with the new map (`useMaps.create` takes them). **Markers and labels** (`mapMarkerArt.ts`: the old symbols' one-path SVG silhouettes, read into the starter markers by `mapShapeSeed.ts`; `mapItems.ts`: place, move, edit, remove, the hit test, the legend and the scale bar, all pure; `mapThemes.ts`: the land style and the space style, the ink, halo, plate and typeface of everything drawn over the land; `mapDrawItems.ts`: drawing them and the scale bar, compass and legend) are laid out in layer order by `mapRender.ts`. **Lines and regions** (`mapShapes.ts`: the geometry, pure: the curve of a shape as Bezier segments whose handles are dragged or made by the neighbouring points, nearest point and hit tests, snapping to grid corners and cell centres, putting in, moving and taking away points, the pens and presets; `mapDrawShapes.ts`: tracing, the six line styles, region fills and patterns, the points and handles of the chosen shape and the shape being drawn) are drawn in layer order too; `MapCanvas.tsx` draws them with clicks (double-click or Enter finishes) and edits the chosen one by dragging its points, handles or body, a double-click curving or straightening a point or putting one in. The Select tool picks and drags an item (a drag is shown by `useMaps.preview` and is one undo step through `commitMove`), arrow keys nudge it, Delete removes it; a new item goes on the top layer of its kind that is shown and not locked. The pretend API for tests and the design system is `designSystem/mockMaps.ts` and `designSystem/mockMapBiomes.ts` (`test/mapsBackend.ts`). The wheel zooms at the pointer. **Shapes** (`ShapesPanel.tsx`; pure: `mapFloors.ts` the floors of a building and `FloorBar.tsx` its switcher; `mapOpenings.ts` doors, windows and arches in walls: where a click puts one, its gap, keeping it on its piece of the wall; `mapOrbits.ts` orbits: catching a body dropped near the path, keeping it to the orbit when dragged, taking it along when the orbit changes; `mapTemplates.ts` the six templates, `mapLibrary.ts` a library shape placed in a box and a map shape kept as one, `mapCombine.ts` merge, cut out and split by `polygon-clipping`, `mapOutline.ts` the rough edges, holes, inside and edge tests that drawing, heights and picking share; `mapShapeStore.ts` loads the published default shapes and My shapes) are placed with the Place a shape tool by a dragged box or a click. **Configuration > Maps** (`admin/maps/`: `MapsConfigConsole.tsx` with two tabs; `MapBiomesConsole.tsx`, `useMapBiomes.ts`, `mapBiomesModel.ts`; `MapShapesConsole.tsx`, `useMapShapeCatalog.ts`, `mapShapesModel.ts`) is the admin's biome list (colour, name, group and levels) and default shapes (added from My shapes; name, kind, levels and order), each saved as a draft and published as a whole.
- **Characters console** (`writer/characters/`; `CharactersConsole.tsx`; since SL5a no tab of its own: every character is a plotline of the Plot's Character element, `PlotNode.characterId`, kept by `storage/plot_elements.py` (a plotline for each character, under the first category of Character, else a locked "Characters" category, `sys-character`; titled with the character's name; gone with the character unless it holds plotpoints), and the Plot editor of that plotline shows **Character** (this console for that one character, without the list) or **Beats** (its fields and plotpoints); + Character in the element makes a character and its plotline; items are the Items element's plotlines the same way since SL5b, `PlotNode.itemId`, + Item, the Items console for one item under **Item**, no Items tab; and every map of its own is a place of the Setting element since SL5c, `PlotNode.mapId`, + Place, the Maps console on that map under **Map**, no Maps tab): the cast list beside seven sections (Appearance, Look, Profile, Relationships, Story, The cast, For readers). **Look** is the character creator (`CreatorSection.tsx`): the stage (the whole figure, the portrait cropped from it, the inventory and Roll) and five tabs of picture tiles, swatches and sliders (the last, Pose and expression, the library's poses on the whole character and its expressions on the face) (`creator/look.ts`: the default look, `choose`, the body presets, the words beside the sliders, `rollLook`, and `lookOfPortrait`, the look an old portrait becomes); see the design system's Characters and Character figure pages. An older **portrait** (the portrait builder's choices, which was taken out in C3c) is kept in the file and read only as the look it becomes (`readOldPortrait`, `lookOfPortrait` in `creator/look.ts`). `PreviewSelect` is an accessible picture dropdown (the age tool's in The cast). `creator/words.ts` turns a look into the Appearance words (`describeLook`) and says what changed between two looks (`lookDiff`); `story.ts` reads the look at a point of the story (`lookAtPoint`: the last state at or before it that holds a look) and changes it there (`withLookAt`); `describe.ts` keeps the fields, the colour names and the word tables; the character sheet PNG is words only. `CharacterArt.tsx` is the one component every place that draws a character uses: the cast cards, Compare, Age, the small heads on scenes (Outline cards, Draft chips), the captured states and the reader's card draw the character's look (or the look its portrait becomes) with the creator's renderer.
- **Admin panel** (`AUI.tsx`; the shell round, SH4): its rail holds the **Outbox** and **Inbox** as meters (`admin/RailMeter.tsx`, `admin/auiCounts.ts`: the Outbox your plan work, Came up to me and Mine, the late in the alert; the Inbox the Desk's old Inbox, feedback to check, Verbs and Learning's disputes, then the plan work To claim and your Done), then the Office, the Project Plan (Plan, Timeline, Board), the Designer, the Instructor, Configuration, the Organizer (hidden until shown) and **Settings** at its foot (`admin/AdminSettings.tsx`, `admin/railSetup.ts`: the rail's side, which consoles show and their order, `scriblr.aui.rail`; the panel's width; the Inbox's pages, `scriblr.aui.inbox`); the Dashboard folded away (notifications are UUI's, admin work the Clock's Schedule drawer); consoles of pages as tiles (their rail in the title bar), an Instructor console (Courses, the Learning builder: a tree of curricula, courses, modules, lessons, articles (with their exercises and practice) and their quiz, test and exam beside the open item, with requirements, waits, banks and their draw, what each question covers and practice checks, saved whole with `PUT /api/training/content`; and, LUI L7, **Figures**, the open course's question statistics, progress and qualified helpers, live (`CourseFigures.tsx`, `figures.ts`); only an instructor on the Office roster writes the courses; code in `admin/instructor/`; and Resources, the article and quiz builder); every console has its own **Help**
  button (each section's help, over the panel's guides and feedback) and a **Close** button, and there is no Help console; a
  Resources config page keeps its publish badge, Save draft / Publish and lock inside its tile and saves when it is left. AUI's
  console tabs are its rail (`shell/AuiRail.tsx`: the tile area's tab bar drawn there through `barHost`); App.tsx keeps which
  consoles are open (`shell/panelConsoles.ts`, one to a column) and its panel shows while one is. **Both panels** have three
  **sizes** in 300px columns (`lib/panelSize.ts`), chosen by dragging their inner edge (`shell/PanelResize.tsx`; the drag
  direction follows the rail's side; arrow keys step a column, a double-click goes back to small): **small** (one column: one
  console showing one tile), **medium** (two columns or more: a console in each, or one console with its tiles) and **max**
  (all the width there is); the open consoles share the width evenly (`TileArea` `columns="row"`), and a console under two
  columns wide shows one tile (`useOneTile` in `components/tiles/consoleTiles.tsx`). The sizes are remembered as
  `scriblr.admin.size` (an older *mini* is small) and `scriblr.helper.size`. HUI is accent 2 and AUI accent 1, rail, panel
  and consoles alike (`theme/panelColors.ts`, `.shellScope` in `shell/shell.scss`).
- **Helper panel** (`HUI.tsx`): Settings, the open chat's Conversation, Queue and Outbox consoles, in columns of its panel (each with its Help and Close buttons). The Outbox (`helper/outbox/OutboxSection.tsx`) holds the feedback writers confirmed in the staff member's chats, to complete (subject, verb, tone, a note for staff) and send on to the Inbox.
  HUI's rail (`shell/HuiRail.tsx`, shown to a person with helper time): Settings, today's work and break meters with Start a
  break (`shell/WorkMeters.tsx`), the chat heads, New chat, the queue meter and the Outbox. Its buttons open their console (beside
  the others while the panel has a column for it), and pressing an open one closes it; with none open the panel folds back
  to the rail. Helper time is edited in the Clock's Schedule drawer.
- **The shell** (`App.tsx`, `shell/`; the shell round, `docs/requirements/shell-v1.md`): the **UUI bar** (`ShellBar.tsx`: the
  account card, which opens UUI in the drawer; the Clock, `theme/SkyToggle.tsx` with its schedule toggle;
  and the **Schedule strip**, `ScheduleStrip.tsx`, today's scheduled blocks by role from `schedule/roleEntries.ts`, which also
  keeps the schedule reminders running, `todayActivity.ts`), then a row of the side interfaces (`sides.ts`: each on the side the
  user picked, `ui.huiSide` and `ui.auiSide`, AUI outermost when both share a side; a rail with its panel toward the page) and
  the centre: **All Interfaces** (`InterfaceTiles.tsx`: the Reader, the Welcome over Learning, the Writer, each a tile of the
  global `TileArea`, dragged, resized and kept per user, filling the height and scrolling inside itself, its body the minimized
  interface, `minis/`: the Writer's dash bar and a shelf per project, the Reader's books being read, Learning's Continue and To
  review, the Welcome's news); an interface opens whole in its tile (Open here, several at once) or maximized at its address (the
  header then shows a button for each; Restore puts the layout back; the others stay mounted out of sight), and
  `ShellDrawer.tsx`, UUI or the Schedule, one at a time.

### One pointer drag for lists (`frontend/src/lib/pointerDrag.ts`)

The option and preset chips, the field and option rows, the fieldsets, the outline cards and the Plot presets console's lists are reordered by the same
pointer drag as the tiles, not the browser's drag and drop (which draws the dragged thing see-through): `beginPointerDrag` (started from a grip by
`gripProps`) clones the thing as a `dragPicture` that follows the pointer at full opacity, and a list is a **zone** (`zoneRef`): of
the zones of the dragged kind under the pointer the innermost is told `over` (the pointer's place, from which it works out the slot), `leave` and `drop`.
The slot maths is unchanged and pure (`chipSlots.ts`, `fieldSlots.ts`, `outlineTree.moveNodeTo`); the hooks are `useChipDrop`, `useFieldGroupDrop`,
`useNodeDnd` and the preset lists' `useReorder`, and the gap they open is drawn by `components/DragGap.tsx`. A placement drag (a plotpoint onto a scene, a moment or a
sentence, a theme hue, a shift block) is a different thing and still uses its own drag. (`@dnd-kit` is now only used by the unmounted `AuiConfigEditor`.)

## Design system

The Writer's design system is in `docs/design-system/` and published as a Design System artifact: a brand book, tokens in all four zones, the readability audit, icons, and live previews of the real components (the app run against a pretend project). Most of it is generated from the code with `npm run design-system` (in `frontend/`); `docs/design-system/README.md` says how to regenerate and republish it. Read it before UI work.

## Theming (time-of-day palettes)

The shell (`frontend/src/App.tsx`) is themed by four optional time zones —
**Dawn, Day, Dusk, Night**. Any zone can be on or off but at least one is on;
with two or more on the app follows the clock, with one it is always that one.
Each zone has a start time (10-minute steps, set on the day bar; a zone runs until
the next one that is on starts, wrapping past midnight; the zones that are on always
begin in the order dawn, day, dusk, night, which `normalizeTheme`, `enableZone` and
`moveZoneStart` keep; a zone turned on begins at its default time, moved only as far as
that order needs) and four **hues** the user
chooses (from the account's list of up to ten hues, below): **theme** (inert/read-only),
**accent** (interactive/active), **alert** (needs attention), and **accent 2**
(HUI's colour, everyone's; it was the admin accent until the shell round, SH3). Everything else is the zone's fixed **look**
(`theme/zoneLooks.ts`), so text stays readable:

| Zone | Background | Theme S | Accent S | Alert S | Theme L | Accent L | Alert L |
|---|---|---|---|---|---|---|---|
| Night | dark, light text | 15 | 45 | 70 | 26 | 62 | 66 |
| Dusk | dark, light text | 30 | 80 | 100 | 34 | 62 | 66 |
| Day | light, dark text | 30 | 80 | 100 | 86 | 42 | 46 |
| Dawn | light, dark text | 15 | 45 | 70 | 80 | 42 | 46 |

Saturation always runs theme < accents < alert (accent 2 is the accent's
twin: same saturation, only the hue differs). **Text is always readable, whatever hues the user
picks**: WCAG contrast, 4.5:1 for text and 3:1 for icons and the edges of controls
(`theme/readable.ts`). Lightness is blind to hue (a yellow and a blue at the same lightness differ
several times over in brightness), so the look's lightnesses are only where each colour *starts*:
`resolvePalette` (`zoneLooks.ts`) moves a colour's lightness a half point at a time, only as far as
its hue needs, until text reads on it. The theme's lightness is fitted so the zone's ink (and its
muted and faint tiers) reads on every surface, recess overlays included; each accent, alert and
accent 2 fill is fitted for one of the two inks (the zone's preferred one -- white on a light
zone, dark on a dark one -- if that takes at most `MAX_FILL_SHIFT` points, else the other, which
may already read) and `fillInk` picks the ink that reads best; its hover/dim direction and wash
colour are `--accent-dir`/`--accent-away` (and `alert`/`accent2`), while `--fill-dir`/`--away` are
the zone's own for the theme surfaces. `theme/contrastAudit.ts` lists every documented text/ground
pair (surfaces, fills, the Writer's paper and its nested cards, the reaction hearts, edge tabs, level
panels), measures it over the whole hue range (a 30° grid of the palette hues, every 5° of a level
colour) and `contrastAudit.test.ts` fails if any pair drops under its threshold. The older
45-lightness-point gap (`MIN_TEXT_GAP`) survives only where the sky toggle and the plotpoint shades
size their bands. The Writer's page follows the zone too: a light sheet with dark text by day and
dawn, a dark sheet with light text at dusk and night, with the nested cards' steps (`--paper-pg`,
`--paper-f1..5`), the page's error text and the two reaction hearts (`--paper-error`,
`--paper-like`, `--paper-dislike`) fitted the same way. Hover and dim shades of a fill step *away*
from its text. Settings saved by older
versions (which also held a saturation per colour and a brightness) still load;
only the hues are kept.

- **Pure logic** lives in `frontend/src/theme/` with tests: `zones.ts` (which zone
  applies when, enabling/disabling zones), `zoneLooks.ts` (the look table and
  `resolvePalette`), `readable.ts` (contrast arithmetic and the lightness fitting),
  `contrastAudit.ts` (the readability audit), `paletteRules.ts` (hue clamping), `tokens.ts` (hues +
  look → CSS variables), `contrast.ts` (ink colours).
- **Applying it:** `useThemeEngine()` (mounted in `App.tsx`) writes the variables
  on `<html>`; `theme/theme.scss` registers them with `@property` so a palette
  change cross-fades (~1s), and defines the derived tokens (`--ink`,
  `--surface-*`, `--accent`, `--alert`, `--accent2`, `--ov-lift-*`, `--ov-sink-*`,
  `--paper-*`) that `App.scss` and the Writer's `writer.scss` are styled from —
  don't hard-code whites/black overlays/fixed lightness in new styles, use those.
- **UI:** the **sky toggle** (`theme/SkyToggle.tsx`) sits in the header, right of the
  Writer button: 120x30, a painted sky with two buttons. The left one (sun or moon)
  steps to the next zone that is on (dawn > day > dusk > night)
  and **locks** it; the right one (time and date, dimmed while locked) goes back to
  following the clock. The sky per zone is built
  from the zone's hues in `theme/skyLook.ts` (only the time text is adjusted to keep
  the 45-point gap); `theme/sky.ts` holds the pure parts: the moon's phase (accent-coloured
  and saturated at night; small and muted beside the always-white sun at dawn and dusk), today's zodiac constellation (real star-chart
  outlines, joined by faint lines at night, faint stars only at dawn and dusk), the
  random cloud strips (flat-based stacks of 4px-cornered rounded boxes, each
  shorter and narrower than the one below, with an occasional circle; gaps 0-100px,
  two layers drifting at 1.5 and 0.8 px/s from a random start; still under reduced motion, paused while the window
  is hidden) and the sun/moon heights; `theme/SkyScene.tsx` draws them. The
  customization tool is UUI Dashboard > Settings (`theme/ThemeSettingsPanel.tsx`), also
  embedded in Account > Settings: the account's **list of hues** (up to ten,
  `ThemeSettings.hues`, `theme/HueList.tsx`), the **day bar** (`ThemeTimeline.tsx`, the only
  place a start time is set) and a **card per zone** (`ZoneCard.tsx`) whose header is the
  same sky scaled up (`SkyZoneCard.tsx`; press it to turn the zone on or off, a zone that
  is off is only its header, painted subtly from the theme hue in use), and, while on, a
  slot per colour (`RoleSlot.tsx`: theme, accent, alert and accent 2)
  showing ten shades of its hue. A hue is dragged (or clicked, then the colour clicked)
  onto a slot; each zone's `links` say which swatch each colour uses, and the palette's hue
  is always kept equal to its swatch's, so nothing that reads a palette knows about links
  (`theme/themeHues.ts` holds the pure operations: assign, swap within a zone, copy between
  zones, add, edit, move, remove a hue that is not in use). Turning a zone off clears its
  colours; turning one on copies the previous zone's. Edits are staged in a shared draft
  (`theme/themeDraft.ts`) the rest of the app does not see until Save (`SettingsSaveCluster`
  commits it; Undo steps through it; leaving drops it). "View as" is gone (a role
  previewed earlier is let go when the settings load; the role comes from `userSeed.ts`).
- **Persistence:** `user-settings.json` (backend, see the API table) is the source
  of truth; `settings/settingsStore.ts` keeps a synchronous localStorage cache
  (so the first paint is already themed) and writes through, debounced. The
  packaged app's backend port — and so its localStorage origin — changes every
  launch, which is why localStorage alone isn't enough. The Writer's saved UI state
  (`useStoredState`: scratchpad, checklists, reactions, folds, the formatted copy's tone) uses the same
  store, and is migrated from localStorage once.

## The Writer and the other interfaces (`assets/Interfaces/`)

This is the live frontend (`main.tsx` renders `./App`, which mounts these). An earlier React Query / `modes/` frontend was removed once nothing
mounted it; it remains in git history.

- **`WUI.tsx`** (`writer/` subfolder) — the Writer (the four consoles, R1-R8: `docs/requirements/wui-v1.md`, The four consoles): two stacked, tinted
  **levels** (`writer/levels/`), the **Dash** and the open **project**, each Min, Mid or Max (`levelSizes.ts`); the Book and Draft levels are gone, a
  book and a chapter opening in the project's consoles. One level has the focus (Max). With the Dash focused the project level stands beside it as the
  **project shelves** (Min only, `levelBodies.tsx` `ProjectTiles`, as wide as dragged from its left edge, `scriblr.writer.shelvesWidth`): a tile for
  every project, its books on a shelf (the selected book's spine swivels into its cover, `Shelf.tsx`), each in its own project's colour
  (`projectHueOf` in the workspace: its own hue, else the default), then New project (with a copy of the account's project template when chosen). A
  shelf has no delete: a project is deleted only from its own Settings (`ProjectEditor.tsx`, Delete project). With the project focused the Dash is Mid
  in the **side column** (or Min: the shift running now or the next, today's words against the day's goal and the tasks waiting, `levelMins.tsx`), the
  same shelves under the collapsed Dash's facts to switch the project being edited (the open one is shown, not reopened); the column is resized from
  its edge and hidden by the UUI bar's toggle (`sidebarState.ts`, `scriblr.writer.sidebar`). Opening a project moves the focus to it; `openBook` opens
  a book in the Outline console, `openChapter` a chapter in the Draft and `showPreview` its formatted copy in Review (`requestTab` in
  `levels/levelNav.ts`). A level's title brings the focus back, its header strip opens a Min level to Mid and its chevron toggles Min/Mid
  (remembered). A level's header carries its **tabs** (`levels/LevelTabs.tsx`, `useTabbedLevel`): 30×30 icon buttons, then the quick actions (Search,
  on a tab that can be searched, and Save); **Settings and Help** are buttons at its right end that open a column the full height of the level's body
  along its right side (`components/SideColumn.tsx`; one at a time; pressed again, Close or Escape folds it). At Mid one tab shows at a time; at Max
  each tab is a tile that its button opens or closes (it is minimized, and keeps its slot), the tiles on a **split grid** (`SplitArea.tsx`, the global
  tile area on the `components/tiles` split-tree engine, see Tile grids): two alternating columns to begin with; drag a tile's title bar onto another
  tile (its 3x3 zones: the middle swaps, the edges put it beside, above or below, a corner a new row or column across the whole grid), onto a divider
  to wedge it in, or onto the tab bar to minimize it, with the others sliding aside to show the gap; drag a divider (or focus it and use the arrow
  keys) to resize the two tiles it separates. The tree always fills the area (a tile that opens is grafted on), stacks in one column under 400px, and
  is remembered per level with the open tiles and the current tab. A lone open tile has the whole area; every tile scrolls its own body.
  - **The Dash** (`levels/dashTabs.tsx`): Schedule (the console: goals, the agenda, the backlog, analytics (activity, review, charts);
    `writer/schedule/`; the **Backlog** tile, `Backlog.tsx`, lists Today (the tasks on today's shifts, the one running now first, and the routines
    due), Overdue, then the tasks by priority (High, Medium, Low, and None in a fold that opens by itself when nothing else waits) and the routines;
    its order, search, facet and project filters, sorts (priority, due date, newest, manual) and done choices are `lib/backlog.ts`, the quick-add line
    `Revise ch 3 !high ~2h fri @chapter 3` is `lib/quickAdd.ts`, a task's progress (its subtasks, or the words and nodes done on its node since it was
    added) is `lib/taskProgress.ts`, and a one-off shift that ends with tasks undone sends them back, marked carried, `lib/carryForward.ts`; how a
    routine or shift comes round is the shared `RepeatPicker.tsx`; the **Agenda** tile edits a shift in a side panel inside the tile
    (`ShiftPanel.tsx`: the days a change is for are asked first, every field is applied as it is set from the shift as it was opened, `diffPatch` and
    `editShift` in `lib/shiftEdit.ts`), a title on its block, with a hover bar of quick actions, lists its days as a checklist below 480px, and takes
    a task dropped on a shift, an empty slot (`shiftForTask`) or a day of the month or year (its due day); it opens with the next-up bar
    (`NextUpBar.tsx`, `lib/nextUp.ts`), keeps the now line in view, shows on a block its progress (`lib/shiftProgress.ts`), node and checklist count
    and marks what is due on the calendar (`dueDays` in `lib/backlog.ts`); at the Dash a project has its colour, one shared project choice and a
    choice of project for a new shift, and a shift that ends with tasks unticked sends a reminder (`useShiftEndReminders`)), Readers (WUI v2: held
    back by `V2_FEATURES` in `features.ts`), Scratchpad (the notes; a note being edited converts into an outline node, a plotpoint, draft text or a
    revision flag in any of the writer's projects, `scratchpad/ConvertNote.tsx` with `scratchpad/noteConversion.ts`: the open project through the
    workspace, another read and written at once, draft text for a chapter open in the Draft taken by that draft as typed text, `draftInserts.ts`; a
    kept note is marked with what it became), **Project** (`writer/plan/ProjectConsole.tsx`: where a project's plan is defined, see the design
    system's Dashboard page; the same console is a project's Settings › Plan), Settings (the theme panel) and Help (`components/help/HelpTile.tsx`:
    the resource articles written for it in the Resources builder, `levels/HelpArticles.tsx`, and the feedback form).
  - **The project** (`levels/projectTabs.tsx`): the four consoles **Plot, Outline, Draft and Review**, with **no tiles inside them** (at Max the open
    ones sit side by side in the level's grid, so a plotpoint is dragged from the Plot onto the Outline or the Draft beside it; the Plot and the
    Outline on an editor's light surface), then Settings and Help. The header's **Undo** acts on what the console last used edits (`PROJECT_SCOPES`:
    the plot in Plot, the outline in Outline and Review, the page's text in Draft, the project's settings in Settings); **Save** and autosave cover
    the outline, the plot, the settings and the open draft (`levels/WorkspaceSaveCluster.tsx`). The open chapter's draft (and the Draft's free draft)
    is one copy shared by the Draft and Review (`draft/openChapter.tsx`): what is typed in one is in the other at once.
    - **Settings** (`ProjectEditor.tsx`, one scroll): the project's **time systems** (`TimeSystemEditor.tsx`: each with its units, the books dated in
      it and its link, `TimeSystem.link` {systemId, at, equals}, its largest unit's value `at` is the other's `equals`, one for one, a link to itself
      or to a missing system dropped by the backend; out of the Outline console since R4), **Draft** (`draft/DraftSettings.tsx`: the open chapter's
      facts, the titles above it, its words against the chapter goal, its counts and dates; its colour and the style aids), the **Project** sections
      (`shelf/ShelfConsoles.tsx` `ShelfProjectSections`: Summary, the title, the description, `settings.description` up to 2,000 characters, saved,
      logged and undone with the settings, the colour and the counts; Plan, the plan, the schedule or the activity log, chosen from its title bar) and
      Delete project.
    - **Plot** (`PlotView.tsx` over `PlotNav.tsx`, R3): the plot tree. Its top level is the elements (SL3, `plotElements.ts`: Character, Items,
      Setting, Style, Conflict and Theme, set up by the admin, then Custom, the writer's own, where every category from before there were elements
      stays; a category's `element`, none being Custom), each folding open to its categories (several at once, `scriblr.writer.plot.elements`). Its
      head keeps + Category and + Preset (they put the writer's own in Custom) and the circles: three fold a whole level (categories, subcategories,
      clusters), a fourth shows every node's description, a fifth its keywords and a sixth its links (each kept). Choosing a node's name **opens its
      editor in place**, under its row, one at a time (chosen again, it closes; a node opened from elsewhere, by a link or a card, unfolds the
      branches above it): an element's (its fixed name, description, keywords, fields and fieldsets; on the six built-in ones the admin's card stands
      locked beside the writer's own), a category's, subcategory's or cluster's (its own fields, the inherited ones read-only, and its children; an
      admin's locked category is read, not changed, but for its colour) or a plotline's (its fields and their plotpoints, Show assigned and a count of
      each one's placements; a plotpoint is dragged from here onto a scene or a moment in the Outline or the Draft, the dragged id being the Writer's
      own, `plotDragId`). In an editor the parents above its title are chips by level (`PlotParents.tsx`) with three states: minimized (title and
      keywords), expanded (title, keywords, links and the whole description) and, from expanded only, the editor (its own title, description, colour
      and keywords to change in place); the state is kept by level from one node to the next. A character's, an item's or a place's plotline keeps its
      switch inside the open node: **Character | Beats**, **Item | Beats**, **Map | Beats** (the Characters, Items or Maps console for that one
      character, item or map, below, or the plotline's fields and plotpoints). A placement dragged back onto the tree is taken out of the outline. The
      tree's tick boxes and the Chapters, Compare and Plotpoints tiles are gone (Compare is Review's; the tray's work is the plotline editors').
    - **Outline** (`outline/OutlineConsole.tsx`, R4): the project's series, books, arcs and chapters as **nested cards** that fold (remembered per
      card: a series and an arc start open, a book folded until a chapter in it is chosen), each reordered and moved by its grip (a book into or out
      of a series, an arc into another book, a chapter into another arc or book; `useNodeDnd.tsx`), Enter, Shift+Enter and Ctrl+Enter adding siblings
      and children (`lib/nodeKeys.ts`). Its head: + Series, + Book and circles that fold a whole level and show every card's synopsis. A series', a
      book's or an arc's pencil opens its **editor in place**, one at a time: a series' or an arc's summary, colour and Delete (a series tinted in its
      own colour); a book's synopsis, colour, time system, chapter target and word goal, **Plotlines**, **Goals and deadlines**
      (`outline/BookGoals.tsx`: the words, chapters, scenes and moments to reach, without dates (how long the rest would take at the writer's usual
      pace, "About 6 to 8 months", the pace being the slower and the faster of their last eight weeks of activity, `lib/bookGoals.ts`) or with
      deadlines (a date for the book and each arc, the pace each needs and whether it is within reach), and a timeline of the arcs one after another
      at that pace), **Stats** (`outline/DraftStats.tsx`: the book's words and chapters against their goals and each chapter's words against the
      chapter goal, with the plotpoints placed), **Preview formatting** (below), Publish (WUI v2, `outline/BookPublish.tsx`) and Delete. A book opened
      from its shelf spine (`openBook`) opens unfolded with its editor. A chapter, chosen, opens its **outline** in its book's colours
      (`outline/OutlineCards.tsx`): its acts, scenes and moments as nested editable cards (a scene's Location, a dropdown of the places of the
      project's maps, Time and Action, each inheriting from the scenes before it, `outline/SceneFields.tsx`, with its cast and items; acts and scenes
      fold, remembered; each card its draft word count, `ProjectAnalytics.nodeWordCounts`, and a quiet trash icon that asks first; the plotpoints
      placed on a scene or a moment, with the awareness eye and the x, dragged to move), the chapter's free draft and + Act; its pencil expands the
      chapter's own editor above them (synopsis, colour, Plotlines, Delete) and **Write** opens it in the Draft. Only a scene or a moment takes a
      plotpoint. The **Plotlines section** (`outline/PlotlinesSection.tsx`, books and chapters only) has three modes, kept per user: chips (the chosen
      plotlines' titles, read only), cards (the plotlines nested by their place in the plot, each in its colours, the descriptions and keywords to
      hide) and choose (the plot tree as collapsibles, a tick box on each plotline); a book's plotlines are inherited by its chapters, ringed, ticked
      and fixed there. The outline templates are gone; the Timeline is Review's and the time systems' links are in Settings.
    - **Draft** (`draft/DraftConsole.tsx`, R5): three panes. The **outline pane** (`draft/DraftNav.tsx`, pick only: the outline is edited in the
      Outline) lists the series, books, arcs and chapters: a chapter's row opens its page, a book's row the book's free draft, and, once an outline
      has grown beside it, a row opens the project's free draft. The **page**, on the chapter's paper, heads with the chapter's number, title and
      synopsis (with the Items and Review buttons; the Review button turns Review to the chapter's formatted copy), then its acts, scenes and moments
      as **faint read-only boxes** (`draft/DraftCards.tsx`: acts and scenes fold, remembered; a scene's Location, Time and Action as chips,
      `draft/SceneChips.tsx`; the plotpoints placed in a scene's or a moment's box) with a draft field in each moment, an auto-growing input with a
      live word count, and the chapter's free draft after them (a chapter with no outline is that free draft alone). The **plot pane**
      (`draft/PlotPane.tsx`) holds the chapter's plotlines (its own and its book's, the Items element's among them), each a fold of its plotpoints to
      drag, each saying where it is placed: dropped on a scene's or a moment's box it is placed there, dropped on a sentence it is pinned to it; the
      pane is drawn only while the chapter has plotlines or its items are shown (the Items button: the chapter's items at its foot,
      `items/ChapterItems.tsx`, who has each, the scenes it is in, a name to add one, the names spotted in the text). With **no outline** at all the
      page is the project's free draft, whole, and **Make chapters** (`draft/makeChapters.ts`) splits it at its headings (`#` to `######`) into a
      book's chapters, each part that chapter's free draft (`draft/FreeDrafts.tsx`: a book's and the project's free drafts, each made with the first
      text typed). In each moment (`draft/MomentDraft.tsx`) the **paragraph tools** (`draft/useParagraphTools.ts`, `paragraphs.ts`): a number beside
      each paragraph, and beside the paragraph the caret is in its tools, up, down, to another moment of the book, split at the caret, join with the
      next; a plotpoint's placement pinned to a sentence (from the plot pane, or the line under the text), the chapter's footnotes and the formatted
      copy's reactions go with it; the project's items' names are marked with a dotted line, a click showing the item's card; and the **style aids**
      (`styleAids.ts`, switched in Settings › Draft and kept on this machine: long sentences underlined, words used again close together marked, each
      moment's reading level). The chapter tile, the edge tabs and the right page's tiles are gone.
    - **Review** (`review/ReviewConsole.tsx`, its tabs in `levels/projectConsoles.tsx`, R6-R8): its own **pick pane** (the project, then the series,
      books, arcs and chapters; only the project, books and chapters are picked) with two buttons that jump it to what the Draft or the Outline has
      open; its pick and each level's tab are kept (`review/reviewNav.ts`).
      - The project: **Analytics** (out of Settings; `shelf/ShelfAnalytics.tsx` over `lib/shelfAnalytics.ts`: the whole project or one book, its
        Progress (each book's words against its goal, outline filled, plotlines with plotpoints in it, their plotpoints placed, chapters revised),
        Complexity (the characters, places, items and plotlines, the plotlines through each chapter, the plotlines quiet the longest), Balance (each
        plotline's share of each chapter's plotpoints, a heat map) and Pace (words a week, words a sitting, sittings a week, the words of each of the
        last 8 weeks, and when each book would be done)), **Project export** (`draft/ExportTool.tsx`: the project, a book or a chapter as a PDF, an
        EPUB or JSON, with that format's options, saved under a name made from the titles; the choices are remembered), the project's, the Plot's and
        the Series' revisions/notes, the **Timeline** (out of the Outline console; `shelf/TimelineTile.tsx` over `shelf/timeline.ts`: the chapters of
        the books shown in story order, each dated by its scenes' earliest time in its book's system, the chapters of linked systems in one order with
        an axis a system, a system not linked in an order of its own, or in reading order, a flashback marked where a chapter is read after one of its
        book that happens later, the chosen one told with Write) and **Compare** (out of the Plot console; `review/ComparePane.tsx`: its own picker,
        the plot tree with a tick box on every row, a group's ticking every plotline under it, beside the ticked plotlines compared,
        `PlotCompare.tsx`: one list of their plotpoints or grouped by plotline, with their chapters; a card opens its plotline in the Plot).
      - A book: its own and its arcs' revisions/notes, **Book revision history/passes** (the history below, held to the book, with the revision passes
        under it, `review/ReviewPasses.tsx`, out of the Schedule, whose backlog still lists their open flags), **Chapter revision passes** (each
        chapter against each pass: its flags of the pass's kinds, open and resolved in it, and whether it was read in the formatted copy while the
        pass ran) and **Book export**.
      - A chapter: its own revisions/notes, **Chapter revision history** (its revisions, each compared with the chapter now or restored), its acts',
        scenes', moments' and draft's revisions/notes, and the **Formatted copy** (shown first; `draft/PreviewPane.tsx`, the old Preview: the chapter
        as a reader sees it, in its book's preview formatting, reading its own chapter so Review can show one the Draft does not have open; a toolbar
        for the version, the page tone and the tools, `PAGES_COMPONENTS` in `consoleDefs.ts`: **Reaction**, **Flag**, **Footnote**,
        `draft/FootnoteTool.tsx`, and **Export**, the chapter's; the tool is kept in `WUI.tsx` and starts on Flag). A sentence's reaction bars show
        one heart per level, not a stack (`ReactionHeartIcon`): like is an outline, two concentric outlines, a filled heart; dislike is an outline
        with a line down its middle, two separate outlined halves, two separate filled halves.
      - The **revision history** (`history/HistoryTab.tsx` over `lib/historyTimeline.ts`, held to the book or the chapter here, the whole project in
        Settings › Plan's Activity log): the project's history as one timeline by day, newest first, from the facets' events and daily totals, the
        outline's and the plot's snapshots and `GET /revision-summaries`: the writing in sittings, the snapshots, every chapter's revisions and the
        flags added and resolved, kept by kind, by book and by words searched for; a revision compares with the chapter now (the backend's word diff
        for each moment); Restore puts the outline or the plot back through the workspace, `restoreOutline`/`restorePlot`, one undo step that waits
        for Save, or a chapter back through the revert route, `changeChapterOnBackend` in `draftInserts.ts` having a chapter open in the Draft save
        before and read it again after.
      - **Flagging** (R8): with the Flag tool a click on a sentence opens the **flag pane** in the margin (`review/FlagPane.tsx`); a click on a word
        of it chooses the word, the next its phrase, then its clause, then the sentence and round again (`lib/sentenceParts.ts`, by the AUI's
        dictionary, `dictionary/dictionaryStore.ts`; a word not in it has no part of speech, and the click skips to the next level there is). The pane
        shows the sentence's words with their parts of speech and a button for each level, and flags the chosen text (a passage flag, which follows
        the text as it is edited; a Merge names its second sentence, picked on the page), the plot linked there (the plotpoints pinned to the sentence
        or placed on its moment or scene, the chapter's plotlines) or the outline holding it (moment, scene, act, chapter, arc, book, series), with
        the flag's kind (`review/flagKinds.ts`) and a note; at its foot, the flags already on the sentence and on what holds it
        (`review/FlagList.tsx`). A **revisions/notes tab** (`review/NotesTab.tsx`; `review/flagModel.ts` says which tab lists a flag) lists that
        kind's flags under the level, open first, then resolved with what was done, each with its kind and note edited in place, Resolve (with what
        was done), Reopen, Delete (asked first) and Open (`review/openFlag.ts`: a passage in its chapter's formatted copy, selected; a plot node in
        the Plot; an outline node in the Outline); the project's own tab makes a flag on the project as a whole. The copy's old toolbar Flag tool is
        gone.
  - **Colours.** Level text is white, and a level's fill is held to a lightness white text reads on, by its hue (`theme/bookColors.ts` `fillCap`, from
    `theme/levelContrast.ts`: yellows and greens come out darker than blues and reds); an editor tab (`surface`) sits on a light surface in the ink
    colour. Alert messages (`.wrError`) are the alert colour with an outline and text in `--on-alert`, the ink chosen for it in the zone. Levels are
    tinted by hue (`levelHues.ts`): the project's own (`ProjectSettings.themeHue`, any hue unless it inherits the app theme's: `hueInherit`), series
    within 90° of it, books within 90° of their series (of the project outside any series), arcs within 60° of their book and chapters within 30° of
    their arc (each node's `themeHue`; a series' colour also darkens its section on the shelves). The plot's categories are within 90° of the
    project's hue, subcategories within 60° of their category and clusters within 30° of their subcategory (`plotHues.ts`). Those are the **defaults**
    (`HUE_RANGES` in `theme/bookColors.ts`): each node can choose its own range (`hueRange`: 30, 60, 90, 120, 180 or 360, held to its parent's range,
    and set on all its siblings at once, `hueSiblings` / `plotHueSiblings`; the project's is measured from the app theme's hue), and a node can
    **inherit** (no hue of its own: it shows, and follows, its parent's; not at 360). The slider (`writer/HueSlider.tsx`) is the Inherit toggle, a
    chip with the hue's degrees, the track and the range button; the workspace hands out each one's values (`hueSliderOf`, `plotHueSliderOf`,
    `projectHueSlider`) and the setters that keep the rest in line (`setNodeHueRange`, `setNodeInherit`, `setPlotHueRange`, `setPlotInherit`,
    `setProjectHueRange`, `setProjectInherit`). A new arc or chapter takes a hue spread away from its siblings' and a new book or category starts at
    the project's hue; changing a parent, or a node's own range, pulls what is under it back inside its range (a colour already outside its range
    stays until it, or its parent, is changed). A colour is one stored number, a hue in degrees, 0..360 (`theme/bookColors.ts`, mirrored in
    `backend/app/storage/schema.py`; 0 and 360 are both red). Every colour has the same saturation and lightness (the active time zone's own, kept
    readable for the hue). The hue slider (`HueSlider.tsx`, `components/ColorRange.tsx`) is one track in two forms: the project runs the whole 360°
    wheel from 0°; every other level runs its range either side of the parent's hue, with a square button to its left filled with the parent's hue
    that sets the colour to it. Projects saved with earlier schemes are converted once on load, before validation (`hueScheme` 4): plain hues and
    swatches (1), the desaturated and gray/white stops (2) and the darker / base / lighter brightnesses (3; a lighter `361..720` or darker
    `-720..-361` colour becomes its hue). A desaturated hue becomes the same hue, and gray, white and the "of the parent" stops go back to no colour
    of their own (the parent's, or the default). A book has just the one colour. The levels are flat, square panels filled with their colour at the
    accent's saturation (a little less loud) and lightness; what sits inside steps one shade deeper each time. Inside the consoles a book's or a
    chapter's own panel keeps its colours (`BookScope.tsx`), and the Draft's page and the formatted copy sit on the chapter's paper, which follows the
    time of day (see Theming).
  - Plotpoints already placed in the outline are listed **By time** (the Time of their scene, in the book's time system) or **In story** (where they
    sit in the outline): one stored choice (`scriblr.writer.plotOrder`, `writer/plotOrder.tsx`), with a toggle on the Plot's plotline editor and on
    Review's Compare (`orderAssignedPlotpoints`'s `mode`). A book's **preview formatting** (`OutlineNode.previewFormat`, backend `PreviewFormat`:
    font, size, bold/italic, alignment, line spacing, paragraph indent and spacing, all bounded) is edited in the book's editor in the Outline
    (`outline/BookSettings.tsx` `PreviewFormatFields`; the paragraph indent is a whole number of **spaces**, 0 to 16, drawn as that many times the
    width of a space in the book's font: `SPACE_EM`, the same table in `previewFormat.ts` and in the backend, which turns an older book's em indent
    into spaces on read) and applied to the formatted copy as CSS variables (`writer/previewFormat.ts`) and to the exports by the backend.
- **`AUI.tsx`** (`admin/` subfolder) — the Admin panel: one console per section
  (Dashboard, Project Plan, Organizer, Office, Configuration, Resources,
  Instructor, Help), each holding its pages as tiles. The **Office** is seven tiles
  (`admin/office/OfficeTiles.tsx`), each with its parts as tabs in its title bar and a
  picker where it is about one of several things: Site (departments), Department
  (details, roster, teams), Team (Assignment of feedback roles and console support,
  Allotment, Members), Channel (a console's helper-checked feedback: Channel Management),
  Desk (Voting, Toning, Explication of the statements in voting; its Inbox is AUI's own console since SH4), Admin/Helper (training,
  promote, demote, term, helper hours) and User (hire); the parts come from
  `admin/office/StaffPages.tsx` (over `staff.json`) and `StatementPages.tsx`, and parts
  with no data yet say what they will hold. Also real: Configuration > SLA, the
  **Project Plan** (`admin/plan/`: Plan, Timeline and Board, and My work's lists as AUI's Outbox and Inbox, over
  `project-plan.json`), Configuration > Plot, Maps, **Dictionary** (`admin/dictionary/DictionaryConsole.tsx`, R7: the words, found,
  added with their parts of speech in order of likelihood, edited or taken out, saved one at a time; the parts of speech, the phrase types (each
  part's parts of speech and how many times it comes, once, ? or *, and where the phrase stands) and the clause rules (the marks and the words a
  clause begins at), saved together or discarded; a sentence to try them on; the starter set put back; see the `dictionary` API) and **Channels**
  (the channel list, `admin/channels/`), Resources and Instructor; the rest is placeholder text.
- **`HUI.tsx`** (`helper/` subfolder) — a helper side panel: chats (the support
  chats of `/api/support`: a Help tile's Chat tab starts one, the Conversation tile
  answers it; New chat takes the chat that is next by the queues), the **Queue**
  console (a switchboard of console queues by support tier and queue level, and for
  admins each queue's people, chats in progress and waiting users, with the levels
  its channel support set), **Schedule** (helper time on the shared Schedule console:
  next week's hours within the allotment, this week's fixed; the Office's Department
  and Team tiles show everyone's), Settings and Help. The **Inbox**, backed by the API, is the first tab of
  Admin > Office > Desk. Writers send
  feedback from any console's **Help tile** (`components/help/HelpTile.tsx`) as a
  statement: a subject in the channel list, a verb, their words and how they feel
  (a smile, a frown, both or neither). The Inbox's **Check** confirms or corrects
  each message's subject and verb, sets its tone and checks it; checked messages
  with the same subject and verb are one statement, voted on (advice only) and
  corrected in Admin > Office, then accepted or vetoed by the planner. Staff ask the
  writer questions (answered in the Help tile or under User > Dashboard >
  Notifications) and leave each other comments. Access is four roles per console
  (Checker, Voter, Channel manager, Planner) set in Admin > Office > Team > Assignment; staff
  never see the writer's name. See `backend/app/storage/feedback.py` for the rules and
  `feedback/` for the shared pieces.
- **`RUI.tsx`** / **`UUI.tsx`** — Reader and Home/Dashboard-shaped views
  under the same new mode-switching `App.tsx` shell.

## Known stale docs

`docs/data-model.md` describes the **pre-consolidation** multi-file-per-
project storage layout (separate `index.json`, `outline/tree.json`,
`brainstorm/plot.json`, per-moment draft files, per-moment revision files)
and a 5-level outline / 3-level plot hierarchy. Both are superseded by the
single-`project.json` design and the 7-level outline / 4-level plot
hierarchy documented under [Backend design](#backend-design) above. It's
kept in place for its historical rationale (why shard granularity was
originally chosen per data type), not as a current reference.

## Development

Backend:

```bash
cd backend
python -m venv .venv
./.venv/Scripts/pip install -e ".[dev]"
./.venv/Scripts/python -m uvicorn app.main:app --reload --port 8000
```

Frontend:

```bash
cd frontend
npm install
npm run dev
```

Backend tests:

```bash
cd backend
./.venv/Scripts/python -m pytest
```

Frontend tests:

```bash
cd frontend
npm test                    # one-shot run of everything (what CI runs)
npm run test:watch
npm run test:design-system   # just the design system's tests: tokens, contrast, the generated docs' freshness, the page
```

**Dependencies.** `backend/requirements.lock` pins the exact versions the backend is built and tested with (what CI installs:
`pip install -r requirements.lock`, then `pip install -e . --no-deps`); `pyproject.toml` keeps the ranges. To refresh it, make a new
virtual environment, run `pip install -e ".[dev]"`, test, and keep `pip freeze --exclude-editable`. The frontend and the shell pin
theirs in `package-lock.json`. CI runs `npm audit` and `pip-audit` on what ships, weekly and on every push, as an advisory job (it
reports and does not fail the build).

**Releasing.** `scripts/release.ps1` runs the whole chain from a checkout: the three versions must agree (`-Version 0.2.0` sets
them), then ruff, pytest, `tsc`, eslint and vitest, the frontend build, PyInstaller, electron-builder, and a smoke check of the
packaged backend (started on a free port against a scratch data folder: health, the shelves' overview, a deep route, a refused bad
id, and no process left behind), then an end-to-end check of the packaged app itself (`electron/e2e/smoke.mjs`, `npm run e2e` in `electron/`:
Playwright launches `Scriblr.exe` against a scratch folder and checks its window, a project on the shelves after a reload, the
single-instance lock, and that quitting leaves no backend process). `-SkipTests`, `-SkipBuild`, `-SkipSmoke` and `-SkipE2E` leave a step out.

## Running the desktop app

`electron/main.js` opens Scriblr in a native window via
[Electron](https://www.electronjs.org/), spawning the FastAPI backend as a
subprocess (`backend/server_main.py` in dev, or its PyInstaller-built
executable once packaged) and pointing the window at it, the same way a
browser tab would.

**Dev mode** — live-reloading frontend, run from source:

```bash
# terminal 1
cd frontend && npm run dev

# terminal 2
cd electron
npm install
npm start
```

Electron itself starts the backend (using `backend/.venv`, so
`./.venv/Scripts/pip install -e ".[dev]"` must already have been run once)
and points its window at the Vite dev server.

**Prod mode, run from source** — same window, but the backend serves the
built frontend itself (no Node/Vite needed at runtime once built):

```bash
cd frontend && npm run build
cd ../electron
npm run start:prod
```

**Packaged build** — a single distributable installer with no Python or
Node install required on the target machine:

```bash
cd frontend && npm run build

cd ../backend
./.venv/Scripts/pip install -e ".[dev]"
./.venv/Scripts/python -m PyInstaller scriblr.spec --noconfirm

cd ../electron
npm install
npm run dist
```

The PyInstaller step produces the headless backend helper as a **one-dir** build
(`backend/dist/scriblr-backend/`: the exe and an `_internal/` folder, started in under a
second; a one-file exe re-extracted itself to `%TEMP%` on every launch); `electron-builder`
(the last step) copies that folder whole to `resources/backend/` (`extraResources`), keeps
only the `en-US` Chromium locale, and bundles it alongside Electron itself into `electron/dist/`, producing an
NSIS installer (icon included, from `backend/icon.ico` — regenerate with
`./.venv/Scripts/python scripts/generate_icon.py` if the design ever
changes, a build-time-only tool needing Pillow). Closing the window shuts
the backend down cleanly (`taskkill /T`); no process is left running. Only one Scriblr runs at a time
(`requestSingleInstanceLock`); a second launch brings the first window forward. The backend's output goes to `<userData>/logs/backend.log`; if it does not answer within 60 s the app shows an
error with that path instead of a blank window, and a small "Starting…" window covers a slow start. Project data is
stored per-OS under the standard app-data directory (`%APPDATA%\Scriblr`
on Windows), independent of wherever the app is installed, so
rebuilding/reinstalling never touches existing projects.

> **Note:** `electron-builder` fetches a small Windows/macOS/Linux signing
> toolchain (`winCodeSign`) that contains symlinked files, and unpacking it
> requires the ability to create symlinks. On a stock Windows account
> without [Developer Mode](https://learn.microsoft.com/windows/apps/get-started/enable-your-device-for-development)
> enabled, `npm run dist` will fail with `Cannot create symbolic link: A
> required privilege is not held by the client`. Either enable Developer
> Mode once (Settings → Privacy & Security → For developers) or run the
> command from an elevated (Administrator) terminal. With Developer Mode on,
> `npm run dist` produces `electron/dist/Scriblr Setup <version>.exe`, a
> per-user NSIS installer (no admin rights needed to run it) — verified by a
> real silent install/launch/uninstall (`Scriblr Setup 0.1.0.exe /S`, then
> `"Uninstall Scriblr.exe" /S`), which spawns the bundled
> `scriblr-backend.exe` on a fresh dynamic port exactly like the dev-mode
> and shortcut launches do.
>
> The installer is built with electron-builder 26 (its NSIS tools are newer than 24's). Under 24.13 the installer crashed at start (an access
> violation in NSIS's `System.dll`) on Windows 11 build 26200 (25H2), with or without `/S`; the 26.x one installs and runs natively there. If an
> installer ever crashes like that again, `$env:__COMPAT_LAYER = 'WIN7RTM'` for that one process gets it through while the tools are updated.

**Desktop shortcut** — works today even without a full `electron-builder`
package, by launching Electron directly against `electron/` in prod mode
(`--prod`). Create or refresh it with:

```powershell
# Run from the repository root (the folder holding backend, electron and frontend).
$desktop = [Environment]::GetFolderPath('Desktop')
$appDir = (Resolve-Path .\electron).Path
$electronExe = Join-Path $appDir 'node_modules\electron\dist\electron.exe'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut((Join-Path $desktop 'Scriblr.lnk'))
$shortcut.TargetPath = $electronExe
$shortcut.Arguments = "`"$appDir`" --prod"
$shortcut.WorkingDirectory = $appDir
$shortcut.IconLocation = (Resolve-Path .\backend\icon.ico).Path
$shortcut.Description = 'Scriblr - offline writing app'
$shortcut.Save()
```

Requires `frontend/dist` to already be built (`cd frontend && npm run
build`) and `electron/node_modules` installed (`cd electron && npm
install`) at least once; rebuild the frontend after future changes for the
shortcut to pick them up.

Every launch that isn't dev mode (this shortcut, `npm run start:prod`, and
the eventual packaged app) gives its backend a **fresh, dynamically-picked
free port** each time, instead of a fixed one — Electron finds a free port
before spawning the backend and only that instance uses it. This is what
eliminates the "port already in use" / stale-process class of error this
project ran into repeatedly during development: the shortcut's server can
never collide with a dev server (or a leftover process) someone left bound
to the fixed dev port 8000, because it never tries to use that port.
