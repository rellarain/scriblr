# Scriblr roadmap

The plan for building Scriblr, phase by phase. It is a living document: add items, details and tasks to their phase as they come up, and note each change in the changelog at the end. The feature inventory (every interface, console and tile, with what each holds) is [`frontend/src/scrilbrPlan.md`](../frontend/src/scrilbrPlan.md).

## How versions are defined

- **Version 1** of an interface is what it needs to be completely built out. Its requirements are reviewed in a multiphase interview, one interface at a time, before or during its phase.
- **Version 2 and 3** are defined by the improvements to its consoles, tiles and functionality that are found after the previous version's release.

## Terms

| Shorthand | Interface |
|---|---|
| WUI | Writer UI |
| RUI | Reader UI |
| VUI | Visitor UI (the base layer behind the page) |
| LUI | Learning UI |
| UUI | User UI |
| AUI | Admin UI |
| HUI | Helper UI |
| TUI | Translator UI |

An **interface** is a collection of consoles for one type of user; a **console** is a general activity type within an interface; a **tile** is a specific activity type within a console.

## Phases

| Interface | Phase 1 | Phase 2 | Phase 3 |
|---|---|---|---|
| WUI | v1 | v2 | v3 |
| UUI | v1 | v2 | v3 |
| VUI | v1 | v2 | v3 |
| HUI | v1 | v2 | v3 |
| AUI | v1 | v2 | v3 |
| RUI | | v1 | v2 |
| LUI | | v1 | v2 |
| TUI | | | v1 |

RUI and LUI already have early builds; phase 2 completes their version 1.

### Phase 1: the core interfaces, version 1

WUI, UUI, VUI, HUI and AUI completely built out with their version 1 functionality. What each one includes is in its requirements: [WUI](requirements/wui-v1.md), [UUI](requirements/uui-v1.md), [VUI](requirements/vui-v1.md), [HUI](requirements/hui-v1.md), [AUI](requirements/aui-v1.md).

**How it runs**: interface by interface, each finished before the next: WUI, UUI, VUI, HUI, AUI. For each one:
1. its interview round settles the open questions in its requirements;
2. a **mockup** (a Design artifact) of its new and changed consoles and tiles, approved before any code;
3. the build, in slices, each committed with its tests and checked live on scratch data;
4. the full suites, then a push.

**Rules for every phase 1 interface**:
- **No placeholders.** Every console and tile works end to end, or is moved to a later phase by name and hidden behind one `V2_FEATURES` switch (its code stays).
- **Accounts are local.** Welcome, Registration, Login, Account and Subscription work on this machine: a local account with a password or a passkey; plans shown, not charged. Phase 4 connects real accounts and payment.
- **UUI before VUI.** UUI adds the local account record its Profile and Subscription need; VUI builds Registration and Login on it.
- **Admin levels map onto the roles that exist**: Site/System is the owner and admins with site rights, Department is director, Team is manager, Support is channel support.
- **Every tile and console takes the hue of what it belongs to**: the project's on the Project level, the book's in the Outline, the chapter's in the Draft (a series', an arc's or a plot category's where it applies), from the level-scoped tokens, never one fixed colour (the user, approving the WUI mockup).

Tasks:
- [x] Version 1 interviews: WUI (four rounds) and the phase 1 round for UUI, VUI, HUI and AUI.
- [ ] Each interface's own round, before its mockup: UUI, VUI, HUI, AUI (their open questions are in their requirements).

WUI (mockup first):
- [x] Take Dash > Readers, Project > Items and Outline > Publish out of v1 behind the `V2_FEATURES` switch (they return in WUI v2), with what only works with them: the chapter's Publish and published versions, For readers, the Footnote tool's content flags, item links and carried items.
- [x] Seven flag kinds: Review, Add, Remove, Merge, Change, Simplify, Expand; Edit becomes Change and Delete becomes Remove. A Merge can name the second passage, picked on the page.
- [x] Export: PDF with full Unicode, EPUB and JSON, for a project, a book or a chapter.
- [x] Paragraph and Sentence tools: move, split and join paragraphs (pinned plotpoints follow); style aids for long sentences, repeated words and readability, each on or off.
- [x] Revision passes in the project's schedule, each with its own goals, across all the project's books and chapters; their open flags in the backlog.
- [x] Book goals with or without dates, and estimates from the writer's activity of how long the rest will take; the timeline follows them where there are no dates.
- [x] Outline templates, the writer's own: save a book's or a chapter's outline shape and start a new one from it.
- [x] The Scratchpad converts a note into an outline node, a plotpoint, draft text or a revision flag.
- [x] Project > History as one timeline (activity, outline and plot snapshots, chapter revisions) with restore where allowed.
- [ ] Items back in v1, improved, from the interview of 2026-12-04 (`wui-v1.md`, Items), mockup first; before the character creator's C2, whose library brings the item pictures:
  - [x] I0 Record and the mockup: the decisions written down; the mockup approved before code.
  - [x] I1 Items back on, and the new model: Project > Items, the *Link to…* picker and carried items leave `V2_FEATURES`; a holding names one or more characters, a place, another item (it moves with its container) or nobody, with an amount; an item's states from a chapter or scene on; kinds from a list the admin keeps (the eight of today to start).
  - [x] I2 Items near writing: a scene's items in the Outline, the Draft's list of the chapter's items and item names linked in the text, a character's carried items (with what is inside), a place's items on Maps.
  - [x] I3 Hand-overs (give, drop, lose, find, put in, take out, split an amount) as one action, and quick add (type a name to make an item where it is needed).
  - [x] I4 Spotted in the draft: items named in a chapter's scenes that no holding places there, listed to record.
