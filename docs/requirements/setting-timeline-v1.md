# Setting and Timeline, version 1: requirements

A redesign of the **Setting** element's map builder, and a new plot element, **Timeline** (see the [roadmap](../roadmap.md), Setting and Timeline). It replaces Maps v1 and the Setting rows of [`wui-v1.md`](wui-v1.md), and the project's time systems.

**Interview**: eleven rounds of questions, 2026-12-20 and 2026-12-21. The user changed direction in round 8:

> instead of thinking of maps and time as needing to adhere to the limits of categories, subcategories, clusters, and plotlines, I want the nested levels to represent the complexity of the mapping and time system.

In round 9 the Timeline became **mostly read-only** ("to view other plot element plotlines and plotpoints chronologically"). The answers from before the turn that it overrides are not kept here. Where an answer said more than the options offered, its words are kept.

The **mockup** was approved on 2026-12-21 (the Design canvas *Setting and Timeline: maps as levels, time as a view*: a clickable prototype and 20 boards), with what was settled while drawing it (below). The **pre-build interview** followed the same day, five rounds of questions: its answers are under Pre-build interview, at the end of this page, and override anything above them. Next: the build in slices, **after the Schedule round**, each slice going into the app as it is finished (roadmap ST3 on).

## What it was before

| Part | Before this round |
|---|---|
| **Places** | One Setting plotline for each map of its own (`PlotNode.mapId`); maps nested through named shapes opening child maps (`MapShape.mapIds`, `MapDoc.parentId`), outside the plot tree. |
| **Levels** | Nine map levels (intergalactic to interior), each with a default size up to 512 squares a side. |
| **Building** | Pens, templates, combine, rough edges; heights on shapes; markers; walls on grid edges with doors and windows; floors. |
| **Time** | Time systems in Project settings, read by scenes and the Outline's Timeline; a shape's history and whole-map versions keyed to outline chapters and scenes. |

## Setting: a tree of levels

The Setting element's tree is made of **its own levels**, not categories, subcategories, clusters and plotlines.

| Rule | What it means |
|---|---|
| **The levels** | Dimensional > intergalactic > galactic > planetary > continental > national > regional > local > architectural > interior. |
| **Defined at the element** | The levels are set at the Setting element, and **not all are required**: they are switched on per project, as the Outline's levels are. A node's parent can be **any shallower level** (a planet straight under the element). |
| **Every node is a place with a map** | Each node has its own map at its level's scale. |
| **Plot features stay** | A node keeps its description, keywords, fields, fieldsets, values and plotpoints. |
| **The element's map** | The Setting element has a map of its own (**T0**), holding the top nodes. |
| **The admin's Setting presets go** | The admin's locked Setting categories are retired. The admin defines the levels instead (Admin, below). |
| **Environmental** | Not a level. A map of 0 to 800 squares with **no building shapes** on it is environmental, so an exterior can be set at architectural or interior size. |

### Grid sizes

A map's size is its squares a side. The writer picks the size within its level's range, and the real size of one square follows from the shape it was drawn as on its origin map.

| Level | Squares a side |
|---|---|
| **The element's map (T0)** | 2400 |
| **Dimensional, intergalactic, galactic, planetary** | 1200 to 2400 |
| **Continental, national** | 800 to 1200 |
| **Regional, local** | 400 to 800 |
| **Architectural, interior** | up to 400 |

- **A child map is finer than its shape.** The user's example: "the map grid for a galaxy may be 750 square with a 150 square planet shape, but the square planet map can be 750 squares to prevent granularity loss."
- **The largest grid is 2400 squares a side** (it was 512). A map draws only what is on screen.

## Links and outlines

| Rule | What it means |
|---|---|
| **Children nest** | A map's shapes link to the node's children: each opens that child's map. |
| **Siblings are neighbours** | A sibling is drawn beside the map's own shape, for context, and opens its own map. |
| **The outline is shared** | A child map's outline **is** the shape drawn for it on its origin map. It can be reshaped on either map; **the origin map stores it**. |
| **Locked on the child** | On the child map the outline is locked until the writer unlocks it there. |
| **Outside the outline** | The origin map's neighbouring shapes show **faded**. |
| **What a child takes from its origin** | The **heights** under its shape (at finer detail), the **rivers and roads crossing it**, and the **biomes under it**. |
| **Linking a shape** | Draw a shape, then **right-click it to add node details**; the node is added to the plot tree. |

## Editing and scrolling

| Rule | What it means |
|---|---|
| **The toggle** | At the map's **top right**: editable or scrollable. |
| **Always opens scrollable** | Navigating to a map always opens it scrollable. |
| **Hover** | In scrollable mode, hovering a linked shape shows a **popup**: the node's details, fields, values, timeline and its map. |
| **Pinned popups** | A popup can be pinned; it stays open and scrolls, so two can be compared. |
| **Unlinked shapes are quiet** | A shape that links to no node shows no popup and cannot be clicked in scrollable mode. |
| **Click** | Clicking a linked shape opens that node's map, with a **trail back up** (Setting > Sol > Earth > Europe, each part clickable). |
| **The tree follows** | Opening a shape's map selects that node in the plot tree, and picking a node in the tree opens its map. |
| **Right-click** | Right-clicking a shape opens the **plot node editor** for its node (description, keywords, fields ...), as a **drawer** over the map's side. |

### The Plot tile

- The plot tree is still how the writer **navigates**, and its rows give the node's details **at a glance**: its level, a thumbnail of its map and counts.
- The map **fills the node pane**. The node's details open in the **drawer** over it.
- The map can **go wide**: it takes the whole Plot tile and the tree folds to a narrow strip.

## The shape builder

**No brushes, and no icons or stickers**: shapes, outlines and lines only. The builder is the **Designer's shape editor** (the old Designer's, `admin/characters/` before C0, restored for maps: see Before ST4; its gestures, welded points and shared segments, symmetry, transform box and templates), **plus the map's own extras**: biomes, rough edges, and combine (merge, cut out).

| Feature | How it works |
|---|---|
| **Walls** | **Rooms make walls**: a room is a closed shape whose edges are walls with a thickness, and two rooms sharing an edge share one wall. **Wall lines**: a line with a thickness, snapped to grid corners. **Thick wall shapes**: a filled shape of any outline (curved castle walls, ruins). Each wall has a **material** (stone, wood, brick) and a **height**. |
| **Doors and windows** | **Openings on a wall**, at a point, with a width, a kind (door, window, arch, gate, secret door) and a swing side. **A door links the two rooms** on its sides; in scrollable mode it names both. **A door, stair or hatch can open another map** (a floor, a cellar, another building). **States over time**: open, closed, locked or bricked up at moments of the Timeline. |
| **Tunnels** | An **underground view** of the map, like a floor, where tunnels and caves are drawn. A tunnel can also be a road or river line **drawn dashed under the land**. Its **entrances show on the surface** and link to each other or to the tunnel's own map. Each tunnel has a **depth**, so tunnels at different depths can cross. |
| **Roads** | A **line with a width and a surface** (paved, cobbled, dirt, trail), curving smoothly. Roads make a **network**, joined at welded junctions: moving a junction moves every road there. Where a road crosses a river, a **bridge or ford** is drawn, and can be changed. |
| **Rivers** | A **tapering line**, widening from source to mouth. Drawn from a source, it **flows downhill** by itself, then can be reshaped. **Tributaries join** another river (welded), which widens below the join. A wide river or a delta is a **ribbon with banks**. A river has a **speed** and a **flow direction**, and its **course can change over time**. |
| **Lakes** | A **water shape** (saltwater, freshwater), or one that **fills a basin** in the elevation up to a level the writer sets. **Rivers feed and drain** it from its edge. Deeper water is **shaded darker**. |
| **Elevation** | **Contour shapes**: nested closed shapes, each one step higher. **Spot heights**: points with a height, the land between them smoothed. **Inherited from the origin**: a child map starts with its origin's heights under its shape, at finer detail. (Heights set on shapes, today's way, were not picked.) |

