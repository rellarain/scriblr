# Characters, maps and items: requirements

Reviewed, researched and interviewed on 2026-12-27 (ten rounds of questions), and approved by the user the same day. This is the record of what was found, what the research said, what the user decided (in the user's words where they wrote), and the seven rounds of work that follow (R0 to R6). The tasks are in `roadmap.md`. Each round adds its own sections here (its boards, its interview, and what was built).

## Context

The user asked for a review of the character builder and the map builder "for ways to simplify and improve their functionality", then named what is wrong with the figure (joints, fingers, fabric), asked for research (writers' character problems, styles of avatar, characters across genres, body types), described new screens (a lineup of a character's forms, a zoomed view, an editor by area), a new way of holding a character (areas as fieldsets and fields, a plotpoint for each form, canon, a reader randomizer), and widened the work to maps that look real and to the item creator. This page records what was found and decided, and cuts the work into seven rounds.

Two rules hold over all of it, both the user's:
- **Simple for the writer.** "I don't want to overcomplicate this ... don't create something so complicated that it's unusable for some users." A writer picks; the admin draws and poses. Every screen rests on a few choices, with the rest folded away.
- **Pictures before code.** Whatever changes how something is drawn is shown as pictures first and approved there ("I'd like to see what the light from one side would look like before committing to it").

## 1. How I looked

- **Code read:** `writer/characters/` and its `creator/` (the renderer: `figure.ts`, `render.ts`, `geometry.ts`, `starterSet.ts`, `starterGeo.ts`, `starterClothes.ts`), `admin/creator/`, `writer/maps/`, `admin/maps/`, `writer/items/`, the desk's node editor (`bookcase/plot/NodePane.tsx`, `PlaceMap.tsx`, `desk/plot/PlotTab.tsx`, `addEntry.ts`), the seeded library (`backend/app/seed/character_library.json`), and the requirements (`wui-v1.md`, `setting-timeline-v1.md`).
- **Seen running:** the scratch project on the desk at 1680 by 1000 (a place's map read and edited; the AUI's Designer), and the character, map and Designer consoles on the design-system page with its sample cast and world (same components, mock data, nothing written). Bodies were measured from the seed and seen with the sliders at their ends.
- **Research:** four strands by web search (writers' problems with characters; stylized avatar makers; characters across genres; how real bodies vary). Mostly practitioner advice, tool documentation and player statistics; no study of novelists was found.
- **Not done:** no whole map or part was drawn by hand; a 2,400-square map was not timed; AUI Configuration > Maps was not walked; the character console inside the desk was worked out from its width rule, since the scratch project's characters are plain plotlines.

## 2. What I found

### The figure (the user's own list, with the cause of each)

| # | What is wrong | Why |
|---|---|---|
| G1 | **The bicep lies over the torso.** | The upper arm is drawn in front of the torso (layer 12 over 10) and its joint sits inside the shoulder's edge: standing, it covers the chest's side by 36% of the arm's width at the armpit. A sleeve lies over a top's body the same way. |
| G2 | **The joints feel disconnected.** | Each limb is two stiff capsules that only turn (`render.ts` `segment`), each with a round end and a shadow band of its own, so a bend shows a ball and the shadow breaks at every joint. The torso never moves in a pose. A limb is the same width either side of its bone. |
| G3 | **Fingers do not work like fingers.** | There are none: the hand is one stiff mitten outline (13 points) with a thumb (8), and a pose has no finger joints. |
| G4 | **Fabric needs too many points.** | A line between two points curves across the picture, not along the body, so a garment needs a point wherever the body's width changes: a sleeve 40 points, the Blazer 198, each shadow band 20. The starter set was made by code (`torsoEdge`, `sleeveShapes`, `limbOutline`); the Designer has no such help. |
| G5 | **Bodies skew to a thin adult of average height.** | One Build slider stands for every way a body varies. At its most it widens the waist from 25 to 31 cm and little else; the head, face and arms stay. Every width slider at its end gives a waist of 41 cm over a belly of 35 and hips of 49 (a pinch where a belly should be); the slightest body has a 13.5 cm waist. Height runs from 159 to 181 cm at the same proportions. A child is the adult's shape with a larger head; Elderly is 7.05 heads in place of 7.5 and nothing else. The six starting bodies are hard to tell apart. |

### The writer's character screens

| # | Finding | Evidence |
|---|---|---|
| C1 | **The figure disappears in a narrower window.** Under 860 px of its own width the stage collapses to 12 px and the figure lies behind the creator's panel. On the desk that is any window under about 1,650 px wide. | Measured at 800 px. `characters.scss`: `.charCreatorStage { flex: 1 1 0; min-height: 0 }` in the stacked layout. |
| C2 | **One character, two editors, eight screens,** with the same fact kept several times: four descriptions, two sets of custom fields, two ages, three lists of belongings, two arcs. | `NodePane.tsx`, `CharactersConsole.tsx`, the Appearance, Profile and Story sections. |
| C3 | It opens on Appearance, not Look, and forgets the section and the tab; six sections are icons with no words; the cast's tools sit inside one character. | `CharactersConsole.tsx`, `CreatorSection.tsx`. |
| C4 | 87 tiles on Face, 60 on Hair, 49 on Clothes, about 75 px each, with no groups; Roll is all or nothing; clothes cannot be reused; every new character has the same face. | Counted; `creator/look.ts` `rollLook`. |
| C5 | Three Saves and three Undos on the desk (the project's, and one inside each of the character, map and item consoles). Nothing is lost: each saves when it closes. | `SaveCluster` in the three consoles. |

### The map builder

| # | Finding | Evidence |
|---|---|---|
| M1 | **A new place is a star map.** With no Setting levels chosen every level is in use, so a town made from the Plot tab opened as 1,200 by 1,200 squares of 5 light-years. | Seen. `settingLevels.ts` `levelsInUse`, `addEntry.ts`. |
| M2 | **The editor does not fit the desk.** Nine strips above the canvas; the editor is 2,673 px tall there, the canvas stretched to 2,509 px by the side panel's length. | Measured. `plot.scss` `.bkMapBody--edit`, `maps.scss` `.mapSplit`. |
| M3 | **Everything is on screen at once.** 153 buttons, 15 tools in a row, a side panel of 10 sections and five and a half screens, about 64 paragraphs of help. | Counted. `MapSide.tsx`. |
| M4 | **Two generations of tools side by side:** Maps from here beside Make a place of it; routes and travel (which the Setting round decided should go); five kinds of layer; Merge and Cut out twice. ST11 and ST12 are still open. | `MapSide.tsx`, `RoutesPanel.tsx`, `ShapeBar.tsx`. |
| M5 | A blank map is a blank base (Generate only makes a separate map); a place is named and levelled at the bottom of the editor's side panel; a rough map takes many steps for each thing. | `GenerateDialog.tsx`, `MapSide.tsx`. |

### The item creator

| # | Finding | Evidence |
|---|---|---|
| I1 | An item's picture is one whole drawing from 35 starter pictures, in one colour; a writer cannot make an item the library lacks. | The seed; `ItemsConsole.tsx`. |
| I2 | The admin clicks every point on a square (63 points a picture on average, up to 304), with no ready shapes, no symmetry and no reuse. | `admin/creator/ItemsEditor.tsx`. |
| I3 | The lists that kept items near the writing (a scene's items, a chapter's items, "mentioned here, not recorded") went with the old tiles. The design-system page still describes them. | `SceneItems`, `ChapterItems`, `SpottedItems` are gone from the code. |
| I4 | An item has states over the story, like a character's forms, and the same two editors and its own Save. | `ItemsConsole.tsx`. |

## 3. What the research found

- **Writers.** The need with the widest support is one character with many dated forms, never overwritten, seen side by side on one baseline; no tool found draws that. Also: age worked out from a birth date; two or three signature details over a full inventory; fewer fields; a one-page sheet for an editor.
- **Style.** More stylized is cheaper per part but makes adults read young and can sit wrong with serious fiction. Useful at any style: a limb as one tapered piece, a garment's edge kept as an offset from the body, the drawing order kept apart from the bones. (The user then set style aside: the figure keeps its look.)
- **Genres.** Players overwhelmingly pick humans and near-humans. Ears, horns, fangs, a thin tail, free skin and eye colour and adult bodies at other sizes cover most fantasy peoples and screen aliens with no new body. Bodies that do not stand upright are out of reach of a front-view figure; unusual bodies commonly lose their clothes and hats in other makers.
- **Bodies.** Real bodies vary along separate lines: height (in the legs; the head keeps its size), girth, torso against legs, shoulders, pelvis. Weight sits in different places and always fills the face, neck and upper arms; muscle is a second line. A child is not a small adult; old age shortens the trunk, stoops the back and moves weight to the middle. The named mistakes: a thin figure inflated evenly, a thin head on a large body, a forced waist, one fat shape only, age shown by wrinkles alone.

## 4. What the user decided (in the user's words where they wrote)

**The figure**
- Joints: arms beside the body; one piece through each joint; the torso moves too; limbs shaped on each side.
- Fingers: five drawn fingers; ready hand shapes; fingers with joints; hands hold items. Holding waits: "historically you're not great at depicting hands holding things, so that would need to improve before we implement that functionality."
- Fabric: lines that hug; start from what it covers; shadows by a switch; cloth that hangs and folds.
- Style: no change. "I was thinking of a stylized mini version of the character like a figurine that could be created in the item creator."
- Bodies: "make sure you review body types of all shapes and sizes to make sure the character creator doesn't skew towards a natural depiction of thin average height people and creates caricatures of people of different heights and weights and ages." Many starting bodies; a few plain sliders; frame sliders behind More; bodies with a difference (pregnancy, a missing or prosthetic limb, a wheelchair, crutches, a cane). Children as children; old age in the body; height in the legs; kinds of short stature.

**Poses and expressions**
- "the posability might just be an admin thing where there can a be a wide variety of poses for a character (excited 1, excited 2, etc.) defined by admin, without the writer needing to mess with posing."
- "poses and expressions should be identified by level (0-9) and variation (A-Z) where the expressions and poses are grouped by emotions (excited, scared, happy, anxious, pensive, curious, etc.). the variations can include or exclude certain areas, so a shocked 9 can extend to the face only, or the arms/legs/hands too."
- Hands come with the pose; in the lineup every form stands alike.

**The character's sheet**
- "fieldsets are general areas, fields are specific areas, and a plotpoint is created per form of the character. each plotpoint is a title of a specific quality, with a description created by the editors configuration for that form's specific quality. inventory is a general area for the character. alternate names/titles are the keywords, and relationships are labeled links (a mother character can be bidirectionally linked to the selected character specifically with a mother/daughter dynamic)".
- One plotpoint for an area, with a tick inside for each part the story states. Only what changed: the first form has a plotpoint for every area, a later form only where it differs; the writer places each.
- Areas: the admin sets them; writers add their own; the profile becomes areas of words too; a project hides the ones it does not use.

**Canon**
- "a base design with all fields filled with specific characteristics that are locked by their inclusion as plotpoints in the story."
- Canon comes from: placed in the outline; a lock set by hand; what the reader knows. "the lock set by hand doesn't register for the reader randomizer."
- The lock: rolls leave it alone; a later form can still change it. "I need a more subtle way of marking the characteristic as locked like using a band of color on the right side of the plotpoint. a later form is created by hitting an add button on the field/fieldset that isn't locked until it's" (the note stops; read as: until it is placed in the story).
- "A characteristic should be able to be locked for a certain amount of the timeline too. for example, a dress is on a character for the duration of a chapter, but the character's clothes in the next chapter aren't defined". Holding only where placed, unless the writer says otherwise: clothes and accessories; pose and expression; hairstyle and facial hair; wounds and passing marks. The rest hold until changed.

**Brainstorming and the reader's view**
- "I want to think of ways to make the character builder more friendly for brainstorming." The base design: rolled at once; several to choose from; keep some and roll the rest; from a few words. "the fields/fieldsets are draggable from the randomizer to add updates to the character."
- "a 'reader randomizer' that creates a second randomly generated set of characteristics that are alternative visuals to represent what a reader might imagine around the character's explicit characteristics." It shows a row of readers' versions; how much is pinned down; as of a point in the story; and one can be taken over.

**The screens**
- "a screen to see the character in multiple forms throughout the story (seeing outfits, appearance changes, aging, etc.) in a lineup (like a police identification lineup) with another scrollable screen that presents a large, zoomed in, scrollable view of a specific selected form, with another screen for the editor when a specific area is selected on the zoomed in figure."
- The lineup: height lines behind the figures; forms outside story order; the cast at one point too; callouts for small marks; age worked out; a silhouette switch.
- The zoomed view: "subtle box outlines w/ labels behind the figure are hoverable and clickable to open the character editor form for that specific area. general areas appear first, and more specific options appear after a general area is selected."
- Layout: the lineup is a screen of its own; a form opens the zoomed figure and the area's editor side by side.

**Genres**
- Near-human peoples; costume and gear; the realistic range; beast and other bodies; and "robots, androids, dragons, cryptids, aliens, demons, devils, angels, monsters". Upright ones are built on the figure with their own parts; bodies that do not stand upright get base bodies of their own with parts.

**Maps**
- "it looks overly simple. I want the map to be more realistic without adding textures. for example: A canyon shouldn't just be a line with an outline, and the color of the core crevasse should be dark/black with fading effect as it flows onto dirt or the texture around the canyon/rivine/crevasse. the building builder should basically have an architectural blueprint and interior decorating floorplan functionality."
- Land: depth by shade; soft meetings of ground ("no straight hard edges, created textured edges between biomes"); forms, not flat patches; light from one side only after a picture of it.
- A new place: from the world down (the first place is the world; every other is made inside another). Quick starts: generate into this place; starter maps; draw and name in one step; places from the story. Layers: three fixed ones (Land, Built, Labels).
- Buildings: draw rooms, not walls; a blueprint view; outside and above. "i want to have buildings/rooms/floorplans with options for round shapes, like a spiral staircase tower or a dome city. ... I don't want to use brushes to define architectural elements. I want lines and shapes." Interiors: a furniture library; floors and finishes; light in the room; who and what is there. "houses should be shapes that can use the architecture builder or be shell building shapes where an interior/architecture doesn't need to be defined."
- Not ticked, so not planned: measures on the plan; blocks from streets; districts; walls and gates in one stroke; landmarks standing out.

**Items**
- "I want to use a shape builder to design the items. the previous character builder is more well suited to items." The admin draws; writers pick.
- "items are plotlines": areas and plotpoints as for a character; a lineup of an item's states; items built from parts, each with its colour; the reader randomizer.
- Made from a form of a character: a figurine or statue; a doll or game piece; a portrait or poster; a coin, seal or badge. The figurine is "an item in the story, based on a specific form."
- Real sizes; vehicles and mounts; sets and kits; items near the writing again.

**Shared:** one Save and one Undo on the desk. **Order:** the figure and its bodies first, after the quick fixes.

## 5. What is not reopened

Admin builds and writers pick; a full-body flat figure, front only, flat fills with one shadow tone; the heads and faces drawn so far; the inventory from Items. Shapes and no brushes; no stickers; no textures; the ten levels and their sizes; contours and spot heights; a map always opens Scrollable; right-click for a place's details. Peoples and species defaults are the user's own work: this plan adds parts, colours and sizes, not species.

## 6. The rounds, in order

Each round starts with its pictures or boards and a short interview on what they leave open, then is built slice by slice with the usual workflow (tests, commit, push, installer; the design-system pages and the artifact when the look changes).

### R0. Record, and five small fixes (first after approval)

- **Record:** this page; the rounds and their tasks in `docs/roadmap.md` with a changelog line; a memory note of the round; a row in the design system's `known-drift.md` for the Items page (I3).
- **FX1 The Look in a narrow window (C1).** The stage keeps its height; stacked, a smaller figure stays in view above the tiles. `characters/characters.scss`; a test at 800 px.
- **FX2 Entry (C3).** A character opens on Look; the section and the creator's tab are remembered (`useStoredState`); the sections get their words. `CharactersConsole.tsx`, `CreatorSection.tsx`.
- **FX3 From the world down (M1).** A project's first place is its world; a place made with nothing chosen goes inside it, at the next level down in use; the level is shown in plain words and changed in one press on the add row and the short card. A new project starts with five levels on (world, region, town, building, room). `settingLevels.ts`, `desk/plot/addEntry.ts`, `ShortCard.tsx`, `storage/setting_places.py`.
- **FX4 The map editor fits its pane (M2).** Held to the pane's height: the canvas fills it, the side panel scrolls on its own, Editable goes wide by itself. `bookcase/plot/plot.scss`, `maps/maps.scss`, `PlaceMap.tsx`.
- **FX5 One Save and one Undo (C5).** The title line's Save saves every open tool's waiting edits and its Undo acts on the tool in use; the consoles' own clusters go on the desk. A small registry beside `useAutosave` (`items/useItems.ts` already registers its flush), read by `bookcase/ShelfSave.tsx`.

### R1. The figure and its bodies

- **R1.0 The picture board (approval before any figure code).** A prototype of the renderer in the scratchpad draws, before and after: the six poses bare and dressed with limbs in one piece and arms beside the body; the torso tilting and bending; about fourteen starting bodies in a row on height lines; children at four ages, an older body, two kinds of short stature, a very tall body, pregnancy; five-finger hands in a few shapes, and hands holding a hilt, a cup and a book as a test (holding goes ahead only if the user passes it); a top and a coat made from a few points on three bodies, hanging and folding.
- **FG1 Renderer 2 (G1, G2).** An arm and a leg are each one frame that bends, turning smoothly from bone to bone; today's areas (upper arm, forearm, thigh, shin) read from it, so every sleeve and trouser leg bends, the admin's own parts too. The upper arm and its sleeve are drawn behind the torso, and a pose can say a limb is in front. The torso takes a tilt of the shoulders and hips and a bend at the waist. A limb's two sides have their own widths. `creator/figure.ts`, `render.ts`, `geometry.ts`; the library's format in `backend/app/storage/character_library_schema.py` and `api/types.ts`.
- **FG2 Bodies (G5).** The body varies along its real lines: height (in the legs), weight, where the weight sits, muscle, frame (shoulders, hips), legs against torso, chest, age. Weight also fills the face, the neck and the upper arms and closes the thighs; age changes the trunk, the back and where weight sits; children have their own proportions at each age; short stature is drawn as an adult. Old looks are read as before and mapped (build to weight). About fourteen starting bodies with plain names, none called the default; a new character starts on a random one. Pregnancy, a missing or prosthetic limb; a wheelchair, crutches and a cane once hands pass.
- **FG3 Hands (G3).** The hand is a palm and five fingers. Hand shapes (open, relaxed, fist, pointing, gripping) are made once in the Designer by bending the fingers there; a pose carries its hand shapes; a writer never sets a hand.
- **FG4 Fabric (G4).** A line between two points of one area runs along the body at an ease in units; a new garment starts from what it covers (the starter set's makers, moved out of the seed scripts into `creator/garment.ts` and reused by the Designer); a shape's shadow band is a switch; loose cloth hangs from the bust or hips and folds at a bent joint. Parts drawn before stay as they are.
- **FG5 The Designer and the starter set.** The Parts tab shows the points of the picked shape only, with the hug, the garment starter and the shadow switch; the Poses tab gets the torso, in-front-or-behind for a limb, and fingers. The starter set is made again (`npm run creator-seed`). `admin/creator/`, `creator/starterSet.ts`, `starterClothes.ts`, `starterGeo.ts`; the CharacterFigure and CreatorEditor pages.
- **FG6 The writer's Body area:** the starting bodies, the plain sliders (Height, Weight, Where it sits, Muscle, Age) and More, in today's Look until R3 replaces that screen.
- **FG7 A missing or prosthetic limb** (added 2026-12-28, the user's choice when FG6 was asked: its own slice after FG6). A picture board first (an arm or a leg missing at different heights, and prosthetics), approved before any code, since it changes how the figure is drawn. Built 2026-12-28 (below).

### R2. Emotions (poses and expressions)

An emotion (excited, scared, happy, anxious, pensive, curious and more) has levels 0 to 9 and variations A to Z; a variation says which areas it takes in (the face only, or the arms, hands and legs too). The admin makes them in the Designer; a writer picks an emotion, a level and a variation. `admin/creator/PosesEditor.tsx`, `ExpressionsEditor.tsx`, `poseModel.ts`, `expressionModel.ts`; the look's `pose` and `expression` are read on as the nearest of the new ones. Built 2026-12-28 (section 12).

### R3. The character's sheet and screens (project file version 19)

- **The sheet.** General areas are fieldsets and specific areas are fields, set by the admin with the creator's library (each field knows which tiles, colours and sliders its editor shows); writers add areas of words; the profile becomes areas of words; a project hides areas; Inventory is a general area. Other names are keywords; relationships are two-way links with a word for each end.
- **Plotpoints and canon.** One plotpoint for an area on each form where it changed, titled with the quality, described from what was picked, with a tick for each part the story states. Canon: placed in the outline, or the reader knows it, or locked by hand (which the reader randomizer ignores). Marked by a band of colour on the plotpoint's right side. Holds until changed, or only where placed for clothes, poses, hairstyles and passing marks. A later form is made with the add button on a field or fieldset.
- **The lineup** (a screen of its own): forms in story order on height lines, forms outside story order, the cast at one point, callouts, age worked out from a birth date and the story's time (`lib/calendar.ts`), a silhouette switch, everyone standing alike.
- **The zoomed figure and the area's editor,** side by side: labelled box outlines behind the figure, general areas first, then the specific ones inside the one chosen.
- **Brainstorming:** a new character is rolled at once; several candidates side by side; keep some and roll the rest; from a few words; fields and fieldsets dragged from a candidate onto the character.
- **The reader randomizer:** a row of readers' versions with the canon the same in each; how much is pinned down; as of a point in the story; take one over.
- The upgrade folds the Appearance, Profile, Relationships, Story and Cast sections into this, the file as it was kept as `project.json.v18.bak`. `storage/schema.py`, a new `storage/character_rules.py` after the pattern of `desk_rules.py`; `characters/story.ts` (forms from states), `creator/words.ts` (descriptions), `bookcase/plot/NodePane.tsx`, `FieldBlocks.tsx`.

### R4. Genres

- **On the figure:** ears (pointed, long, animal ears on the head), horns, fangs and tusks, a thin tail, any skin and eye colour, slit, solid and glowing eyes; wings and heavy tails drawn behind the torso; snouted and beaked heads; fur, scales and feathers as flat shapes; hooved and bent-back legs; robots, androids, demons, devils, angels and upright aliens with their own parts.
- **Costume and gear:** armour in layers, robes, cloaks, hoods, crowns, uniforms with a rank mark, space suits, helmets, masks and visors, dress of a few eras.
- **The realistic range:** scars, tattoos, vitiligo, birthmarks; glasses, hearing aids; head coverings; more hair textures; one-sided differences.
- **Bodies that do not stand upright** (dragons, cryptids, four-legged and serpent bodies): base bodies of their own in the Designer, each with its areas and parts. The largest piece; its own boards.

### R5. Maps

- **MP1 The clean-up on the roadmap:** ST11 and ST12 (routes and travel, Maps from here, versions, the old levels and markers go; the admin's levels and kinds come).
- **MP2 The editor of the approved Setting mockup:** the map between four toolbars; the side shows only the chosen tool or shape; three fixed layers (Land, Built, Labels); the tools in about six groups; size, units and image behind one button; a place named and levelled at its node.
- **MP3 Quick starts:** Generate fills the open place's map inside its outline; starter maps; drawing a shape asks its name and makes the place; the story's places wait in a list beside the map.
- **MP4 Land that looks real, without textures** (a picture board first, with and without light from one side): hollows darken to their deepest line and fade out at the rim; grounds meet in rough, blended bands with no straight hard edge; forests, mountains, rivers and roads drawn as forms. `maps/mapDrawShapes.ts`, `mapDrawHeights.ts`, `mapDrawWater.ts`, `mapOutline.ts`.
- **MP5 Buildings:** rooms drawn as shapes (rectangles, an L, round towers, a spiral stair, a dome), lines and shapes only; a blueprint view; the roof, the outline on the town's map and a side view from the floors; a furniture library drawn by the admin; floors and finishes as line patterns; light from windows, lamps and hearths by day and night; who and what is in a room at a scene. A house is a shell shape or a building with an interior. `maps/mapWalls.ts`, `mapOpenings.ts`, `mapFloors.ts`, `mapDrawWalls.ts`.
- **MP6 From Google Maps (the user's picks, 2026-12-28; section 10.1).** The look: detail by zoom (far out only the large things, then roads, streets, buildings); road classes (highway, road, street, path, each with its width and edge line, the smaller ones appearing as the map is zoomed in); ranked labels with a soft halo, the more important name winning where two would overlap; buildings raised off the ground at close zoom (a thin side, flat fills). Finding and reading: a search box with suggestions that flies to the place; a place card on a click (name, level, description, the scenes set there, a button to open its own map; right-click stays for details); one Layers button for the views (Land, Built, Labels, Nations, Heights); a button that centres the map on the place of the scene being written. Tools: measure a distance and an area in the map's units (in place of routes); a scale bar; save the map as a picture (what is on screen, or the whole map); arrow keys to pan and plus and minus to zoom, with a list of the keys. From My Maps: colour a map's places by one of their Plot fields with a legend (the Nations view becomes one case of it); a table of a map's places; a floor picker inside a building. Not taken: map styles picked from thumbnails.

### R6. Items

- **IT1 The shape builder:** the earlier Designer's shape editor brought back for item pictures (its code is in the history before commit `3e6db40`; what maps took back in ST4b, `mapTransform.ts`, `mapSymmetry.ts`, `mapWelds.ts` and the templates, is shared). The admin draws; writers pick.
- **IT2 Items from parts,** each part with its colour; real sizes; sets and kits; vehicles and mounts (an item that moves and can be a place with a floor plan).
- **IT3 The character's model for items:** areas and plotpoints, canon, a lineup of states, the reader randomizer.
- **IT4 From a form of a character:** a figurine or statue (the stylized mini), a doll or game piece, a portrait or poster, a coin, seal or badge.
- **IT5 Near the writing again:** a scene's items in its head, an item's name in the text, what is mentioned but not recorded.

## 7. Settled by me, to be checked on the boards or before each round

- The unfinished note is read as: a new plotpoint is not locked until it is placed in the story.
- Arc stages and life events become plotpoints with the rest of the sheet (the user's answer covered fields, inventory, names and relationships, and did not name these).
- Stances that are not feelings (sitting, walking, at work) sit beside the emotions as their own group; to ask before R2. (Asked 2026-12-28: all six poses stay stances.)
- A new project's five levels (world, region, town, building, room); the other five are switched on at the Setting element as today.
- Choosing a general area on the zoomed figure does not zoom by itself (the user did not tick it).
- Whether writers get the item shape builder later is left open; for now the admin draws.
- FX2 is small and will be replaced by R3's screens; it is done now because R3 is two rounds away.

## 8. Verification

- Each slice: `pytest -n auto`, `ruff`, `npm test`, `npm run typecheck`, `npm run lint`, and `npm run test:design-system` when the look changes; the library's types held equal to the backend's by the parity test.
- R1: the board first. Then the renderer's own tests (a bent limb has no gap and no ball at any angle from 0 to 150 degrees; a garment of eight points stays within its ease of the body on every starting body; each starting body's widths against the measured ranges in the research), and every part of the starter set and of the admin's own edits drawn before and after and compared.
- In the browser pane on scratch data only (`desk-dev`, seeded with characters that have sheets and a world of nested places), at 1,366, 1,536 and 1,920 px wide and in the four skies with the readability pass.
- File upgrades (R3, R6): projects written by the current build opened by the new one and compared, the backup beside each.
- Never the user's own projects; `frontend/src/scrilbrPlan.md` is never committed.

## 9. As built

### R0 (2026-12-27)

- **Held to the pane (FX1, FX4).** The cause of both was one: a tool in the node's editor was as tall as its longest part (a character 2,115 px in a 766 px pane, a map 2,673 px), so the pane scrolled the whole editor. `bookcase/plot/plot.scss` now holds the node and its tool to the pane's height (`.bkNode:has(> .bkWorldTools)`, `.bkNode:has(> .bkMap)`: `min-height: 0`; the tool a flex column whose page takes the height and no more, with a least height of 360 px under which the pane scrolls). In the Look the stage and the creator each scroll on their own; the stage is a size container and the figure is as tall as it has room for (240 to 520 px). In a console under 860 px wide (the page is asked by name, `@container charPage`) the stage is `display: contents` and the figure with its portrait is a sticky band, a share of the window's height (`--char-band`), over the tiles. A map's canvas fills what its bars leave and its side scrolls alone; Editable goes wide by itself (`PlaceMap.tsx`) and back as it was.
- **Entry (FX2).** `CharactersConsole` opens on Look and keeps the section (`scriblr.writer.characters.section`); `CreatorSection` keeps the tab (`scriblr.writer.characters.lookTab`); the section buttons are an icon and its word. This screen is replaced in R3.
- **From the world down (FX3).** `settingLevels.ts`: `NEW_PROJECT_LEVELS` (the backend's `NEW_PROJECT_SETTING_LEVELS`, set when a project is made; the schema's own default stays every level, so a file from before reads as it did), `LEVEL_PLAIN`, `worldLevel`, `worldOf`, and `firstLevelUnder` gives a world at the top. `desk/plot/addEntry.ts`: `spotFor` puts a place with no place open inside the world, and `placeSpot` puts a place of a said level inside the nearest larger place from the open one upward. `desk/plot/LevelChips.tsx` on the add line (`PlotTab.tsx`) and on a place's card (`ShortCard.tsx`). A place is at its map's level (the map is the master), so the card sets the map: `PUT /api/projects/{id}/maps/{mapId}/level` (`setting_places.at_level`, `is_blank`), then the place follows as an edit (`useWriterWorkspace.ts` `setPlaceLevel`); a place whose map is not made yet only says its level. Settled by me: the plain words (Universe, Star cluster, Star system, World, Continent, Nation, Region, Town, Building, Room); what was pressed on the add line stays for the next place; a place's level is said in its plain word in the tree, the node's head, the map's head and the place picker too, with the level's own name in the title (the map editor and the Setting element's switches keep the level names, the switches with the plain word beside each).
- **One Save and one Undo (FX5).** `lib/toolSaves.ts`: a registry the open shelf holds (`OpenShelf.tsx`, a context); `CharactersConsole`, `ItemsConsole` and `MapsConsole` tell it how their save stands (`useToolSave`) and leave their own cluster out when there is one; `ShelfSave.tsx` folds their state into the bar's Save, saves them with the rest, and gives Undo and Redo to the tool in use (the pointer or the focus was last in it; a press on a Save cluster does not end that). Outside a desk (the design system's page, a console on its own) a tool keeps its own cluster. Each tool still saves when it closes.
- **Tests.** `lib/toolSaves.test.tsx`, `CharactersConsole.test.tsx` (where a character opens, the figure kept in view, a character on the desk), `PlotTab.test.tsx` (a place, from the world down), `PlotTools.test.tsx` (Editable goes wide), `addEntry.test.ts`, `settingLevels.test.ts`, the backend's `test_setting_places.py`.

## 10. Studies and reviews after the first board (2026-12-28)

The user looked at the figure's first picture board and asked for more study before any of it is built: how figure drawing builds a body (the first board's limbs and trunk still read as doll parts), how a hand's digits move and wrap round a thing, how fabric is drawn and behaves, and how hair is styled and drawn (for a system that can make a wide variety of hair). The user also asked for a review of Google Maps for what could make the map builder more realistic and easier to use. Each is recorded here with its sources; what is taken from each is decided by the user.

### 10.1 Google Maps, reviewed for the map builder (R5)

How it was done: a web review of Google's own help pages, developer documentation and product posts (support.google.com/maps and /mymaps, developers.google.com/maps, blog.google, design.google), set against the builder as built. Not opened: the product itself in a signed-in browser. Where Google's sources do not say something it is marked "not verified".

**What Google Maps does to look real (and still read at a glance)**

| What it does | Source | The builder today | What could be taken |
|---|---|---|---|
| A small, disciplined palette: an earlier redesign cut 700 colours to 25 tones and four forest greens to one; the 2023 redesign made roads grey and water teal. | design.google "Exploring color on Google Maps"; blog.google, October 2023 | Every biome and shape has a colour of its own; nothing limits how many are on one map. | A map style is a short palette (land, water, wood, sand, ice, built, road, label), each ground a tint of it. |
| Land cover as tints: dense forest dark green, shrub lighter, sand tan, ice white, from seven classes. | blog.google "A more detailed, colorful map"; the styling taxonomy | Biome colours and height shading (M1, M2). | Already there; hold it to the palette above. |
| Terrain is hillshading and contour lines with vegetation tints (the direction of the light is not stated). | developers.google.com, terrain tiles | Contours, spot heights, height shading (ST8). | The light from one side that MP4's board is to show; this is Google's Terrain layer. |
| Roads in classes (highway, arterial, local, trail), each with a fill, an outline and a width that changes with zoom; close in, a road is drawn to its true width with its pavements. | styling taxonomy and style reference; blog.google 2020 | Roads are one kind of line (ST7). | Road classes, drawn wider by class and by the map's level; a street has real width on a town's map. |
| Detail by zoom: world at 1, continent at 5, city at 10, streets at 15, buildings at 20; few features show at every zoom. | developers.google.com, zoom levels | Ten levels, each a map of its own, opened one at a time. | One map to the eye: zooming into a place on its parent's map goes on into the place's own map, and out again. |
| Buildings are footprints, raised a little from zoom 17 ("3D style" or flat "footprints"). | building style documentation | A house is a shape or a building with floors (M5; R5's MP5). | On a town's map buildings stand a little raised with one shadow; flat in the blueprint view. |
| Labels have a fill and a halo; a label that collides with a more important one is hidden. (Size by rank and labels curved along a street or river: not verified in Google's sources, but standard in cartography.) | style reference; marker collision behaviour | A Labels layer; every label is drawn. | Labels ranked by the place's level, with a halo, the less important hidden where they collide; a river's and a road's name along its line. |
| Indoor maps: zoom into a building and a floor picker appears at the bottom right. | support.google.com/maps/answer/2803784 | Floors, walls, doors, rooms (M5, ST6). | A floor picker on the map when a building is zoomed into. |
| A dark scheme, chosen or following the device. | support.google.com/maps/answer/10189433 | The app has four skies; the map's colours do not follow them. | The map's style follows the sky (night is a dark map). |
| Icons for kinds of place, and illustrated landmarks. | blog.google 2017; Maps Platform blog | None, by the user's decision (no symbols; landmarks standing out was not ticked). | Not proposed. |

**What it does to be easy to use**

| What it does | Source | The builder today | What could be taken |
|---|---|---|---|
| Search: type a place, suggestions under the box, the map goes to the result. | support.google.com/maps/answer/3092445 | A place is found in the Plot's tree. | A search box on the map that goes to any place at any level. |
| A place card: choosing a place opens a card beside the map (save to a list, add a label). | answers 3184808, 6257830 | Right-click for a place's details. | A click opens the place's short card: what it is, the scenes set there, who is there at the time shown, and Open its map. |
| One Layers button: the map type, then overlays (terrain, traffic, transit and so on). | support.google.com/maps/answer/3092439 | Layers, views (Nations, heights) and the time bar are in different places. | One Layers button: Land, Built and Labels, and the overlays (heights, nations, who is here). |
| Measure distance: right-click, Measure distance; click to add points, drag one to move it, click one to remove it; the total at the bottom. My Maps also measures areas. | support.google.com/maps/answer/1628031; mymaps answer 3502610 | Routes and travel, which the Setting round decided should go; a height profile. | In their place a measure that is not kept: a path's length in the map's units, and a shape's area. (How long a journey takes at a pace is the user's to decide.) |
| A scale bar at the bottom right. | third-party note | The grid's unit is in the map's settings. | A scale bar always in view. |
| Keys: arrows pan, plus and minus zoom, a list of shortcuts; double-click zooms; an embedded map does not take the page's scrolling. | support.google.com/maps/answer/6396990; developers.google.com interaction | A map opens Scrollable, which is the same idea as the last. | The same keys, and a list of them. |
| "My location" recentres the map. | support.google.com/maps/answer/2839911 | None. | "Where the scene is": the map goes to the place of the scene open in the Draft. |
| Share, embed, and print (documented for directions). | support.google.com/maps/answer/144361 | Maps are published for readers (version 2). | Save the map as it is shown as a picture, for a book's front matter. |
| A time slider (Immersive View's time of day; Street View's past dates). | blog.google 2022; answer 3093484 | A time bar on the map (ST10). | Already there. |
| My Maps: up to ten layers with a tick each; "style by data column" (one style, a sequence, by category or by ranges of a number); a table of the data; import from a sheet; a base map picked from thumbnails. | support.google.com/mymaps answers 3024933, 3433053, 3024836, 3024454 | Three fixed layers (the user's decision). Places carry fields in the Plot. | Colour places by one of their fields (who rules, a faith, a danger); a table of a map's places; map styles picked from thumbnails. |

**What the user took (asked 2026-12-28):** everything offered but one. The look: detail by zoom, road classes, ranked labels, raised buildings. Finding: the search box, the place card, one Layers button, where the scene is. Tools: measure distance, a scale bar, save as a picture, keys and a list of them. From My Maps: colour by a field, a table of places, a floor picker. Not taken: map styles from thumbnails. These are R5's task MP6.

### 10.2 Why the first board read as a doll, and how a body is drawn (R1)

The first board (drawn 2026-12-28) joined the limbs, but the user found the figure still made of doll parts. Figure drawing was studied for the cause. Each limb had been one tube with an even taper, its two sides mirroring each other, its joints as wide as the limb, and the trunk one stiff block: parts shaped like parts read as parts however well they join.

What the board's second pass draws from the study:

- **Masses, not tubes.** A mass runs into the next and lies over it: the shoulder's muscle is a wedge that ends about halfway down the outside of the arm; the forearm's ridge starts a third of the way up the upper arm and crosses the elbow; the calf starts above the back of the knee; the thigh's inner mass comes down over the knee. A short line is drawn where one mass passes in front of another.
- **The two sides of a limb are never level** (high outside, low inside on the calf; the inner ankle higher than the outer), which gives a limb its rhythm.
- **Joints are narrow and bony between full masses** (the knee a box, the elbow with a point). Weight fills and softens the masses; the bony points stay.
- **The trunk is a rib cage and a pelvis with a soft waist between.** Bent, one side pinches and the other stretches. The shoulder rides on the rib cage and rises with the arm (about one degree for every two after the first thirty). Collar-bones, the pit of the neck and the neck's cords are drawn.
- **Proportions** follow Richer's figure of seven and a half heads (chin 1, nipples 2, navel 3, crotch 4, the knee at 5.5).
- A rig drawn flat avoids the paper-doll look by letting one drawing cover a joint, not by hiding the joint under a disc.

Sources: Bridgman, Constructive Anatomy (archive.org/stream/constructiveanat00brid) and gutenberg.org/files/14264; Hampton, Figure Drawing: Design and Invention; Loomis, Figure Drawing for All It's Worth; proko.com (the bean, landmarks, overlapping forms, the shoulder's bones, deltoids, biceps, forearms, pecs, the neck, the quads, the calf, the lower leg, proportions); anatomy4sculptors.com (fat and bone); ouhsc.edu/bserdac/dthompso/web/namics/scapryme.htm (the shoulder's rhythm). Prototype: `docs/design-system/mockups/figure-board/prototype/body2.ts`.

### 10.3 Hands: how the digits move and close on a thing (R1, FG3)

The user asked for the hand to be analysed, since holding had not read. The first board drew a hand flat, in its own plane. The second pass makes it a small skeleton in three dimensions, drawn flat:

- **Measured bones.** Bone lengths from Buryanov and Kotiuk (2010); a hand of 18.7 cm, its breadth about 0.45 of its length.
- **Each joint's own range.** A finger's knuckle bends about 85 degrees and also spreads; its middle joint about 105; its last about 68, following the middle one at about two thirds. The thumb swings out of the palm (about 45), bends about 55 at its knuckle and 80 at its tip, and turns to face the fingers. The fourth and fifth knuckles cup the palm. At rest the fingers curl more toward the little finger. Bent fingers lean toward the base of the thumb.
- **A grip closes until it touches.** Each digit bends, knuckle first, until a bone meets the thing; so the hand fits what it holds, and the thing lies between the fingers behind it and those in front. The grips drawn: a power grip (a staff), the slanted "handshake" grip of a sword's handle, a wide grip round a cup, a flat clamp on a book.
- **A hand at the side** is seen from the thumb's side with some of its back.

Sources: scielo.cl/pdf/ijmorphol/v28n3/art15.pdf (bone lengths); eatonhand.com (joint ranges); pmc.ncbi.nlm.nih.gov/articles/PMC4372184 and PMC6339738; kenhub.com (the thumb's base joint, the anatomy of grip); eng.yale.edu/grablab/pubs/Feix_THMS2016.pdf (the grasp taxonomy); ergo.human.cornell.edu grips; cs.ucdavis.edu/~neff/papers/amdo_06_NeffSeidel.pdf (a hand model for animation); Bridgman on the hand (chestofbooks.com); proko.com hand bones. Prototype: `hand3d.ts`, `hands.ts`.

### 10.4 Cloth: how it folds and hangs (R1, FG4)

- **Folds have kinds** (pipe, zigzag, spiral, half-lock, diaper, drop, inert), and each comes from one of three things: cloth **pulled** from a point (the armpit, the crotch, a shoulder, a knee), cloth **pushed together** (inside a bent elbow, behind a knee, on the shoe), cloth **hanging free** (cones from the widest place above, to a hem that dips between them). Where cloth lies on the body there are few folds.
- **Weight:** thin cloth makes many small folds, heavy cloth a few large ones.
- **Ease** is the room between body and garment; a garment hangs plumb from the widest place above it. A sleeve set low drags the garment up when the arm is raised.
- **A flat drawing wants fewer, stronger folds**, only at those three places.

The board draws: pulls from the armpit and the crotch, a break on the shoe, cones down a loose garment to a scalloped hem (more of them for thin cloth), the garment's shoulder and side rising with a raised arm, a sleeve creasing at a bent elbow.

Sources: proko.com/lesson/a-review-of-the-7-folds; Hogarth, Dynamic Wrinkles and Drapery; nma.art (the anatomy of folds on the costumed figure); tips.clip-studio.com/en-us/articles/6809 and 1676; en.wikipedia.org/wiki/Ease_(sewing); pubs.nmsu.edu/_c/C211 (fit); nathantailors.com (why a jacket pulls when the arms are raised); heddels.com and gentlemansgazette.com (trouser breaks, whiskers, honeycombs); cs.columbia.edu/cg/ESIC and davis.wpi.edu/~matt/courses/cloth (cloth as geometry). Prototype: `clothes.ts`.

### 10.5 Hair: a system for a wide variety (a proposal; not in R1)

The user asked for hair styling and hair illustration to be analysed "to come up with a system to create a wide variety of hair". Today a hairstyle is one whole drawing (45 in the library), drawn again for each length and texture.

**What the study found.** A stylist describes hair by the head's sections (fringe, top, crown, sides, back, nape), its parting, its hairline, its length (named by where it ends), how it is cut (one length, graduated, layered; tapered, faded or undercut at the sides), its fringe, and how it is worn (down, back, up, tied, braided). Texture runs from straight to tightly coiled (the 1A to 4C chart; a curl is about 24 mm across at 3A and 4 mm at 4A), and coily hair shrinks and grows outward, so its length is how far it stands. An illustrator draws the skull first, then a few big masses, locks as tapering ribbons with gaps between their ends, the flow from the parting or the crown, and puts the texture in the silhouette's edge. Other makers either draw each style whole (Avataaars 34, Open Peeps 48), stack a front and a back layer (Picrew), or make hair from measures (VRoid: count, length, position, hairline, parting, flow). Afro-textured hair is where makers most often fall short (Code My Crown; the Open Source Afro Hair Library).

**The system proposed** (drawn on the board's section 7, on the app's own head):

| Choice | Values |
|---|---|
| Length | none, shadow, short, to the ear, the chin, the shoulder, the chest, the waist (loose coily hair: how far it stands) |
| Texture | straight, wavy, curly, coily, tightly coiled |
| Front | a parting (none, centre, side, deep side) and a fringe (none, cut straight, short, side, curtain) |
| Sides | the same, short, faded, shaved |
| Worn | down, back, up off the face, half up, a high or low tail, a bun, two buns, two tails, one braid, two braids (coily hair: puffs) |
| Strands | loose, braids, locs, twists, cornrows |
| More | the hairline (rounded, straight, widow's peak, receding at the temples, high), volume, the ends (cut straight, in layers, thinned) |

A head of hair is made from these, not drawn: a cap on the skull (off it by the volume, or all round by the length for loose coils), a hanging mass behind and a horseshoe in front for hair worn down, tails, buns and braids as bands round a middle line, ropes one by one for braids, locs and twists, rows with the scalp between them for cornrows. The texture is in the edge (a wave; scallops one curl wide), ends are locks with gaps, and a few lines follow the flow. One flat colour and one shadow tone.

**Open:** whether to take it (in place of the drawn styles or beside them); which choices a writer sees first; accessories (bands, clips, wraps, hats over hair) and facial hair made the same way. If taken it is a round of its own, with its own board.

Sources: en.wikipedia.org/wiki/Andre_Walker_Hair_Typing_System; curlcentric.com/hair-typing-system; hairfinder.com/info/hair-lengths.htm; open-exam-prep.com (the head's reference points); greatclips.com and styleseat.com (taper, fade, undercut); stylecraze.com (partings); en.wikipedia.org/wiki/List_of_hairstyles; dazeddigital.com (a glossary of Black hair); proko.com/course-lesson/how-to-draw-hair; tips.clip-studio.com/en-us/articles/5994; design.tutsplus.com (drawing natural afro-textured hair and hairstyles); dicebear.com/styles (avataaars, open-peeps); support.picrew.me; pmc.ncbi.nlm.nih.gov/articles/PMC1462764. Prototype: `hair.ts`, `hairboard.ts`.

### 10.6 The board's second pass (2026-12-28)

The board was drawn again from these studies and waits for the user's approval: a first section on what changed (today, the first board, now), the limbs as masses, the trunk as rib cage and pelvis, the hand as a skeleton that closes on what it holds (a sword, a cup, a book, a staff; alone and on a figure), cloth by the fold rules, and the hair proposal. It is `docs/design-system/mockups/figure-board/index.html`, built by `prototype/main.ts` (run from `frontend` with `npx vite-node`); neither is tracked by git (the page is about 10 MB). No figure code (FG1 to FG6) is written before the approval.

### 10.7 The user's answer on the second board (2026-12-28)

"the hair still needs a lot of work, but you can start step 1". So: the figure code starts (FG1 below); the hair proposal is **not approved** and is not built. It needs another pass of its own before it is put to the user again (what the board itself named: long curly hair parts into two bands, no accessories, facial hair is still the drawn one; the user has not yet said what else reads wrong).

## 11. As built: R1

### FG1 The renderer (2026-12-28, seed 6)

- **A limb is one frame that bends** (`creator/render.ts` `limbFrames`): straight along each segment, turning smoothly about a joint within about the limb's half width of it. No gap and no ball at any bend from 0 to 150 degrees (tested); a shape past the end of its segment carries on along the next. Every part on a limb takes it, the admin's own too. Finding a place in a frame that bends (the Designer's pointer) is stepped from the straight frame's answer (`back`).
- **A limb's two sides have their own widths**: a width of the body's limbs has optional `outer` and `inner` beside `half` (`api/types.ts` `CreatorLimbWidth`, `character_library_schema.py`). The starter body's arms and legs have them, with the high points of the two sides at different heights.
- **An arm lies beside the body**: what is on the upper arm and the forearm is drawn behind the torso, in its own order (`layerOf`); the shoulder's muscle (the outer top of the upper arm to about halfway down) is drawn again over the end of the chest at the library's own layer (`SHOULDER`, a `DrawnShape` marked `shoulder`). A pose's `front` (`armL`, `armR`, `legL`, `legR`) brings a limb over everything; Sitting and Arms crossed have both arms in front.
- **A pose moves the trunk** (`torso`: `shoulders`, `hips`, `lean`, `shift`, `head`; `creator/figure.ts` `trunkOf`): the head, the neck and the torso follow, clothes with them. A shoulder rides up with a raised arm and the torso's end with it.
- **The light, whichever way a limb points** (`shadowSide`): a raised limb is shaded underneath. One band of shadow runs down an arm and a leg through its joint (`starterGeo.ts` `chainShadow`: its points past the joint are pinned to the next segment), and down a long sleeve and a full trouser leg.
- **Marks**: under the kneecap, and the shoulder's end.
- No change to the project file. The library's seed is version 6; the admin's own changes lie over it as before.

**Not in FG1** (later slices of R1): the bodies (FG2: height in the legs, weight and where it sits, muscle, frame, age, the fourteen starting bodies); the hand with fingers (FG3); garments made from a few points with folds by rule (FG4); the Designer's controls for a pose's trunk and limbs in front, and the starter clothes made again (FG5); the writer's Body area (FG6). The board's overlapping masses drawn as their own shapes (the biceps rounding with the bend, the forearm's ridge as a piece over the elbow) are not drawn yet: FG1 gives the limbs their two-sided widths and the two marks.

### FG2 The bodies (2026-12-28)

Asked first (the board had left it open): **all fourteen starting bodies**, with **their names as on the board**; **height in centimetres with feet and inches shown beside**; and **pregnancy and both kinds of short stature in this slice**.

- **The body's real lines** (`creator/figure.ts` `figureOf`; a look's `body` in `api/types.ts` `CreatorBodySliders`, `character_library_schema.py`): `cm` (the height, mostly in the legs; the trunk grows about a third as much as the body), `weight` (-1 to 2; it fills the face, the neck, the upper arms and the thighs as well as the middle) and `sits` (`even`, `middle`, `hips`, `chestHips`, `top`), `muscle` (0 to 1), `legs` (0.9 to 1.1), `pregnant` (0 to 1), `stature` (`average`, `shortLimbed`, `small`). The frame is the shoulders' and the hips' sliders. The measures (what a unit of weight or muscle adds to each width, each age's proportions) are the picture board's.
- **Ages** (`AGES`): an infant, a toddler, a child and a teen each have their own height, head, legs' share and widths; older and elderly bodies stoop, with narrower shoulders, thinner limbs and their weight in the middle. A figure is drawn in units of its own head, so it knows its height and the centimetres of a unit (`Figure.cm`, `.unit`): figures stand side by side at their true heights by them (the lineup of R3 will).
- **Standing**: the thighs stop at the body's middle; the arms hang far enough out to lie beside the body (`Figure.hang`), and a pose set on the average body is carried out by as much where a limb hangs (`skeletonOf`). Weight fills the face (`Figure.jaw`: the head's frame is wider at the jaw).
- **Fourteen starting bodies** (`look.ts` `BODY_PRESETS`, `presetBody`), none the default; a new character starts on any one of them (`startingLook`, in `useCharacters.ts`); Roll picks one too.
- **In the Look's Body tab**: the fourteen as tiles; Height in centimetres with feet and inches, within what the age allows; Weight in place of Build; another age keeps how tall the body is for its age (`withAge`). The description's words follow (`words.ts`).
- **A look from before** is read as the new body: its `build` as a weight, its `height` as the centimetres it drew, its widths as they were. No change to the project file's version: the new fields are added with defaults.

**Not in FG2**: controls in the Look for where the weight sits, the muscle, the legs, a pregnancy and the stature (FG6; the starting bodies set the first three); a missing or prosthetic limb, a wheelchair, crutches and a cane (after the hands, FG3); a child's and an old face (faces are not this round's). A pose's hands are placed for the average body, so on a very heavy body the hands of Hands on hips land on the belly, not at its sides: poses are set again with the emotions (R2).

### FG3 The hands (2026-12-28)

Asked first: **hands only now** (nothing held yet: a grip is a hand shape, and things to hold come with the items, R6); the starter hand shapes are **the plan's five and the resting ones**; the detail is **a palm, five fingers and nails, with no knuckle marks**.

- **The hand is made by the renderer** (`creator/hand.ts`, drawn from `renderLook` in `render.ts`): the library's Hand part has no shapes and is marked `made: 'hand'` (`CreatorPart.made`). It is the board's second-pass hand (10.3): a skeleton in three dimensions with an adult hand's measured bones (a knuckle that bends and spreads and two hinges for each finger, a thumb that swings out of the palm and turns to face the fingers, a palm that cups), bent as a hand shape says, turned to the viewer (`turn` about its own length, `tip` toward the viewer), then laid flat. With no turn it turns as its arm lies: hanging, it is seen from the thumb's side with some of its back.
- **Flat shapes, no clip paths** (several places draw a figure's paths as they are): the palm and each digit are round-ended pieces drawn as one form, a path of several shapes in the shadow tone and over it a path of what of them the light reaches (each piece cut by each piece moved toward the light), so the shadow is one rim with no line at a joint. Farther pieces first; a nail where a fingertip's back faces the viewer; no knuckle marks. About 14 shapes a hand.
- **The library** has `hands` (`CreatorHandShape`: each joint's bend in degrees, kept within what a hand can do, `character_library_schema.py`): eight in the starter set (seed 7): relaxed, open, fist, pointing, gripping, flat, curled, spread. **A pose** has `hands` (`L`, `R`: a shape's id, `turn`, `tip`, and `under` for a hand tucked under the arms in front); a hand left out is at rest. The six starter poses have theirs; Arms crossed lets the upper hand droop over the other arm and tucks the other, and Hands on hips aims the hands inward with the fingertips forward.
- **Size**: the hand keeps its own length whatever the pose's reach, and is as broad for its length as the body's hand is beside the base body's, so a child's and a heavy body's hands are broader.
- **The admin's own Hand part**, if they changed it before this build, is theirs and draws as they left it (no made hand) until they put it back. The Designer says of the Hand part that it is made; a pose keeps its hands through edits, and Standing puts them at rest.

**Not in FG3**: holding (R6, with the items: the grip's joint angles were found by closing the board's hand on a handle, and the same closing will fit a hand to a thing); the Designer's controls for a hand shape and for a pose's hands (FG5: until then a pose the admin makes has its hands at rest); a wheelchair, crutches and a cane (they are held, so they wait for holding); a missing or prosthetic limb (not placed in a slice yet: to ask). The thumb's turn toward the fingers is one number (`twist`) in place of the board's point to close toward. A hand over bare skin of the same colour shows only by its shadows, as the mitten did.

### FG4 Cloth (2026-12-28)

Asked first, with the board's cloth pictures beside the questions: **which folds** (pulls at the armpit and the crotch, hanging folds with a dipping hem, a break on the shoe; **not** a crease at a bent elbow or knee, which the plan had and the user left out); **how much** (about right, as the board drew them); **which clothes now** (all the starter clothes); and of the board's finer points **cloth weights, the body's lines under cloth, and skirts resting on the legs**.

- **A shape that hugs** (`CreatorShape.hug`; `creator/cloth.ts`, used by `render.ts` `layoutOf`): the outline between two of its points runs along the body. A point is on a chain (the torso; the arm or the leg through its joints; the head and the neck alone), along it (`w`) and across it (`q`: 1 the body's edge, each tenth beyond it a unit of room; inside it a share of the width). Between two points of one chain the outline is a smooth curve in those terms (it heads through a point the way from the point before to the point after, each handle a third of its own stretch, so a short stretch beside a long one never overshoots), drawn as close points with the ones a straight line can stand for left out. A point is where a plain shape puts it (its room is its share of the body's width there), so old and new shapes are edited alike; a stretch to a point pinned to another chain or to the face runs across the picture.
- **Hanging** (`hang`, `hangFrom`, `flare`): down the torso's frame the cloth's line is the body's side, moved out toward the widest place above it by `hang` (from the chest's height for `bust`, from the waist's for `hips`), and by `flare` units for each unit below the bust or the hips. Below the hips the body's side is the leg's outer edge where that is wider (read from the leg as posed). Points inside the line are shares of it, so a pocket or a fold lies on the cloth, not on the body under it.
- **The made shadow** (`shaded`; `bandOf`): the longest stretch of the outline that runs along its chain on the side away from the light (`shadowSide`), and in from it by 0.32 of the half on the torso and 0.68 on a limb; cut at a corner of the shape and carried in along the hem, tapered elsewhere; on a leg from a fifth of the way down the thigh; drawn a twentieth of a layer over its shape. The shoulder's part of a sleeve's band is drawn again over the chest's end with the sleeve's own (FG1).
- **Folds** are plain shapes in the shadow tone, made with the garment: the armpit's (one short, `when` the shoulder is turned less than 45 degrees; two long, `when` more), the crotch's two, the break on the shoe, and the hanging folds (`drape`: their points no higher than where the line stands 2.5 units off the body; not drawn where that leaves under 16 units, or nowhere). `when` is general: a shape drawn only while a joint of its side is turned between two angles from hanging.
- **Weights** (`CreatorPart.cloth`): thin, medium, heavy: 7, 4 or 2 hanging folds, 1.3, 1.9 or 2.8 units broad at the hem; the hem dips 1.7, 1.3 or 0.9; a break 0.7, 0.9 or 1.2. Jackets and coats are heavy, as are the hoodie, the cargo trousers and the long skirt; the tunic, the tank top, the wide trousers, the midi skirt, the sundress and the gown are thin.
- **The body's lines** (`bodyLines`; `Figure.forms`: the chest's fullness, the extra weight, a pregnancy): crescents in the cloth's shadow tone on a torso shape that hugs, of thin or medium cloth, that hangs by no more than 0.5 (or hangs from the hips: the chest's only): under each side of a chest fuller than 0.15, and a belly's under-curve past a weight of 0.55 or with a pregnancy, as far as the shape covers it.
- **The makers** (`creator/garment.ts`: `top`, `trousers`, `skirt`, `dress`, `outer`, with `torsoEdge`, `torsoHalf`, `limbPiece`, `sleeve`, `hangingFolds`, `armpitPulls`, `hemXY`): the starter set's own, moved out of `starterClothes.ts`, which keeps the list of garments, the shoes and the accessories. Seed 8: the 34 garments are 1,341 points (4,743 before). The library's format (`api/types.ts`, `character_library_schema.py`): a shape's `hug`, `hang`, `hangFrom`, `flare`, `shaded`, `drape`, `when`; a part's `cloth`. A bad value is repaired or dropped.
- **The Designer** draws a hugging shape as the figure does and moves its points through the layout with the shape (`layout.place`, `layout.unframe`, `layout.trace`), and says of such a garment how many points it is.
- No change to the project file. Parts drawn before (the admin's own, the bare body, the face, hair, shoes and accessories) are as they were.

Checked by tests (`creator/cloth.test.ts`): on each of the fourteen starting bodies the side of a four-point front stays within its two ends' room of the body; a long sleeve covers the arm in every pose; every garment draws whole on every body and in every pose; a T-shirt covers the bust, the ribs and the waist of every body.

**Not in FG4**: the Designer's controls for all of it and a garment started there from what it covers (FG5); a crease at a bent joint (left out by the user); the same lines on the bare body; a hem that follows the legs' length (a long skirt on a very tall body ends higher up the leg, as before); hanging sleeves (a sleeve follows its arm); cloth kept clear of an arm that hangs in front of it.

### FG5 The Designer and the starter set (2026-12-28, seed 9)

**Asked first** (the user's answers, with pictures of four starter poses as they were and with the trunk moved): a hand shape is bent by **sliders and dragging** (a Curl and a Spread for each digit, every joint under More, and a fingertip dragged on the picture); starting a garment offers **all four**: the five kinds with their choices, the choices staying changeable, folds by button, and single pieces; of the starter set, **the poses use the trunk** and **the shoes and accessories** are made again, and, in the user's words, "The knees should overlap the torso for the sitting pose"; the Poses tab gets **all four**: sliders in the panel, handles on the figure, Stand on one leg, and hands picked by picture.

**Built.**

- **Hand shapes in the admin's layer.** The layer (`CreatorLayer`, `character-library-edits.json`) keeps `hands` and `removedHands` beside the parts, the poses and the rest, published and put back by id (`LibraryPick.hands`; `character_library_store.py` `KINDS`).
- **The Hands tab** (`admin/creator/HandsEditor.tsx`, `handModel.ts`): the hand shapes with a small picture each; the hand large on the stage, seen from one of four sides and tipped by a slider, with a handle on each fingertip; for each digit a **Curl** (every joint of it by the same share of its full bend) and a **Spread** (the thumb's is its swing out from the first finger), and under More every joint's own slider; the palm's cup; the poses that use the shape; the hand on the figure. Dragging a fingertip finds the curl and the spread (the thumb also its swing out of the palm) that bring the tip nearest the pointer in the view it is seen in, taking the least change, so what a flat picture cannot show stays as it was. The hand at rest cannot be taken out.
- **The Poses tab** (`PosesEditor.tsx`, `poseModel.ts`): a **Trunk** section (Shoulders, Hips, Lean, Shift, Head; The head follows; Square) and **square handles on the figure** (a shoulder's end, a hip's end, the pit of the neck, the crown); **Stand on the right leg**, **Stand on the left leg** and **Both feet down** (`creator/stance.ts` `standOn`: the legs aimed again from where the trunk puts the hips); **In front of the body** (a chip for each arm and leg); **Hands** (for each hand its shape picked from the pictures, its Turn, its Tip, Turns as the arm lies, Tucked under). The head's own tilt of nothing is kept by the library (it holds the head upright where it would follow).
- **The Parts tab** (`CreatorEditor.tsx`, `EditorStage.tsx`, `drawModel.ts`): the stage shows the points of the shape picked only; a part has its **Cloth**; **Made from what it covers** starts a part as a top, trousers, a skirt, a dress or a jacket and shows its choices, each change making it again, until a shape is changed by hand (`byHand`); **Add a piece or folds** adds a sleeve, a trouser leg or a torso piece, and pulls at the armpit or the crotch, hanging folds or a break on the shoe, fitted to the part as it is; a shape has **Along the body**, **Hangs**, **From**, **Flare**, **Shadow made**, **Hanging fold** and **Drawn** (always, or while a joint is turned so far), each point staying where it is drawn when the first four change (`recloth`); a shape drawn in cloth hugs from the start (the Along the body chip beside Draw).
- **A garment keeps what it was made from** (`CreatorPart.garment`: its kind and choices, `creator/garment.ts` `garmentOf`, `garmentShapes`, `madeGarment`, `GARMENT_FIELDS`; `pieceShapes`, `foldShapes`). The makers take the choices, and the 34 starter garments keep theirs: each is made again from them exactly as it is.
- **The starter poses** (`starterSet.ts`): Walking, Arms crossed, Hands on hips and Pointing use the trunk; Arms crossed and Hands on hips stand with the weight on one leg (`standOn`), Hands on hips with the arms aimed at the waist where the trunk has it. **Sitting**: the thighs short and apart (a quarter of their length, 40 degrees out), the shins back in, and the legs in front of the body.
- **A leg in front** is over the body and under an arm in front (`render.ts` `layerOf`), and **cloth that hangs over the legs stays over them** (`overLegsOf`): a shape on the torso that hangs to below the crotch, and everything worn over it, is drawn over a leg in front. So sitting in a dress, the dress lies over the lap; in trousers, the knees are over the top.
- **The shoes, the belt, the scarf and the bag** (`starterClothes.ts`): a shoe is the foot's outline made larger and cut across; a boot's shaft four points that hug the shin; the belt hugs the hips; the scarf hugs the neck, its shadow made. 148 points where they were 511. The bag's strap was tried as a shape that hugs and bulged along the body, so it is a straight band of four points.
- The Designer's sliders are styled from tokens (a sunk track, the thumb in the accent), since the system's did not read on the panel.

Checked by tests: `creator/garment.test.ts` (choices tidied; every starter garment made again as it is; every kind with every choice on three bodies; pieces; folds), `creator/stance.test.ts` (both feet down; the weight on a leg; the starter poses' feet and hands; sitting's layers, with a dress and a jacket), `admin/creator/handModel.test.ts`, `HandsEditor.test.tsx`, and new cases in `poseModel.test.ts`, `PosesEditor.test.tsx`, `drawModel.test.ts`, `CreatorEditor.test.tsx`; the backend's `test_character_library_api.py` (hand shapes in the layer, a garment's choices, the head's tilt). Seen in the browser pane on the design system's preview: the three tabs, a fingertip dragged, a garment's length changed, and the pictures of the poses, the shoes and the accessories before and now (`docs/design-system/mockups/figure-board/poses-app.html`, `acc-app.html`).

**Not in FG5**: the writer's Body area (FG6, below); a hem that stays level when the hips tilt, or that follows the legs when sitting (a knee-length skirt hangs to where its hem is standing); the glasses made from fewer points; a shadow under the knees or a seat when sitting; feet exactly on the ground on every body (a pose is one set of angles, worked out on the average body); holding (R6).

### FG6 The writer's Body area (2026-12-28)

**Asked first** (the user's answers, with a picture of the tab as proposed, drawn by the app's own renderer: `docs/design-system/mockups/figure-board/body-app.html`). Every choice offered was ticked.

- **In plain view**, beside the starting bodies, Height, Weight, Muscle, Age and where the weight sits: **the chest, a pregnancy, the stature, and the shoulders and hips**. Under More: the legs for the height, and the neck, the waist, the thighs and the calves.
- **How each is picked**: where the weight sits **by picture** (five, greyed on a body of average weight or less); a pregnancy **in four steps**, as pictures; the stature **by picture**; and **words on every slider**.
- **The Body tab's pictures**: in **close clothes**, at their **true heights**, the fourteen under **four headings**, and **the dice keeps the body**.
- **A missing or prosthetic limb**: its own slice after FG6, with a picture board first (FG7 in the list above).

**Built** (`writer/characters/CreatorSection.tsx` `BodyTab`, `BodyTiles`; the rules in `creator/look.ts`).

- **Start from**: the fourteen under Lighter, Muscular, Fuller and Heavier (`BODY_GROUPS`). A starting body stays the one picked through another age or stature (`presetOf` takes a centimetre either way as the same height).
- **Size**: Height, Weight, **Muscle** (`muscleText`: Soft, Toned, Muscular, Very muscular) and Age.
- **Where the weight sits** (`SITS`, `sitsOf`, `sitsShows`): five pictures. The figure places only weight above the average, so the row is greyed while the weight says Average or less, with a line that says why.
- **Frame**: Shoulders and Hips, with their own Reset. **Breasts or pecs**: the chest, as before.
- **Pregnancy** (`PREGNANCY`, `pregnancyOf`: Not pregnant, Early, Midway, Late, kept as 0, 0.34, 0.67 and 1) and **Stature** (`STATURES`, `statureId`, `withStature`: another stature keeps how tall the body is for its stature). Both are drawn only on a grown body (`figure.ts` `grownAt`: a young adult or older), so on a child or a teenager the rows are greyed, with a line that says why.
- **More: the legs and the widths**, a fold that is closed until the writer opens it and is kept for them (`BODY_MORE_KEY`): Legs (`legsText`), Neck, Waist, Thighs, Calves, with their own Reset.
- **Words on the sliders** (`widthWord`: Narrower, Average, Wider, Much past about a sixth; a neck, a thigh and a calf Thinner and Thicker). Only the height keeps its number (centimetres with feet and inches, the user's choice in FG2).
- **The pictures**: the character standing in close clothes (`creator/tiles.ts` `bodyTileLook`: the starter set's tank top and shorts in the look's own colours, nothing over them, no shoes; what is on the head stays; a library that has lost one of the two keeps the look's own clothes), each row at its true heights on one floor (`CreatorArt`'s `stand`; `render.ts` `standingBox`: a picture as many centimetres tall as the row's tallest, drawn by the centimetres of each figure's own unit, so a child or a body of short stature is true beside an adult). The pictures follow a moved slider a moment behind (`useDeferredValue`).
- **The dice keeps the body** (`rollLook`): it rolls the face, the hair, the colours and the clothes. Before, it also picked one of the fourteen and a chest.
- **In words** (`creator/words.ts`): the description says where the weight sits on a body that carries some ("Heavy build, carried in the middle"), long or short legs, a pregnancy ("in early pregnancy", then "pregnant", "heavily pregnant", from Midway in the opening sentence too) and short stature ("Of short stature, about 128 cm", where it said "Of average height"); what differs between two looks lists the muscle, where the weight sits, the legs, a pregnancy and the stature, and says a width in its slider's word (two widths of one word by how far each is from the average).
- **The writer's sliders have a track** (`characters.scss` `.charRange`: sunk in the panel, the thumb in the accent). Left to the Writer's reset they had a thumb and no track, on every slider of the character screens.

Checked by tests: `creator/look.test.ts` (the groups, where the weight sits, the pregnancy's steps, the stature, the words, a starting body kept through another stature and age, the dice), `creator/words.test.ts`, `creator/tiles.test.ts` (new), `creator/CreatorArt.test.tsx` (true heights for a tall and a short adult, a child, an infant and short stature), and `CharactersConsole.test.tsx` (the headings and the pictures' boxes, the sliders' words, More and its Reset, where the weight sits greyed and then picked, a pregnancy and a stature picked and undone, both greyed on a child, the dice). Seen in the browser pane on the design system's preview (the Characters card, day and night): the tab top to bottom, the weight raised and the five pictures differing, Late and Short stature, short-limbed picked, More opened.

**Not in FG6**: a missing or prosthetic limb (FG7, a board first); a wheelchair, crutches and a cane (after holding, R6); a pregnancy or a stature drawn on a teenager; a child's and an old face; the lineup's height lines (R3: the tab's pictures stand on one floor but have no lines); the tab as an area's editor beside the zoomed figure (R3 replaces this screen).

### FG7 A missing or prosthetic limb (2026-12-28)

**Read first** (web search, by a research agent; practitioner and maker pages, one disabled writer's guides, museum and encyclopaedia pages; no study was found on how character makers are used):

- A healed residual limb is "a regular limb that just stops early": tapered, usually with one thin scar line across its tip (Cy Cyborg, Writing with Cy Cyborg: writingwithcycyborg.blogspot.com/2024/02/QT-LooseTheBandage.html and /2023/08/AmputeeScarring.html).
- The usual levels: below and above the elbow, at the wrist, the elbow and the shoulder; below and above the knee, at the ankle, the knee and the hip. Fingers and part of a hand are by far the most common difference of the arm, and toes of the leg (Arm Dynamics, armdynamics.com/our-care/amputation-levels; AAPM&R, now.aapmr.org/lower-limb-amputations-epidemiology-and-assessment).
- The most common difference from birth ends below the elbow and looks like an amputation, often with small nubs at the end (OrthoInfo, orthoinfo.org/en/diseases--conditions/congenital-hand-differences).
- Arms: a passive arm that looks like a limb, a body-powered split hook (patented 1912), or a bionic hand, often in colours on purpose; many people with an arm that ends wear nothing in its place (Merck Manual, merckmanuals.com/professional/special-subjects/limb-prosthetics/options-for-limb-prostheses; Open Bionics, openbionics.com/hero-arm-covers; Cy Cyborg, /2024/02/NotAllAmputeesWearProsthetics.html).
- Legs: a socket, a pylon, a knee unit and a foot that takes an ordinary shoe, with or without a lifelike cover; a running blade is black carbon fibre (Ossur, ossur.com/en-gb/prosthetics/information/guide-to-prosthetic-legs; V&A, collections.vam.ac.uk/item/O1360394).
- Clothes: a sleeve or a trouser leg is cut short, pinned up or left hanging empty (Amplitude, livingwithamplitude.com/?p=52241; US National Library of Medicine, nlm.nih.gov/exhibition/lifeandlimb/emptysleeve.html). **No source was found for knotting**; it was offered to the user marked as unsourced.
- Character makers: Xbox avatars had prosthetic limbs but no limb missing with nothing in its place; Forza Horizon 5 let any mix of arms and legs be replaced, with colours (The Escapist, escapistmagazine.com/?p=4640; Can I Play That, caniplaythat.com/2021/10/11/forza-horizon-5-character-creator-introduces-prosthetic-limbs-to-avatars).
- For a story of another time: peg legs since antiquity, iron hands from the late 1400s (JSTOR Daily, daily.jstor.org/a-brief-history-of-prosthetic-limbs; the Kassel Hand project, kasselhand.auburn.edu/historical-background).

**The board** (`docs/design-system/mockups/figure-board/limb-board.html`, drawn with a throwaway copy of the renderer; then `limb-ends.html` for the scar line and the nubs): an arm and a leg ending at each place, bare and dressed, in the six poses; each device; the four things done with a sleeve and a trouser leg; the tab as proposed; what was read. Passed by the user: "Yes, build from it", and for the added picture "Both pass".

**Asked** (the user's answers; every choice offered was ticked but one):

- **Where a limb ends**: five places, by picture.
- **In an arm's place**: shaped like the arm, a mechanical arm, a split hook. **The old one-piece hook was not ticked and is not built.**
- **In a leg's place**: shaped like the leg, a socket and pylon, a running blade, a peg. (Shaped like the leg was offered as plain or with its joints showing; the two are the separate choices Shaped like the leg and Mechanical leg.)
- **Its cloth**: shortened, pinned up, left hanging, knotted.
- **A shaped or mechanical arm's hand**: it follows the pose.
- **On the tab**: its own fold, a heading Limbs after Stature, closed until opened, and open by itself on a character with a limb that ends.
- **Also**: a scar line at the end; nubs, from birth; said in the description.
- **The dice**: leaves the limbs, as the body.

**Built.**

- **Kept with the look's body**: `CreatorBodySliders.limbs`, by limb (`armR`, `armL`, `legR`, `legL`; `R` is the right of the picture, the character's own left), each a `CreatorLookLimb`: `at` (`end`, `below`, `joint`, `above`, `root`), `device` (an arm: `none`, `shaped`, `mechanical`, `hook`; a leg: `none`, `shaped`, `mechanical`, `pylon`, `blade`, `peg`), `colour` (a device's own, or none for its usual one), `cloth` (`short`, `pinned`, `hanging`, `knotted`) and `end` (`plain`, `scar`, `nubs`). The backend keeps only the four limbs and the five places, makes a device that is not this kind of limb's `none`, and a colour a lower-case hex or none (`backend/app/storage/character_library_schema.py` `CreatorLookLimb`, `CREATOR_LOOK_LIMBS`). A look from before has no limbs and is unchanged; the project file's version stays 18 and the library's seed stays 9.
- **The renderer** (`creator/limbEnds.ts`, through `render.ts` `renderLook`; `geometry.ts` `cutPoints`, `smoothLine`, `ribbon`, `roundOf`): a limb is a chain of three areas and a place a number along it (`LIMB_AT`). The body's own shapes on the limb are cut by the line across it at the end, by how far each reaches along the chain; past the end they are drawn only as a device makes of them (`spansOf`: the limb's own shapes in the device's colour for a shaped or mechanical limb and a hook's forearm; a socket for a stretch; a pylon's foot). The made hand is drawn only for a shaped or mechanical arm, in its colour, in the pose's hand shape. `limbPieces` makes the rounded end with its shadow, the scar line, the nubs, a socket's rim, a mechanical limb's joints, the split hook, the pylon with its knee unit and ankle, the blade and the peg with its cuff, as plain shapes in the limb's own frames. With nothing in the limb's place a hugging outline is ended a little past the end in a straight hem (`endSamples`), a plain worn shape is cut or left out (no shoe, glove or cuff past the end), and `clothPieces` makes what hangs, is knotted or is pinned; with a device cloth is drawn as on the limb, and there is no shoe on a blade or a peg. The figure's box keeps the whole limb's room.
- **The Limbs fold** (`CreatorSection.tsx` `LimbsFold`, after Stature and before More; kept as `scriblr.writer.characters.bodyLimbs`): the four limbs as chips by the character's own left and right, with a dot on one that ends; Where it ends (Whole and the five places, by picture); In its place (Nothing or a device, by picture); with nothing in its place, Its sleeve or Its trouser leg and Its end; with a device, its colour. The pictures are the limb in one box (`creator/tiles.ts` `limbBox`), on the character in close clothes; the cloth's pictures wear a long sleeve or trousers (`limbClothLook`).
- **In words** (`limbEnds.ts` `limbText`, `limbsText`; `creator/words.ts`): the description says each limb that ends by the character's own side and what is in its place ("The left arm ends below the elbow, a split hook in its place; the right leg ends above the knee"), and what differs between two looks has a line for each limb.
- **The dice** (`rollLook`) leaves the limbs, as the body; a starting body, another age and another stature keep them.

Checked by tests: `creator/limbEnds.test.ts` (new: a limb read as a place with its device and colour; a body's limb changed; the words; the figure unchanged with no limb ending; an arm and a leg drawn to their end with no hand, foot or shoe; each device; the four cloth choices and cloth over a device; the three ends; every limb, place and device in every pose on every body), `creator/tiles.test.ts` (the limb's box), `creator/words.test.ts`, `creator/look.test.ts` (the dice and a starting body keep the limbs), `CharactersConsole.test.tsx` (a limb picked in the fold and saved; the fold open by itself; the dice), and `backend/tests/test_characters_api.py` (limbs kept, dropped and made right). Before the tests, 1,080 whole looks (six poses, fifteen bodies, four outfits, three ages) were drawn by the renderer before and after the change and came out the same to the byte. Seen in the browser pane on the design system's preview (the Characters card, day and night): the fold opened, a left arm ending below the elbow with a mechanical arm, a left leg below the knee with a running blade, a sleeve pinned up, and the description saying them.

**Not in FG7**: a body that stands differently for a leg with nothing in its place (it stands as on two legs; crutches, a cane and a wheelchair wait for holding, R6); Arms crossed and Hands on hips posed for an arm that ends (they were posed for two whole arms); fingers or toes missing, and other shapes a limb can have from birth; the old one-piece hook; tools in the Designer for the devices (they are made by code, not drawn by the admin); a device's own cloth (over a device a sleeve is as on the limb). The line across a limb is straight, so a long shape on a sharply folded limb could be cut a little off; it was not seen in the six starter poses.

## 12. As built: R2 emotions (2026-12-28, seed 10)

### Read first

A study by web search before the board (a research agent's report; an asterisk: only an abstract or a summary was read). No study of novelists was found; the sources are expression research, illustrators' guides and writers' references.

- **The list.** By how many kinds of source carry each: happy, sad, angry, scared, surprised and disgusted (action-unit prototypes, wider expression research, illustrators and writers); contempt or smug, the only one-sided face; then embarrassed, proud, ashamed, amused, confused, curious, anxious, excited and in pain; loving and awed; relieved; bored; tired (a state, with one study); determined (one study, often read as anger); suspicious and pensive (writers and illustrators only: no research found). Guilty, jealous, lonely and hopeful were left out: no display of their own was found.
  Facial Action Coding System (https://en.wikipedia.org/wiki/Facial_Action_Coding_System); Emotion classification (https://en.wikipedia.org/wiki/Emotion_classification); Cordaro, Universals and Cultural Variations in Emotional Expression (https://escholarship.org/content/qt80h3z863/qt80h3z863_noSplash_3b3dc0b319af1be975141fc17808d024.pdf); The Emotion Thesaurus, list of emotions (https://shopwritershelpingwriters.net/pages/list-of-emotions); Medlej, Mastering Facial Expressions (https://design.tutsplus.com/articles/human-anatomy-fundamentals-mastering-facial-expressions--cms-21140).
- **The face.** Fear's upper lid is raised further than surprise's (graded D against B), so surprise's lids never reach fear's; fear's lips stretch sideways, surprise's jaw drops without tension. Sadness: the inner brow ends up. Embarrassment in order: the eyes down, a smile held back, the head turned and down, a hand to the face, a blush; shame has no smile. Anxiety has no prototype: the eyes are not wide and the mouth is shut, which tells it from fear.
  What is Fear, What is Surprise, What is Sadness, What is Contempt (https://www.paulekman.com/universal-emotions/); Keltner 1995, Signs of Appeasement (https://greatergood.berkeley.edu/dacherkeltner/docs/keltner.embarrassment.jpsp.1995.pdf); Perkins and others 2012, A facial expression for anxiety* (https://pubmed.ncbi.nlm.nih.gov/22229459/).
- **The body.** Pride and shame are read mainly from the body. Bodies sort into expanded (joy, pride, anger) and drawn in (sadness, shame, fear, boredom); the face or one gesture tells the members apart. Leaning toward or away from the viewer needs a side view or movement, so a front still uses the shoulders' height, the arms, a sideways shift and the head's tilt.
  Witkower and Tracy 2018, Bodily Communication of Emotion (https://static1.squarespace.com/static/5d0576431cfbfe0001294364/t/5fce98a02d6ace12dc5dfc0a/1607375009672/Witkower+Tracy+2018+ER.pdf); Lhommet and Marsella, Expressing Emotion Through Posture and Gesture (https://people.ict.usc.edu/~gratch/CSCI534/Readings/ACII-Handbook-GestureSyn.pdf).
- **Strength.** Recognition rises with physical strength; features come in in an order (anger: a brow furrow, then a set jaw, then knotted brows and a pressed mouth, then bared teeth); at the top of the scale the face alone does not tell joy from pain and the body does, so the highest levels want a body. Name ladders: Plutchik's three (annoyance, anger, rage) and McCloud's four.
  Aviezer, Trope and Todorov 2012* (https://pubmed.ncbi.nlm.nih.gov/23197536/); Stamenkovic, Tasic and Forceville 2018, on McCloud's chart (https://pure.uva.nl/ws/files/36481007/1470357218784075.pdf); Hess, Blairy and Kleck 1997* (https://www.ursulakhess.com/resources/HBK97.pdf).
- **Where the eyes look and the head.** A direct gaze strengthens anger and joy, an averted one fear and sadness; a head tilted down lowers the brows and reads as threat unless the eyes go down too. Tears give even a calm face meaning.
  Adams and Kleck 2005* (https://pubmed.ncbi.nlm.nih.gov/15755215/); Downward Head Tilt Can Make People Seem More Dominant* (https://www.psychologicalscience.org/news/releases/head-tilt-dominance.html); Provine and others 2009* (https://journals.sagepub.com/doi/10.1177/147470490900700302).
- **Cautions.** The same face does not mean one emotion everywhere; fear is often read as surprise, anger as disgust, determination as anger, shame as sadness; gestures differ by culture; two arms posed alike look stiff.
  Barrett and others 2019, Emotional Expressions Reconsidered (https://eprints.gla.ac.uk/178385/7/178385.pdf); Jack and others 2012* (https://pmc.ncbi.nlm.nih.gov/articles/PMC3358835); Defining the Art: Twinning* (https://www.animatorisland.com/defining-the-art-twinning/).
- **Not found in the study, and mine**: a hand over the mouth for amused, a hand on the chest for loving, a shrug and a hand to the head for confused, a hand on the hurt place, everything of suspicious and pensive beyond an illustrator's "sceptical" face, and the drop of sweat (a comics sign).

### The board

`docs/design-system/mockups/figure-board/emotion-board.html` (not tracked), drawn by a throwaway copy of the app's renderer (`prototype/render8.ts`, `figure8.ts`, `emo*.ts`): the twenty-four emotions; their levels 0 to 9; each one's variations with what they take in and their lowest level; a variation across its levels; emotions over the stances; on other faces and bodies; five additions to the drawing, each with and without; what a writer picks; what the admin makes. The user passed it ("Yes, build from it").

### Asked (2026-12-28)

- The board: **yes, build from it**.
- The emotions: the seven the user had named (excited, scared, happy, anxious, pensive, curious, shocked) with sad, angry and disgusted, and **all fourteen offered**: loving, proud, amused, relieved; awed, determined, confused, suspicious; smug, shy, ashamed, in pain; tired, bored.
- The additions to the drawing: **where the eyes look, the head nods, the shoulders rise or drop, passing marks** (all four; an open mouth covering its teeth was said to be in).
- Level 0: **its faintest trace** (not a calm face).
- Stances: **all six poses stay stances**.
- How a writer picks the level: **ten small pictures**.
- Where emotions are made: **the Expressions and Poses tabs**, grouped by emotion.
- On the writer's side: **the level says its word**. Not ticked, so not built: the emotion said in the description, Calm as a tile of its own, a variation's name shown.

### Built

- **The library** (`frontend/src/api/types.ts`, `backend/app/storage/character_library_schema.py`): `CharacterLibrary.emotions` (`CreatorEmotion`: id, name, three words); `CreatorPose` and `CreatorExpression` with `emotion`, `level`, `variation` (all three or none of them: `_of_emotion`), a pose's `areas` (`arms`, `hands`, `legs`) and trunk move `raise`, an expression's `tilt`, `nod` and `marks`; `CreatorShape.clip` and `tint`; `CreatorPart.passing`; the admin's layer and what is published by kind take `emotions` and `removedEmotions` (`character_library_store.py` `KINDS`, `/api/character-library/publish` and `/discard`). Room for 600 poses and 600 expressions. `CreatorLook.emotion` (`{id, level, variation}`; a variation that does not read is A; one that does not read at all is none). No project file version change (18): a look from before has no emotion.
- **The rules** (`creator/emotions.ts`): `variationsOf`, `rangeOf`, `offeredAt`, `areasOf`, `wordOf`; `faceAt` and `bodyAt` (a level worked out between the made ones: `blendMoves`, `blendFace`, `blendPose`); `emotionOf` (a look's emotion, or an expression of before read as the nearest); `posedOf` (the stance with the emotion laid over it: the areas taken in are the emotion's); `pickIn`, `withEmotion` (the writer's picks kept to what is made).
- **The renderer** (`creator/render.ts`, `figure.ts`): `layoutOf` asks `posedOf`; the gaze the same way for both eyes (`moveOf`) and what follows it kept inside the white (`keptInside`); a nod by kind of face part (`NOD`, through `trace`'s `dv`); the shoulders' raise (`trunkOf`); a shape's tint; the passing marks an emotion brings drawn with the look's parts. A look with no emotion is drawn exactly as before.
- **The starter set** (`creator/starterEmotions.ts`, `starterRig.ts`, `starterSet.ts`; seed 10): the eyes' iris, pupil and lights follow `gaze` and are clipped to the white; the teeth's lower edge follows `teeth`; the landmarks `gaze` and `teeth`; three passing marks; twenty-four emotions, 72 faces (each emotion at 2, 5 and 9) and 100 bodies (50 variations, each at its first level and at 9). The seven expressions of before are gone from the starter set and read as emotions; the six poses stay.
- **The Designer** (`admin/creator/EmotionGroups.tsx`, `emotionModel.ts`; `ExpressionsEditor.tsx`, `PosesEditor.tsx`, `expressionModel.ts`, `poseModel.ts`, `editorModel.ts`, `useCreatorEditor.ts`): each tab lists what is in no emotion, then the emotions, each opening to its name, its three words and its grid; a face or a body is made at a cell from what is worked out there; the panel has the entry's emotion, level and variation, a body's Takes in, a face's Tilt, Nod and marks; two more handles on the face (where the eye looks, the teeth); Raise in the trunk.
- **The writer's tab** (`CreatorSection.tsx` `PoseTab`, now Pose and emotion): Stance, Emotion (pressed again: off), Level (ten faces; the note says the level's word), Variation (the ones made for the level, by letter), and Other faces where the admin has plain ones. `partsIn` leaves the passing marks out of the tiles and the dice.

Mine, not asked: a face is made at levels 2, 5 and 9 and a body at two levels; a gesture that does not blend from standing (arms crossed, a hand on the chest) is whole from its first level and only the trunk grows, and one that does (hands coming up) has its first level made; another emotion picked keeps the level and starts at A; a copy of an emotion's face or body is a plain one; an emotion taken out leaves its faces and bodies in no emotion; the emotions' words (three each); the three emotions the study added that the user had not named (ashamed, awed, relieved) were offered and ticked.

Checked by tests: `creator/emotions.test.ts` (new: the starter set's emotions, their faces and bodies; levels worked out; both eyes turned alike; a body's levels; the words; a look with no emotion as before; an expression of before read as an emotion; areas over a stance; picks kept to what is made; the iris kept in the eye; the nod; the shoulders; the marks and their colours; every emotion drawn at four levels in every variation on two stances), `admin/creator/emotionModel.test.ts` (new: the grid's cells and rows; a face and a body made at a cell; an entry moved; an emotion added, worded and taken out; the gaze with the mirror; tilt, nod and marks), `ExpressionsEditor.test.tsx` and `PosesEditor.test.tsx` (the lists, the grid, a face and a body made, the panel's fields, publishing), `CharactersConsole.test.tsx` (the writer's picks saved), and `backend/tests/test_character_library_api.py` and `test_characters_api.py` (the seed's emotions; a pose, a face and a look kept whole or not at all; emotions published by kind). Before the tests, 1,080 looks with no emotion (six poses, fifteen bodies, four outfits, three ages) were drawn by the renderer and the starter set of the last commit and by the new ones and came out the same to the byte; and 998 emotion looks (every emotion, level and variation offered, standing and sitting) drawn by the app were compared with the board's prototype: none further apart than a hundredth of a unit. Seen in the browser pane on the design system's preview: the writer's tab (Shocked 8 C on the sample character) and the Designer's Expressions and Poses tabs with an emotion open, with no console errors.

**Not in R2**: the emotion said in the look's description or in what changed between two looks, a Calm tile, a variation's name on the writer's tiles (the user left them out); a head turned to a side; a trunk leaning toward or away from the viewer; a nose wrinkling or cheeks lifting; hands behind the back; anything held; an emotion holding only where it is placed in the story (R3); Designer tools to work a gesture out from where a hand should be (the starter set's are made by code; the admin poses by the joints). One gesture serves several emotions, and a gesture is worked out on the average body.

## 13. R3 the character's sheet and screens: the board, what was asked, and the design (2026-12-28)

### The board

`docs/design-system/mockups/figure-board/sheet-board.html` (not tracked; drawn by `prototype/r3board.ts` and `r3kit.ts` with the app's own renderer; previews `sheet-board-*.jpg`): the lineup (a character's forms on height lines; the cast at one point; silhouettes), the lineup on the story's timeline (added after the user's answer), a form opened (the zoomed figure with labelled boxes behind it beside the area's editor; the general areas cut two ways), the sheet (fieldsets, fields, plotpoints with the band, ticks and form chips), how long a characteristic holds, brainstorming, readers' versions, other names, relationships and age, and where today's screens go.

### Asked (2026-12-28), in the user's choices

- The board: **yes, build from it**.
- The general areas on the zoomed figure: **A, by kind** (Body, Face, Hair, Clothes; the rest in a short list beside the figure).
- A plotpoint of a look covers **one specific area** (Eyes, Hairstyle, Top), with ticks for its parts.
- The first form's plotpoints are made **all at once** (one for every area that has something).
- A form **begins where the writer chooses** (a chapter, a scene or a moment, as a state did); placing a plotpoint is separate and says the story states it.
- After the chapter a "holds only where placed" characteristic is placed on: the writer's own figure shows **the same, until a later form changes it**; only the canon ends.
- Taking over a reader's version makes **a new form outside the story**.
- A reader's version leaves alone, even when the story has not said: **the age, no beard added, the height and build**. (Skin colour was not ticked: it may differ.)
- Profile texts **become plotpoints**; a text longer than a plotpoint holds is **split, nothing lost** (cut at paragraph and sentence ends into several plotpoints of the same area).
- Arc stages and the life timeline **become plotpoints** (a stage's place and an event's time come along).
- The admin sets **areas of words only** (the look's areas are built in; a project hides the areas it does not use).
- The lineup shows for each form: **its age, worked out; the areas that changed; callouts for small marks**; and, in the user's words, **"A timeline behind the forms with changes mapped across columns per chapter"** (not ticked: where it begins as a line of words, which the timeline's columns now say).
- The timeline as drawn: **yes, build it like this** (a column for every chapter, wide where a form begins; each form stands in its chapter's column; under the floor a row for each area that changes, filled in the chapters where the story says it). Rows: **only areas that change**.

### The design the answers give

- **Areas** are the plot tree's own fieldsets and fields on the Character element (`el-character`), built in and locked: Body (Build, Height, Age, Skin, Limbs, Appearance in words), Face (Face shape, Eyes, Brows, Nose, Mouth, Ears, Marks), Hair (Hairstyle, Hair colour, Facial hair), Clothes (Top, Bottoms, Dress, Outerwear, Shoes, Style in words), Accessories, Pose and emotion (Stance, Emotion), Identity (Role, Occupation, In a sentence), Personality (Personality, What they want, Why, What they fear, Flaw, Strength), Background (History), Manner (Voice, Bearing), Story (Arc, Life events), Inventory (Belongings). A look's field says which part of a look it is (`shows`). The admin's card adds areas of words after them; a writer adds their own on the character.
- **Forms** are the character's `states`, each now with a name, where it begins, whether it stands outside the story, and its `changes`: for each area it changes, that area's part of a look (not a whole copy). The first form is the character's own look (`creatorLook`), complete. A form's look is the first form's with the changes of the forms before it and its own; a form outside the story is the first form's with its own.
- **Plotpoints**: under the character's plotline, in the area's field, one for each form in which the area has something new (`trait`: the form, whether it follows the look, the parts the story states, a lock by hand, how long it holds). A look's plotpoint is named and described from the look and follows it; an area can also hold plotpoints the writer writes.
- **Canon**: a plotpoint placed in the outline (and, for readers, one the reader is told of), or locked by hand (rolls leave it; readers' versions do not count it). The band on the plotpoint's right side says which. Clothes, accessories, the stance and emotion, a hairstyle and facial hair hold only where placed; the rest from where they are placed until changed; a plotpoint can say otherwise.
- **Other names** are the plotline's keywords. **Relationships** are kept on both characters, each with its word for the other end. **Age** is worked out from a birth date on the character and the story's time where a form begins.


### Built (2026-12-29, project file version 19)

**The file.** `PROJECT_FILE_VERSION` is 19 (`SHEET_FILE_VERSION`). `storage/character_areas.py` holds the areas: twelve general areas and forty specific ones, the same list as the frontend's `characters/sheet/areas.ts` (a test reads both). `storage/plot_elements.py` puts them on the Character element first, locked, on every read and save of the plot; a field of the admin's card with a built-in area's id is that area. `storage/character_rules.py` brings a version 18 file up when it is read and keeps `project.json.v18.bak`: each profile text, belonging, arc stage and life event becomes a plotpoint of its area under the character's plotline (a text longer than a plotpoint holds is cut at paragraph and sentence ends into several, nothing lost; an arc stage keeps its place and an event its time), the profile's own fields become fields of the plotline, other names become its keywords, and each relationship is given its other end. Saving a character keeps both ends of a relationship (`mirror`). New in the schema: `PlotNode.trait` (the form, whether it follows the look, the parts stated, a lock by hand, how long it holds), `PlotCustomFieldDef.shows`, `CharacterState.name`, `.outside` and `.changes`, `CharacterDoc.born`, `CharacterRelationship.back` and `.pair`, and `ProjectSettings.characterAreasOff` (saved through `PATCH /projects/{id}`). The practice checks and the readers' frozen copies read a character's words from its plotpoints (`sheet_texts`).

**The rules** (`frontend/src/assets/Interfaces/writer/characters/sheet/`, pure): `areas.ts` (an area's part of a look read and written), `forms.ts` (a form's look is the first form's with the changes of the forms before it and its own; a change back to what it was is no change; a whole copy of before is made changes when the character is opened), `sync.ts` (the plotpoints a look wants: one for each area with something in the first form, one for each area a later form changes; made, renamed and taken away as the look changes, and kept as the writer's own once placed or locked), `canon.ts` (the band, how long a plotpoint holds, what the story has said by a point, what a roll leaves alone), `age.ts`, `rolls.ts` (a reader's version, candidates, the words that steer a roll, taking areas from one look into another), `lineupModel.ts`, `zoomBoxes.ts`, `texts.ts`. The workspace follows the looks (`followSheet`, run from `plotEditing.ts` when the cast, the library, the plot and the outline are at rest) and has `setPlotTrait`, `addSheetPoint` and `setCharacterAreasOff`.

**The screens.** `sheet/CharacterSheet.tsx` stands in the character's editor in place of the Appearance, Look, Profile, Relationships, Story and Cast sections, which are removed.

- **The lineup** (`Lineup.tsx`): the forms on one floor at their true heights, height lines behind, a column for every chapter (wide where a form begins), each form in its chapter's column; forms with no chapter and forms outside the story after a broken line. Under each: its name, its age (worked out from the birth date and the story's time there; else the body's stage of life) and the areas it changes. Under the floor a row for each area that changes, a bar from each change to the next, filled in the accent in the chapters where the story says it and outlined with a broken line where it is placed but the reader is not told. Small marks (a scar, a mole, a limb that ends or is made) have callouts. Switches: their forms or the cast at a point of the story; silhouettes (kept for the writer). The figures are as tall as the pane lets them be, between 200 and 300 pixels. The top row also has the name, the birth date, A form, Brainstorm, Readers' versions and the sheet saved as a picture.
- **A form opened** (`FormView.tsx`, `ZoomFigure.tsx`, `AreaPanel.tsx`): the figure 640 pixels tall (it scrolls) with labelled boxes behind it and thinly over it: first Body, Face, Hair and Clothes; in Face, Hair and Clothes the specific areas, with the head shown for the face and the hair. Beside it, the general areas with no place on the figure (Accessories, Pose and emotion, Identity, Personality, Background, Manner, Story, Inventory, Relationships, Other names, and More of their own for fields of the admin's card and of the writer's), the form in words, and, for a later form, its name, where it begins (a point of the story or outside it), a few notes and Delete. An area opened shows its chips, its tools (the tiles, swatches and sliders that were the Look's tabs, now by area: `CreatorSection.tsx` `AreaTools`) and "In the story": its plotpoints. The dice rolls the open area (with none open: the face, the hair and the clothes) and leaves alone what is placed or locked. A project's unused areas of words are unticked in a fold on this screen.
- **The plotpoint's card** (`PlotValueCard.tsx`, `sheet/PointSheet.tsx`), in the plot and in an area's panel: the band on its right side (solid: placed and the reader told; broken: placed, not told; faint: locked by hand; none: free), the form it belongs to, "From the look" on one the look writes (its words are read, not typed, and it has no delete), a tick for each part of its area the story states, how long it holds (pressed to change) and the lock by hand while it is not placed.
- **Brainstorming** (`Brainstorm.tsx`): six candidates beside the character at their true heights; Keep (Body, Face, Hair, Clothes) and Roll again; a few words steer the roll and the ones understood are said back; Take all; a candidate pressed lists its areas (the ones that differ), and an area is given to the character by pressing it or dragging it onto them. What is placed or locked is the same in every candidate. It works on the first form from the lineup and on the open form from a form.
- **Readers' versions** (`ReadersView.tsx`): by a point of the story (the last chapter at first), the character as the writer has them and five versions in which what the reader has been told is the same and the rest is rolled; how many areas are pinned down; what has been told and what is theirs to imagine; Roll again; Take this one over (a new form outside the story). The age, the height and build are the same in every version and no beard is added.
- **Where they appear** (the chapters and scenes a character is tagged on) is kept in the Story area of a form, with the links. A general area with nothing drawn (a bald head, no clothes) has no box on the figure and is opened from the list beside it.
- **Also**: a new character is rolled at once on one of the starting bodies; other names are the plotline's keywords, edited in their own area; a relationship has a word for each end; the sheet saved as a picture takes its words from the plotpoints.

### Not built, or different from the board

- No button on the sheet adds an area: the admin's are fields of the Character element's card and the writer's are fields of the plotline (the Plot's own editor); both show under More of their own.
- Only areas of words can be hidden for a project (the look's areas are how the figure is drawn).
- The cast's Compare and "at another age" tools and the Story section's list of unexplained changes went with their sections (the cast's lineup, a form outside the story and the lineup's rows stand in their place). The Appearance section's pencil that drafted words from the look went too: the look's plotpoints are those words.
- A relationship's changes over the story stay on the link; they are not plotpoints.
- Readers' versions are of the look only.
- Dragging an area needs a pointer; pressing it does the same.
- The backend does not turn a form's whole copy of a look into changes; the frontend does, when the character is opened.

### Settled by me

- A plotpoint written from the look cannot be retitled or deleted; a made one that is no longer wanted but is placed or locked stays as the writer's own.
- Limbs are one part of their area (the board drew two ticks).
- A reader's version takes the last statement that still holds; a lock by hand counts for nothing there.
- A new form begins at the chapter after the last form's until the writer chooses; with no chapters it stands outside the story.
- In the lineup's rows a bar says its words only as far as they fit; its tooltip says them whole.
- On a narrow pane the figure stands above the open area, each scrolling on its own.