- [ ] The character creator, rebuilt from the interview of 2026-12-04 (`wui-v1.md`, The character creator), mockup first; it replaces the character designer of slice 9 (9a–9f-5 built, 9f-6 mocked up), which was dropped and deleted:
  - [x] C0 Record and remove: the decisions written down; the old Designer, the writers' mannequin figures, their model copies, seeds, scripts and tests deleted; the portrait builder kept for now as the starter set's source.
  - [x] C1 The mockup: the flat look; the writer's creator (tiles, swatches, sliders, the inventory list, the written description); looks through the story; poses and expressions; the admin's editor. Approved on 2026-12-04, with Items brought back for the inventory.
  - [ ] C2 The base body, the library and the renderer: one stretchable base body (joints, face landmarks, width stations), parts with pins, palettes, poses and expressions in a seeded library; a pure renderer for the figure and its portrait crop; the starter set drawn from the portrait builder; item pictures and the starter items.
    - [x] C2a The library and the renderer: the library's format (one base body with its width stations, joints and face landmarks; parts as shapes in a body area's frame, with a colour slot, a base or shadow tone and pins to another area or a landmark; palettes; poses as joint angles; expressions as landmark moves), kept app-level and seeded (`GET /api/character-library`); a pure renderer from a look to flat SVG shapes, the figure and its portrait crop; the bare body as its first parts.
    - [x] C2b The face and hair of the starter set, from the portrait builder: head shapes, ears, eyes, brows, noses, mouths, marks, facial hair and hairstyles as parts, taken from the portrait's own drawings by a converter (`scripts/creator-seed/fromPortrait.ts`); the 6 poses as data. The 8 expressions moved to C5, with the landmark pins the eyes, brows and mouths need to follow them.
    - [x] C2c The clothes and accessories of the starter set, from the C1 prototype: tops, trousers, skirts, dresses, jackets, shoes, belts, scarves, glasses and bags, layered, following the body (`creator/starterClothes.ts`; a shape may name its own area, so a garment is one part on the torso, the arms and the legs).
    - [x] C2d Item pictures: the admin's item pictures (shapes with a colour slot, as tiles), an item's picture and colour in Items and wherever items are listed, and the starter items Claude draws.
      - [x] C2d-a The item pictures in the library: shapes on a square in the item's colour or a fixed one, with a kind and the colours offered (`items` of `/api/character-library`); a pure renderer and `ItemArt`; the starter pictures (the 22 of the Items mockup and 13 common things), drawn in `scripts/creator-seed/itemArt.ts` and written by `npm run creator-items`.
      - [x] C2d-b An item's picture and colour (and a state's), picked from tiles by kind and swatches in the open item, drawn in the library, the item, its states, inventories and the lists near writing, as the Items mockup has them.
  - [x] C3 The writer's creator in the Look section (was Portrait): tiles and sliders, looks per story point, the written description and the look diff; the new look drawn everywhere; the old portraits dropped; the inventory beside the picture, edited there, and worn items tied to accessories and garments.
    - [x] C3a The look on each character (`creatorLook` on the character and its states) and the creator in the Look section, as the C1 mockup has it: the stage (the whole figure, the portrait cropped from it, the inventory, the pose and a roll of the dice) and four tabs (Body: presets and sliders; Face; Hair and colours; Clothes and accessories) of picture tiles and swatches; a garment's own colour; a character whose look is not made starts from the look its portrait becomes; the look drawn everywhere a character is shown.
    - [x] C3b Looks per story point: Look at a point and Capture (a state's look), the written description of a look (`describeLook`) in Appearance and under the stage, and what changed between two looks (`lookDiff`) in the Story and Compare.
    - [x] C3c The old portraits dropped: the reader's cards and the sheet from the look; `CharacterPortrait`, the portrait builder (`portrait/`) and its seed converter removed (the starter set kept as data), and a character with only a portrait given the look it becomes.
    - [x] C3d Worn items: an item of the inventory tied to an accessory or a garment the look wears.
  - [ ] C4 The admin's editor (the Designer console back): draw a part on the base body, its colour slot and shadow shape, pins by part and by point, its tile, publish; draw items and keep the list of item kinds.
    - [x] C4a The Designer console back with its Parts tile, as the C1 board has it: the admin's changes kept over the starter set (published, and a draft over that; `character-library-edits.json`), the library by group and category with each part's state, the part on the grey base body with its widths, joints and points, and its name, category, layer, colour slot, shadow shapes, pinning, fit on other bodies and writers' tile; new, duplicate, take out; publish one part or all, put back.
    - [x] C4b Drawing: draw a shape on the base body (points, corners, the area it is drawn in), move and delete points and shapes, shadow shapes with names, mirror.
    - [x] C4c Pinning: pin chosen points to another area or a face landmark, and unpin them.
    - [ ] C4d Items and kinds (mockup first): draw item pictures on their square, with their colours and kind, and keep the list of item kinds.
  - [ ] C5 Poses and expressions: drag the joints, move the landmarks; the 8 expressions of the starter set as landmark moves, with its eyes, brows and mouths pinned to the landmarks (weighted, so a lid or a brow bends rather than slides); the 6 poses and 8 expressions picked from tiles.
  - [ ] Later: the character sheet with the picture; heads in scenes at the look for that point.
- [ ] Finish Maps: shapes only with biome hues; lock the environment layer; places over time; routes and travel; story links; generated maps.

UUI (mockup first):
- [ ] The local account record (account details, plan) that Profile, Subscription and VUI use.
- [ ] Dashboard > Activity Log: every role's activity by day, with a role filter.
- [ ] Dashboard > Schedule: one calendar of every role, all editable; HUI's Workweek and Workday fold into it.
- [ ] Account > Profile: account details and an author profile (pen name, bio, links).
- [ ] Account > Subscription: the local plan flow, no charge.
- [ ] Account > Portfolio: books and their progress, and learning progress.

VUI (mockup first):
- [ ] Welcome: Writer Services and Reader Services, with plans, the training curriculum and live read-only demos on sample data.
- [ ] Registration: reader and writer registration, a plan (no charge), and the local account.
- [ ] Login: password and passkey, and getting back in to a forgotten account or password.

HUI (mockup first):
- [ ] The work and break meters and the Break button in HUI's band, for everyone with helper time.
- [ ] Chat > User: the user and their context (profile, current project, book and words, earlier chats, feedback).
- [ ] The Dispatch console for leads: live helper status by department and queue, moving helpers between queues, performance.

AUI (mockup first):
- [ ] Name the admin levels in AUI (Site/System, Department, Team, Support) and add what is missing.
- [ ] Dashboard > Notifications: requests (applications, schedule changes, promotions).
- [ ] Office > Desk: the action items (plan items due or late, escalated chats, staff requests to act on).
- [ ] Office: build every "soon" tab: site, department and queue and resource analytics; team and person performance; person activity and flags; user engagement and learning; team applications.
- [ ] Configuration > Overview: site-wide settings (app name, default theme, later-version switches) and a summary of each Configuration page.
- [ ] Hide the Organizer console in phase 1 (Bookclub Management moves to phase 2).

Done:
- [x] Header: one container for the interface toggles (AUI, HUI | WUI, RUI, LUI) beside the sky toggle.
- [x] The band under the header for the side interfaces' mini forms, in place of the 40px side divider: HUI's Queue, chats, New chat, Outbox and Settings; AUI's work and break meters.
- [x] AUI: the Inbox (Check and Verbs) as a tab of the Office's Desk.
- [x] HUI: the Outbox, where feedback confirmed in a chat is completed and sent to the Office Inbox.
- [x] AUI: four modes by resizing (mini, small, medium, max), and the work and break meters, with the break allowance on Configuration > SLA.

Follow-ups:
- [ ] The help channel is still named "Training". Its id comes from its name, so renaming it needs an explicit id plus a migration that renames the node by id.
- [ ] The Checker role is still kept on the Helper › Inbox channel node (`helper/inbox`) after the Inbox moved to the Office: the same id-and-migration change.

### Phase 2: RUI, LUI, and version 2

- RUI and LUI completely built out with their version 1 functionality.
- Version 2 of WUI, UUI, VUI, HUI and AUI.
- WUI v2 so far: Dash > Readers, with real readers from RUI; Outline > Publish, with RUI. (Project > Items came back in v1 on 2026-12-04.)
- LUI includes UUI's Learning console.
- AUI v2 so far: Organizer > Bookclub Management, with RUI's bookclubs.

### Phase 3: TUI, and version 2 and 3

- TUI (the Translator UI) built out with its version 1 functionality.
- Version 2 of RUI and LUI.
- Version 3 of WUI, UUI, VUI, HUI and AUI.
- VUI: the Translator preview on Welcome, with TUI (to confirm in the VUI round).

### Phase 4: release

- Deployment and releasing Scriblr to other users, with subscriptions.
- Real accounts and payment in place of phase 1's local accounts and plans.
- VUI: Service Reviews on Welcome, once there are real users (to confirm in the VUI round).

### Phase 5: phones and working together

- Phone apps.
- Users working together.

More items will be added.

## Changelog

- 2026-11-26: First version: the five phases, the version rule, and the phase 1 tasks for the header and the side interfaces.
- 2026-11-26: The header container, the band, the Office Inbox, the HUI Outbox, and AUI's modes and meters are done.
- 2026-11-26: WUI v1 interview round 1 (the bar and the Dash): requirements in `requirements/wui-v1.md`.
- 2026-11-26: WUI v1 interview round 2 (the Project level): outline templates, revision passes, Maps and Characters finished, Items to v2.
- 2026-11-26: WUI v1 interview round 3: what finishing Characters means, book goals with or without dates and estimates, Publish to v2.
- 2026-11-26: WUI v1 interview round 4: Maps tools, seven flag kinds, export formats, paragraph and sentence tools. The WUI interview is done.
- 2026-11-26: The phase 1 plan: requirements for UUI, VUI, HUI and AUI; build order (interface by interface, a mockup before each one's code); local accounts; admin levels; items moved to phases 2, 3 and 4.
- 2026-11-26: The WUI v1 mockup is approved; every tile takes its own scope's hue. WUI slice 1: the `V2_FEATURES` switch and the seven flag kinds.
- 2026-11-26: WUI slice 2: export. A project, a book or a chapter as a PDF (any script, in bundled Noto fonts; open revision flags in the margin when asked), an EPUB or JSON, from the Preview's new Export tool. The Preview's buttons and selects now read on the day and the night page.
- 2026-11-26: WUI slice 3: paragraph tools (up, down, to another moment of the book, split, join; a plotpoint can be pinned to a paragraph, and pins, footnotes, reactions and revision flags go with it) and style aids (long sentences, repeated words, reading level).
- 2026-11-27: WUI slice 4: revision passes. The project's Schedule console has a Revision passes tile (each pass's kinds of flag, dates and goals: resolve its flags, cut or add words, read every chapter in the Preview), and a running pass's open flags are a group in the Backlog.
- 2026-11-27: WUI slice 5: book goals. Book details has a book's goals for its words, chapters, scenes and moments, without dates (how long the rest would take at the writer's usual pace, from their last eight weeks) or with deadlines for the book and each arc (the pace each needs, whether it is within reach), and a timeline of the arcs at that pace.
- 2026-11-27: WUI slice 6: outline templates. Save a book's or a chapter's outline shape (titles and summaries if wanted, never the draft) as a template of your own, start a new book or chapter from one, and keep them in the Project level's new Templates tab.
- 2026-11-27: WUI slice 7: Scratchpad conversions. A note becomes an outline node, a plotpoint, draft text or a revision flag in any project, and is kept marked with what it became or goes; draft text for a chapter open in the Draft goes into that draft as typed text.
- 2026-11-27: WUI slice 8: History. The Project level's History tab is the project's history as one timeline by day (the writing in sittings, the outline's and the plot's snapshots, every chapter's revisions, the flags added and resolved), kept by kind, by book and by words searched for; a revision compares with the chapter now, and the outline, the plot or a chapter can be put back as it was (a chapter open in the Draft saves first and reads it again after).
- 2026-11-27: Character designer interview. WUI slice 9 becomes a rebuild of the character designer, before Maps, in nine sub-slices with a mockup first: start from a body on a proportion guide, better drawing, one outline and joint caps, smooth bends and drag to pose, eight angles, variation, faces, the writers' designer (copies only) and a new starter model. The Designer's switched-off tools come back with it instead of in AUI v1.
- 2026-11-27: WUI slice 9a, outlines per edge. A shape's outline can leave out any of its edges: select an edge and turn its outline off or on in Look, or set every edge or none; a twin is outlined as its original is, and points added or joined keep their edges' outline. The character designer mockup (the human form) is approved.
- 2026-11-27: WUI slice 9a done. New model starts from one of six bodies (the approved mockup's average man and woman, athletic man, heavier man and woman, older woman: their right side the twin of their left, their outline along the silhouette) or a blank canvas; a model has a proportion guide (a line every head, named lines) that is drawn as a layer and snapped to, set in the Overview; the Body part menu adds a head, a torso, an arm, a hand, a leg, a foot, an eye, an ear, a nose, a mouth or a lock of hair made to the guide.
- 2026-11-28: WUI slice 9b done. The shape editor's Outline section smooths the selected point or every point and simplifies an outline to fewer points, saying how far it strays; Combine merges another shape into the selected one, cuts one out of it (a hole through the paint when it lies wholly inside) or splits it along a line laid on the canvas, each edge keeping its outline; a picture to trace lies under the canvas, faded and locked, fitted to the guide, kept beside the draft and never published.
- 2026-11-28: WUI slice 9c done. Shapes can be put in join sets (and in other sets from behind); with the model's joins on, each set is drawn as one outline round its parts, so where they overlap no line shows however they are posed. A group with a pivot can have a joint cap, a circle at the joint as wide as the limb, so a limb turned a long way shows no notch. The body templates start with the joins on (the body, the head) and caps at the elbows and knees; exporting a figure now draws outlines per edge.
- 2026-11-28: WUI slice 9d, posing. A twin takes its original's pivot points with turns of its own, so the two sides pose apart; a pivot point can be named, stand for a joint of the body and take its measured limits, set for men or women, a child, an adult or an elder, or hypermobile; the Overview lists every joint's limits and has the Pose section (drag to pose, what holds still, reset, saved poses). The body templates are rigged (pivot points at the waist, neck, head, shoulders, elbows, wrists, hips, knees and ankles, the pelvis anchored, hands, feet, elbows, knees and head posable), and their arms are a join set of their own so an arm in front of the body shows.
- 2026-11-28: WUI slice 9d done (smooth bends). Skin weights follow a figure posed at its pivot points; the Skin weights tool is back in the shape editor, its Try the bend turning the pivot point between the two parts; joint caps are drawn where the figure is posed; a shoulder's blade can follow the arm (past 30° it takes a third of the turn, so a raised arm lifts the shoulder). The body templates' elbows are skinned and their shoulder blades follow.
- 2026-11-28: WUI slice 9e done. The shape editor turns: the view bar's front, back and angle are back, the Overview's Angles section shows the figure from every 45° and turns the canvas there, and a shape or object has its Turning section; turned, the tools that work on the front outline step aside and posing waits for the front. The body templates are drawn at the sides from the mockup's side view, so the ¾ views blend between the front and the side.
- 2026-11-28: WUI slice 9f split into five parts; 9f-1 done. A model started from a body has body sliders: body keys read from the six measured bodies (masc. to fem., fat and where it sits, muscle, age, height, legs, bust and six regions), baked in before the solver so the pivots and joints follow the body; the Overview's Body section blends up to three bodies and holds each slider to the band of the measured people unless the ranges are unlocked.
- 2026-11-28: WUI slice 9f-2 done. Under the Body section, the Measurements section gives the test character's body in cm as a fashion designer takes it (girths from the front width and the side depth at the guide's levels, lengths between them) and its FFIT shape class; a measurement with a body slider can be typed to move the slider there. The region sliders reach twice as far.
- 2026-11-28: WUI slice 9f-3 done (forms), from the interview of the same day. An axis is a blend (its forms move the base's points: they mix with an amount, follow the body sliders and turn with the head) or a swap (each form drawn freely, owning shapes of its own, one at a time). The shape editor has a Forms tab beside Look, the canvas draws the chosen form with the base dashed and the rest dimmed (front and side), and the Overview chooses the test character's forms with a lock on each row and one Roll with Roll back. The body templates carry starter eye, brow, nose and mouth forms; the Body part menu has Hairstyles (Crop, Bob, Long, Curls, a back and a front layer). Carry is automatic; a shape is in one swap axis at most.
- 2026-11-30: WUI slice 9f-5 done (clothes), from the interview of the same day. The tool bar's Garment menu drafts any of 23 templates on the body (its outline cut at the guide's levels and let out by the ease, the layers under it and the cloth), from the front and the side, as one object in a Clothes group whose points follow the body's bones and whose hems hang; turned, a garment keeps over the body part it follows. A garment's Look tab sets its layer, fit and ease, fabric, folds and angle, and refits it with what is worn over it. Folds are placed by cause from the garment as drawn (bends, hanging, pulls, gathers) and can be kept, moved or deleted. The Overview's Outfit section wears the garments by layer with a lock per row and keeps named outfits; Roll rolls them. The measurements add the waist length, the bust point and the width across the back.
- 2026-11-29: WUI slice 9f-4 done (colour palettes), from the interview of the same day. New models and the body templates have the genres Realistic, Fantasy and Sci-fi and eight slots: the skin is the ten Monk tones, each cool, neutral or warm (an undertone the slot sets), with fantasy skins and a chrome Roll takes now and then; hair has dyes, drawn by a chance per genre over a natural colour the eyebrows keep; the clothes have an accent, rolled with them as a related, complementary or neutral-plus-one scheme and drawn at the step of its ramp nearest their lightness. Every chosen colour has a ramp its tones and shading come from. The shape editor's Overview chooses the colours (a row per slot with a lock) above one Roll for the forms and the colours; the Colour tab beside Look and Forms makes the palettes and paints the selection. An older model's genres are brought up to date on request (Fiction becomes Realistic, Non-fiction goes).
- 2026-12-04: Angles switched off: front view only, by the user's wish. The Designer has no back view, angle select, Angles or Turning sections, the form band no Side and a garment no Turning; new garments are drafted with no side keys. On the writers' side the figure editor's View group, the Turn slider and the angle selects in the Story section are hidden, and every figure and scene look is drawn from the front. Saved angles and outlines are kept, behind `FIGURE_ANGLES` in `designerFeatures.ts`.
- 2026-12-04: WUI slice 9f-6 added (light, line and skin), from the realism review and the interview of the same day: shading in hard-edged base, shadow and reflected-light tones from a per-model light, no outline, cast shadows only where a part is in front, the biceps kept off the torso's edge, drawn face accents, blush zones and folds as shadow shapes. A mockup comes first.
- 2026-12-04: The character designer was dropped: the user found it "completely wrong" and asked to start over. A five-round interview set out a simpler character creator (the admin builds parts in a simple editor on one stretchable body, writers pick from tiles and a few sliders, flat style with one shadow tone, front only, looks through the story, 6 poses and 8 expressions), recorded in `wui-v1.md` as slices C0 to C5. C0 done: the old Designer, the writers' mannequin figures and their model copies, the body templates and the basic model, their scripts and tests were deleted (project file format 9: the first save of an older file leaves the figures out, the old file kept beside it). The portrait builder stays as the starter set's source until C3. Slice 9's items (9a–9f-5 built, 9f-6, 9g–9i) are replaced.
- 2026-12-04: The character creator's mockup (C1) was approved on its own canvas page. Its open question, the inventory, brought Items back in v1: a four-round interview (`wui-v1.md`, Items) settled pictures drawn by the admin and picked from tiles with a colour, kinds the admin keeps, states over the story, holdings by several characters, a place or another item, with amounts, lists in scenes, the Draft, characters' stories and maps, hand-overs, quick add, starter items drawn by Claude, worn items tied to accessories, and items spotted in the draft. Slices I0 to I4 come before C2; the item pictures come with C2 to C4.
- 2026-12-04: Items slice I1 done: Project > Items, the *Link to…* picker and a character's carried items are on in v1. A holding names one or more characters together, a place, another item (what is inside goes wherever it goes) or nobody known; a counted item keeps an amount per set of holders, so it can be shared out; an item's states hold from a chapter or scene on; the kinds come from the admin's list (`/api/item-kinds`, the starting eight until the admin keeps one). The library shows who has each item at a chosen point. Project file format 10: an older holding's one holder is read into the list, the old file kept beside it.
- 2026-12-04: Items slice I2 done: items near writing. An item is in a scene when a character tagged in it has it there (also inside something they carry), when it is kept at the scene's place, or when it changes hands there. The Outline's open scene card lists its items and a folded one counts them; the Draft has an Items tile beside the draft (the chapter's items, who has them and the scenes they are in), and an item's name in the text is marked with a dotted line in the accent, a click on it showing its card (kind, who has it there, Open in Items). A character's carried items show how many and what is inside; a place on Maps lists the items kept there at the map's point of the story, with a badge on the canvas. Open in Items brings up Project > Items from any level (`levels/levelNav.ts`).
- 2026-12-04: Items slice I3 done: hand-overs as one action and quick add. A character's Inventory (under Story, at a chosen point, the last scene they are in to start with) gives (to characters, or a share of a counted item), drops at the scene's place, loses, puts into another item and takes out, each as holdings added from that point, with Undo; the Draft's item card hands an item over from the moment's scene. Typing a name under an inventory, a scene's items in the Outline or the Draft's Items tile takes an item from the library or makes a new one there. Writes from outside the Items console save its waiting edits first and update what it shows (`itemWrites.ts`).
- 2026-12-04: Items slice I4 done: names spotted in the draft. An item named in a scene's text that no holding places there is marked in the text (an alert bar under its dotted line), listed under the Draft's Items tile as Mentioned here, not recorded (who has it, from when, Record or Not this item, with Undo) and counted on the Outline's folded scene card (*1 to record*). A word set aside is kept on the item (`setAside`, the scenes where it is not this item). Items I0 to I4 are done; the character creator's C2 follows.
- 2026-12-04: C2 split into C2a (the library's format, its seeded store and the renderer, with the bare body), C2b (face and hair from the portrait builder, poses and expressions), C2c (clothes and accessories) and C2d (item pictures and starter items), each pushed when green.
- 2026-12-04: C2a done: the character creator's library and renderer. The library (app-level, `GET /api/character-library`, seeded from `app/seed/character_library.json`, written by `npm run creator-seed` from `creator/starterSet.ts`) holds one base body (the head's frame, the body below the chin, widths down the torso and along the limbs, the shoulder and hip joints, the face's landmarks), parts as shapes in a body area's frame (a colour slot, a base or shadow tone, a layer, a side, pins to another area or a landmark), palettes, poses and expressions. The pure renderer (`creator/render.ts`) stretches the body by the age, height, build and width sliders, poses it, draws each part through its area's frame and gives the figure and its portrait crop; `CreatorArt` draws them. The starter set has the bare body (neck, torso, arms, hands, legs, feet, shadows tapering on the right of the picture) and a plain head.
- 2026-12-04: C2b done: the face and hair of the character creator's starter set, taken from the portrait builder. A converter (`scripts/creator-seed/fromPortrait.ts`, `npm run creator-portrait`) draws each portrait option with the portrait's own code, turns its paths into points in the head's frame (sharp turns kept as corners, points put back wherever the creator's smooth outline would stray) and puts each colour in a slot with the flat style's two tones (what a colour follows is found by drawing again with each input changed). 143 parts in `creator/starterFace.json`: 13 head shapes, 12 ears, 14 eyes, 12 brows, 14 noses, 13 mouths, 13 kinds of facial hair, 7 marks and 45 hairstyles (long hair drawn whole, below the portrait's tile). The six poses of the C1 prototype as joint angles and reaches; a look that names no face part has a whole face. The 8 expressions moved to C5, which designs the landmark pins they need. The server's list reader no longer drops a shape that shares a slot with another (it deduplicated by slot, meant for palettes), and a part may hold 400 shapes (a hairstyle of braids). The seed is version 2.
- 2026-12-04: C2c done: the clothes and accessories of the character creator's starter set, drawn as the C1 prototype drew them on the base body (`creator/starterClothes.ts`, measured with `creator/starterGeo.ts`, which the bare body now shares): 12 tops, 10 bottoms (6 trousers and shorts, 4 skirts), 6 dresses, 6 jackets and coats, 4 pairs of shoes and 5 accessories (belt, scarf, shoulder bag, round and square glasses). A shape may now name its own area (`area` on a shape, kept by the server when it is a body area), so a garment is one part with shapes on the torso, the arms and the legs; a paired garment's torso shapes are its right half, mirrored. Garments layer over the bare body (sleeves over the arms' shadows and under the hands, trouser legs over the legs', boots over trousers) and follow the sliders and the poses. The seed is version 3.
- 2026-12-04: C2d split into C2d-a (the item pictures in the creator's library) and C2d-b (an item's picture and colour in Items and the lists). C2d-a done: the library holds item pictures (`items`: shapes on a square, each the item's colour or a fixed colour, base or shadow; a kind from the admin's item kinds; the colours a writer picks from), served at `/api/character-library` and repaired, never refused, by the server. `creator/renderItem.ts` and `ItemArt` draw them; 35 starter pictures in `creator/starterItems.json` (the Items mockup's 22 and 13 common things: sword, axe, bow, shield, book, map, crown, gem, goblet, potion, staff, phone, hat), drawn as SVG paths in `scripts/creator-seed/itemArt.ts` and turned into points by `npm run creator-items` (strokes into bands, rings into one outline). The path sampler reads relative commands and smooth curves. A design-system page, Item pictures, shows them by kind. The seed is version 4.
- 2026-12-04: C2d-b done, and with it C2d: an item has a picture (`picture`, an id of the creator's library's item pictures) and its colour, and a state may change either. The open item shows its picture beside its name, then **Picture**: tiles of the library's pictures in the item's colour, its kind's first (**Every picture** for the rest, **No picture**), and the colour as the picture's own swatches or any colour. Each state has a picture select and its colour, drawn beside it. The library rows draw each item's picture at the chosen point (`lookAt`: its state's there, else its own), and so do the lists near writing (a scene's, the Draft's chapter, a character's inventory and what they have had, a place's on Maps), with the bag where an item has none. The design system's pretend items have pictures.
- 2026-12-04: C3 split into C3a (the look on characters and the creator in the Look section), C3b (looks per story point, the words and the diff), C3c (the old portraits dropped) and C3d (worn items). C3a done: a character (and a state) has a `creatorLook`: the sliders, a part of each category, the slot colours, a garment's own colour (`partColours`), the card's tile, the pose and the expression; the server repairs it, never refuses it. The Portrait section is now **Look**: the stage (the whole figure, the portrait cropped from it on the tile, the inventory, the pose and Roll) and the creator's four tabs of picture tiles (each the character with that choice, cropped to where it is), swatches and sliders (presets, height, build, age, six widths and the chest, said in words). A dress takes off the top and bottoms; another garment of a kind keeps the colour of the one it replaces; lips follow the skin until chosen. A character whose look is not made yet starts from the look its portrait becomes (`lookOfPortrait`, the nearest of the 45 hairstyles), and every place that shows a character draws the look (`CharacterArt`); the age tool in The cast ages the look. The tiles, tabs and the consoles' chips are written past the Writer's button reset, which had flattened them.
- 2026-12-04: C3b done: a look at each point of the story. Look has **Look at** (from the start, or a chapter or scene): the stage shows the look there (the last state at or before it that holds one, an older captured portrait counting as its look), a change there keeps it from that point on (the state there, or a new one), **Capture this look** and **Forget this look**, the inventory at that point, and the look in words under the stage with a copy button. `describeLook` writes the Appearance draft from the look (height, build and widths, skin, hair, eyes, face, dress, marks; the paragraph starts with the name), and `lookDiff` says what changed between two looks in the Story (each change with the head after it; Capture the look here, Change the look here, Forget the look) and in Compare. Cloth colours gained rust and olive.
- 2026-12-04: C3c done: the portrait builder is taken out (`writer/characters/portrait/`, its tests, and the seed's converter from it: `starterFace.json` is data now, and the measurements of its adult the starter set is drawn against are frozen in `creator/baseRig.ts`, so the seed is unchanged). An older portrait is kept in the file as it was (`LegacyPortrait`) and read only as the look it becomes (`readOldPortrait`, `lookOfPortrait`); a new character starts with the default look, and a copy with its source's. A published character's look is frozen with the edition and the reader's card draws it. A part of the face the library does not have draws the first of its kind. `readableInk` moved to the creator's geometry; the portrait's words left `describe.ts`, which keeps the colour names and the word tables.
- 2026-12-04: C3d done, and with it C3: an item can be **worn as** an accessory or a garment of the creator's library (`wornAs`, chosen in the open item, by kind). The Look's stage draws the look with the worn items of its point (`wornAt`, `withWorn`): a part tied to an item the character has there is worn, in the item's colour there, and one tied to an item they do not have is taken off, so giving the satchel away takes it off the figure from that point and picking it up puts it back on, as the Items mockup has it. The Clothes tab lists the worn items, and the inventory tags them **Worn**.
- 2026-12-04: C4 split into C4a to C4d. C4a done: the **Designer** console is back in the Admin panel, beside Configuration, with a **Parts** tile, the creator's parts library as the approved board has it. The admin's changes are kept over the starter set, not as a copy of it (`character-library-edits.json`: the parts and item pictures added or changed and the ones taken out, as published and as a draft over that), so a later starter set still comes in; the server's `/api/character-library` gains `/editor`, `PUT /draft`, `/publish` and `/discard`. The page lists the library by group and category with each part's state (Draft, Changed), searches it, shows the part on the grey base body with the widths, joints and its points (filled where pinned, dimmed where mirrored), close up for a part of the head, with the other parts or on another body, and edits its name, category, layer, colour slot, mirror and the area it follows, with its shadow shapes, its pins, the fit on a slim, a heavy and a child's body and the tile writers will see (the tile helper moved to `creator/tiles.ts`, shared with the writers' creator). Publish gives writers one part or all the changes, and every open creator reads the library again. A shape may have a name.
- 2026-12-04: C4b done: drawing in the Designer. The stage's tools: **Select** picks a shape and drags it whole, **Draw** and **Shadow** put down the points of a new shape (Shift for a corner; closed on its first point, with Enter or a double-click; Escape and Backspace) on the area chosen (**Draw on**), and **Points** drags the points of the shape picked (a double-click for a corner, + between two to put one in, Delete to take one out); a drag is one step of undo. A picked shape has its own section: name, tone, the area it is drawn on (kept where it is when moved), its colour slot, its order and its points. Choosing the area a part follows keeps its drawing in place. The renderer's frames work the other way too (`layout.unframe`), and points are kept to a ten-thousandth of their frame (`drawModel.ts`).
- 2026-12-04: C4c done: pinning in the Designer. The **Pin** tool chooses points of the shape picked; the Pinning section pins them to another area or to a face landmark (eye, lids, brow ends, nose tip, mouth corner, lips: they move with the expression), each where it is now, and lists the pins by where they go ("2 points → Thigh") with Unpin, which lets them go where they are. A point pinned to its own area is simply not pinned. The renderer's layout gives a landmark's place (`layout.landmark`).