### What stays and what goes

| Stays | Goes |
|---|---|
| Biome colours (colour is the biome, lightness the height; the admin's list, the writer's own biomes) | Brushes |
| The Nations view (borders of nations, states and municipalities; the Biomes \| Nations switch) | Icons and stickers: **markers become plain outline shapes** |
| Library shapes (the admin's default shapes, My shapes) | Routes and travel times |
| Space (stars, planets, moons, orbits) | Whole-map versions (replaced by each shape's changes at moments) |
| Floors of a building | Heights set on shapes |
| Generated maps from a seed |  |

## Timeline: an eighth element

**Timeline** is a plot element of its own, beside the other seven. It is **mostly read-only**: it shows the other elements' plotlines and plotpoints **in time order**.

| The writer can | |
|---|---|
| **Set up time systems** | On the Timeline element (Time systems, below). |
| **Draw eras** | Named bands, made and stretched in the timeline view (Eras, below). |
| **Click through** | A plotline or plotpoint in the timeline opens it in its own element. |

Nothing else is written in the Timeline: moments hold no notes or plotpoints of their own.

### Time systems

The Timeline's time systems **replace the project's time systems**, which are converted into it.

| Rule | What it means |
|---|---|
| **Several in parallel** | A project can have several systems that **run in parallel**, and their points in time can be compared. The user's example: "the earth gregorian calendar alongside venus's calendar". |
| **A shared base unit** | Every system is built on one **base unit**: "hours used to define earth days and venus days". |
| **Anchored at one moment** | The writer says where two systems meet ("Venus 1/1/1 is Earth 3/4/1884"); the unit lengths do the rest. |
| **Units, largest to smallest** | The system's levels, for example millennia > centuries > decades > years > months > days > hours, with how many of each fit in the next. **Not all are required.** |
| **Named and uneven units** | Month and weekday names; months of different lengths; leap rules. |
| **The id's pattern** | The order and separators of a moment's id: 10/12/1884, 09/36/18900, 129/2/-1900/5PM. **Years can be negative.** |
| **A moment's precision** | The smallest unit a moment is told apart by (a day, an hour): two links on the same day share one moment. |
| **Split units** | "Years can be one segment (1990) or divided into smaller segments like millennia, century, decade, and year (1/9/9/0)." |

### The time selector

Wherever a time is given, the writer **chooses the system** (when there are several), **then the next level's unit, level by level**, following the system's structure.

### What gives a time

| Item | Its time |
|---|---|
| **Plotpoints** | Every plotpoint can be given one time. |
| **Time fields** | A field of kind **Time** on any node (Born, Crowned, Founded): each answer is a moment. |
| **Spans on plotlines** | A plotline can have a **start and an end** (a lifetime, a building standing), drawn as a bar. |
| **Scenes** | A scene's Time is picked with the same selector. |
| **Map changes** | A shape's change (built, ruined, a river's new course, a door bricked up) happens at a moment. |
| **Journeys** | Where a character is at each moment, drawn on the map as a path. |

### Moments

- **Generated, not written.** A moment exists only where something links to it; moments are **ordered in time** and **titled by their id**, not by a title.
- **It lists what links it**: every scene, plotpoint, Time field answer, plotline span and map change at it, each opening its place.
- **It goes with its last link.**

### The views

| View | What it shows |
|---|---|
| **The read-only tree** | Under the Timeline element in the plot tree, generated along the linked times (1884 > October > 12). |
| **The lanes view** | The Timeline's node shows a horizontal timeline: **a lane per time system**, eras as bands, items as dots, zooming level by level. |
| **Filters** | Only Characters, Setting, scenes ..., or a chosen plotline. |
| **Scenes** | The Outline's Timeline (chapters in story order, flashbacks) **folds in at the scene level**, as a lane. |

### Eras

An era is a **named span**, drawn as a **band over the levels**, not part of the tree. Its start and end are in **one time system**; moments in other systems fall in by conversion. Eras **can overlap** (a reign and a war), and are listed **in time order**.

### Maps in time

| Rule | What it means |
|---|---|
| **A map at a moment** | A timeline slider on each map shows its shapes as they were at the chosen moment. |
| **Changes at moments** | A shape's history is kept at moments, not outline chapters (converted once). |
| **Versions go** | Whole-map versions are replaced by the changes of their shapes. |
| **Journeys** | A character's stops are at moments. |

## Admin

| The admin keeps | Where |
|---|---|
| **The Setting levels** | The scale types and their tiers: sizes, the real size of a square, how each is drawn (AUI Configuration > Maps). |
| **A card on Timeline** | A description, keywords and locked fields on the Timeline element, as on the other six. |
| **Ready calendars** | Calendars (Gregorian ...) that writers add to their Timeline. |
| **Kinds** | Wall materials, road surfaces, and door and opening kinds. |

## Existing work

- **Maps are converted.** Each of today's maps becomes a Setting node at its level; the places on it become child nodes, their shape the child's origin outline. The old files are kept as a backup.
- **Time systems are converted** into the Timeline element; scene times keep their values.
- **Markers become plain outline shapes.**

## Settled while drawing the mockup

Approved with the mockup (2026-12-21):

| Part | Settled |
|---|---|
| **Tree rows** | A place's row shows its level, a thumbnail of its outline and its counts (places in it, links in time, squares). The Setting element's row says how many levels are in use. |
| **Popups** | A popup opens beside its shape; pinned popups stack at the top left of the map. |
| **Neighbours** | Siblings outside the outline can be hovered and opened like children. |
| **Editable mode** | The map sits between four toolbars: drawing tools at the left, the chosen shape's tools at the top, its properties at the right, the scale and hints at the bottom. |
| **Refined lines** | A river or road drawn on a child map refines the one it takes from above, which is then not drawn there twice. |
| **A building's outline** | Its grounds: the yard and the garden wall are inside it. Floors switch at the top left, lowest first. |
| **Map at a moment** | The slider steps through the moments that change this map. |
| **The Timeline element** | Three tabs: Lanes, Time systems and A moment. Its read-only tree goes system, year, month, moment. Eras have a row of their own for their names, their bands running down every lane. |

## Pre-build interview (2026-12-21)

Five rounds of questions after the mockup was approved. Where an answer said more than the options offered, its words are kept.

### Maps

| Question | Answer |
|---|---|
| **What can be edited on a map** | Only the map's own shapes and its **immediate children's**: "you can't edit sibling shapes, only selected shapes and their immediate children". Neighbours and what is taken from above are not editable there. |
| **What a child takes from above** | **Live**: rivers, roads and biomes follow the origin map as it changes. Drawing a finer one on the child replaces the inherited one there (refined, as in the mockup). |
| **Places deeper down** | Shown **faintly** inside their parent's shape (Brenford inside Tarrow Vale, seen from Kesh's map), not editable, and shown fully while their parent's shape is **hovered**. |
| **The element's map** | **One level above the highest level in use**. The writer can make the top map smaller, which lowers the limit for every map below it: |
| **The cap by parent** | Each level keeps its range of squares, but **a map can't have more squares a side than the map above it**. |
| **A place with no outline yet** | Made in the tree, it gets **a plain rectangle** of its level's default size on the map above, to reshape. |
| **Places of different levels under one parent** | **Both are its children** (a planet and a space station in a star system), each a shape on the parent's map; the level only sets the size of each one's own map. On each other's maps, **siblings stay neighbours**, whatever their levels. |

