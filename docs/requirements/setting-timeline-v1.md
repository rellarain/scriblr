# Setting and Timeline, version 1: requirements

A redesign of the **Setting** element's map builder, and a new plot element, **Timeline** (see the [roadmap](../roadmap.md), Setting and Timeline). It replaces Maps v1 and the Setting rows of [`wui-v1.md`](wui-v1.md), and the project's time systems.

**Interview**: eleven rounds of questions, 2026-12-20 and 2026-12-21. The user changed direction in round 8:

> instead of thinking of maps and time as needing to adhere to the limits of categories, subcategories, clusters, and plotlines, I want the nested levels to represent the complexity of the mapping and time system.

In round 9 the Timeline became **mostly read-only** ("to view other plot element plotlines and plotpoints chronologically"). The answers from before the turn that it overrides are not kept here. Where an answer said more than the options offered, its words are kept.

Next: the **mockup** (roadmap ST1), approved before any code, then a **pre-build interview** (ST2) on the open questions at the end of this page.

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

**No brushes, and no icons or stickers**: shapes, outlines and lines only. The builder is the **Designer's shape editor** (`admin/creator/`: its gestures, welded points and shared segments, symmetry, transform box and templates), **plus the map's own extras**: biomes, rough edges, and combine (merge, cut out).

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

## Open questions for the pre-build interview

- **Inherited parts.** Are the rivers, roads and biomes a child map takes from its origin **live** (changed on the origin, changed on the child) or **copied** when the child map is made?
- **The element's map.** Its scale (a proposal: one above the highest level in use), and what a node without an origin shape looks like (a plain rectangle?).
- **Siblings of different levels** under one parent (a planet and a station beside it): neighbours, or nested?
- **Scenes' places.** What happens to a scene's place (`placeIds`) and Places to sort when Setting nodes have levels.
- **Order and file version.** Whether this round is built after the Schedule round (GS7 to GS12 are open), and its file version (GS4 takes 13, so this round's is 14).
