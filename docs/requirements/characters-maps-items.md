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

### R2. Emotions (poses and expressions)

An emotion (excited, scared, happy, anxious, pensive, curious and more) has levels 0 to 9 and variations A to Z; a variation says which areas it takes in (the face only, or the arms, hands and legs too). The admin makes them in the Designer; a writer picks an emotion, a level and a variation. `admin/creator/PosesEditor.tsx`, `ExpressionsEditor.tsx`, `poseModel.ts`, `expressionModel.ts`; the look's `pose` and `expression` are read on as the nearest of the new ones.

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

### R6. Items

- **IT1 The shape builder:** the earlier Designer's shape editor brought back for item pictures (its code is in the history before commit `3e6db40`; what maps took back in ST4b, `mapTransform.ts`, `mapSymmetry.ts`, `mapWelds.ts` and the templates, is shared). The admin draws; writers pick.
- **IT2 Items from parts,** each part with its colour; real sizes; sets and kits; vehicles and mounts (an item that moves and can be a place with a floor plan).
- **IT3 The character's model for items:** areas and plotpoints, canon, a lineup of states, the reader randomizer.
- **IT4 From a form of a character:** a figurine or statue (the stylized mini), a doll or game piece, a portrait or poster, a coin, seal or badge.
- **IT5 Near the writing again:** a scene's items in its head, an item's name in the text, what is mentioned but not recorded.

## 7. Settled by me, to be checked on the boards or before each round

- The unfinished note is read as: a new plotpoint is not locked until it is placed in the story.
- Arc stages and life events become plotpoints with the rest of the sheet (the user's answer covered fields, inventory, names and relationships, and did not name these).
- Stances that are not feelings (sitting, walking, at work) sit beside the emotions as their own group; to ask before R2.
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
