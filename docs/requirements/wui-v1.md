# WUI version 1: requirements

What the Writer UI must do to be complete for phase 1 (see the [roadmap](../roadmap.md)). Written from the version 1 interview, one round per level of the Writer; each answer becomes a requirement and, where something is missing, a task on the roadmap.

**Interview**: done, all four rounds (2026-11-26). Next: a mockup of the changes, approved before any code; then the build, in the roadmap's order.

## The bar

Everything in the WUI section of the feature inventory ([`scrilbrPlan.md`](../../frontend/src/scrilbrPlan.md)), with the **core writing loop** first (plan, outline, draft, revise, export), and **no placeholders**: every console and tile works end to end, or is moved to a later version here, by name.

## Dash (Shelves console)

> Replaced 2026-12-20 by [The Writer as a bookcase](#the-writer-as-a-bookcase-interview-2026-12-19-and-2026-12-20). Kept as the record of what was asked then.

| Tile | Today | Version 1 |
|---|---|---|
| Schedule (goals, agenda, backlog, analytics) | built | as built |
| Scratchpad | a plain list of notes | **Convert a note** into an outline node, a plotpoint, draft text or a revision flag, in a project the writer chooses. Built (slice 7): from the note being edited; a revision flag goes on the project or on a chapter (the chapter's own flag); the note stays marked with what it became, or goes |
| Readers | every published book's loans, sales, earnings and rating, all simulated | **Moved to WUI v2** (phase 2, when RUI gives it real readers); left out of v1 |
| Project (the plan, and the template a new project's plan starts from) | built | as built |
| Settings, Help | built | as built |

## Project (Shelf console)

> Replaced 2026-12-20 by [The Writer as a bookcase](#the-writer-as-a-bookcase-interview-2026-12-19-and-2026-12-20). Kept as the record of what was asked then.

| Tile | Today | Version 1 |
|---|---|---|
| Plot (categories, subcategories, clusters, plotlines, plotpoints; presets; fields a node defines for its children) | built | as built |
| Outline (series, books, arcs, chapters, acts, scenes, moments) | built | as built, plus **book templates** (below) |
| Schedule (goals, routines, checklists) | built; revisions are only chapter snapshots and the Preview's flags | plus **revision passes** (below) |
| Project (the plan) | built | as built |
| Maps | built | **finished in v1, with new tools** (see Maps v1, below) |
| Characters | built; the old designer and mannequin figures were deleted on 2026-12-04, the portrait builder stays for now | **finished in v1, with the new character creator** (see The character creator, below): a full-body figure and a portrait drawn from parts the admin builds, chosen from tiles and a few sliders, with looks through the story, poses and expressions |
| Items | built; held back for v2 until the character creator's inventory needed it | **back in v1, improved** (see Items, below): pictures, shared holders, items inside items, amounts, states over the story, hand-overs, quick add, and lists in scenes, the Draft, characters' stories and maps |
| History | a placeholder | **One timeline** of the project by day: its activity, outline and plot snapshots, and chapter revisions, with restore wherever the app already allows it. Built (slice 8): the writing in sittings (a day older than the activity kept, its total), the flags added and resolved, chips by kind, a book choice and a search; a day shows four changes and the rest behind a button, fourteen days then Older days; a revision compares with the chapter now, word by word; Restore puts the outline or the plot back through the workspace (an edit Undo takes back and Save keeps) or a chapter back on the backend, which keeps the chapter as it was first (a chapter open in the Draft saves first and reads it again after) |
| Settings (the project editor; Delete project), Help | built | as built |

**Outline templates** (book templates here, chapter templates on the Outline level): the writer's own only. A template is a saved outline shape: a book's or a chapter's arcs, chapters, acts, scenes and moments, with titles and summaries but no draft; a new book or chapter can start from one. No templates published by admins in v1. Built (slice 6): a book's shape is saved from its card in the project outline, a chapter's from its tools on the book's Outline, keeping the titles and summaries when asked; **From a template** sits beside + Book and + Chapter; the Project level's **Templates** tab lists them to rename and delete. They are the writer's, for every project.

**Revision passes**: a pass is planned in the project's schedule, with **goals of its own** (set per pass), and applies **across all the books and chapters of the project**. Its open revision flags show in the backlog as its tasks. Built (slice 4): a pass has a name, a first day and an optional last day, and the kinds of flag it works through; its goals are to resolve those flags, to cut or add a number of words, or to read every chapter once (a chapter opened in the Preview while the pass runs); its open flags are a group in the Backlog, due on its last day.

> Replaced 2026-12-21 by [Setting and Timeline](setting-timeline-v1.md): Setting is a tree of its own levels, each node a place with a map, and Timeline is an eighth element that takes over the time systems. Kept as the record of what was asked then.

**Maps v1**:
- **Shapes only, no pens.** Biomes are the shapes' fill and outline hues.
- **Lock the environment layer** (land, water, biomes) before adding roads, buildings and the rest, so they can't move it by accident.
- **Places change over time.** A location is saved at points on the story's timeline: a new building, a new road, a ruined building, a river's different path. The map shows the place as it is at the chosen point.
- **Routes and travel**: a route between places, and how long it takes to travel.
- **Story links**: places linked to plotlines, plotpoints and moments, on the existing world links (`backend/app/storage/world_links.py`).
- **Generated maps**: a starting map made for the writer to edit.

**Maps v1, what it means now (2026-12-05)**, against what was already built (layers with a lock each, whole-map versions true from a point, character journeys, the ruler and a day's travel, world links):
- **Regions become shapes; lines stay.** The Region pen goes: a nation, a state or province, a municipality, a territory, water, a forest, a danger zone or a nebula is a shape (placed from the templates and libraries, then reshaped by its points) whose outline style and fill say what it is. So is a biome area: the pen for areas goes. Rivers, roads, trails, borders, walls, fences and space routes keep a simple line tool. Regions drawn before are kept as shapes.
- **One lock for the environment**: the land, the water and the biomes (the Base, biome areas and water) lock together from Layers, so roads, buildings, markers and labels can be drawn over them without moving them.
- **Each place keeps its own history.** A place (a named marker, area, region or line) is saved at points of the story: built, changed (a new shape or path), ruined, gone. The one map shows every place as it is at the point chosen. Whole-map versions stay for big changes.
- **Named routes, by mode**: a route is a line between two places, with travel times worked out from the map's scale for a few modes (on foot, on horseback, by cart, by ship; their speeds can be changed per map). A character's journey can follow a route.
- **Story links**: a place links to plotlines, plotpoints and moments (the world links already link plot nodes and characters).
- **Generated maps from a seed**: choose the map's level, its size and a few sliders (land and water, how rough the coast is, mountains, rivers); it makes the coastlines, biomes, rivers and a few sites from a seed, *Roll again* until it fits, and then it is an ordinary map to edit. Offline: no service is asked.

## The character creator (interview, 2026-12-04)

The character designer of slice 9 (9a–9f-5, with the 9f-6 light boards) was dropped on 2026-12-04. The user: "the character builder is completely wrong. we need to start over". In the interview it was:
- too complex to use;
- its figures looked wrong;
- it had the wrong idea of who does what;
- it did not serve writing.

Its code (the admin's Designer, the writers' mannequin figures and their model copies) was deleted, and so were the figures saved on characters. Each project file keeps its earlier format beside it (`project.json.v8.bak`). The new creator is simpler: the admin builds the parts, and writers pick.

The writers' older portrait builder stays until the new creator replaces it. The user liked its end result better than the designer's, so its heads, faces, hair and clothes are the source of the new starter set.

- **Purpose**
  - The admin builds and writers pick.
  - A finished character is a full-body figure, front only, plus a head-and-shoulders portrait cropped from it.
  - The style is simple and flat: flat fills, no lines and one hard-edged shadow tone, with a wide range of customizations.
- **The writer's side**
  - **What can be customized:**
    - the body;
    - the face: its shape, eyes, brows, nose, mouth, ears, and marks (freckles, scars, wrinkles);
    - hair and colours: hairstyles, facial hair, and the colours of skin, hair and eyes;
    - clothes and accessories.
  - **Inventory:** a list beside the picture, from the items library (what they hold at that point), not drawn on the figure. It is edited there too: add, give away or drop an item at the look's story point (see Items, below).
  - **Choosing:**
    - picture tiles and colour swatches for each feature;
    - sliders only for height, build, age, the widths (neck, shoulders, waist, hips, thighs, calves) and breasts/pecs.
  - **Looks follow the story:** several saved looks, each tied to a point in the book (the story states).
  - **What it gives back:** a written description of the look (to copy or check against), a character sheet, and the head on scene cards and cast lists at that point's look.
  - **Poses:** 6, picked from tiles: standing, sitting, walking, arms crossed, hands on hips and pointing.
  - **Expressions:** 8, picked from tiles: neutral, happy, sad, angry, surprised, afraid, disgusted and thinking.
- **The admin's side**
  - **Parts:** drawn in a simple in-app editor on one stretchable base body.
  - **Pinning, by hand:** a part follows one body area, and chosen points can be pinned to another where needed.
  - **Poses:** made by dragging the base body's joints.
  - **Expressions:** made by moving the face's landmarks (brow ends, lids, mouth corners); any eyes, brows and mouth pinned to them follow, so every face option has all eight.
- **The starter set:** Claude draws it from the portrait builder's drawings, extended to the whole body, and the admin refines it in the editor.
- **Version 1:** the writer's creator, the admin's editor, and poses and expressions. The character sheet with the picture and the heads at each point's look in scenes come later.
- **Slices** (in `roadmap.md`):
  - C0: record and remove;
  - C1: the mockup;
  - C2: the base body, the library and the renderer;
  - C3: the writer's creator;
  - C4: the admin's editor;
  - C5: poses and expressions.

  Each slice that adds something new has a mockup approved before code.
- **The mockup (C1), approved on 2026-12-04** (the WUI v1 mockup canvas, page Character creator). Its figures were drawn by a throwaway prototype: the portrait builder's heads on a new stretchable body. What it settled beyond the interview:
  - the head keeps the portrait builder's drawing and its own light shading; the body, the clothes and the accessories have one shadow tone per colour;
  - adults are about 7½ heads tall;
  - the Body tab starts with **Start from** tiles (Slim, Average, Athletic, Curvy, Heavy, Broad) that set the sliders;
  - **Breasts / pecs** is one slider: Pecs, Flat, Breasts;
  - **Age** steps through the portrait builder's nine ages;
  - two expressions are new (afraid, disgusted); the other six come from the portrait builder;
  - **Marks** are tiles: freckles, a scar, a mole; wrinkles come with age;
  - the creator keeps the portrait builder's **Roll**, and has **Capture this look**;
  - a captured look holds until the next one, and the pose and the expression belong to the look, like the clothes;
  - the inventory brings Items back in v1 (see Items, below).

## Items (interview, 2026-12-04)

Items was held back for WUI v2. The character creator's inventory needs it, so it comes back in v1, improved. In the interview the trouble with it was:
- too much work for each item (open it, add its holdings one by one);
- no inventory: nowhere to see what one character holds at a point;
- too far from writing: it sits in its own tab.

- **What an item is**
  - A name, a kind, a description and notes, as today.
  - **A picture:** drawn by the admin in the character creator's editor and picked by the writer from tiles, with a colour, like clothes. It shows in the Items library, inventories and the lists below, not on the figure.
  - **Kinds:** a list the admin keeps (the eight of today to start: weapon, tool, clothing, jewel, document, vehicle, treasure, other).
  - **States over the story:** like a character's looks, from a chapter or scene on the item has a state: a few words and, if wanted, another picture or colour (the sword broken in Ch 12, mended in Ch 20).
- **Who holds it** (a holding, from a chapter or scene on, as today):
  - one character, or **several characters together**;
  - a place on a map;
  - **another item:** the letter in the satchel moves with the satchel;
  - nobody known (lost, hidden, not made yet).

  A holding can have an **amount** (30 silver coins from Ch 2, 12 from Ch 9).
- **Near writing**, each at the point of the story it is in:
  - a **scene in the Outline** lists its items (held by the characters in it, or left there), and one can be added there;
  - the **Draft** has a list of the chapter's items, and an item's name in the text links to it;
  - a **character's story** lists what they carry (and what is inside it), and the **creator's inventory** edits it;
  - a **place on a map** lists the items kept there at the map's point;
  - items are back in the *Link to…* picker.
- **Less work**
  - **Hand-overs:** one action writes both sides: give, drop, lose, find, put in, take out, and split an amount.
  - **Quick add:** type a name in an inventory, a scene or the draft's list to make the item there, and fill it in later.
  - **Starter items:** Claude draws a set of common items in the creator's flat look; the admin refines and adds more, and publishes them.
  - **Spotted in the draft:** the chapter's items list shows *Mentioned here, not recorded* for an item named in a scene that no holding places there, with a button to record who has it. Nothing changes until it is pressed.
- **Worn items:** an accessory or a garment can be tied to an item. Giving the item away takes it off the figure at that point; putting it on adds it.
- **Slices** (in `roadmap.md`), Items first, then the creator's, which bring the pictures:
  - I0: record and the mockup;
  - I1: Items back on, and the new model (shared holders, items inside items, amounts, states, the admin's kinds);
  - I2: items near writing (scenes, the Draft, characters' stories, maps, the *Link to…* picker);
  - I3: hand-overs and quick add;
  - I4: spotted in the draft;
  - with the creator: C2 adds item pictures and the starter items to the library, C3 the inventory and worn items, C4 drawing items and keeping the kinds.

## The levels redesigned (interview, 2026-12-06)

> Replaced 2026-12-20 by [The Writer as a bookcase](#the-writer-as-a-bookcase-interview-2026-12-19-and-2026-12-20). Kept as the record of what was asked then.

From the shell round (`shell-v1.md`): **all four levels stay, redesigned**, in a round of their own after the shell. Its starting points are the 12/6 Mockup's WUI boards (the Shelves level: the Dashboard large and each project a card of series dividers and book spines; the Shelf level: the Dashboard a column and the project large, its details, its series and Plot) and the canvas's WUI page (Dash, Project, Outline and Draft each at Min, Mid or Max).

- **Plot and Outline at the Project (Shelf) level.**
- **Plot**: the plot tree as it is; the other tiles (Editor, Chapters, Compare, Plotpoints) become **one editor** that shows the selected node's editor.
- **Plotpoints are assigned in the Outline**, not in Plot. Selecting a series, book, arc or chapter opens that node's editor, with a **sidebar of the plot tree**: categories, subcategories and clusters as collapsibles, plotlines as check boxes. Checking a plotline marks it relevant to that node, and it is **inherited down, always** (relevant in everything under it, never unchecked lower down). In a chapter's outline, its relevant plotlines show their plotpoints as **draggable** elements, assigned on moments.
- **Outline**: series, books, arcs and chapters together as a **compact tree list** (indented, collapsible rows), in place of today's nested cards. Clicking a chapter opens the **next level**, where its outline is edited into acts, scenes and moments, nested.
- **The binder** (page edges, with arc and chapter tabs down the page's edge): decided in that round.

### The Shelf level's consoles (the user, 2026-12-06, two rounds of questions)

*Since 2026-12-09 (the shell's round 3, `shell-v1.md`): the Project console below is not a tab any more; its Summary, Plan and Analytics are in the Shelf level's Settings, under the project's time systems, with Delete project last.*

The **Shelf** is the level (the page) for managing writing projects. Its project has three consoles, each with its tiles (and, as every console, its Settings and Help):

| Console | Tile | What it holds |
|---|---|---|
| **Project**: the project's details, goals and schedule, history and settings | **Summary** | the project's details: title, description and hue |
| | **Plan** | the goals, routines, processes, tasks and the activity log (today's Schedule tile, the project's plan and History, together) |
| | **Analytics** | the project's figures, by project and by book: **progress** (words against goals, the outline filled, plotlines with plotpoints, plotpoints placed, chapters revised), **complexity** (how many characters, places, items and plotlines; how many plotlines run through each chapter; where a plotline goes quiet longest), **balance** (each plotline's, character's and element's share across the books and chapters, as a heat map) and **pace** (writing over time, words per sitting and per week, when the goals will be reached) |
| **Plot**: brainstorming what the story holds | its **elements** (below), each a tree | |
| **Outline**: the structure, order and chronology | **Structure** | the narrative's segments (series, books, arcs, chapters, acts, scenes, moments), their details (description, plotlines, plotpoints, chronology, order) and the hues of series, books, arcs and chapters. As decided above: series to chapters are a compact tree here, and a chapter opens the next level, where its acts, scenes and moments are edited |
| | **Timeline** | the chronology of the segments, and the project's own **time systems**: a project has the Gregorian calendar and as many systems of its own as it needs, **side by side** (two worlds, a ship's clock); each segment is dated in one of them, and where two are linked by a conversion the timeline shows them together. (Today's time systems, the units a scene's time is given in, become these.) |

**Plot elements.** A new level, the **element**, sits above categories. There are seven, always in this order:

| Element | For |
|---|---|
| **Character** | the characters: their groups, designs, story, relationships and inventory |
| **Items** | objects: their details, who owns them, where they are |
| **Setting** | the world: geography and maps, history, culture and society |
| **Style** | tone, mood, diction, genre and ambience |
| **Conflict** | tension (intrigue, inquiry, confusion, confrontation, violence, danger, construction, connection) and payoff (reveals, resolution, clarification, peacemaking, restoration, safety, destruction, disconnection) |
| **Theme** | themes (categories), motifs and tropes (subcategories), symbols (plotlines) |
| **Custom** | the writer's own categories, subcategories, clusters and plotlines, as the plot tree is today |

- **Every element is a tree.** The six built-in elements' categories, subcategories, fields and such are **defined by the admin in AUI** (Config); a writer fills them and adds **their own categories only in Custom**.
- **Characters, items and places are plotlines.** In Character, Items and Setting the **groups are the categories, subcategories and clusters**, all set up by the admin in AUI (a family, a faction, a region); one character, item or place is a **plotline**, its plotpoints are its beats, and its design, story, relationships and inventory (an item's details and holders, a place's maps and history) are its tiles in the plot's one editor.
- **The Characters, Items and Maps consoles move into Plot**, as the Character, Items and Setting elements; the separate consoles go.
- **Today's plot moves under Custom.** Every category a writer has now goes under Custom, unchanged; the admin's plot presets are offered when adding a category in Custom.
- The mockup (the WUI v1 canvas's page *WUI: the Shelf level (12/6)*, nine boards) was **approved on 2026-12-06**, with the groups answered as above.

> 2026-12-21: the Setting rows here (places as plotlines in categories set up by the admin) and the fixed set of seven are replaced by [Setting and Timeline](setting-timeline-v1.md).

**Elements as a level** (the user, 2026-12-09: "the plot elements should retain the functionality of other plot tree levels (keywords, fields, fieldsets, inherited values for children nodes, etc.)"; a round of questions; the mockup on the WUI v1 canvas's page *WUI: plot elements as a level (12/9)*, four boards, approved 2026-12-09):

| Part | Decided |
|---|---|
| **What an element has** | What the other levels have, but colour, links and a flag: a **description**, **keywords** (its name the locked first one), **fields** and **fieldsets** that every plotline under it takes (and every subcategory and cluster sees), and **values** in its fields, which every plotline under it holds as **references**, placed on its own, as a category's values are. |
| **Colour** | None of its own: an element is drawn in the **project's colour**. |
| **Who fills it** | The six built-in elements: **the admin, plus the writer**. The admin sets the element's description, keywords, fields and fieldsets in AUI (Configuration > Plot, the element's own card above its categories, drafted and published as the categories are); in every project they stand **locked**. The writer adds **their own notes, keywords, fields, fieldsets and values** beside them. **Custom** is the writer's alone. |
| **The set** | **Fixed**: the seven elements, their names and order stay as they are. |
| **In the Plot console** | An element pressed in **Contents** opens in the **Editor** like the other levels (its kind, its fixed name, the admin's locked parts and the writer's own, its categories). A plotline (subcategory, cluster) lists its **element's fields last**, after its category's, *from its element*. |
| **In the data** | Each element is a plot node of its own kind (`element`, one per element in every project, ids `el-<element>`, at the top); a category keeps its `element`, and its parent in the chain of fields and values is its element's node. |

Slices PE0 to PE3 in the roadmap.

## Outline (Book console)

> Replaced 2026-12-20 by [The Writer as a bookcase](#the-writer-as-a-bookcase-interview-2026-12-19-and-2026-12-20). Kept as the record of what was asked then.

| Tile | Today | Version 1 |
|---|---|---|
| Book outline (arcs, chapters, acts, scenes, moments) | built | as built, plus **chapter templates** (the writer's own; see Outline templates) |
| Book details | a title, a synopsis, a cover, a word goal and a target number of chapters | plus **book goals** (below) |
| Publish (to the Reader on this machine) | built | **Moved to WUI v2** (with RUI, phase 2); left out of v1 |
| Settings, Help | built | as built |

**Book goals**: two ways, the writer's choice per book.
- **Goals without dates**: a word count, or an outline to fill (chapters, scenes, moments). The app **estimates** from the writer's own activity how long the rest will take ("6 to 8 months at your usual pace"), and the book's timeline follows those estimates.
- **Deadlines**: dates for the book and its parts. The same estimates show beside them, to plan the project with (whether a date is within reach, and the pace it needs).

Built (slice 5), in Book details (at Mid beside the book's cover, title, synopsis and counts; on the cover at Max): goals for the words, chapters, scenes and moments; the usual pace is the slower and the faster of the writer's last eight weeks of activity; without dates, "About 6 to 8 months at your usual pace" and when that is; with deadlines, a date for the book and for each arc (an arc's share of the word goal is its share of the chapters), each with the pace it needs and whether it is within reach; a timeline of the arcs one after another at that pace, with the dates on it.

## Draft and Preview (Page and Pages consoles)

> Replaced 2026-12-20 by [The Writer as a bookcase](#the-writer-as-a-bookcase-interview-2026-12-19-and-2026-12-20). Kept as the record of what was asked then.

| Tile | Today | Version 1 |
|---|---|---|
| Chapter (the chapter's acts, scenes and moments) and Plotpoints | built | as built |
| Draft (an input per moment) | built | plus the **Paragraph** and **Sentence** tools (below) |
| Bookmark (the parents' outlines, read-only) | the stacked levels above the Draft show the project and the book | as built; confirm at the mockup |
| Preview (the chapter as a formatted book) | built | as built |
| Reaction (three levels each way, in the margin) | built; kept in this browser only | as built |
| Footnote | built | as built |
| Flag | four kinds: Review, Edit, Add, Delete | **seven kinds** (below) |
| Export | a chapter or a book as PDF, a chapter as JSON | **PDF with full Unicode, EPUB and JSON**, for a project, a book or a chapter. No DOC. Built (slice 2): a project of several books can be a file per book (a zip) or one file |
| Settings, Help | built | plus the style aids' switches |

**Flag kinds**: Review, Add, Remove, Merge, Change, Simplify, Expand. A migration renames existing flags: Edit becomes Change, Delete becomes Remove.

**Paragraph and Sentence tools**, both:
- **Structure**: move a paragraph up or down, or to another moment; split a paragraph and join two. A plotpoint pinned to a paragraph (`assignedParagraphIndex`) follows it. Built (slice 3): another moment can be in another chapter of the book; a placement is pinned from the line under the paragraph; footnotes, reactions and revision flags follow too.
- **Style aids**: long sentences, repeated words and readability, each turned on or off in the Draft's settings.

## The four consoles (interview, 2026-12-09)

> Replaced 2026-12-20 by [The Writer as a bookcase](#the-writer-as-a-bookcase-interview-2026-12-19-and-2026-12-20). Kept as the record of what was asked then.

From the user's word ("combine all tiles in Outline and Plot … we shouldn't lose any features in this redesign"), five rounds of questions, and the mockup on the WUI v1 canvas's page **WUI: four consoles (12/9)** (13 boards), approved 2026-12-09. It replaces the Shelf level's consoles and the Book and Draft levels (above). Slices R1 to R9 in the roadmap.

| Part | The four consoles |
|---|---|
| **The Writer** | The Dash, then the open project. The project's tabs are **Plot, Outline, Draft and Review** (with Settings and Help, the right-hand column); at Max the open ones sit side by side in the level's grid. **No tiles inside them.** The Book and Draft levels go: their content is in the Outline and Draft consoles. |
| **Plot** | The plot tree. Selecting a node **opens it in place into its editor**, one at a time (the element, category and plotline editors: parents, keywords and @links, fields, fieldsets, values, choice fields, the keys). The header keeps + Category, + Preset, the fold circles and the description, keyword and link toggles. A character, item or place plotline keeps its switch in place (Character, Item or Map, or Beats). The tick boxes for Compare go: Compare is in Review. |
| **Outline** | **Nested collapsible cards** of series, books, arcs and chapters. A book, series or arc opens in place into its editor (a book: title, synopsis, colour, time system, Plotlines, goals and deadlines, stats, preview formatting, Delete, Publish in V2; a series or arc: title, description, colour, order, Delete). A chapter opens into its outline (acts, scenes with their fields, cast and items, moments, placed plotpoints, the free-draft card); its header expands into the chapter's editor (title, synopsis, colour, Plotlines, Delete). **Outline templates are removed.** The time systems' links move into Settings' time systems. |
| **Plotlines on books and chapters** | A book's or a chapter's **Plotlines** section: collapsed, a row of read-only chips of the chosen plotlines; expanded, the plotlines as nested cards in their colours (title, description, keywords; buttons hide descriptions and keywords); editor, the plot tree as collapsibles with a tick box on each plotline. A book's plotlines are inherited by its chapters. Series and arcs take no plotlines (those they had are dropped). |
| **Placing plotpoints** | **Only on scenes and moments**, dragged from an open plotline onto a scene or moment card (Outline) or box (Draft); dragged back onto the Plot tree, unplaced. Plotpoints placed on a chapter or an act **move to its first scene** (made when there is none). A **pin** is on a **sentence** (old paragraph pins: their paragraph's first sentence). |
| **Draft** | A new drafting tool: **outline \| page \| plot**. The navigation pane only picks (a book's row opens the book's free draft; a chapter's row its boxes). The page shows the chapter's acts, scenes and moments as **faint nested boxes** with their descriptions and placed plotpoints; one types in each moment's box; the chapter's free draft follows. The plot pane (only when the chapter has plotlines) holds the chapter's plotlines (its own and its book's; the Items element's plotlines are its items), each a collapsible of draggable plotpoints: on a scene or moment box placed, on a sentence pinned. With **no outline**, the page is the **project's free draft**; **Make chapters** splits it at its headings into a book's chapters. Free drafts: the project's (no outline yet), each book's, each chapter's. The draft's tools stay (paragraph move, split, join, move to another moment, item links, reading grade, style aids, word counts). The chapter's facts and the draft's settings (its colour, the style aids) are in **Settings › Draft**. |
| **Review** | Its own **navigation pane** (pick only: the project, a book, a chapter) and two buttons that jump to what Draft or Outline has open. **Project**: Analytics (moved from Settings), Project export, Project revisions/notes (flags on the whole project, made there), Plot revisions/notes, Series revisions/notes, Timeline (from the Outline console), Compare (its own plotline picker). **Book**: Book revisions/notes, Arc revisions/notes, Book revision history/passes, Chapter revision passes, Book export. **Chapter**: Chapter revisions/notes, Chapter revision history (snapshots, compare, restore), Act, Scene and Moment revisions/notes, Draft revisions/notes, **Formatted copy** (the old Preview, with Reaction, Footnote and Export). A notes tab lists that kind's revision flags, open first, then resolved with their outcome. With Review the console last used, the header's **Undo and Redo** take back and do again what was done to the flags in Review (the formatted copy's flag pane and the notes tabs): a flag made, its kind or note changed, resolved, reopened or deleted (a deleted flag comes back as it was, its dates and outcome kept). The passes move from the Schedule's card (its backlog keeps pass work as tasks). The Activity log stays in Settings › Plan. |
| **Flagging from the copy** | Clicking a sentence opens a **flag pane in the margin**; clicking a word in it chooses the **word**, then its **phrase**, its **clause**, and the sentence again (the dictionary's parts of speech, `aui-v1.md`). The pane flags the chosen draft text, the plot linked there (plotpoints placed or pinned, the chapter's plotlines) or any outline level holding it (moment, scene, act, chapter, arc, book, series), with the flag's kind and note (a Merge on the text names its second sentence, picked on the page); at its foot, the flags already on the sentence and on what holds it. The copy starts on the Flag tool, so a click on a sentence opens the pane. A flag in a notes tab is edited, resolved (with what was done), reopened, deleted or opened where it is: a passage in its chapter's copy, a plot node in the Plot, an outline node in the Outline. |
| **Not decided by the user (assumed)** | A word not in the dictionary has no part of speech: phrases are not built through it, and the click skips to the next level that exists. |

## The Writer as a bookcase (interview, 2026-12-19 and 2026-12-20)

> 2026-12-26: an open project's five tiles are to be replaced by [the desk](#the-writer-as-a-desk-research-and-interview-2026-12-26) below, once it is built and turned on (roadmap D0 to D12). The bookcase itself stays, and what is written here holds until then.

The user's word: the Writer "simplified with improved functionality", an outer **bookcase** (the writer) holding inner **shelves** (the projects), so a project is finished "in any order between plotting, outlining, and drafting". A multiphase interview, a clickable mockup (the canvas **WUI: the Writer as a bookcase**, the prototype and 24 boards, approved 2026-12-20) and a second interview before the build. It replaces the Dash, the four consoles and Review (above). It was built as B0 to B9 in the roadmap and turned on 2026-12-20; a project is brought to it when it is first opened (file version 12), and the file as it was is kept beside it.

### One size for every tile (2026-12-20)

The user's word, after the bookcase was turned on: "remove the max and min functionality in WUI, make it functional at all sizes", and the admin's elements "should still follow the category, subcategory, cluster, and plotline structure". Two rounds of questions:

| Point | Decision |
|---|---|
| **Tiles** | No mini or max: each tile has everything it has at any width. A column is at least 240 wide; a shelf without room for its columns puts the narrowest pair over one another. |
| **Narrow** | A tile's two parts side by side (the Plot's tree and node, the Outline's book and chapter, the Draft's text and the plot beside it) go **one under the other**, each scrolling on its own. |
| **Whole shelf** | The button goes. Resizing and hiding the others does it; *Only the page* in the Draft still gives it the stage. |
| **Schedule beside a project** | Everything it has with no project open (the calendar, checklists, goals, activity and its settings), for that project only, one part under the other. |
| **Elements** | Each element takes **categories of the writer's own** beside the admin's (a + on its row in the tree, + Category on its card), with their subcategories, clusters and plotlines. A plotline may still sit at any level. |
| **New characters, items and places** | One made outside the tree goes to the **first open spot**: the element's first category (the admin's first), then down its first subcategory and cluster that take plotlines. |
| **Ones already placed** | One that sits straight on an admin's category or subcategory with the admin's lower levels under it stays there, and its row says so until it is dragged lower or kept there. |

### Handles and the bars (2026-12-20)

The user's word: "move the draft progress and plot distribution bars under the project title, save, and close button", and "consoles and tiles should have handles along the top of the container, and the handle should be 10px high with a handle notch in the center of the handle that is a white overlay when the handle is hovered, and black when the handle isn't being hovered over". A round of questions settled: the open shelf's title line is on top with the two bars under it; the **handle** goes on the Writer's tiles, on every console and tile of a grid (All Interfaces, the Reader, Learning, the Helper and Admin panels) and on each closed project shelf; only the handle drags (the title bar stays, without its grip); the notch is a 32 by 4 rounded bar, black everywhere (on the dark shelves too), a white overlay while hovered.

### The bookcase (the writer's level)

| Part | Decision |
|---|---|
| **No project open** | One tile, **Schedule** (the week's sessions and due dates, every project's checklists, the goals and their chart, the activity), and on its right the projects' shelves stacked, in a column dragged wider or narrower and put in order by dragging. Under them, + Project (with or without a template). |
| **A project open** | Its shelf grows into the open shelf; the others slide away to the right, where neither the keyboard nor the pointer reaches them. The Schedule is one narrow column with everything it has, for this project (see One size for every tile). The column can be hidden. |
| **Help and Settings** | Two buttons in a **rail at the far right**, past the shelves, whether a project is open or not, under **Close Writer** (one interface at a time, `shell-v1.md`, Round 4). Each opens as **one column** beside the shelves. In a small window the Schedule steps aside while one is open beside a project. |
| **Writer settings** | The pen name (the User panel's; used in exports and shown on the shelves) and the project templates: the plan, the plot tree, the outline's shape, the formatting and the settings. The readers list waits for real readers. |
| **Closing a project** | An X on the open shelf. |
| **Motion** | About 0.4 s, one soft movement; the tiles slide as well. It follows the system's reduced motion. |

### The shelf (a project)

| Part | Decision |
|---|---|
| **A closed shelf, top to bottom** | The draft's bar (words against the goal; in the alert colour past it); the plot's bar, **a segment for each plotline** in its hue, filling as its plotpoints are assigned; the title, pen name and number of books; the series dividers and the spines. Each opens its own component; a spine opens that book. The last arrangement comes back. |
| **Open** | The two bars, then the title, **search**, Undo, Redo, Save and Close (one line), then the tiles: **Project settings, Outline, Plot, Draft, Scratchpad**, each out or hidden, the same at every size. A hidden one is a square button in the left rail, and comes back beside the tile last worked in. |
| **Arrangements** | None to choose from (taken out 2026-12-20, the user's word: "redundant"): each project keeps its tiles as they were left; a new one starts with the Outline, the Draft and the Plot. |
| **Following** | The Draft follows the Outline's choice; the Plot shows the plotlines that do not touch it unfilled. |
| **Search** | One box over the plot, the outline, the draft and the notes and revisions; a result opens its place. |

### Plot

> 2026-12-21: the map tools in a Setting node, and places as Setting plotlines, are replaced by [Setting and Timeline](setting-timeline-v1.md) (built from roadmap ST3).

- The writer's own categories are at the top level, in a part without a name that never folds, above the six admin elements (a button puts it under them). + Category, + Preset, and a + on each node for what can go in it.
- The tree on the left, the node on the right, ready to edit (under the tree in a narrow tile). The character, item and map tools are in the node at every size.
- **The assign square** at the top right of each plotline and plotpoint has the number of its assignments. It is dragged onto the outline or a spine. Pressed, it takes the alert colour, lights every outline node it is connected to, and lists them, each with an X.
- **Plotlines** are assigned to books, arcs and chapters (never a series). They go down to what is inside; a lower node can switch one off. Assigning a plotpoint adds its plotline to that chapter.
- **Plotpoints** are assigned to a chapter or its **lowest used level** (act, scene or moment). When a chapter gets a lower level, they move to its first node of it. The **awareness eye** is on a plotpoint at the lowest used level, not on a whole chapter. Flags stay on plot nodes.
- Switches: a level folded, descriptions, keywords and links, plotpoints in the tree, assigned, only unassigned, only this book or chapter; search and sort.
- **Threads** (Tree or Threads): each plotline as a row along the book's chapters, its plotpoints as dots, those on lower levels too. It is **quiet** where two or more chapters in a row after its first have none. Characters, Items or Setting chosen instead of the writer's plots make it the grid of that element (the cast by chapter).

### Outline

> 2026-12-21: a scene's place and time are replaced by [Setting and Timeline](setting-timeline-v1.md): places are Setting nodes at any level, and times are picked in the Timeline's systems.

- Series, arcs, acts, scenes and moments are **switched on in Project settings**; books and chapters are always there. Turning off a level in use asks first and moves what is in it up.
- The spines along the top: dragged into order, with their progress bars, then + Series and + Book. A series divider opens its settings. A spine opens the **book outline**: rows of arcs and their chapters, each opening to edit. A chapter chosen narrows it and opens the **chapter outline** (acts, scenes, moments) on its right.
- Every level has a working title. Scenes and moments have **titles only**. (Their old text becomes the title when there is none and it is short; otherwise it is added to the description of the act or the chapter they are in.)
- **Settings go up**: a scene has one place and one time, shown read-only on its chapter and book, which can have several of their own. Places are the Setting element's plotlines. Typed places with the name of one are linked to it; the others wait in **Places to sort** in Project settings, to link, make or discard.
- The cast and the items are read from the assigned plotpoints. (Those set by hand on a scene become plotpoints, *Appears here*, on that character's or item's plotline.)
- **Word goals**: a chapter's estimate = (the book's goal less the goals typed on chapters) ÷ (the chapters without one), counting the larger of the book's chapter goal and its chapters. It is a placeholder until typed over. When every chapter has its own, the book's goal is locked and is their sum. An arc is the sum of its chapters.
- **Chapter status**: *idea*; *outlined* with plotpoints or lower levels; *drafted* at its word goal; *revised* when every revision on it is resolved after that. Set by hand, it stays until it is cleared. A ring on the chapter's row fills as it goes.
- The book's editor keeps its page formatting and stats. Shelf or Timeline by a switch.

### Draft

- The project's text until there is a book; a book as one page with its chapters as headings; a chapter with a row for each act, scene and moment, the text in the lowest used level. The outline is never edited here.
- Adding a level over written text opens a **splitter** to place the cuts.
- Tab goes to the next row. Enter starts a paragraph with the indent from Project settings, which Backspace does not remove. Paragraph styles, smart typing, find and replace, focus, the session's count, and spelling: US English, with **every plotline's title in the dictionary** while the plotline is there. No web links, no bold, italic or underline.
- The plotpoints assigned there and the chapter's plotlines in a column beside the text (a switch). A pin is on a **sentence**: dragged from the column or chosen in the popup; dots in the plotlines' colours in the right margin show them.
- **Highlighted text opens a popup**: what is pinned and noted there, and a note, a **footnote** or a revision to add. A footnote's number follows its sentence; its words stand at the foot of the passage when read and in exports.
- The **analysis** at the end of the text, run when pressed: repeated words and phrases, reading level, the sentences' lengths, adverbs, dialogue, filter words, and plotlines the text may belong to.
- **Reading modes** instead of Review: a book page (day and night), a manuscript page, and read aloud; with notes, revisions and reactions (their icons redrawn).

### Scratchpad, schedule, Project settings

The Schedule round (2026-12-20, [`schedule-v1.md`](schedule-v1.md)) redesigns the Schedule tile and the plan in Project settings as the one global Schedule, with the six kinds (phases, milestones, processes, routines, exercises, tasks) back in place of checklists; what is below holds until it is built.

- **Scratchpad**: Notes and Revisions, with filters; each opens its passage or node. A note becomes a checklist item, an outline node, a plotpoint, draft text or a revision.
- **Checklists** take in what Milestones, Processes and Exercises were: a milestone is a dated item in a list named after its phase; a process is a reusable list, its steps in order; exercises are in one list, **Writing exercises**.
- **Timed writing exercises** start from that list: a clean page with the prompt, a countdown and the number of words. Prompts are the writer's own or made from the project (a plotpoint not assigned, a character long absent). What is written becomes a note in the Scratchpad and is in the activity. An exercise can be in a routine.
- **Project settings**, one page: title, hue, description, the levels used, places to sort, the plan (phases with dates, checklists, routines, deadlines and pace), the schedule, the draft's formatting, time systems, revision passes, analytics, history, export, delete.

### What goes, and what is not in this build

- **Goes**: Compare, the paragraph tools, linked and spotted item names, Review as a console. (With Review went its Undo of revisions, the choice of a word, its phrase and its clause by the AUI's dictionary, and a chapter's published copies, which come back with real readers. What was saved of them is kept.)
- **Not in this build**: what's missing, quick capture, versions of a passage.

## The Writer as a desk (research and interview, 2026-12-26)

The user's word: look at the WUI "for ways that the interface can be simplified and made to work intuitively with the writing process for drafting, outlining narrative structure, developing plot content, project management, and reviewing formatted draft content", still for writers "that work in whatever order between those phases". Research first (interface principles, eighteen writing tools, and how writers work in each phase), then an audit of the bookcase, then sixteen rounds of questions. The boards are the canvas **WUI: the Writer as a desk** (25 boards). It is built as D0 to D12 in the roadmap, behind a `DESK` switch, and replaces the open shelf's five tiles when it is turned on. The bookcase stays.

### What the research found

- **Writing is not staged.** Planning, putting into words and reviewing interrupt one another at any moment and share one working memory, so there are no gates between phases, and whichever is active is lightened by keeping the others a glance away.
- **One thing, several views.** The scene is the unit; the page, the cards, the Grid and the reading view show the same scenes, so the outline cannot go stale and restructuring is one drag.
- **The cursor sets the context.** What belongs to the scene sits beside its text without being asked for.
- **Capture now, sort later.** A placeholder, a note to self, a scene with no place yet.
- **Re-entry and the next thing.** Open where the writing stopped; one view of what is left.
- **Reading is not fixing.** A typeset view where the only thing to do is flag.
- **A quiet frame with fixed regions.** Each has a resting state and one "more"; the frame fades while typing.

### What was in the way in the bookcase

The Writer opened on a calendar; a reload forgot the open project and the place in the text; *Only the page* left about ten strips around the text; three tiles side by side squeezed the Plot's tree to four rows; a plotline needed a category first; scenes were switched on in a hidden tile and had a title only; a scene written out of order had no home once a book existed; review was spread over three tiles; what was left to do sat in eight places.

### The frame

| Part | Decision |
|---|---|
| **The terms** | The four stay, in the user's words: "plot should reference the organization of the content of the narrative/story. outline should reference the structure and order that the plot and draft are delivered to the reader. draft should reference the written text delivered to the reader and the ability to read the formatted draft as a reader would." |
| **Three sections** | "project and outline in the left; draft in the center; and plot and notes on the right. editing interfaces open in all three sections and expand their respective section." They do not move. The left and the right each have two tabs. |
| **Widening** | An editor opens in its own section and widens it over the Draft: a book's, arc's or chapter's editor, the chapter's cards, the Grid and the Project tab's folded parts at the left; a plot entry's editor and its tools (map, figure, Timeline, calendars) at the right. The page's set-up and the findings are a column inside the Draft. With both sides widened the Draft gives way. |
| **The top** | The title line with the two bars under it stays. The rail (Close Writer, Help, the writer's settings) stays at the far right. |
| **Opening** | Where the writing stopped: the last project, chapter and place, with the note left. The bookcase is one press away. |
| **A sitting** | The UUI bar, Now/Next, the HUI and AUI rails and the Writer's rail fold to a thin edge and come back at the pointer; the Draft's tools and the status line dim while typing. |
| **A narrow window** | The sides fold to their tab strips and slide over the Draft as drawers; the Draft keeps a readable width. |
| **Motion** | "where possible, try to keep the drawer and expansion animations/transitions": the shelf growing, the drawers, the widening, following reduced motion. |
| **A new project** | A blank page to type on, with no book or chapter needed; the empty Outline and Plot each say the one thing to do there. |

### Outline (left)

| Part | Decision |
|---|---|
| **At rest** | Spines on top, then the chosen book's arcs as collapsibles and its chapters, then Loose scenes. "only navigate between books and chapters with series and arc collapsibles." |
| **The chapter** | "the chapter level outline should appear in the center section with acts, scenes, and moments"; "the outline is the container for the draft content." |
| **Cards** | The Outline widened: "one chapter's outline at a time. stacked and nested cards for acts, scenes, and moments." A card is the scene's head, with the same View menu. |
| **The Grid** | The Outline widened: chapters down, carrying on from the list and unfolding to scenes; plotlines across. A cell is intended (assigned, none yet) or holds its plotpoints, hollow where the reader does not know. Today's Threads, turned. |
| **Structure guides** | A beat sheet laid over the Grid, the chapter list and the cards as markers by share of the book: a guide, never something to fill. One for a project, from a built-in set, the writer's own, or the admin's (AUI). |
| **Levels** | Switched on where they are used: adding a scene in a chapter turns scenes on. Project > Levels only lists them. |
| **One timeline** | The Outline's own Timeline view goes; the Plot's Timeline element is the one place for story time. |
| **Loose scenes** | A scene written with no place in the book yet, kept out of numbering, goals and exports until it is dragged into a chapter. |

### Draft (centre)

| Part | Decision |
|---|---|
| **Containers** | A chapter is nested containers for its acts, scenes and moments, the text inside the lowest level in use. Choosing a book shows the book as one page of its chapters. |
| **A head** | Title, status and words always; the summary line, its plotpoints, place and time, and who is named, each "collapsible and foldable with the view menu". |
| **The unit** | The lowest level in use has a title, a one-line summary, a status and its text. |
| **Status** | Read from the work: empty, sketched (a summary or plotpoints), drafted (text), revised (its notes resolved after that), done (set by the writer). One set by hand holds until cleared. Chapters and books sum it up. |
| **Highlighted words** | A menu (right-click or one key), in groups: Bold, Italic; Note; Pin a plotpoint; Mark as (placeholder, set-up, payoff, reaction, footnote); Make (character, place, item, plotline). No bar. |
| **Bold and italic** | Back as inline styles, kept in the text as markup. |
| **In the sentence** | A one-key placeholder, listed until filled; a note to self; a "next" line at the end of a sitting; titles recognised in the text. |
| **Recognition** | "the names of a character should be the title, which is automatically a keyword." Keywords are checked where the plotline is assigned. A title found where it is not assigned gets a quiet dotted mark that offers to assign. |
| **Quiet** | A draft-only switch (no spelling marks, pins or notes), one timer with timed exercises folded into it, counts that can be hidden. Smart typing and spelling are in the View menu. |
| **Read** | The text cannot be changed, and pressing a sentence flags it. Real pages. Looks: book, manuscript, e-reader width, another typeface, day or night. Its own place, apart from the cursor in Write. Read aloud as now. |
| **The page's set-up** | A column inside the Draft: page sizes, chapter openings, running heads and numbers, and front and back pages (title, copyright, dedication, contents, about the author). The project's and a book's formatting move here. |
| **Findings** | The analysis runs in Read and is a list beside the page; nothing is marked on the page; a finding opens its sentence and can become a note. |
| **Export** | Its own form, as now, opened from Read's toolbar. |

The keys in the containers (each also has a fold arrow, a grip and a + after it, and the grip's menu holds the same actions):

| Key | Does |
|---|---|
| Enter | A new paragraph. In a blank node (no title, summary, plotpoints or text): removes it and goes to the next |
| Shift+Enter | A new node after this one at the level being written in (a moment, or a scene where there are no moments); mid-text, the rest moves into it. In a chapter written in itself: breaks it down |
| Ctrl+Enter | A new parent after this one's parent (a scene, an act; from straight under the chapter, a new chapter), with a first node to write in |
| Ctrl+Shift+Enter | Breaks this node down a level at the cursor |
| Backspace at the very start | Joins to the node above |
| Tab, Shift+Tab | The next, the previous node down the page (into children first) |
| Alt+Up, Alt+Down | Moves this node with its text and marks |
| Alt+Left, Alt+Right | Moves it out or in a level: out, it is one like what it was in, after it; in, it goes into the one above it |
| F2 | This node's head |

The user's own set was the start ("shift enter a new moment node ... control tab moves to the next child node"), with leave to simplify it: Shift+Enter is the level being written in, Tab walks down the page so Ctrl+Tab is not needed (browsers keep it), and join, move and the head were added.

### Plot (right)

| Part | Decision |
|---|---|
| **At rest** | Search, add, one View menu (the tree's switches). **Here** first: the plotlines assigned to this chapter and the entries named in it; the rest of the tree folded beneath. |
| **A short card** | A chosen entry opens under its own row: name, description, keywords, its plotpoints, its picture, and Edit, which widens into the full editor. Where it appears is in the full editor. |
| **Adding** | Without a category, in one step from anywhere, also from words selected in the text; it goes to the first open spot. A new entry is a name and a description, the rest behind Edit. |
| **Assigning** | Kept, for two reasons: "to limit the number of plotline keywords that are assessed in draft copy", and so that "it becomes clear the books and chapters where the writer intends to include plotpoints related to the selected plotline". With a plotline's editor open, the Outline is a tree of checkboxes (books, arcs, chapters) for where it is relevant; with a book's, arc's or chapter's editor open, the Plot is a tree of checkboxes for the plotlines relevant to it. The drag square goes. |
| **Plotpoints** | Always on a plotline. Typed into a scene's head, one starts by picking its plotline from those assigned to the chapter. A pin on a sentence stays. |
| **Awareness** | Two switches on a placed plotpoint, the reader knows and the characters know, with a pick of which characters from those named in the scene. One the reader does not know is drawn hollow. A character has a list of what they know by each chapter. The four-state eye goes. |
| **Set-ups and payoffs** | A passage marked as one or the other, and paired; set-ups with no payoff are listed in What is left. |
| **The tree's levels** | Unchanged: element, category, subcategory, cluster, plotline, plotpoint, with subcategories and clusters optional, a plotline at any level, the writer's own categories beside the admin's, and a + on each node for what can go in it. Adding without a category is one more way in, not a replacement (the user, 2026-12-26: "make sure that plot categories, subcategories, and clusters weren't removed from the functionality"). The Add menu offers Category, Subcategory and Cluster beside Character, Place, Item, Plotline and Plotpoint; the checkbox trees and the View menu's fold switches show every level. |
| **Kept as they are** | Moments, inherited field groups, the admin's locked elements, the character, item, map and Timeline tools. |
| **Setting levels** | They and their colours move here, to the Setting element. |

### Notes (right) and Project (left)

| Part | Decision |
|---|---|
| **A note** | Four parts, in the user's words: "phases (notes assigned to the plot, outline, or draft), node (specific item in the phase, like a book, plotline, etc.), flag type (intended action from the note: review, add, remove, merge, change, simplify, expand), and note message (optional description attached to the note for later reference)". Review is the plain one. A footnote is not a note: it is text for the reader. |
| **The Notes tab** | Every note in one list, filtered by phase, node and flag type; a jot box (a note on the project, with Make it into); the placeholders; the passes. |
| **A pass** | A named filter with a done mark for each scene. No snapshot at its start; History keeps its compare and restore. |
| **Reactions** | Four: "like is a heart outline, love is a filled heart, dislike is a broken heart outline, but the break should just be a single vertical line down the center. hate is a filled broken heart split evenly vertically down the center." |
| **The Project tab** | At rest: Next, What is left (placeholders, loose scenes, intended with no plotpoint yet, scenes by status, open notes, set-ups unpaid), Goal and pace, Today from the Schedule. Folded beneath and opening into the widened section: Details, Levels, Analytics, History. |
| **Removed texts** | Inside History, restored from there. |
| **Measures** | The measure follows the work (words drafting, scenes or time revising); totals and trend with planned rest days, no broken chains; a log of sittings; counts that can be hidden. |

### The bookcase and the other interfaces

| Part | Decision |
|---|---|
| **The bookcase** | Shelves with a look inside: the shelves in a column at the right, and at the left the pointed-at project's Project tab without opening it. A closed shelf gains the Continue line. |
| **A new project** | A title, a template, or Bring in a text (paste or open a text and cut it into chapters and scenes with the splitter). |
| **The Schedule** | In the UUI bar only. The pledge and the library move to the Schedule's settings there. The writer's settings keep the pen name and the templates and gain the writer's own guides. |
| **AUI** | A card to publish structure guides. |

### What goes

The five tiles and their arranging; the Schedule, Scratchpad and Project settings tiles (their contents move as above); the assign square; the awareness eye; the Outline's Timeline view; the nine-kind popup; six reactions; the analysis at the end of the text; exercises as a thing apart; the Plan and Time systems link sections of Project settings.

### As built

The desk is behind a switch until its last slice: `DESK` in `frontend/src/deskSwitch.ts`, on when the frontend is started or built with `VITE_SCRIBLR_DESK=1` (it is apart from `features.ts` because tests stand in for that file). With it off, the Writer is the bookcase as before. (D12 made the switch a constant `true`; D13 removed it.)

**D1, the data (2026-12-26).** The desk's fields are in the project's file, optional and unread by the bookcase, the file still version 17. Version 18's upgrade (`storage/desk_rules.py`) is written and tested and not run until D12. The rules are pure functions in `frontend/src/lib/desk/`.

**D2, the frame (2026-12-26).** `writer/desk/`: `deskFrame.ts` (the geometry), `Desk.tsx` (the sections), `deskLayout.ts` and `useDeskLayout.ts` (what a project's desk remembers), `useDeskState.ts`, `useStoppedAt.ts`.

| What | How it was built |
|---|---|
| **The sections** | The boards' sizes: the left 292, the right 332, 4 between, tab strips 32. Each side's inner edge is dragged (or moved with the left and right keys) between 240 and 520, and never so far that the Draft has less than 480. The widths and the tab on each side are kept for each project. |
| **What is in them, for now** | The bookcase's five tiles as they are: Project settings as the Project tab, the Outline, the Draft, the Plot, and the Scratchpad as Notes. Each is reshaped by its own slice (D3 to D10). A tab's content is made the first time it is seen and kept after, so what was scrolled to and opened in it stays. |
| **Widening** | The last button of a side's tabs widens it over the Draft and brings it back; the Draft stays where it is beneath, so its lines do not move. Two widened sides share the room. From D3 on an editor widens its side itself, by as much as it needs. |
| **A narrow window** | Under 976 wide for the desk (two sides at their narrowest and the Draft at its) the sides fold to their strips of tabs. A tab slides its side back over the Draft as a drawer; its tab again, its Close, Escape, or a press on the Draft slides it back. A folded side is out of reach of the keyboard and the pointer. |
| **Asking for a part** | Whatever used to show a tile (the title for the settings, a bar, a search result, a note's passage) brings its tab forward, as a drawer when the desk is folded; asking for the Draft uncovers it. |
| **Where the writing stopped** | The Writer opens the project that was open when it was left (the bookcase, if the writer had closed the project). The caret's text and place are kept in the project's file (`desk.stoppedAt`; `GET` and `PATCH /api/projects/{id}/desk`), sent once the caret has rested four seconds and when the project, the Writer or the window is left; keeping it is not an edit of the project. The project opens with the caret there, a little above the middle of the page, on the page that was chosen when the text is on it. An opening that names a book, a series or another part (a spine, the Plot's bar) goes there instead. The line left for next time (`desk.next`) is kept by the same route and written in D5. |
| **A sitting** | For now a sitting is the Draft's Only the page: the sides fold, and the shell steps back (`shell/sittingStore.ts`): the UUI bar, the Helper's and the Admin's rails and the Writer's own rail are a 4px edge, each coming back over the page at the pointer, the page keeping its room. Escape ends it. The timer and draft only come in D5. |
| **The Schedule** | Not beside an open project any more (it is in the UUI bar; D10 takes its tile out of the bookcase too). |

**D3, the Outline tab (2026-12-26).** `writer/desk/outline/`: `OutlineTab.tsx`, `deskStatus.ts`, `UnitStatusMark.tsx`. The bookcase's Outline tile is untouched.

| What | How it was built |
|---|---|
| **The list** | The spines on top, as in the bookcase. Under them the chosen book's own line (its number and title, its words of its goal; a press shows the whole book in the Draft) and its arcs and chapters, nothing lower. An arc folds at a press and stays folded, per project. A chapter is its status mark, its number in the book, its title and its words; a press shows it in the Draft. The Outline's Timeline view is not in the desk. |
| **Editors** | A node's pencil opens its editor beside the list, and the side widens by 360 over the Draft for it. Close, Escape, the pencil again or the side's own button brings the side back. A series' settings (from its name among the spines) open there too. What is just added (a chapter, an arc, a book, a series) opens there with its title to type. |
| **Status** | In the desk's words (empty, sketched, drafted, revised, done), read from the work: a node with nothing under it from its own (a summary or a plotpoint is sketched, text is drafted, every note on it resolved is revised); one with lower levels is as far as the least far of them, and begun as soon as one is. Done is only ever said. One said by hand holds until **Read it from the work**. The file takes either set of words, and each mode reads the other's. |
| **Levels** | Chapter and Arc are always offered under the book, Series beside the spines, and a loose scene under the chapters: the first use of a level switches it on in the project's settings. (Acts, scenes and moments inside a chapter are added in the Draft, from D4.) |
| **Loose scenes** | A scene with no chapter yet: under its book, marked `loose`, listed under the chapters with its words. Adding one chooses it, so the Draft is its page to write on at once. It is put into a chapter from its row (a list of the book's chapters) or by dragging it onto a chapter, and is then a scene like any other, last in that chapter; Undo takes it out again. Its words are not in its book's count or goal, and it is in no export, until it is placed; the project's total counts everything written. There are none before there is a book: the project's own text is where to write then. |
| **A text follows its node** | Found while building this: a scene moved to another chapter left its text filed under the old chapter, so it showed empty once the project was opened again (the words were still in the file). Now a node takes its texts along when it moves, with the marks and notes on them, and a text stranded that way before comes back by itself the next time its chapter is read (`storage/draft_homes.py`). This is fixed for the bookcase too. |

**D4, the Draft's containers and keys (2026-12-26).** `writer/desk/draft/`: `Container.tsx` (a container and its head), `containers.ts` (the page's rows put inside one another), `useHeads.ts` (what a head shows, and dragging), `useTreeKeys.ts` (a key's step, done), `DeskMenu.tsx`, `useDraftView.ts`; `desk/outline/ChapterCards.tsx`. The rules are `lib/desk/treeMoves.ts` (the keys) and `lib/desk/inlineMarks.ts` (bold and italic). The Draft itself is still `bookcase/draft/DraftTile.tsx`, which draws its rows as before when the switch is off.

| What | How it was built |
|---|---|
| **Containers** | A chapter is its number and its title, large, and under them its acts, scenes and moments, each a box inside the one it is in, the text in the lowest. A book chosen is each of its chapters so, down one page. The project's own text before there is a book, and a text left beside a lower level, are rows as before. |
| **A head** | One line: the grip, the fold arrow, what it is (Scene 2), its title, its status, its words, a plus. Under it the parts, each shown or not from the View menu: the summary line; its plotpoints (a press shows one in the Plot; on a node that has the text, each is pinned to the sentence the caret is in, shown there, or unpinned); its place and time, to read, with a pencil to its editor; who is named (the plot's entries found in its text: by title anywhere, by keyword where the plotline matters). The title and the summary are typed in the head. A chapter has the same parts under its title. |
| **Status** | A press on the mark: one of the five said by hand, or Read it from the work. |
| **The View menu** | In the Draft's bar. The head of a container: Summary, Plotpoints, Place and time, Who is named. The page: The text (off, the page is the chapter's outline, its heads alone), Fold every container. While writing: Spelling, Smart typing (the project's own settings, moved here). The parts and the text are kept for the writer, what is folded for each project. A text asked for from elsewhere (a search, a note, where the writing stopped) is uncovered. |
| **Shift+Enter** | A new node after this one, of its level. At the end of a text it is there at once, empty, with the caret in it. With words after the caret, those go into it. In a chapter written in itself, with no lower level yet, there is no level to add one of: the chapter is broken down instead (what is written is its first scene, the caret is in a second). In the project's own text it is still a line break. |
| **Ctrl+Enter** | A new one like what this is in, after that, with a first node of this level to write in (from a moment: a new scene with a first moment). From straight under the chapter, or from a chapter written in itself, that is a new chapter after this one, and the Draft goes to it. |
| **Ctrl+Shift+Enter** | The node gets the first lower level the project uses (scenes, where none is; moments in a scene): what is before the caret in a first one, the rest in a second. With no words before the caret one lower node has all of it. A moment has nothing lower. |
| **Backspace, Enter** | Backspace at the very start of a text puts it at the end of the one above, as a paragraph of it, its plotpoints with it, and the node goes. Enter in a node with no title, summary, plotpoint or word takes it away, and the caret is in the next. |
| **Alt and the arrows** | Up and down: among what it is beside; past the edge, into the container beside what it is in, when that holds its level and has no text of its own. Right: into the one above it. It stays what it is where that fits (a scene after an act goes into the act); where it does not, it is one of what is in there (a scene into a scene is a moment of it, and that scene's own words go into a first moment before it). Left: out of what it is in, to after it, as one of those (a moment out of a scene is a scene). Not out of the chapter. |
| **F2, Tab** | F2: the head's title, all of it chosen. Enter there goes on to the summary, and from the summary into the text. Tab and Shift+Tab: the next and the previous text that shows. |
| **Words that move** | A key that parts or joins texts moves the words on the server, whole, with the pins, notes and flags on them (`POST /drafts/arrange`), and then changes the outline in one step (`stepOutline` in the workspace). A node that changes between a moment and a higher level keeps its id, so its plotpoints and notes stay; only where its words are kept changes. Such a step is not undone by Undo (the words would be left without their node): the line that says what happened offers **Put it back** (after a split, a join, a break-down), until the next step. While a step is on its way nothing is typed. A step that moves no words (a new empty node, a move among siblings) is an ordinary step of Undo. |
| **The grip** | Dragged, it moves the container with all that is in it: beside one of its own level, or into one that holds its level and is not written in itself. Pressed, its menu has what the keys do, and Its editor (in the Outline, for the place, the time and the notes), Fold, Make it a loose scene (a scene), Delete (what was written is kept with the removed texts). |
| **Adding** | The plus on a head: one more of its level after it. Under a chapter: Act, Scene, Moment (into a chapter written in itself, its words go into the first). A level is switched on in the project's settings when it is first used. |
| **Bold and italic** | Ctrl+B and Ctrl+I, and B and I in the bar. Kept in the text as `*italic*`, `**bold**`, `***both***`. The rule of D1 was made one that can say everything the editor can: a run of one, two or three asterisks is a switch (one italic, two bold, three both), each style read on its own, so an italic sentence may start with a bold word. An asterisk of the words themselves is left as it is where it cannot be read as a switch (`5 * 3`) and written `\*` where it could. A pin, a note or a flag keeps its place: it is counted in the saved text, markup included, and the editor knows which characters are which. The reading views show the styles; read aloud leaves the markup out. With the desk off a text shows as it is saved. Exports read the styles from D9. |
| **The chapter's cards** | In the Outline tab a chapter's row has Cards. The side widens by 500 over the Draft and shows that chapter's acts, scenes and moments as stacked and nested cards with no text: the same heads, typed in the same way, the same parts from the same View menu, the same grips and menus, Act, Scene and Moment under them. An editor opened from a card lies over the cards until it is closed. |
| **Left for later slices** | The Analysis under the page (to Read, D9). What was beside the text in the bookcase, the chapter's plotlines and the eye, is not in the desk's Draft: the heads have the plotpoints, and the Plot tab's Here (D6) and awareness (D7) take the rest. A plotpoint typed into a head (D7). The menu on highlighted words (D5). |

**D5, the drafting aids (2026-12-26).** `writer/desk/draft/`: `Sitting.tsx` (a timed sitting's clock, and what is offered on a name), `StatusLine.tsx`, and in `DeskMenu.tsx` the menu itself (`Menu`, which can hold choices side by side as icons). In `bookcase/draft/`: `DraftTile.tsx` (the menu on the words, the marks, the sitting), `DraftRow.tsx` and `DraftText.tsx` (how the marks look; a layer of the editor, `known`, for the plot's names), `NotePop.tsx`. `desk/useStoppedAt.ts` keeps the line for next time.

| What | How it was built |
|---|---|
| **The menu on the words** | Right-click, the Menu key or Shift+F10, or the highlighter in the bar. It is for what is highlighted, or with nothing highlighted for the sentence the caret is in. Bold, Italic. Note (the bookcase's popup, until the Notes tab of D8). Pin a plotpoint: the plotpoints placed on this node, a tick pins one to the words or unpins it. Mark as: Placeholder, Set-up, Payoff, Footnote. A reaction: Like, Love, Dislike, Hate, side by side. With the caret on a name of the plot: Show it in the Plot, and Assign it to this chapter where it is not. A choice closes the menu. Highlighting words no longer opens anything by itself. |
| **A placeholder** | Ctrl+K. Words highlighted are marked; with none, TK is put in at the caret and marked, and the writing goes on. It is a box around the words. The status line counts those on the page (3 to fill) and a press goes to the next one. Pressed, a placeholder opens the menu, where it is said to be filled: the mark goes, the words stay. One whose words were deleted is filled. The list of every placeholder is the Notes tab's (D8), What is left is the Project tab's (D10). |
| **Set-up and payoff** | From the menu, on words: one line under a set-up, two under a payoff. Pairing them and listing the unpaid ones is D7. |
| **Names of the plot** | An entry's title found in the text (or a keyword, where its plotline matters) has a thin line under it where its plotline is assigned: pressed (or Ctrl+. with the caret on it), its entry is shown in the Plot, the caret staying in the text. Where it is not assigned, the line is dotted, in the accent: pressed, it offers Assign it here (to the chapter) or Not here (remembered for that chapter, with what the bookcase remembered so). A loose scene has no chapter to assign to: a name there is only underlined. |
| **The status line** | Under the page, in place of the footer: where the caret is (Chapter 2, scene 1), the words of that node, the words of this sitting, how many placeholders are to fill, a note to self, and Next. |
| **A note to self** | Ctrl+J, or the pencil in the status line: a line is typed, Enter keeps it as a jotting of the project (it is in Notes), and the caret is back in the text. |
| **Next** | A line in the status line, kept with the project as it is typed (`desk.next`): what comes next, for when the writer is back. It is offered when a sitting ends. The Project tab and the shelf's Continue line show it from D10. |
| **The timer** | The clock in the bar: 10, 15, 25 or 45 minutes, with two switches that are kept: With a prompt, in a loose scene, and Hide the counts until it ends. Starting it turns Only the page on, so the shell steps back. While it runs its time is in the bar, with Pause and Stop now. When it ends: the words and the minutes are said, the line for next time is offered, and the desk is back (when it was the sitting that turned Only the page on). With a prompt, a loose scene is made with the prompt as its summary and the sitting is written there; prompts are the writer's own exercises from the Schedule first, then a plotpoint not placed anywhere and a character long away, given in turn. A writing exercise started from the Schedule is such a sitting, with its own prompt and minutes, and is marked done in the Schedule when something was written. The bookcase's overlay (`Exercise.tsx`) is not used as a desk. |
| **Draft only** | In the View menu. Nothing is marked on the words (notes, pins, placeholders, set-ups, names, spelling), there are no dots, and a press opens nothing. A chip in the bar says so. Kept for the writer. |
| **Hide the counts** | In the View menu: the heads and the status line have no numbers. Kept for the writer. The Outline's and the bars' numbers are the Project tab's to hide (D10). |
| **Tools that dim** | In a sitting, or with Only the page, the bar and the status line dim while the typing goes on (the clock stays). The pointer, or two and a half seconds without a key, brings them back. |
| **Found while building this** | Marks read before their chapter's text was (any chapter opened after the first) were not drawn on it until something changed. They are drawn when the text is read. Fixed for the bookcase too. |
| **Left for later slices** | Make (a character, a place, an item, a plotline from the words): D6. Pairing a set-up with its payoff, and a plotpoint typed into a head: D7. The four reaction icons and one note popup in place of the bookcase's: D8. A node parted with the caret inside bold or italic words leaves that phrase's asterisks showing on both sides (they can be deleted). |

**D6, the Plot tab (2026-12-26).** `writer/desk/plot/`: `PlotTab.tsx` (the tab), `PlotHere.tsx` (what is here), `ShortCard.tsx` (a node's card under its row), `addEntry.ts` (where a new entry goes, and making it). The tree is still `bookcase/plot/PlotTree.tsx` and the editor `NodePane.tsx`: the tab draws them, the tree without its own bars. With the switch off the Plot is the tile, unchanged.

| What | How it was built |
|---|---|
| **One line of tools** | The search, a plus (Add), and View. The tree's three bars of switches are gone from the tab: everything they held is in the View menu. |
| **Here** | At the top, with where that is (Chapter 2: Brenford): the plotlines assigned to what the Outline has chosen, then the entries named in its text that are not assigned to it, drawn in outline as the tree draws what does not touch the place chosen, and marked "named, not assigned". With nothing chosen it says to choose a book or a chapter. Each row keeps its assign square until the checkboxes of D7. |
| **The rest of the plot** | Under Here, a heading that folds (kept for each project): the tree as it was, every level of it (the elements, the writer's own categories beside the admin's, subcategories, clusters, plotlines, places, plotpoints), with each row's own plus, its grip and its square. |
| **A short card** | A press on a row opens its card under it: what it is and what it is in (Plotline in Conflict › Secrets), a character's portrait or a place's outline, its title and its description (typed there; the admin's are read), its keywords, its plotpoints with where each is and its square, a Plotpoint button, and Edit. A second press shuts it. Pressed in Here it opens in Here, pressed in the tree under its row there; opened from elsewhere (a name in the Draft, a search) it is in Here when the node is there. A plotpoint pressed opens its plotline's card with it pointed at. A character's, an item's and a place's name is its own thing's and is given in its tools. |
| **Everything about it** | Edit, or the side's own Widen with a node open: the node's whole editor as it was (fields, inherited field groups, span, plotpoints, notes, Delete) beside the list, the side wider by 520 over the Draft. A node with tools of its own (a character, an item, a place and its map, the Setting element's map, the Timeline) has the Draft's whole room. Another row pressed, the editor follows. Closed from its own button, or by bringing the side back to its column. In a narrow window it is the same, in the drawer. |
| **Add, named first** | The plus: Character, Place, Item, Plotline, Plotpoint (of the plotline that is open); to organise: Category, Subcategory, Cluster (of the group that is open); A preset. A line at the top asks for the name and says where it will go; Enter makes it there, opens its card, and the line is ready for the next (Escape, its close, or pressing a row puts it away). The plus on a row of the tree asks in the same line, with the row as the place. |
| **With no category chosen** | An entry added from the plus goes into the group that is open (the node chosen, or the nearest group above it) when that is of its element and takes plotlines; else a character or an item goes to its element's first open group (the rule its plotline follows when it is made in the cast or the items), a plain plotline to the first of the writer's own categories, a place into the place that is open or to the top of Setting. Where its element has no group at all one is made, named Unsorted. Nothing about the levels changed: this is one more way in. |
| **Make from the words** | The menu on highlighted words (D5) has Make from these words: Character, Place, Item, Plotline. It is named by the words (without their bold or italic), filed as above, assigned to the chapter the words are in, and shown in the Plot. From then on it is a name of the plot: underlined where it is written. Offered for a selection of up to 80 characters on one line that is not an entry's name already. |
| **The View menu** | Show: All, Assigned, Not assigned, Only what touches this chapter. Here first, Descriptions, Keywords and links, Plotpoints in the tree. Order: A to Z, My own order, Elements above my plots. Fold a whole level: Categories, Subcategories, Clusters, Places, Plotlines (ticked: folded). Threads (the plotlines along the chapters, until the Grid of D7). The tree's switches are the ones the tile has: a change in one is a change in the other. |
| **The Setting levels** | In the Setting element's editor, under its places. They are no longer in the Project tab as a desk. |
| **Left for later slices** | Assigning by checkboxes both ways, the Grid in place of Threads, the two awareness switches and who knows, a plotpoint typed in a scene's head, plotpoints dragged from the card onto a scene: D7. The node's notes as the Notes tab has them: D8. An item's picture on its card. |

**D7, assigning, the Grid, who knows, pairs (2026-12-26).** `writer/desk/plot/`: `ticks.ts` (what a tick says and what a press does), `TickBox.tsx`, `KnowsList.tsx`; `desk/outline/Grid.tsx`; `desk/draft/headPoints.tsx` (a head's plotpoints: adding one, who knows). What assigning means is still `bookcase/plot/assigning.ts`; who knows is `lib/desk/knows.ts`. On the server, `PATCH /marks/{id}` takes `pairId`.

| What | How it was built |
|---|---|
| **A plotline's ticks, in the Outline** | While a plotline's editor (or a place's) is open in the Plot, the Outline says so in a line, and the book's own line, each arc and each chapter has a tick for it: on (it matters there and in all that is inside), in part (a dash: only somewhere inside, or there and switched off somewhere inside), or off. A press makes it a full tick, or takes a full tick off. Ticked, the plotline is assigned to that node and nothing inside says otherwise; unticked, it is taken from the node and from everything inside. A chapter unticked inside a ticked arc is switched off for that chapter alone. A loose scene has no tick. Each press is one step of Undo. |
| **A chapter's ticks, in the Plot** | While a book's, an arc's or a chapter's editor is open in the Outline, the Plot says so in a line and every plotline, in Here and in the tree, has the same tick for that node. |
| **Otherwise** | A plotline's row ends in the number of places it is assigned to; a press opens its editor, where the Outline is ticked. The plotline's drag square is not in the desk. A plotpoint keeps its square, in the tree and on its plotline's card: it is dragged onto a scene. |
| **The Grid** | A button on the book's line in the Outline. It has the Draft's whole room, the Plot staying at the right. The book's chapters down, under their arcs; its plotlines across (those meant anywhere in the book, or with a plotpoint in it), by element and then by name, all of them or one element's. A cell is tinted where the plotline is meant in that chapter, with a ring where it has no plotpoint there yet, and holds the plotpoints placed in the chapter, hollow where the reader does not know yet. A chapter unfolds to its scenes (an act's among them), each with what is placed in it. A plotline's name, or a plotpoint, shows it in the Plot; a chapter's or a scene's name shows it in the Draft. It only shows: nothing is assigned in it. An editor or a chapter's cards opened meanwhile lie over it. Threads is no longer in the Plot tab. |
| **A plotpoint from a head** | A plus at the end of a head's plotpoints, on a node that takes them (a chapter, and the lowest level in use). For each plotline of the chapter: A new plotpoint, and its plotpoints that are placed nowhere yet. A new one is worded in the head: Enter adds it to its plotline (in its first field of beats) and places it here, Escape drops it. One not placed yet is placed at a press. With no plotline assigned to the chapter the menu says so and opens the chapter's editor, where the Plot is ticked. A loose scene has no chapter yet, so none to pick from. |
| **Who knows** | On a placed plotpoint, in a head and on its plotline's short card: The reader knows, The characters know, and under the second which characters, picked from the characters named in that text (plotlines of the Character element). Nobody picked is everyone named there, and follows who is named; all of them ticked is nobody picked again; the last one unticked, and the characters do not know. A plotpoint the reader does not know is hollow, its edge only: in the head, on the card and in the Grid. The answers are said outright in the file from the first change (`readerKnows`, `charactersKnow`, `knownBy`), the old stage let go; a placement without them is read from its stage, as before. |
| **What a character knows** | In a character's editor (any plotline of the Character element), under its fields: by chapter, each plotpoint they come to know, at the first chapter they do. That is where it is placed with the characters knowing, and they are picked there, or nobody is picked and they are named in that text. A press shows the plotpoint in the Plot. |
| **A set-up and its payoff** | The menu on a set-up's words has Its payoff: the payoffs not paired yet, each by its words and where it is, and a press pairs them; on a payoff's words, Its set-up, the same. Paired: Go to the other (the page goes there, or says where it is), and Take the pair apart. A set-up has one payoff: pairing again frees what either was paired with, and deleting a mark frees its partner (`PATCH /marks/{id}` `pairId`, between a set-up and a payoff only). The set-ups not paid yet are listed by What is left (D10). |
| **Left for later slices** | Structure guides over the Grid, the list and the cards (D11). The assign tool's own file and the eye go with the tiles (D12). |

**D8, the Notes tab (2026-12-26).** `writer/desk/notes/`: `NotesTab.tsx` (the tab), `notes.ts` (what a note is, the filter, a pass's scenes), `usePasses.ts`. The note popup is still `bookcase/draft/NotePop.tsx`, with a desk's form; the four hearts are `FourHeartIcon` in `assets/icons`. On the server: a flag takes a `title` and what it `became`, and the passes have a route of their own (`GET` and `PUT /api/projects/{id}/desk/passes`). With the switch off the Scratchpad is the tile, unchanged.

| What | How it was built |
|---|---|
| **A note** | Four things: its phase (Draft, Outline, Plot, Project), its node (the words it is on, the outline's node, the plot's, or the whole project), its flag type (Review, Add, Remove, Merge, Change, Simplify, Expand; Review is the plain one) and a message, or none. It is kept as a revision flag, as before. Until the upgrade of D12 two older things are read as notes as well: a note of the bookcase on words (a Review on them) and a jotting of the Scratchpad (a Review on the project). |
| **The list** | Every note, newest first. Each: its flag type (pressed, a menu to change it), its phase, where it is (pressed, it is opened there: its words in the Draft, its node in the Plot or the Outline), the words it is on, and its message, typed in place and kept when its box is left. A tick resolves it (it leaves the list; Resolved shows those, to reopen), a bin deletes it, with Put it back for a while. |
| **The filter** | Phase: All, or any of the four. Flag type: every type, or any of the seven. Where: everywhere, in what the Outline has chosen (a chapter, or the chapter of what is chosen), or about a plotline: the notes on it and on its plotpoints, and those in the chapters where it matters. Resolved. A count says how many of the open notes show. |
| **The box to jot in** | At the top: a line, Enter. It is a Review on the whole project. A note on the project has Make it into: a task of the plan, an outline node, a plotpoint, text of the draft, or a note on the node the Outline has chosen; the note then goes, or stays with a line saying what it became. A note to self from the Draft (Ctrl+J) is one of these. |
| **A pass** | A named filter with a done mark for each scene. The plus beside Passes names the filter as it is now; each pass is a chip with how many of its scenes are done. Chosen, a pass sets the filter to its own, and the filter changed while it is chosen is kept in the pass. Under its name: its scenes, the lowest level in use under each chapter in the book's order (a chapter with nothing lower is one itself; loose scenes are not among them), and with a plotline only the chapters where it matters. A tick marks a scene done, its name shows it in the Draft. Renamed in place; deleted with Put it back, its notes staying. The passes are the project's revision passes (kept where they were, with what they filter and the scenes done beside their kinds). |
| **To fill** | Under the notes, a heading that folds: every placeholder still in the text, with its words and where it is. A press goes to it; a tick says it is filled (the mark goes, the words stay). |
| **The popup on words** | Note in the menu on the words opens one popup: what is noted there already (to resolve or delete), the seven flag types with Review chosen, a message that may be left empty, and Add note. Footnote is the eighth choice and is not a note: it is text for the reader, and needs its words. What is pinned and how the words are liked are the menu's, not the popup's. |
| **Four reactions** | In the menu on the words: like is a heart outline, love the heart filled, dislike the outline with one line straight down its centre, hate the filled heart split evenly down its centre. One of the bookcase's strongest (3 of 3) reads as the stronger of the two. |
| **Left for later slices** | Removed texts are in History (D10); What is left counts the open notes, the placeholders and the set-ups not paid (D10). Notes made in Read (D9). The upgrade that turns the older notes and jottings into flags is run with the switch (D12). |

**D9, Read (2026-12-26).** `writer/desk/draft/`: `DeskRead.tsx` (the pages), `ReadCols.tsx` (the columns beside them: the page's set-up, the findings), `deskRead.scss`; the geometry is `lib/desk/readPages.ts`. The page of sentences inside is still `bookcase/draft/ReadPage.tsx`. On the server the exports read the text's bold and italic and the page's set-up (`pdf_export.py`, `epub_export.py`). With the switch off the Draft's four views are as they were.

| What | How it was built |
|---|---|
| **Write or Read** | The Draft's bar has two views as a desk. In Read nothing of the text can be typed in: a sentence pressed (or words highlighted) opens the popup of D8, with the flag types and, here, the four hearts as well. |
| **Real pages** | The text is set in pages of the size that is set up, the browser laying it out one column to a page; a page is drawn round each column with its margins, its running head and its number. One page shows, or two as an open book when both stay readable (the first page on the right, alone); a page too tall for the room is shown at the width it fits and scrolls. The pages are turned with the arrows under the page, Page Up and Page Down, the left and right keys, Home and End; under the page it says which page of how many. Going to a sentence (a finding, a search, the up and down keys, what is read aloud) turns to its page. |
| **Looks** | Book: the page as it is set up. Manuscript: a letter page, an inch round it, typed and double spaced, the author's surname, the title and the number at its head. E-reader: a narrow screen. Another typeface: the text's own, a serif, a sans-serif, a typewriter. The night page, as before. Read aloud is a switch in Read's bar. The look and the typeface are kept for the writer. |
| **Its own place** | The first sentence of the page on show is kept for each project and for what is being read (a chapter, the book), apart from where the writing stopped; Read opens there. |
| **The page's set-up** | A column inside the Draft, beside the page. Size (5 by 8 to US Letter) and the four margins in inches (empty: what the size gives). A chapter opens: on a new page or not, its heading at the top, a third or half of the way down, saying its number and title or one of them, with or without a large first letter. Running heads: what the left-hand and the right-hand page say (nothing, the author, the title, the chapter), and where the number is (none, the foot's middle, the foot's edge, the head's edge); a page a chapter opens on has no running head, and the pages before the text no number. Front and back pages: a title page, a copyright page, a dedication, contents (with the pages the chapters open on), about the author; each a page of its own, of a book only. How the text looks (font, size, spacing, indent) is set there too. It is kept with the project's draft format. The Project tab no longer has the draft's formatting or the export as a desk. |
| **Findings** | A column beside the page: Read this text over. Repeated words and phrases, adverbs, filter words, sentences over 25 words, the reading level, and the plotlines the chapter may belong to. Nothing is marked on the page: a finding pressed goes to its sentence, the next place at each press, and its note button makes it a note on that sentence. The analysis is no longer at the end of the page that is written on. |
| **Export** | From Read's bar, as a column, its form as it was. A PDF can be asked for on the page as it is set up: that size, its margins (one side margin, the mean of the inside and the outside), how a chapter opens, the running heads and the number. |
| **What the exports read** | Bold and italic words are bold and italic in a PDF and an EPUB (before, their asterisks would have been printed). A book's copyright page, dedication and about-the-author page are in both whenever they are set; an EPUB's chapter headings say what the set-up says. |
| **Left for later slices** | Mirrored margins in a PDF, and a large first letter there. A page's footnotes at its foot (they are under their passage). |

**D10, the Project tab and the bookcase (2026-12-26).** `writer/desk/project/`: `ProjectTab.tsx` (the tab), `LookInside.tsx` (the bookcase's left, and `useGlances`), `BringIn.tsx`, `projectTab.scss`; the rules are `lib/desk/whatIsLeft.ts` (from D1), `lib/desk/measures.ts` and `lib/desk/bringIn.ts`. On the server, `GET /api/projects/{id}/desk/glance` says of a closed project where the writing stopped, the line left, and how many placeholders, open notes, unpaid set-ups and loose scenes it has.

| What | How it was built |
|---|---|
| **Next** | The first card of the Project tab: the line left for next time (the same line as the status line's, typed in either), where the writing stopped (the node's place in the outline and the day), and Continue, which puts the caret back there. The place follows the caret while the project is open. |
| **What is left** | The scenes by how far they have come (empty, sketched, drafted, revised, done; the lowest level in use under each chapter, loose scenes apart). Then a line for each thing still open, each a way to it: placeholders to fill and open notes (the Notes tab), loose scenes to place (the Outline tab), set-ups with no payoff (each by its words, opened in the Draft), and the chapters where a plotline is intended (assigned) with no plotpoint placed yet (each opens its chapter; five show, the rest behind And more). |
| **Goal and pace** | The measure follows the work: while a scene is still empty or only sketched it is words against the book's word goal (the book of what the Outline has chosen, else the first); once every scene is drafted it is scenes revised. Under it the trend: the last seven days beside the seven before (more than, fewer than, about the same as), with a usual week when there is one; a week is never below nothing, and nothing is said of days missed. While drafting, the usual pace and when the book would be done. Sittings folds a log of the days something was done (words, sittings, notes resolved), newest first; a day away is not in it. |
| **Hide the counts** | The switch beside Goal and pace is the View menu's Hide the counts: with it off there are no numbers in the Project tab, under the Draft, in the Outline's list or on the two bars. |
| **Today** | What the Schedule has for this project today, by its time, done ones struck through. The calendar button opens the Schedule's drawer under the top bar. |
| **Folded beneath** | Details, Levels, Analytics, History and Delete, each opened from its name and kept open or shut for the writer. Analytics and History widen the section over the Draft. The Plan and Time systems sections of the old settings, which only pointed elsewhere, are gone; formatting and export are beside Read (D9), the Setting levels on the Setting element (D6). |
| **Removed texts** | In History, under the list: every text whose row was taken out of the outline, put at the end of another text or deleted for good. History's name says how many there are. |
| **A look inside** | With no project open, the bookcase's left (where the Schedule's tile was) is the project pointed at (hovered, or focused by key), on that project's own fill: its title, books, chapters and scenes; Next, with Continue; What is left (placeholders, loose scenes, open notes, set-ups with no payoff; each opens the project on the tab that has it); Goal and pace (its words against its goal, its plotpoints placed). |
| **The Continue line** | A closed shelf written in has a line under its title: where the writing stopped, then the line left for next time. A press opens the project with the caret there. A closed shelf is 24px taller for it. |
| **Bring in a text** | A button at the end of the new-project row opens a form in the bookcase's left: a title (the one already typed is taken over; a file's name fills an empty one), Open a text file (.txt, .md) or a box to paste into. The text is made ready: paragraphs parted by blank lines (lines broken at a margin are joined; with no blank lines every line is a paragraph), a line that names a chapter (Chapter 3, Part Two, Prologue, a number alone) made a heading, a line of stars or dashes a scene break. It says how many words, chapter headings and scene breaks it found. Make the project makes it (with no template), puts the text in as the project's own, and opens the splitter with a cut at each chapter heading and none at the scene breaks: the writer changes the cuts there. A chapter is cut into scenes the same way, at its scene breaks. |
| **The Schedule** | Not in the Writer as a desk: the bookcase has no Schedule tile and the Writer's settings say where the pledge and the library went. They are in the Schedule's own settings (the gear on the Schedule in the top bar's drawer), for an account that writes. A writing exercise started in that Schedule takes the writer to the Writer, where it is a timed sitting of the Draft as before; the top bar's reminder opens the drawer. |
| **Left for later slices** | Planned rest days are not read: the trend never counts a day missed, so there is nothing for them to excuse yet. A Word file is not read (plain text and Markdown only). A project brought in takes no template. |

**D11, structure guides (2026-12-26).** `writer/desk/guides/`: `useGuides.ts` (the guides there are, and a book under one), `GuidePicker.tsx`, `BeatMarks.tsx`, `GuideEditor.tsx`, `guides.scss`; the rules are `lib/desk/guides.ts` (from D1). The admin's page is `admin/guides/GuidesConsole.tsx`. On the server, `api/guides.py` over `storage/guides_store.py` keeps the writer's own and the admin's in `guides.json` beside the account, and a project's `guideId` is set by `PATCH /api/projects/{id}`.

| What | How it was built |
|---|---|
| **A project's guide** | One for the project, laid over each of its books. It is chosen under the book's name in the Outline tab: No guide, or one of the built-in set (Three acts, Four parts, Five acts, Seven points), From Scriblr (what the admin has published), Yours (the writer's own). The line about the guide is said under the picker. A guide that is gone is no guide. |
| **Where a beat falls** | A beat is at a share of the book's words. Each chapter is a stretch of the book: the words it is to have (its own goal, or its share of the book's), or its words once they pass that or when there is no goal; a chapter with nothing to measure counts as an average one. A beat is in the chapter whose stretch holds its share. |
| **The markers** | Above a chapter's row in the Outline's list: the beats that begin in it, each a small label with an edge at its left (a stretch is underlined too). In the Grid: a column of its own beside the chapters, named for the guide, where the stretches a chapter is inside are said as well (in italics). Over a chapter's cards: one line of the same. A marker's tip says what the beat is and where (at 50% of the book, or 25% to 75%). Nothing is pressed and nothing is filled. |
| **The writer's own** | In the writer's settings, Your structure guides: each with its beats as ticks and bars on a strip. A guide is changed, copied or deleted (asked twice); a new one starts empty or as a copy of one there is. Open, it is a name, a line about it, and its beats: a name, At %, To % (empty for a point) and a line about it. What is typed is kept when Keep is pressed, clean: beats named, inside the book, in order, a stretch only when it ends after it starts, 40 at most. |
| **The admin's** | Configuration > Guides in the Admin UI: the same editor, with Published on each guide. A draft is the admin's alone; published, it is in every writer's picker. |
| **Left for later slices** | A guide for each book (a project has one). Markers in the Draft itself. |

**D12, the switch (2026-12-26).** The desk is the Writer for everyone: `frontend/src/deskSwitch.ts` is a constant `true`, `bookcase/OpenShelf.tsx` draws the desk and nothing else, and `bookcase/Bookcase.tsx` is shelves with a look inside. On the server a project's file is version 18 (`PROJECT_FILE_VERSION`), and `storage/desk_rules.py` runs when an older file is read.

| What | How it was built |
|---|---|
| **The upgrade** | The first time a project written before the desk is read, its file is brought to the desk's rules and written back once as version 18; the file as it was is kept beside it as `project.json.v17.bak`. A level said to be an idea is empty, one said to be outlined is sketched (revised and done stay). A placed plotpoint's awareness (the eye's four states) becomes who knows: front is the reader and the characters, back the reader alone, mid the characters alone, off neither; what was already said outright is kept. A reaction of three is one of two. A note on words becomes a note of the Notes tab on those words (a Review, resolved if it was), and a Scratchpad jotting a Review on the whole project, keeping what it was made into. A project whose outline or plot cannot be read is left as it is until it can. |
| **What went** | The five tiles' arranging (`ShelfTiles.tsx`, `columns.ts`, `arrangements.ts`, `useArrangement.ts`) and each project's saved arrangement; the Project settings tile (its parts are the Project tab's folds, `desk/project/projectParts.tsx`); the Scratchpad tile; the timed exercise that lay over the tiles (`Exercise.tsx`: an exercise is a sitting of the Draft); the Schedule tile beside the shelves and its rail button. |
| **The tests** | The tests of what went are gone with it. The old shelf's tests of the Draft (typing and saving, find and replace, the splitter, a loose text, spelling) run on the desk's containers; the settings' (name and description, levels, deleting) on the Project tab's folds. |
| **The design system** | The Bookcase, Plot, Outline, Draft and Project pages say the desk, and their previews draw it (`designSystem/cards.tsx` sets a side's tab in place of an arrangement). |
| **Folded away (D13, 2026-12-26)** | What D12 left in the tree and no longer drew is removed: `PlotTile.tsx`, `OutlineTile.tsx`, `OutlineRow`, `Threads.tsx` with its rules, the Outline's Timeline view (`shelf/TimelineTile.tsx`) and the lanes' button to it, `AwarenessEye.tsx`, the plot beside the text, the analysis under the text and the popup's bookcase form. Their tests of the parts the desk still uses are on the tabs: `desk/plot/PlotTools.test.tsx` (the tree, a plotpoint's square, the node's editor, the elements, a place's map, time, the Timeline's views) and `desk/outline/OutlineForm.test.tsx` (the spines, a node's form). The shared parts have the desk's one way and `deskSwitch.ts` is deleted. |
| **The square (D13)** | A plotline has none: its row ends in a tick or a count, and its editor's head has only its name. A plotpoint keeps its square (dragged onto a chapter, a head or a sentence; pressed, its places are lit and listed, with no eye). |
| **Awareness (D13)** | Nothing steps the four states any more, and a new placement carries no `awareness`: who knows is `readerKnows` and `charactersKnow`, and nothing said is known to everyone. A placement from before the desk keeps the one it had below a chapter until a switch is set. (Before this the frontend put front-stage back on every placement the upgrade had cleared, and the plot was saved once when such a project was opened.) |
| **Not in the desk** | Threads' rows (a plotline's quiet stretches along a book, and Setting's places by chapter with their fold to a level, ST10) have no counterpart: the Grid shows where a plotline is meant and what is placed, by element. The chapters in story order with their flashbacks (the Outline's Timeline view) are read on the Timeline element's Scenes lane only. |

## Moved to a later version

- **WUI v2**: Dash > Readers; Outline > Publish. They are held back by one switch, `V2_FEATURES` in `frontend/src/features.ts` (code and saved data kept), which also covers what only means something with them: a chapter's Publish button and published date, the Preview's published versions, the For readers sections of Characters and Maps, and the Footnote tool's content flags and Published switch. (Project > Items was held back too until 2026-12-04; it is back in v1, see Items.)