### Places in the story

| Question | Answer |
|---|---|
| **A scene's place** | **Any place at any level**, from a planet to a room. **Places to sort goes.** |
| **On the map** | A place's popup and drawer **list the scenes set there**, each opening in the Outline. In scrollable mode, **places with scenes** in the chosen book are outlined more strongly. |
| **Assigning** | **Every place has the assign square**: assigned to books, arcs and chapters, reaching what is inside them. A place's **plotpoints** are still placed on scenes and moments. |
| **Spans** | A place can have a **start and an end** (built to ruined, founded to fallen), drawn as a bar on the Timeline. **Its ends are map changes**: the place's built and gone changes on its parent's map, so the map at a moment agrees with the Timeline. |
| **Threads** | With Setting chosen, Threads is **places by chapter**: a row per place, a mark in each chapter with a scene set there or an assignment. Rows **fold to a level** (nations only), counting what is inside. |
| **Colours** | Each level has a hue, set at the element, and **a new place starts at its level's hue**. The writer can move it **within its parent's range** (shared by its siblings), or let it **inherit** its parent's. The saturation tiers carry on down: **louder deeper down**. |

### Carried over from today's maps

- **Items kept at a place**: an item's holder can be any place at any level; the place's popup lists what is kept there.
- **Journeys on any map**: a character's path, its stops at moments.
- **The Measure tool**, in the map's real units.
- **What readers may see of a map** stays held back for version 2, as today.

### The upgrade

| Part | Answer |
|---|---|
| **Today's groups** | Setting's categories, subcategories and clusters **become places**, each at a level picked for it (one above its places by default), with a rectangle outline to reshape. |
| **Names waiting in Places to sort** | **Matched by name first**: a name matching a place's name or keyword links to it. The rest become new places straight under the Setting element, with a rectangle, their scenes set there. |
| **Time systems without lengths** | Missing unit lengths are filled **as on Earth** (24 hours a day, 30 days a month, 12 months a year), for the writer to change after. |

### Order and rollout

- **After the Schedule round** (GS7 to GS12). This round's file version is **14** (GS4 took 13).
- **Each slice goes into the app as it is finished**, with no switch; the upgrade runs from the first data slice (ST3).
- **Straight to the build**: what this interview added is not drawn in the mockup first.

## ST3 as built (2026-12-23)

ST3 was built on a branch of its own beside the Schedule round's GS9 and GS10, then brought onto them (file version 14 follows the Schedule's 13). What it settled that the interviews left open:

