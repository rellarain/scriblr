# WUI version 1: requirements

What the Writer UI must do to be complete for phase 1 (see the [roadmap](../roadmap.md)). Written from the version 1 interview, one round per level of the Writer; each answer becomes a requirement and, where something is missing, a task on the roadmap.

**Interview**: done, all four rounds (2026-11-26). Next: a mockup of the changes, approved before any code; then the build, in the roadmap's order.

## The bar

Everything in the WUI section of the feature inventory ([`scrilbrPlan.md`](../../frontend/src/scrilbrPlan.md)), with the **core writing loop** first (plan, outline, draft, revise, export), and **no placeholders**: every console and tile works end to end, or is moved to a later version here, by name.

## Dash (Shelves console)

| Tile | Today | Version 1 |
|---|---|---|
| Schedule (goals, agenda, backlog, analytics) | built | as built |
| Scratchpad | a plain list of notes | **Convert a note** into an outline node, a plotpoint, draft text or a revision flag, in a project the writer chooses. Built (slice 7): from the note being edited; a revision flag goes on the project or on a chapter (the chapter's own flag); the note stays marked with what it became, or goes |
| Readers | every published book's loans, sales, earnings and rating, all simulated | **Moved to WUI v2** (phase 2, when RUI gives it real readers); left out of v1 |
| Project (the plan, and the template a new project's plan starts from) | built | as built |
| Settings, Help | built | as built |

## Project (Shelf console)

| Tile | Today | Version 1 |
|---|---|---|
| Plot (categories, subcategories, clusters, plotlines, plotpoints; presets; fields a node defines for its children) | built | as built |
| Outline (series, books, arcs, chapters, acts, scenes, moments) | built | as built, plus **book templates** (below) |
| Schedule (goals, routines, checklists) | built; revisions are only chapter snapshots and the Preview's flags | plus **revision passes** (below) |
| Project (the plan) | built | as built |
| Maps | built | **finished in v1, with new tools** (see Maps v1, below) |
| Characters | built; the writers' own designer and the mannequin's step-by-step editor are switched off | **finished in v1, with a rebuilt character designer** (see The character designer, below): the writers' own designer comes back on (My models, Edit this model, held to the admin's limits) and the mannequin's step-by-step editor works on the new models. A new character starts as a portrait; the writer makes it a mannequin from a published model or one of their copies |
| Items | built | **Moved to WUI v2**; left out of v1 |
| History | a placeholder | **One timeline** of the project by day: its activity, outline and plot snapshots, and chapter revisions, with restore wherever the app already allows it. Built (slice 8): the writing in sittings (a day older than the activity kept, its total), the flags added and resolved, chips by kind, a book choice and a search; a day shows four changes and the rest behind a button, fourteen days then Older days; a revision compares with the chapter now, word by word; Restore puts the outline or the plot back through the workspace (an edit Undo takes back and Save keeps) or a chapter back on the backend, which keeps the chapter as it was first (a chapter open in the Draft saves first and reads it again after) |
| Settings (the project editor; Delete project), Help | built | as built |

**Outline templates** (book templates here, chapter templates on the Outline level): the writer's own only. A template is a saved outline shape: a book's or a chapter's arcs, chapters, acts, scenes and moments, with titles and summaries but no draft; a new book or chapter can start from one. No templates published by admins in v1. Built (slice 6): a book's shape is saved from its card in the project outline, a chapter's from its tools on the book's Outline, keeping the titles and summaries when asked; **From a template** sits beside + Book and + Chapter; the Project level's **Templates** tab lists them to rename and delete. They are the writer's, for every project.

**Revision passes**: a pass is planned in the project's schedule, with **goals of its own** (set per pass), and applies **across all the books and chapters of the project**. Its open revision flags show in the backlog as its tasks. Built (slice 4): a pass has a name, a first day and an optional last day, and the kinds of flag it works through; its goals are to resolve those flags, to cut or add a number of words, or to read every chapter once (a chapter opened in the Preview while the pass runs); its open flags are a group in the Backlog, due on its last day.

**Maps v1**:
- **Shapes only, no pens.** Biomes are the shapes' fill and outline hues.
- **Lock the environment layer** (land, water, biomes) before adding roads, buildings and the rest, so they can't move it by accident.
- **Places change over time.** A location is saved at points on the story's timeline: a new building, a new road, a ruined building, a river's different path. The map shows the place as it is at the chosen point.
- **Routes and travel**: a route between places, and how long it takes to travel.
- **Story links**: places linked to plotlines, plotpoints and moments, on the existing world links (`backend/app/storage/world_links.py`).
- **Generated maps**: a starting map made for the writer to edit.

## The character designer (interview, 2026-11-27)

Slice 9 is a rebuild of the character designer (the admin's Designer, and the writers' own designer, which is the same console held to limits), before Maps, in sub-slices, each with a mockup first. Today the Designer is a shape editor (since 2026-11-14), its other tools switched off and the old model catalog retired. The trouble with it: it is **hard to learn**, and the **figures look off** (joins, proportions, outlines, bending). Where a tool is already built (the rig, sliders, forms, presets, colour slots, angles, clothes worn under clothes), the sub-slice brings it back into the shape editor and improves it, rather than starting again.

- **Who designs**: admins and writers. A writer works only on **copies of published models** (My models, from Edit this model; never a blank model), and may change everything in a copy (shapes, rig, sliders, forms, colours, clothes) within the limits the admin sets in Configuration › Writers' designer.
- **Starting**: a new model starts from a **body**: a body template on a **proportion guide** (so many heads tall, with lines at the chin, chest, waist and knees) that templates and shapes snap to.
- **Built in 9a**: New model offers six bodies from the approved mockup (average man, average woman, athletic man, heavier man, heavier woman, older woman), each a rig of groups with pivots (pelvis, chest, neck, head, arms and legs), its right side the twin of its left, or a blank canvas. The proportion guide is part of the model (the crown, a head's height, named lines), drawn as the Proportion guide layer and snapped to, and set in the Overview (show, snap, head height, each line's name and height in heads, add and remove). The Body part menu adds a head, a torso, an arm, a hand, a leg, a foot, an eye, an ear, a nose, a mouth or a lock of hair, made to the guide. Idealised, heroic, teen, child, toddler and infant bodies (the 9a mockup's list) wait for 9f, where body sliders stretch a body along the guide.
- **Built in 9b**: the Outline section (Smooth the point, Smooth it all, Simplify to a number of points with how far the outline strays), the Combine section (Merge and Cut out pick the other shape on the canvas, as Maps does; Split lays a line on the canvas the way the taper does) and the Picture to trace (chosen, fitted to the guide, opacity, size, locked, shown, replace, taken away; kept on the server beside the draft, never in the model). A shape whose points are referred to by number elsewhere (symmetric, skin weights, key angles, forms, marks, shapes connected to it) is not simplified or combined, and says why.
- **Built in 9c**: join sets (the Overview's Joins section turns one outline round parts that touch on and off and renames the sets; a shape's Join set section picks its set and its set from behind) and joint caps (a group with a pivot: on or off, and its size). The body templates start with the joins on and caps at the elbows and knees.
- **Built in 9d (posing)**: the shape editor's pivot points pose both sides (a twin's turns are its own); a pivot point is named and stands for a joint of the body, taking its measured limits for the body the model is (men or women; child, adult or elder; hypermobile), listed in the Overview's Joint limits; the Pose section drags the figure into a pose (a hand or foot reaches, an elbow or knee swings the limb; the shoulder or hip holds still, or nothing but the anchor), resets it and keeps poses by name. The body templates come rigged. The mockup's *Leads: Hand / Elbow* chips became posable points at the hands and feet and at the elbows and knees: the point grabbed leads.
- **Built in 9d (smooth bends)**: skin weights follow the pose at the pivot points (painted with the Skin weights tool, back in the shape editor, whose Try the bend turns the pivot point); joint caps follow the pose; the shoulder blade follows the arm (a third of the turn past 30°). The templates' elbows are skinned; their knees keep caps alone, which looked better than skin there.
- **Built in 9e**: the figure from eight angles (the Overview's Angles section, the view bar's front, back and angle), drawing a part at an angle by moving its points there (the Turning section lists its angles), the front-only tools and posing at the front. The body templates are drawn at the sides from the mockup's side view; the ¾ views blend. Still rough: the hands at ¾ (each finger's outline shows), the jaw's underside in profile, and a leg crossed over the other leg (it joins the body's one outline).
- **Built in 9f-1**: body sliders for a model started from a body (the Overview's Body section): blend up to three bodies, then the frame (height, masc. to fem., legs), the soft tissue (body fat for the sex, muscle, where the fat sits, bust), the age and six regions, each held to the band of the measured people unless the ranges are unlocked; the body is a test character (never saved). The keys come from the six measured bodies, so each template draws its own body at rest and the others where the sliders say, from the front and the sides. Still rough: below the measured bodies (slimmer than the average) the side view of the ribcage steps a little; children wait for a child body.
- **Built in 9f-2**: the Measurements section under the Body section: the body in cm (height, neck, shoulders, bust, underbust, waist, hip and its depth, arm length, bicep, wrist, crotch depth, inseam, thigh, knee, calf, ankle), girths from the front and the side, and the FFIT shape class; a measurement with a body slider typed moves the slider, within its band. Still rough: past the bands (with the ranges unlocked) the region sliders seam the upper arm in profile; the waist length, bust point and across-back measurements wait for clothes (9f-5).
- **Forms (9f-3), from the interview of 2026-11-28**:
  - **Two kinds of axis.** A blend axis's forms only move the base's points: forms mix (Hooded at 40 %) and follow the body sliders, the side view and, later, expressions. A shape that only one form shows lies flat along the base, so it grows in as the form blends in. A swap axis's forms are drawn freely and show one at a time (hairstyles).
  - **Drawing a form**: choose it in the Forms tab, and the canvas edits that form. The base shows as a dashed outline, the rest of the figure is dimmed, and a band names the form, with Front, Side and Done.
  - **Angles**: each form is drawn at the front and at the side, and the ¾ views blend between them. A form with no side drawn moves the base's side by its front change.
  - **Overlaps**: blend axes add up. A shape belongs to one swap axis at most, and the editor says why when a second is refused. There is no order of axes to learn.
  - **Kept from the old Forms tab**: paint per form (a slot or a tone), carry (now automatic when a form keeps the shape's points), a thumbnail of each form (in the Forms tab and on the Overview's choices), and genres per axis.
  - **Starter forms**: the body templates get eye forms (Almond, Round, Hooded, Monolid), brow, nose (Straight, Button, Aquiline) and mouth forms. The hairstyles (Crop, Bob, Long, Curls) come as a part template: one Hair object with a back layer behind the head and a front layer over the face, its locks following the head's sliders.
  - **The test character**: the Overview's Forms section has a row per axis: thumbnails, an amount for a blend axis, and a lock. One Roll changes forms and colours together within the genre, keeping the locked rows and the seed, each axis by its own chance; the body sliders are not rolled.
  - **Mockup**: the WUI v1 mockup's Designer 9f-3 boards (drawing a form, drawing a hairstyle, choosing forms).
- **Built in 9f-3**: blend and swap axes (a blend form's moves are keys on the shapes, baked in with the body's; a swap form may own shapes), the shape editor's Forms tab (kind, cards with where each form is drawn, the shapes each form changes, paint per form), drawing a form on the canvas (the band, Front and Side, the base dashed, the rest dimmed), the Overview's Forms section (amounts, locks, one Roll with its seed and Roll back), starter forms on every template (eyes, eyebrows, nose, mouth) and the Hairstyles part (one Hair object hung from the head, a back and a front layer). A shape added after the body (a lock of hair) now follows the body sliders. Not yet: a preset keeps the forms but not their amounts (writers' characters keep both from 9h); the hairstyles have no side outlines of their own; the parts from the menu come without the templates' face forms.
- **Palettes (9f-4), from the interview of 2026-11-29**:
  - **Genres**: Realistic, Fantasy and Sci-fi. Hair can be any colour in all of them: a **dye** turns up now and then, by a chance per genre set on the slot (about 1 in 10 in Realistic, 1 in 4 in Fantasy and Sci-fi). Roll still picks a natural colour under the dye, which the eyebrows keep unless they are set to take the dye.
  - **Skin**: the ten Monk tones, and an **undertone** (Cool, Neutral, Warm) that shifts the chosen tone: 30 skins, and Roll picks both.
  - **Shading**: every colour has a **ramp**: its light a little warmer and paler, its shadow deeper and richer, with skin reddening in shadow. A shape's Darker and Lighter tones and its shading shapes take their colour from it.
  - **Where**: the **Overview chooses** (a Colour palettes section: the genre, a swatch row per slot, the undertone, a lock per row, and the one Roll for forms and colours); a **Colour tab** beside Look and Forms **makes** the palettes (genres, slots, colours, ranges) and paints the selection.
  - **Slots**: Skin, Hair (natural colours and dyes), Eyebrows (same as hair, or their own), Eyes, Lips, Clothes and an Accent, Shoes.
  - **Clothes**: rolled as a **colour scheme**: the main colour and the accent together, related, complementary or a neutral plus one, matched in lightness.
  - **Kept from the old Colour tab**: a slot's brightness and opacity ranges, the free palette swatches, held parts of a colour (an object's hue, saturation or lightness), and gradients and blends per shape.
  - **Mockup**: the WUI v1 mockup's Designer 9f-4 boards (choosing colours; the Colour tab, Skin; the Colour tab, Hair).
- **Built in 9f-4**:
  - **Standard palettes**: a new model (and every body template) has the genres Realistic, Fantasy and Sci-fi and eight slots: Skin (the ten Monk tones, six fantasy skins and a chrome, an 8° undertone, Fantasy 1 in 3 and the chrome 1 in 6), Hair (twelve natural colours and eight dyes; 1 in 10 in Realistic, 1 in 4 otherwise), Eyebrows (taking the hair's natural colour until given their own), Eyes, Lips, Clothes, Accent (of Clothes) and Shoes.
  - **Ramp**: a chosen colour's Darker and Lighter tones, its shading shapes and "Darker of itself" come from its slot's ramp (light +8, −4, 3° to gold; shadow −7, +10, and 8° to red on skin), changed per slot. A gray (no colour chosen, or a fixed gray) keeps the old steps, so a model as saved looks as before.
  - **The Overview**: a Colour palettes section (the genre, a row per slot with its lock, the undertone and the ramp it makes, the dyes, Same as hair or Their own, the clothes' scheme) and a Roll section (Roll, Roll back, the seed, Save as a variant) for the forms and the colours together.
  - **The Colour tab** beside Look and Forms: the selection's slot and paint, the parts of a colour its object holds, the genres (an older model's are brought up to date on request), the slots one at a time (colours in rows by genre and dyes, a hex field, A dye, the undertone, the ramp table, the chances per genre, what a slot follows and what it is the accent of, brightness and opacity), and the palette.
  - **Not yet**: a variant keeps a default colour per slot, not the undertone or the dye; an older model's own slots keep their colours (Add the standard slots adds Eyebrows and Accent beside them); the writers' designer (9h) gets the palettes with the rest.
- **Clothes (9f-5), from the interview of 2026-11-30**:
  - **Templates**: a garment starts from a template, drafted from the test character's measurements at the fit chosen, then reshaped by hand. The menu has Tops and bottoms (T-shirt, shirt, sweater, trousers, jeans, shorts, briefs, bra), Dresses and skirts (straight, A-line and full skirts; a sheath and an A-line dress), Outerwear (jacket, coat, hoodie, cloak) and Shoes and accessories (shoes, boots, belt, hat, scarf).
  - **Layers**: a fixed stack, Underwear, Base, Mid, Outer, Accessories; each layer clears the one under it (worn-under follows from the stack).
  - **Fit**: chips (Tight, Fitted, Regular, Loose, Oversized) set the ease at the chest, waist, hip, upper arm and sleeve by the garment's kind, and each ease number can then be tuned.
  - **Fabric**: presets (Cotton, Denim, Silk, Wool, Leather, Knit) set the stiffness and the weight, which can be tuned; they change the drape, the folds and how far a hem swings.
  - **Following the body**: points close to the body follow it as it poses and as the body sliders change; loose parts (a hem, a skirt, a sleeve's end) hang by the fabric's weight and swing with the pose.
  - **Folds**: placed by cause (bends at joints, hanging, pulled tight, gathered) and by the fabric, worked out again as the pose changes; each can be kept, moved or deleted.
  - **Angles**: garments are drawn at the front, the side and the back (the back of its own: a hood, a vent, back pockets); the ¾ views blend.
  - **Choosing**: the Overview offers the model's named outfits to start from and a row per layer (garment pictures, None, a lock), under the one Roll.
  - **Colour**: one Clothes colour and the Accent: a garment's shapes take either and a tone, as any shape does; the templates paint the cloth from Clothes and the trims from the Accent.
  - **Measurements**: waist length, bust point and across-back are added; the templates are drafted from them.
  - **Mockup**: the WUI v1 mockup's Designer 9f-5 boards (choosing an outfit; a garment from a template; folds by cause, and the garment from the front, the side and the back).
- **Built in 9f-5**:
  - **Garments**: the tool bar's Garment button opens the menu of 23 templates in the four groups. A garment is one object on the Clothing layer in a Clothes group, its pieces (a body, sleeves, a seat and legs, a skirt, a crown and a brim...) in one join set and its details (buttons, a collar, lapels, pockets, a vent, cuffs, a hem band, a buckle, a hood) as shapes of their own. Each piece is the body's own outline at rest, cut at the template's levels (the guide's and the joints'), let out by the ease (0.13 cm of gap per cm of girth), the clearance of the layers under it (their reach and the rest of their cloth's thickness, a shirt 0.6 cm) and up to half a centimetre of its own cloth; from the side the same, for the outline at 90° and 270°. A model with no body (the pelvis, chest, arms, legs, feet, neck and head groups of a template) is told to start from a body.
  - **Following the body**: each point takes the bones of the nearest body point (a twin piece its original's, mirrored), so a garment follows the pose and the body sliders; the shoulders follow the arm a little, a skirt follows the hips more than the legs; hems, skirts and loose ends hang by the cloth (the object's drape from the stiffness and weight, the points' weights rising to the hem). Turned, a garment takes its place in the drawing order from the body part it follows (a sleeve its arm, every piece on the torso the nearer side of it), so the layers keep their order at every angle.
  - **The Garment section** (the Look tab of a garment): Made from and Refit to the body; the layer chips, with what it is worn over and by how much; the fit chips and the ease steppers (Custom for numbers of its own); the fabric chips with Stiffness and Weight; how it is painted; the Folds section; Turning (Front, Side, Back). A change refits the garment and every garment worn over it.
  - **Folds**: placed from the garment as it is drawn: zigzags in the crook of a bent elbow or knee (a half-lock past 100°, spirals down the limb past 40°), pipe folds rising from a hanging hem, tension lines from a button (four tight, three fitted, two regular), gathers under a belt, inert folds stacked at a long trouser hem and above a cuff; drawn in a shade of the cloth inside the shape, as deep as the Depth says. Listed by cause with their names; the one chosen is marked on the canvas and dragged to move it; Keep holds it while the pose stays near, Delete keeps it out (Bring back), Back to automatic forgets every change.
  - **Outfits**: the Overview's Outfit section: the named outfits to start from, Save as an outfit (a preset of the kind Outfit), and a row per layer with its garments, None and a lock; in a layer, garments for the same part take turns and a dress takes the place of a top and a bottom. Roll rolls the unlocked layers (underwear always, a base, a mid and an outer layer about half the time, accessories now and then), after everything else, so a model with no garments rolls as before.
  - **Measurements**: waist length (back from the nape, front over the bust), the bust point (down from the high point of the shoulder, and apart) and the width across the back.
  - **Departures from the mockup**: the folds are not an item in the tree (they are listed in the Folds section); redrawing a garment's side or back by hand is the shape editor's turning, as for any shape (a garment comes drawn at the three angles, and Refit to the body draws them again).
  - **Not yet**: a garment's folds do not show in the writers' designer until 9h; a hood is a roll round the neck, not a hood up; a long skirt or coat in profile is a plain bell; a garment made from the menu on a body without the template's groups is refused rather than drafted on its own shapes.
- **Angles off (2026-12-04)**: the user: "I hate the way the different angles look, so lets just focus on the front view". Every figure is drawn from the front, in the Designer and on the writers' side: no back view, angle select, Angles or Turning sections, no Side in the form band, no Turning for a garment, no Turn slider or angle selects for a writer's figure, and new garments get no side keys. What was saved at angles is kept, and the switch `FIGURE_ANGLES` (`designerFeatures.ts`) brings it all back.
- **Light, line and skin (9f-6), from the interview of 2026-12-04** (after the realism review: the proportions and silhouettes hold up, the drawing does not: one flat colour per part, one near-black line round everything, no light, the biceps crossing the torso's edge):
  - **Shading**: automatic for every shape, so it follows poses, body sliders, garments and writers' models; the templates add a few drawn accents (the eye sockets, under the nose, under the lower lip, under the chin).
  - **Style**: flat tones with a hard edge (cel), in three tones: the base, the shadow and reflected light (a narrow lighter band at the shadow's outer edge).
  - **Light**: set per model, with a handle on the canvas; above-left at about 45° by default.
  - **Line**: no outline; shapes and shading only.
  - **Overlaps**: the user: "cast shadow, but the arm is in-line with the torso, so the bicep shouldn't overlap the torso". A cast shadow only where a part is really in front (the head on the neck, the hair on the forehead, a garment on what is under it); the templates' biceps kept inside the torso's edge, with no arm shadow on the torso at rest.
  - **Skin**: blush zones (the cheeks, the nose tip, the ears).
  - **Clothes**: under the same light; folds become small hard-edged shadow shapes instead of lines.
  - **Mockup**: before any code, the WUI v1 mockup's Designer 9f-6 boards (before and after; the light; clothes in the light).
- **Outlines per edge** (the user, 2026-11-27: "I want to be able to select what edges of shapes have an outline"): each edge of a shape has the outline or not, so the parts of a body that overlap are outlined along the figure's silhouette only. A body template starts that way.
- **Drawing**: **body-part templates** to place and reshape (a head, a torso, an arm, a hand, an eye, a lock of hair); **smoother curves** (smooth a point or a whole outline, simplify one with too many points); **trace a picture** (a reference image under the canvas, faded and locked); **merge, cut out and split** shapes.
- **Joins**: parts that touch are drawn as **one outline** round the figure, so overlaps show no line, and **joint caps** cover the seam where a limb turns a long way.
- **Proportions**: the guide while drawing, then **sliders** afterwards to vary the figure.
- **Rig and posing**: limbs **bend smoothly** at the joints (skin weights); **drag a hand or a foot** to pose and the arm or leg follows; the figure is drawn from **eight angles** (every 45 degrees); **faces** have expressions (brows, eyes and mouth moving together into named looks).
- **Variation**: **body sliders** (height, build, age, proportions), **forms** (eye shapes, noses, mouths, hairstyles), **colour palettes** (slots with ranges per genre, rolled or chosen) and **clothes in layers** that follow the body as it bends.
- **A starter model**: a new one drawn in the shape editor and published on a fresh install: one adult body that sliders make slim to heavy and more masculine or feminine, an age slider from child to elder, faces (several forms of eyes, noses and mouths, and a handful of expressions), and starter hairstyles and outfits in layers.

**Sub-slices** (mockup first, approved before any code): 9a start from a body (the template and the proportion guide, body-part templates); 9b drawing (smoothing, simplifying, tracing, merge and cut); 9c joins (one outline, joint caps); 9d rig and posing (bones, smooth bends, drag to pose); 9e eight angles; 9f variation (body sliders, forms, palettes, layered clothes); 9g faces; 9h the writers' designer back on (copies only, within limits); 9i the starter model, and the mannequin's step-by-step editor on it.

## Outline (Book console)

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

## Moved to a later version

- **WUI v2**: Dash > Readers; Project > Items; Outline > Publish. They are held back by one switch, `V2_FEATURES` in `frontend/src/features.ts` (code and saved data kept), which also covers what only means something with them:
  - with publishing: a chapter's Publish button and published date, the Preview's published versions, the For readers sections of Characters and Maps, and the Footnote tool's content flags and Published switch;
  - with Items: items in the *Link to…* picker and a character's carried items.
- **AUI v1** (from this interview): the admin Designer's switched-off tools, which finishing Characters needs.