| Question | As built |
|---|---|
| **What a place is** | A plot node of its own kind, `place` (`PlotNode.level`, `mapId`), not a plotline with a level: places nest in places, and a place holds plotpoints as a plotline does. A top place has no parent (it stands under the element as a category does). |
| **Fields of places** | A place has its own fields (*Place fields*), the fields of the places above it (*From place*) and Setting's, and answers them with values of its own. A place's values stay its own: they do not appear in the places under it (a city's beats are not its districts'), unlike a category's in its plotlines; Setting's values appear in every place, as an element's do. |
| **The element's map** | Made once Setting has a place, at one level above its top places (dimensional when a top place is dimensional), titled *Setting*. |
| **A place's outline** | `MapShape.outlineOf` on its parent's map: a named shape that already opened its map, or a plain rectangle (a sixth of the map a side, in the next free spot of a grid). A place moved to another parent leaves a plain shape behind and gets a rectangle on its new parent's map. A map save from today's editor keeps every outline, and where a place's map sits. Deleting a place takes its map and its outline. |
| **Levels of the upgrade** | A group is one level above the largest place in it (*national*, *regional* and *local* for an empty category, subcategory and cluster); a plotline of a map is at its map's level, a plain one a level below its group; a named place on a map is a level below its map (a town, a village or a camp marker *local*, a castle, tower or temple *architectural*; a nation, state or municipality region *national*, *regional*, *local*). A name from Places to sort that no place has becomes a **local** place at the top. |
| **The "Places" category** (`sys-setting`) | Gives its places to the top and goes (unless something of its own keeps it: then it is a place). |
| **Names and levels until ST4** | A place's name and level are its **map's** (renamed or set on the map, the place follows), since today's map editor is where they are changed. ST4's own editor will turn that round. |
| **Hues** | A new place made in the tree starts at its level's hue (Project settings, Setting levels); one the upgrade or a map makes has none of its own: it shows its parent place's, a top place its level's. Saturation goes up a tier for each level of nesting (quiet, middle, loud). |
| **Setting levels** | `ProjectSettings.settingLevels` (all ten until changed) and `settingLevelHues`. A level a place is at cannot be switched off. |
| **Moved to later slices** | The Timeline element and the time systems moved into it, and spans: **ST9** (they need the selector). Whole-map versions into shape changes at moments: **ST10**. The 2,400 cap: **ST4** (today's editor draws every cell). Markers stay shapes as they are. |

## Before ST4 (2026-12-23)

The shape editor this page builds on (transform box, symmetry, welded points, shared segments, templates) was the **old Designer's**, removed with it in C0 (2026-12-04, commit `3e6db40`); today's `admin/creator/` is the character creator's simpler editor. The user's answers:

| Question | Answer |
|---|---|
| **The shape tools** | **Restored for maps**: the old editor's shape maths (transform box, symmetry, templates, grid snapping, curves) back from history, fitted to map shapes, with its gestures; welds and shared segments come back for maps too. The Designer stays as it is. |
| **Today's map tools** (routes, heights on shapes, markers, versions, doors and windows, journeys, Measure, layers) | **Kept until replaced**: each stays in the editable mode until the slice that replaces it lands; the ones that simply go, go with their replacement's slice. |
| **Today's map sizes** | **Kept**: the level ranges set the size of a new map and what the size field offers; an existing map keeps its squares until the writer changes it. The cap by the map above still applies. |
| **Right-click in the editable mode** | On a shape, its place's **drawer** (or making a place of it); on a point, **corner or curve**; a right-drag pans. In the scrollable mode a right-click always opens the drawer. |

ST4 is built in two slices, back to back: **ST4a** the map and its pane (large maps drawn by what is on screen, the toggle, popups and pins, the drawer, the trail, going wide, the tree's rows, deeper places, places with scenes) and **ST4b** the editable mode (the restored shape tools on maps, editing only the map's own and its children's shapes, a drawn shape made a place from its drawer).

## ST4a as built (2026-12-23)

| Topic | As built |
|---|---|
| **Sizes** | `MAP_MAX_SIDE` is 2,400. Each level has a size for a new map and a range (`MAP_LEVEL_SIZES`, `MAP_LEVEL_RANGES` in `schema.py`; `mapLevels.ts`): dimensional to planetary 1,200 to 2,400, continental and national 800 to 1,200, regional and local 400 to 800, architectural and interior up to 400. The New map form offers three sizes from the range (`levelSizes`), each held to the map it goes inside, and its size fields stop at the range's top. The cells' default sizes were scaled down so a new map covers about the same ground as before. A generated map keeps its 32 to 128 squares; each is made larger so it covers its level's ground. |
| **The cap** | A map is no larger than the map it is inside (its longer side): a new one is held to it (`held_to`), a place made in the tree gets a map held to its parent's, and a save that makes a map larger than that is refused (422). A map that was larger before keeps its size; its size fields allow its own size. |
| **Drawn by what is on screen** | Shapes and area names off screen are skipped (`boundsOf`, `meets`, `visibleCells`), patterns are filled only over the canvas, and the heights are sampled at most about a million points (fewer than one a square on the largest maps), kept while only lines and regions move. A 2,400-square map with 400 biome shapes is drawn in about 100 ms the first time and a few ms after. |
| **The pane** | A place's map and the Setting element's fill the node pane under **Map**: the level, size and scale, **go wide**, **details**, and **Scrollable or Editable**. Opening a place always opens it Scrollable. Editable is today's map editor until ST4b. |
| **Scrollable** | The wheel zooms, a drag pans, the arrow keys pan, + and - zoom, 0 fits. Shapes that are not places are quiet. Pointing at a place shows its **popup** beside it (level, name, a picture of its map, description, keywords, up to four fields with their values, the items kept there at the end of the story, how many places are in it and what is set there, with the first three; Open its map, Details). **Pin** keeps a popup, stacked at the top left; a click on a place opens it and the tree follows; a right-click opens its **details drawer** (the same editor as the node pane), and on the map itself, the map's own. |
| **Deeper places** | The places inside a place (their outlines on its own map) are drawn faint inside its outline, and fully while it is pointed at; until ST5 joins the two, a place's map is fitted and centred in its outline's bounds (`placeFrame`). |
| **Places with scenes** | A place where an outline node is set (its `placeIds`), or a place inside it, is outlined solid and thicker; the others dashed. |
| **The tree** | A place's row shows its outline drawn small, how many places are in it and how much is set there (counted up through the places it is in). The outlines come from `GET /api/projects/{id}/maps/outlines/all` (every map but versions and floors: its size, level and the outlines on it), read again when a map is saved. |

## ST4b as built (2026-12-23)

| Topic | As built |
|---|---|
| **Where** | In the map editor (Editable, and the Maps console wherever it opens): a **context bar** over the map, `ShapeBar.tsx`. Today's tools stay beside it until the slices that replace them. |
| **The box** | The chosen shape (Select tool) has a dashed box 10 px outside it: eight handles resize it (the opposite side stays; **Shift** keeps its proportions, **Ctrl** resizes from the middle; to whole cells with Snap to grid, Alt frees it), and the handle 26 px above it turns it about its middle (**Shift**: 15-degree steps). A side is never made smaller than a quarter of a square, so the shape does not turn inside out: Flip does that. (`mapTransform.ts`, the old Designer's S4 made square to the map: a map shape has no frame of its own.) |
| **Pieces of an outline** | On a closed shape, pressing its outline between two points drags that piece: both its ends move (by half squares with Snap to grid). Inside the shape, a drag moves it all, as before. |
| **Context bar** | **Snap to grid** (kept for the writer; Alt frees a point either way), and for the chosen shape **Flip across**, **Flip down**, **Turn** 15 degrees either way, **Merge…** and **Cut out…** (as in the side panel), **Symmetry across** and **Symmetry down**, and with a point chosen **Weld** (then a click on a point of another shape) and **Unweld**. |
| **Symmetry** | A symmetric shape keeps its line (`MapShape.mirror`: a point and an angle, 90 running down for left and right, 0 across for top and bottom). Switching it on keeps the side with more points and makes the other its mirror image; after any edit, the side edited is kept and the other made again (`mapSymmetry.ts`). The line moves, turns and flips with the shape. Off, every point stays where it is. |
| **Welds** | Points of any shapes that share a weld id (`MapShapePoint.weld`) are one point: moving one moves the others, the whole shape moving takes them too. A **run** of welded points, next to each other on both shapes, is a piece they share: curved on one, it curves the same on the other (its handle turned about when the piece runs the other way round). A weld only one point holds is let go (the server does the same). Welded points are ringed while their shape is chosen. |
| **Templates** | The old Designer's that a map's points can make, beside the six of M3: diamond, triangle, trapezoid, star (its points chosen like a polygon's sides), heart, teardrop, leaf, crescent and arc. |
| **Right button** | A click (not a drag) on a point of the chosen shape makes it a corner or a curve; on a **place's outline**, its details in the drawer, over the editor; on another **closed shape**, a menu at the pointer: **Make a place of it**, with a name (the shape's, else New place) and a level below the map's. `POST /api/projects/{id}/maps/{mapId}/shapes/{shapeId}/place` makes a map for it inside this one (held to it), the shape its outline and named for it, and the place in the tree under this map's place; the place comes back and is taken into the tree at once (`adoptPlace`), its drawer opening. On a line or the empty map: the map's own details. A right **drag** pans. |
| **What can be edited** | Every shape on a map is its own: what a map takes from above (heights, rivers, roads, biomes, the outline it is) comes in ST5, locked there. |

## Before ST5 (2026-12-23)

| Question | Answer |
|---|---|
| **The map on its outline** | "The shape appears fixed in the parent map, but the child's grid does not appear on the parent's map." A place's map is **pinned** in its outline when the outline is first there (fitted in its bounds, centred), and stays there: reshaping the outline later does not move or stretch the map. The map above never draws the child's squares. |
| **The lines a place takes** | **Rivers**, **roads and trails**, **borders**, and two new kinds of line, **canyons** and **bridges**. |
| **Maps drawn differently** | **Only from maps drawn alike**: land from land, space from space, a building's grounds from the land round it. A planet's surface takes nothing from its star system. |
| **The place's own Base** | **The ground from above wins**: the map above's land, heights and biome areas lie under everything on the place's map; the place's own biome areas go on top, and its Base is not used. |

## ST5 as built (2026-12-23)

| Topic | As built |
|---|---|
| **Pinned** | A place's map keeps where it sits on the map above (`MapDoc.frame`: the map above's id, the corner and the scale, one of its squares to one above). The server pins it whenever the plot is read and it has none (`fit_frame` in `storage/setting_places.py`: fitted in its outline's point bounds, centred); a save never changes it (`put_map` keeps the stored one), and the outlines list carries it (`GET /maps/outlines/all`). The map above draws only the outline, never the place's squares. |
| **Taken, live** | What a place's map takes is worked out in the app from the map above each time it is read again (a map saved anywhere reads the outlines again), never saved on the place's map (`maps/mapInherit.ts`, `useInherited` in `placeOutlines.ts`). Only between maps drawn alike (`drawnAlike`). |
| **The ground** | The map above's Base and its biome areas on its biome layers, brought into the place's squares (heights in its height unit, slopes in its squares), lie under the place's own biome areas, and its heights are worked out from them all (`withGround`). The Biomes panel shows "The ground is taken from …" instead of the Base. |
| **Lines** | Lines of the map above that are rivers (solid, in a blue), roads, trails (dotted), borders (dashed, not routes), canyons or bridges (`takesLine`) are drawn on the place's map at their width there: at full strength inside the outline, faded outside it. |
| **Canyon and Bridge** | Two new line styles and pens (Lines panel): a **canyon** is a gorge, wide rims in its colour with a dark cut along the middle (land maps); a **bridge** is a deck with planks across it (land maps and a building's grounds). |
| **Refined** | A right-click on a line from above: **Refine it here** draws its piece inside the place's map (cut where it crosses the edge) again as the place's own line, which keeps the line it refines (`MapShape.refines`). The line from above is then drawn only round the map, past its own squares; **Details of** the map above opens its drawer. |
| **Round the map** | Past the place's own squares, the canvas shows the map above as it goes on: its ground, regions and lines, faded. Inside the map but outside the outline, the land is faded and the regions round it drawn faint. The **places beside it** (other places' outlines on the map above) are among them: in Scrollable they can be pointed at (their popup) and opened like the places on it, and the map's name says how many are beside it; a right-click in Editable opens their details. |
| **The outline** | Drawn dashed, whole (past the map's own squares too). Locked: a right-click on it opens the place's own details. The **lock** in the context bar unlocks it: it becomes a shape on the canvas, chosen, that the box, its points and pieces, Flip, Turn and Symmetry reshape (not Merge, Cut out nor Weld), held to the map above rather than to the place's map. Each change is saved on the map above at once, as an undo step there (`useMaps.editOther`), and read back. Not at a point of the story, nor on a version. |
| **File** | No new file version: `frame` and `refines` are optional, and `canyon` and `bridge` are new values of a line's style. |

## Before ST6 (2026-12-23)

| Question | Answer |
|---|---|
| **Rooms and walls** | **Every room walled**: a room's edges are its walls (thickness, material and height set on the room); where two rooms share an edge it is one wall, drawn once. Wall lines and thick wall shapes stay for the rest. |
| **Door states before the Timeline** | **Points of the story**: a door's state from a chapter or a scene on, like today's map over the story; moved onto Timeline moments in ST10. |
| **The underground** | **A map below, like a floor**: each map of land can have a map below it, switched like a building's floors; entrances link the two. |
| **Stairs and hatches** | **Shapes on the floor**: stair and hatch templates placed on a floor, each opening another map: by default the floor above (stairs) or below (a hatch). |

ST6 was built in two slices, back to back: **ST6a** walls, rooms and openings, and **ST6b** floors, stairs and the underground.

## ST6 as built (2026-12-23)

| Topic | As built |
|---|---|
| **Rooms** | A closed shape with walls (`MapShape.wall`: `material` stone, brick, timber, plaster or iron; `height` in the map's height unit; `thickness` in cells) is a room: its edges are its walls. On a building's plan a floor area of an indoor material (not grass, dirt, paving or the outside) comes walled when it is placed; the **Walls** switch in its panel takes them away or gives them back. The templates now make floor areas on a building's plan (they made regions there before). Rooms' points snap to the cell corners, like walls. |
| **Walls drawn** | Rooms, thick wall shapes and a building's wall lines are drawn together, over the land and the shapes and under the labels (`mapDrawWalls.ts`): thick wall shapes filled with their material and edged in the ink, then every wall twice, an ink edge and then its material inside it, so two rooms sharing an edge, and walls meeting, read as one wall. A wall line built of something is drawn in its material, on any map. |
| **Thick wall shapes** | A closed shape in the wall style (the **Thick wall** kind of region), filled with its material: curved castle walls, ruins. |
| **Openings** | A door, window, arch, **gate** (two leaves) or **secret door** (the wall goes on over it, with a dotted line, unless it is open) can sit on a wall line or on a room's edge (`MapOpening`, on piece `seg` of the shape, the last piece closing a room). The door tool finds the nearest wall line or room edge. A door in a wall two rooms share cuts both (`wallGaps`). |
| **States over the story** | An opening has a state from the start (`state`: closed, open, locked, bricked up) and changes from points of the story on (`changes`: `{id, at, state}`), shown by the map at a point of the story. Closed: the leaf across the gap; open: swung back with its arc; locked: with a lock at its middle; bricked up: the wall goes on, cross-hatched. |
| **What a door joins** | A door names the rooms on its two sides (the side it swings to first; a named floor area such as a yard counts; none is the outside): in its panel (*Between Hall and Kitchen*) and, pointed at in Scrollable, beside it (*Gate between Yard and Great hall, locked*). |
| **Doors that open a map** | An opening can open another map (`mapId`: a cellar, another building); a click on it in Scrollable opens that map. |
| **Stairs, hatches, entrances** | **Ways to other maps** in the Shapes panel: stairs and a hatch on a building's plan, an entrance on land and in buildings. Each is a region of the kind `way:stairs`, `way:hatch` or `way:entrance` that leads to another map (`mapIds[0]`, **Leads to** in its panel): stairs to the floor above, a hatch to the floor below (a building's plan counts as its ground floor), an entrance down to the map below or back up to the surface. Drawn with their treads and an arrow up, a cross, or an arrow down; a double-click (Editable) or a click (Scrollable) opens where they lead. |
| **The underground** | A map of land can have one map below it: a floor of it at -1, the same size and scale, on rocky ground (**Add the underground** in the bar above the map, which switches **Surface** and **Underground**). It is no place of its own. On it, the surface is drawn faintly as a guide; on the surface, its tunnels and caves are drawn dashed and faint, and its entrances as they are. A building's basements show its plan faintly the same way. |
| **Depth** | A line or a region on land, or on the map below, has a `depth` (in the map's height unit; 0 = on the surface): on the surface, one with a depth (a road or a river under the land) is drawn dashed and faint; on the map below, deeper ones are drawn first, so tunnels at different depths cross. |
| **Floors in Scrollable** | A place's map that has floors (a building) or a map below it (land) shows them at its top left, the place's own map first; stairs, hatches, entrances and doors that lead to one of them switch to it. |
| **File** | No new file version: `wall`, `depth`, and an opening's `state`, `changes` and `mapId` are optional (an opening from before ST6 is written as before). |

## Before ST7 (2026-12-23)

| Question | Answer |
|---|---|
| **A river that runs into a hollow** | **Fill it as a lake**: the hollow fills to its lowest rim and becomes a lake; the river spills out over the rim and runs on downhill. |
| **A river's speed** | **Stretches, each a pace**: a river is split into stretches, each with a pace (still, slow, steady, fast, rapids, falls) and, if given, a speed (km/h, or mph on an imperial map). |
| **What a crossing is at first** | **Always a bridge**: every crossing of a road and a river starts as a bridge; each can be made a ford, a ferry or nothing. |
| **What rivers and roads show** | **Flow arrows in a Water view** (with the lakes' levels), **rapids and falls marks**, and **names along the curve**. (A river's pace in its label was not picked.) |

ST7 was built in two slices, back to back: **ST7a** rivers, lakes, the Water view and names along lines, and **ST7b** roads, junctions and crossings.

## ST7 as built (2026-12-23)

| Topic | As built |
|---|---|
| **Rivers** | A line with a `river` part (`source` and `mouth` widths in cells, `ribbon`, `stretches`) is a river; a solid line of a blue drawn before ST7 reads as one, as wide at both ends as its line. It flows from its first point to its last and is drawn as a band that widens from its source to its mouth (`mapDrawWater.ts`), and, a **ribbon with banks**, with darker banks. The rivers of a layer are drawn together, banks first, so one joining another meets it without a bank across the water. **Turn the flow round** in its panel reverses it (points, curves, widths and stretches). The River kind of line in Lines now makes rivers too. |
| **The River tool** | On a map of land (`drawn` biomes) with heights: a click is a river's **source**, and the river **runs downhill by itself** (`mapWater.ts`, `runDownhill`), the steepest way over the samples of the heights, until it reaches water (the sea, a lake), another river (it joins it there) or the edge of the map. Across flat land it takes the way the water finds out; where it runs into a **hollow** it cannot flow out of, the hollow fills as a **lake** to its lowest rim and the river spills out over the rim and runs on as another piece. All of it is one undo step; the points are curves, ready to reshape. **Runs downhill** (kept for the writer) off, or a map with no heights: the River tool draws a river point by point. A source in the water, or land that falls nowhere, says so. New rivers' widths and ribbon are set in the **Water** panel. |
| **Tributaries** | A river drawn (or run) to end on another river joins it: its mouth is welded to a point of that river (a new one put in where it met it), and the river widens below the join by half the tributary's mouth width, eased in. |
| **Stretches** | Each stretch runs from a share of the river's length to another (from the source), at a pace (still, slow, steady, fast, rapids, falls) with a speed if given. **Rapids** are drawn as white strokes across the water, bowed downstream; **falls** as a white bar across it (one at each end of a long waterfall). |
| **Lakes** | The **Lake tool**: a click in a hollow of the land fills it **to the brim** (its lowest rim), as a water area of the land (freshwater where the level offers it, else saltwater; chosen in the Water panel) that keeps the ground under it, with a `lake` part: its level and the point it was filled from. Its panel sets the **water level** (the shore follows the land at that level, from the same point) or fills it to the brim again, and lists the rivers that feed it (their mouths at its edge) and drain it (their sources at its edge). Its water is drawn flat (no relief on it), darker where it is deeper. |
| **The Water view** | A switch in the map's toolbar (and beside Scrollable / Editable in the Plot tile, kept for the writer): white arrows along each river the way it flows, closer where it is faster (none on still water), and each lake's level by its name (*The Mere · water at 92 m*). |
| **Names along lines** | A line's name (rivers, roads, any line: a line keeps its name now, and still opens no map) is written along it, letter by letter, beside it, reading left to right, at the middle of the part on the canvas; a river's in italic, in a deeper shade of its water. The names of lines taken from the map above are written too. |
| **Roads** | A line with a `road` part (`surface` paved, cobbled, gravel, dirt or trail) is a road; a line in the road style, or dotted, drawn before ST7, reads as one (paved, or a trail). Paved is drawn between its two edges on the map's plate; cobbled, gravel and dirt in their colours, cobbles and gravel marked along it; a trail dotted. **Surface** in its panel (and for new roads in Lines). |
| **Junctions** | A road drawn onto another road, at either end, joins it: welded to it there, so moving the junction moves every road there. The road's panel names the roads it meets. |
| **Crossings** | Where a road crosses a river (the map's own, or one taken from above) a **bridge** is drawn over the water: a deck with a rail on each side and its wings at the banks, as long as the river is wide there. The road's panel lists its crossings (*Over the Tarrow*), each a bridge, a **ford** (the water over the road, its edge stony), a **ferry** (the road stopping at the water, a boat and its way across) or **nothing** (the road stops at the water); only what is not a bridge is kept (`crossings`: the river's id and which crossing of it this is along the road). |
| **Scrollable** | Pointing at a river says its name and its pace and speed there (*The Tarrow, slow here, 2 km/h*); at a crossing, what is there (*Ford over the Tarrow, on Moor track*). |
| **Taken from above** | A river taken from the map above keeps its widths in this map's squares, and a refined piece its widths and stretches on that piece; a lake taken from above keeps its level. |
| **Over the story** | A river's or a road's changes over the story (its course from a point on) are in its panel, as a place's are. |
| **File** | No new file version: `river`, `road` and `lake` are optional parts of a shape (a plain river is written with its widths only, a road's bridges not at all). |

## Before ST8 (2026-12-23)

| Question | Answer |
|---|---|
| **The heights biome areas have today** | **Turn all into contours**: when a map is opened, the heights its areas give the land become contour shapes (and a spot height on each top); the file as it was is kept as a backup. Generated maps make contours too. |
| **A new contour's height** | **A step above its outer one**: drawn inside another contour it is one step higher (the step set for each map, such as 50 m); a switch makes it a step lower (a hollow); its height can be typed over. |
| **How heights show on the map** | **A Heights view switch** (contours and spot heights with their heights), and **heights in Scrollable's tips**. (Spot heights always shown, and labels along the contour lines, were not picked.) |
| **The Measure tool** | **A height profile**: a small chart under the map of the land's height along the path, while measuring. (Climb and descent figures and a walking time were not picked.) |

ST8 was built as one slice.

## ST8 as built (2026-12-23)

| Topic | As built |
|---|---|
| **Contours** | A closed shape of the land (a biome shape with no biome) with a `contour` part (`height`) is a contour: the land is at its height along its outline. The **Contour** tool draws one point by point; a click on its first point (or a double-click, or Enter) closes it. It is a step above the contour round it (the smallest one holding all its points), or a step below while **New contours: a step below** is on; with none round it, a step above (or below) the land there, at a whole number of steps. Its panel has its **Height** (typed) and **A step above / A step below** the one round it, and says which contour it is inside. Contours are picked by their line (the land inside is picked as ever), only while they are shown. |
| **Spot heights** | A `contour` with `spot` is a spot height, kept as a little diamond round its point. The **Spot height** tool marks a point at the height of the land there; its panel has its **Height** and a **Name** (a peak's, a pass's), which makes no place. |
| **The step** | Each map's step between contours is its own (**A step is**, in the Heights panel), or a round number about a twentieth of its level's height range (100 m on a regional map, 20 m on a local one, 500 m on a planetary one). |
| **The land between them** | Smoothed (`mapRelief.ts`): over a grid round the contours and spot heights (at most 160 samples a side), the heights solve Laplace's equation inside the contours, so the land rises evenly from one contour to the next and is level inside the innermost (whatever the ground under it does), with each outline held at its height and each spot height at its point; outside the outermost the change fades back to the ground over a few cells. A spot height on its own raises (or lowers) the land round it. |
| **Heights from above** | A place's map starts with the land of the map above it, sampled under it at its finer detail (`mapHeights.ts`, `above`), and of every map above that one in turn; its own contours and spot heights change that land. The contours of the map above are drawn faint in the Heights view. |
| **The Heights view** | A switch in the map's toolbar (and beside the Water view in the Plot tile, kept for the writer), on while the Contour or Spot height tool is out or one is chosen: each contour as a brown line with its height on it (at its top, else its bottom, left or right, wherever no other label is), each spot height as a cross with its height and name; those from above fainter. |
| **Scrollable** | Pointing at the land says its height at the foot of the map (*Height 171 m*); pointing at a spot height says it (*Kesh Rise, 1,240 m*). |
| **The height profile** | With the Measure tool, under the map: the land's height along the path to the pointer (120 samples), a line over a faint wash on round height steps, its start and length below, and a crosshair that finds the nearest sample (pointer or arrow keys) and reads its distance and height; the lowest and highest heights and the length are written under it. |
| **The old heights** | A map whose areas raise, lower or set the land has them **turned into contours when it is opened** in the editor (`mapConvertHeights.ts`) and is saved at once; a note says how many contours and spot heights it made and at what step. The heights are worked out with and without the areas' heights; where they differ the land is traced at each step (twice the step, and again, when there would be more than 120 contours; rings lying on one another at a cliff keep the highest), and each hill or hollow gets a spot height at its top or bottom. Areas keep their biome, losing their height; an area that only changed the height goes. On a place's map it waits for the land from above, so the contours are at the heights the land is drawn at. **Generated maps** come out with contours. Area heights are no longer set anywhere (the Biomes panel's *New areas* and the area's Height and profile are gone). |
| **Lakes** | The Lake tool fills a hollow drawn with contours (a contour a step below the land round it); the land smoothed inside a contour is level only to a hair, which the fill now allows for. |
| **File** | Version **15**: `contour` on a shape (only on a biome shape, which then has no biome, height, lake or maps; a contour's name is cleared, a spot height's kept) and `heightStep` on a map. A file older than 15 is kept as `project.json.v14.bak` when it is first written. |

## Before ST9 (2026-12-23)

| Question | Answer |
|---|---|
| **Uneven months and leap years** | **Lengths per name and leap rules**: each named unit can have its own length (January 31, February 28), and a leap rule adds a unit every N of a larger unit, with exceptions (the Gregorian 4, 100 and 400). |
| **The time selector** | **Level by level** (the system first, when there are several, then each unit from a list that fits the one above: only the days that month has) **and typing the id** in the system's pattern, checked as it is typed. (Leaving the smaller units blank, and stepping by arrows, were not picked: a time is given down to its system's precision.) |
| **Weekdays** | **Yes, shown in the id**: a system can have a cycle of names (Monday to Sunday) on a day-like unit, worked out from one known day, shown by the selector and in the id where the pattern asks for it (*Tuesday 12 October 1884*). |
| **Where the systems are edited** | **On the Timeline element only**: a Time systems tab in its pane in the Plot; Project settings says where they went, with a button to open it. |
| **A book's time system** | **Dropped**: every time carries its own system; the selector starts in the project's first system. A scene's time from before keeps the system its book had. |
| **How many moments a Time field holds** | **Set per field**: one (Born) or several (Visits), each its own moment on the Timeline. |
| **A place's span** | **Kept on the place now**: ST9 gives places and plotlines a start and an end; ST10 makes a place's ends its built and gone changes on its parent's map. |
| **Choosing a scene's place** | **A tree with a search**, **level by level**, and **the places used last in the book first**. |

ST9 was built in two slices, back to back: **ST9a** the Timeline element, the time systems and their upgrade, the selector and scene times, and **ST9b** plotpoint times, Time fields, spans and the place picker.

## ST9 as built (2026-12-23)

| Topic | As built |
|---|---|
| **The Timeline element** | An eighth element, between Setting and Style (`el-timeline`). Nothing is filed under it (no categories: its pane says so) and it has no admin card yet (ST11). Its pane has two tabs: **Time systems** (the calendars) and **Element** (its description, keywords and fields). Its row in the plot tree counts its calendars. |
| **A calendar** | Its units, largest to smallest, each **numbered** or **named**; each but the smallest **holds** so many of the next (*Hours in a day*), and a named unit's names can each have their own length (*Days in February*), the unit's own count standing for any left blank. A numbered unit **starts at** a number (days at 1, hours at 0); the largest counts on from it both ways (negative years). |
| **Leap rules** | A unit (or one of its names) holds more of the next when a unit above it is a multiple of a number, unless of another, but still when of a third: *February holds 1 more day when the year is a multiple of 4 but not of 100 unless of 400*. The count a rule goes by is the unit's value with the values above it in front (a year split into millennia, centuries, decades and years is still 1884). |
| **Weekdays** | Names cycling over a unit (*Monday … Sunday* over the day), from one known day and the name it had; the selector says the weekday, and the id shows it where its pattern asks for it. |
| **Precision** | *Told apart to the* day (or any unit): a time is given down to it, and the units below it are not asked for. |
| **The id** | A pattern of the units by name in braces: `{day}/{month:#}/{year}`, `{weekday}, {month} {day}, {year}`, `{hour:12}:{minute:00} {hour:ampm}`, `{month:abbr}`; *Reads:* shows one. With none, a year-month-day calendar reads *Sunday, October 12, 1884* (its time of day after it when it reaches the minute) and any other its units in order (*Week 3, Day 2*). A year split into four units reads *1/9/9/0* or, glued, *1990*. |
| **Side by side** | Each calendar says how long its smallest unit is in the project's base unit, the hour (*One minute is 1/60 hours*; a Venus day 2,802), and where it meets another (**Anchor it**: *a moment in it is a moment in the other*, both given in the selector). Every time is then placed on one line, so times in any calendars are put in order; anchors that go round in a circle are flagged and their times cannot be placed. The first calendar is the one the selector starts in (**Make it the first calendar**). |
| **Calendars to start from** | The Gregorian calendar, story days and hours, weeks and days, years of four seasons, and years split into millennia, centuries and decades (*1/9/9/0*); or a blank one. |
| **The selector** | Wherever a time is given: a button with the time written out, opening a dialog: the calendar (when there are several), then each unit from what it can be there (only the days that month has; a long range, such as years, a number box), each once the one above is chosen; or **Or type it** in the calendar's id, read as it is typed (the weekday can be left out), with what is wrong with it said. **Set** keeps it once every unit to the precision is given; **Clear** takes it away. |
| **Scenes, chapters and books** | A scene has one time (*Time of the scene*); a chapter and a book have times of their own (+ Time) beside their scenes', which go up to them to be read. A book no longer picks a calendar. |
| **The plot** | A plotpoint has its own time (on its card, *+ Time*), which orders it before its scene's. A plotline and a place have a **span** (*Starts … to … Ends*; one that ends before it starts is said). A field can be a **Time** field (the writer's, not the admin's cards): its answers are plotpoints, each with its time, one, or as many as given when **Several times** is ticked. |
| **Choosing a place** | *+ Place* opens a picker: the places used nearest before it in its book first (*Recent*), then the Setting tree (open all the way down when it has 30 places or fewer), with a search that finds a place by a word of its name and shows the way to it; or **Level by level**, going into one place at a time with a trail back up. |
| **Project settings** | Its Time systems section says the calendars are on the Timeline element now, with **Open the time systems**. |
| **The upgrade** | A file older than 16 has its time systems filled as on Earth (an hour holds 60 minutes, a day 24 hours; a named unit's count its names; else 10), a *Time of day* unit made hours and minutes, each system's length in hours worked out from its smallest unit's name, a link made an anchor, and an unchanged standard system made the Gregorian calendar (months of their own lengths, the leap day, weekdays, told apart to the day). Each scene's time keeps the calendar its book had (a clock time split into hours and minutes), and a chapter's or a book's own times likewise; books lose their calendar. The file as it was is kept as `project.json.v15.bak`. |
| **File** | Version **16**: the eighth element; on a unit `holds`, `lengths`, `start`; on a system `anchor`, `baseLength`, `precision`, `pattern`, `leaps`, `cycle`; `ProjectSettings.timeBase` (hour); `OutlineNode.time` and `times` (moments: a calendar and its values); a plotpoint's `time`, a plotline's or a place's `span`; a field's kind `time` and `many`. |

## Before ST10 (2026-12-24)

| Question | Answer |
|---|---|
| **Map changes, journey stops, door states** | **A moment, or a scene**: each can be given a moment in the selector, or stay at a scene or chapter and take that scene's time. One at a scene with no time yet stays off the time slider until the scene is dated. |
| **Characters and items** | **The same as maps**: a character's states, arc, relationship changes and events, and an item's holdings and states, are at a moment or a scene, so they show on the Timeline and agree with the map at a moment. |
| **Whole-map versions** | **Shapes only**: a shape added in a version is *built*, one missing is *gone*, one reshaped is *changed*, at the version's point. The version maps are removed, a note says what could not be carried, and the backup file keeps everything. |
| **The map's time slider** | **This map's changes**, **Play**, **the scenes set here** and **any moment** (a selector button), all four. It starts at **the chosen scene's time** (the scene or chapter chosen in the Outline; the start when none is dated). |
| **A place's span and its map changes** | **One thing**: the span's start is the place's *Built* and its end its *Gone* on its parent's map, kept in step both ways. |
| **The lanes' zoom** | **Level by level**: buttons step the scale through the calendar's units; the ruler shows that unit. |
| **Eras** | **Dragged across the lanes** (then named, ends dragged later), **a form** (+ Era: a name, a start and an end in the selector), and **a colour each**. |
| **Crowding** | **Stacked**: dots at one point stack up the lane, each its own. |
| **The Outline's Timeline** | **Both stay**: the Outline keeps its chapter Timeline; the Timeline element gets a Scenes lane, and each links to the other. |
| **Filters** | Besides an element, scenes and a plotline: **a place** (everything set there or inside it), **a character** (everything of theirs), **a book**, **an era** (zoomed and limited to its span). |
| **Threads with Setting** | Places by chapter, folding by **both** a level select and each row's own chevron. |

ST10 is built in four slices, back to back: **ST10a** a time on everything set at a point of the story, the versions made shape changes, spans kept in step with map changes; **ST10b** maps at a moment (the slider); **ST10c** the Timeline's views (the lanes, the read-only tree, a moment, eras, filters); **ST10d** Threads as places by chapter.

## ST10 as built (2026-12-24)

| Topic | As built |
|---|---|
| **A time on everything at a point** | A map change, a journey stop, a door's state, a character's state, arc stage and relationship change, and an item's holding and state are each **at a scene or chapter, or at a moment**: every list of points of the story ends with **A moment…**, which opens the selector, and a moment chosen shows as one of the points with its selector beside it. One at a scene takes the scene's time (a chapter's, its own or its scenes'). A character's life event is now a time in the selector (the words it had stay beside it until cleared). |
| **Their order** | Two things with a time go by time; two at points of the story with no time go by the story; an undated one in a list takes the time of the last dated one before it. What is at an undated scene is left off a time slider until the scene is dated. |
| **Whole-map versions** | Gone. A file older than 17 has each map's versions made **changes of its shapes**, in the order of the story: a shape new in a version *built* at its point (put on the map), one missing *gone*, one reshaped *changed* (with its new shape), one back again *built*. The version maps are removed and the map says so in a note (what else they had is only in the backup, `project.json.v16.bak`). The version buttons and forms are gone from the map list. |
| **A place's span** | Its start is the place's **Built** and its end its **Gone** on its parent's map (`span-start`, `span-end`), kept by the server: set in the span, they show in the place's history on the map as *Its span starts / ends* (read only; their note can be written), and a map save keeps them. |
| **A map at a moment** | The bar over a map (the Maps console and a place's map in the Plot tile): **Play**, a **slider** through this map's changes and the scenes set at its place, in time order, the **point picker** (*Show the map at*, with *A moment…*), and chips for the changes and the scenes. It starts at the scene or chapter chosen in the Outline when that is dated. Doors show their state at the point. |
| **The Timeline element** | Four tabs: **Lanes**, **Time systems**, **A moment**, **Element**; it opens on its lanes (Project settings still opens its time systems). |
| **The lanes** | One line of time: a **Scenes** lane (its button opens the Outline's chapter Timeline), then a lane for each calendar with something in it. Everything with a time is a **dot** at its moment in its group's colour (dots at one place **stacked** up the lane), a span a **bar**; a dot opens its moment under the lanes, a double-click opens a plot one where it is kept. The scale steps **level by level** through the first calendar's units (*Millennia … Days*), the middle kept; each lane's ruler marks its own calendar's units at about that size, a tick where the unit above changes saying it too (*Oct 1884*). Only what is in view is drawn. |
| **Eras** | A row above the lanes: **drag across it** to draw an era (to the level shown), then name it; drag an era's ends to change them; or **+ Era**. Each has a name, a start and an end in the selector (none: still going) and **a colour**; listed in time order under the lanes, each with its colour, name, ends and delete. They are bands down every lane. Kept on the Timeline element (`PlotNode.eras`, up to 60). |
| **Filters** | One row: a chip for each group there is (*Scenes*, *Cast*, *Items*, *Setting*, the elements, *My plots*), and **a plotline**, **a place** (and the places inside it), **a character**, **a book**, **an era** (what is in it, the line limited to it); *Show everything* clears them. Kept per user. |
| **A moment** | Written out in its calendar (its id), with the one before and after a step away, listing what is at it by kind (*Scene*, *Plotpoint*, *Span starts*, *Map change*, *Journey*, *State* …), each opening where it is kept (the Outline, or its node in the Plot). A moment is there only while something is at it; one chosen that has gone says so. |
| **The tree** | Under the Timeline in the plot tree (folded until asked for): its moments, by calendar when there are several, then by year and month (folded), each moment with how many things are at it; one opens it on *A moment*. |
| **The Outline's Timeline** | Keeps its chapter Timeline, with **The Timeline element** beside its view buttons, which opens the lanes. |
| **Threads with Setting** | **Places by chapter**: a row for each place in the order of the tree, indented, with a chevron; a chapter is marked with a **square** where a scene there is set at the place (it opens the scene), a **line** where the place is assigned, a **dot** for each of its plotpoints. **Down to** a level shows the places to that level (a top place always); a row whose places are folded away, by the level or its chevron, counts how many of them are in each chapter (*+2*). Each row ends *In 3 of 12 chapters* or *Not in this book yet*. |
| **File** | Version **17**: `time` on map changes, door states, journey stops, character states, arc stages, life events, relationship changes, item holdings and states (`at` may be empty when a time is given); `MapDoc.notice`; `PlotNode.eras`; versions gone (the route to make one too). |
