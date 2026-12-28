# The Plot and Notes tabs

The right section. **Plot** is how the story's content is organised: the plot tree, with what matters to the chapter being written first. **Notes** is every note of the project in one list.

Code: `writer/desk/plot/`: `PlotTab.tsx`, `PlotHere.tsx`, `ShortCard.tsx`, `addEntry.ts`, `ticks.ts`, `TickBox.tsx`, `KnowsList.tsx`, `plotTab.scss`; `writer/desk/notes/`: `NotesTab.tsx`, `notes.ts`, `usePasses.ts`, `notesTab.scss`; `bookcase/plot/`: `PlotTree.tsx`, `NodePane.tsx`, `assigning.ts` (the rules), `plot.scss`; the node's fields in `writer/` (`FieldBlocks.tsx` and the rest).

## The tree `.bkTree`

The writer's own categories come first, in a part with no name that never folds; the six elements (Character, Items, Setting, Style, Conflict, Theme) are under them, or over them (the View menu's *Elements above my plots*). Each element keeps the levels of the plot under it: its categories (the admin's, locked, then the writer's own), their subcategories, clusters and plotlines. An element's **+** adds a category of the writer's own to it. **Setting** is a tree of **places** instead (ST3, [setting-timeline-v1.md](../../../../requirements/setting-timeline-v1.md)): its top places stand where another element's categories do, each place's row shows its **level** after its name (`.bkPLevel`: *Continental*, *Local* ...), has a tick or a count at its end as a plotline does, and holds the places in it and its plotpoints; Setting's **+** adds a top place, a place's **+** a place in it or a plotpoint. A place's colour is its own hue, else its parent place's, else its level's, at the quietest tier for a top place, the middle one inside it and the loudest deeper down, with a stripe for each place above it (the last three). A character's, an item's or a place's plotline that sits on an admin's category or subcategory with the admin's lower levels under it says so (`.bkPSay`) until it is dragged into one of them or kept there. A row is its node's colour with a stripe for each level above it, its **+** (what can go under it), its grip, and at its end: on a plotline or a place, a tick while the Outline edits a book, an arc or a chapter, else how often it is assigned (a press opens its editor, where the Outline is ticked); on a plotpoint, its square.

Above the tree: search, **+** (an entry named first and filed at the first open spot; a **place** says what it is on the same line, a row of chips of the levels in use in plain words, `LevelChips.tsx`: the next level down where it goes is pressed, and another is one press, which also says where it goes: a town made with a town open lies beside it, a building inside it; what was pressed stays for the next one), and one **View** menu with what the tree shows: all, assigned or not assigned, descriptions, keywords and links, plotpoints.

## Here, and a short card

- **Here** (`PlotHere.tsx`, under the heading `.dkPHead`) comes first: the plotlines assigned to the chapter being written, and the entries named in its text. The rest of the tree is folded beneath.
- **A short card** (`ShortCard.tsx`) opens under the row chosen: the name, the description, keywords, its plotpoints and its picture, with **Edit**, which widens the section over the Draft for the full editor (the node below). A **place**'s card says what it is in the same chips as the add line (`.bkSeg.bkSeg--wrap.dkPLevels`: the levels it can be at where it is, its own pressed); a press sets its level, and its map's with it ([Maps](../Maps/README.md), From the world down).
- **Made from words**: the Draft's menu on highlighted words makes a character, a place, an item or a plotline from them; it is assigned to that chapter and shown here.

## Ticks

Assigning is by checkboxes, both ways (`TickBox`: on, in part, off). With a plotline's editor open, the Outline tab has a tick on every book, arc and chapter for where it is relevant. With a book's, arc's or chapter's editor open in the Outline, the plotlines here have a tick for it. A book ticked ticks what is inside; one unticked below shows it in part.

Plotlines go on books, arcs and chapters, and reach what is inside them; a lower node can switch one off. Plotpoints go on a chapter or its lowest used level, added from a container's head in the Draft. A plotpoint's **square** (`.bkSq`: how many places it is on) is dragged onto a chapter or a head of the Draft; pressed, it lights its places and lists them (`.bkPop`), each with an X, with *Assign to* for another. A plotline has no square: it is ticked.

## Notes `.dkNotes`

- **A box to jot in** at the top: a line, Enter. It is a Review on the whole project, and can be made into something else.
- **Passes** `.dkNPasses`: a chip for each, with how many of its scenes are done. A pass is a named filter with a done mark for each scene.
- **The filter**: phase (All, Draft, Outline, Plot, Project), flag type, where, Resolved.
- **A note** `.dkNote` is four things: its flag type (a menu: review, add, remove, merge, change, simplify, expand), its phase, where it is (a button that opens it there), and a message that may be empty. A tick resolves it; the bin deletes it, with *Put it back*.
- **To fill**: every placeholder still in the text, with its words and where it is.
- **Reactions** are four hearts (`FourHeartIcon`): like an outline, love filled, dislike an outline with one line down its centre, hate filled and split down its centre.

## The node

The node's colour on its head, with what it is in as chips over it, then everything about it, open to change, top to bottom:

- **Title, colour, description.** The description is as tall as its text. A locked node (the admin's) says so and shows them as text.
- **Keywords and links** (`PlotChipField.tsx`, `.wrChipField`): one row of chips and one box. What is typed is a keyword; text that starts with **@** searches the plot and links what is chosen. The node's name is always its first keyword: outlined, not removable. A link chip is a keyword chip in the linked node's hue, its title opens that node, and its x asks first, because the link leaves both ends.
- **Fields** (`FieldBlocks.tsx`, `.wrFieldSet`): a node's own fields, loose or in named **fieldsets** that fold, then those it takes from its cluster, subcategory, category and element, under their names. Fields and sets are put in order by their grip; the others slide out of the way.
- **Kinds of field** (`ChoiceFields.tsx`): a list of plotpoints (the usual one), a multi-select, a dropdown, a short text or a **Time** (the writer's own fields only: its answers are plotpoints with a time each, `.wrAnswerTimes`; **Several times**, a checkbox on the node that defines it, lets it take more than one). A field keeps its kind once it has values. A choice answered on the category is shown over the plotline's own answer, and is changed there.
- **A plotpoint's card** (`PlotValueCard.tsx`, `.wrValueHead`): where it belongs in small capitals, its title and its description, its **time** (the selector's button, small: *+ Time* until it has one; a reference shows its original's time as text), its **square** at the right, and under them where it is assigned in words.
- **Span** (ST9, a plotline and a place, `.bkSpan`): *Starts* and *Ends*, each the selector's button, with *to* between; one that ends before it starts says so under them. Its grip moves it to another field. One that comes from a category is a reference: its title and description are locked, and the plotline adds a description of its own. It can be deleted only when it is assigned nowhere.
- **Under it**: the nodes in it as chips in their own colours, and a button for each kind that can be added. An element's are its categories, with **+ Category** for one of the writer's own. A place's (and Setting's) are **Places in it**, with **+ Place** and a **Level** select of the levels in use below its own (Setting levels, in the Setting element's editor).

A character's or an item's plotline, and a place, has two parts: its own tools ([Characters](../Characters/README.md), [Items](../Items/README.md), [Maps](../Maps/README.md)) and its plotpoints (a place's head says its level: *Regional place*). The Setting element has **Map** beside **Element** once it has a place: the map its top places are outlined on.

## A place's map (ST4a)

A place's **Map** (and the Setting element's) **fills the node pane** (`PlaceMap.tsx`, `.bkMap`): a head (`.bkMapHead`) with the level, size and scale (*Continental · 800 × 600 squares of 2 km*), **Go wide** (expand and shrink icons, `aria-pressed`), **Details** (the info icon, `aria-pressed` while the drawer is open) and the **Scrollable | Editable** segment; then the map on the page's own ground (`.bkMapBody`, `--surface-base` and `--ink`). It **always opens Scrollable** ([Maps](../Maps/README.md), Reading a place's map); Editable is the Maps console.

- **Popup** (`.bkPlacePop`, on `--bk-card` with white ink, as the node pane is): the place's level and name, a **pin** (the pin icon; a pinned one has an X to unpin), a picture of its map (236 × 110, the map fitted), its description (six lines at most), keywords, up to four fields with their values, *Kept here* and the items, how many places are in it and how much is set there, the first three things set there, then **Open its map** and **Details**. **Pinned** popups stack at the map's top left (`.bkMapPins`), 260px wide.
- **Drawer** (`.bkMapDrawer`, `aside`): over the map's right side (380px at most), the node's level and name, a close X, and the same editor as the node pane. A right-click on a place opens its drawer; on the map itself, or the Details button, the map's own.
- **Floors (ST6)**: a building's floors, or a map of land's **Surface** and **Underground**, switch at the map's top left (`.bkMapFloors`, the `.bkSeg` segment: the place's own map first, then the floors lowest first; pinned popups move below it). Stairs, hatches, entrances and doors that lead to one of them switch to it.
- **Water view (ST7)**: on a map of land, a drop toggle (`WaterIcon`, `.bkIcon`, `aria-pressed`) beside Scrollable / Editable shows the rivers' flow arrows and the lakes' levels; kept for the writer, shared with the map editor's own toggle. Pointing at a river or a crossing shows a tip (*The Tarrow, slow here*; *Bridge over the Tarrow, on the King's Road*).
- **Heights view (ST8)**: beside it, a hill with its contour lines (`HeightsIcon`, `.bkIcon`, `aria-pressed`) shows the contours and spot heights with their heights; kept for the writer, shared with the map editor's. Pointing at the land says its height at the foot of the map (*Height 171 m*), at a spot height its name and height.
- **What it takes (ST5)**: a place's map shows the land, heights and lines of the map above under its own, the map above going on faded round it, and the **places beside it**, which have popups and open like the places on it ([Maps](../Maps/README.md), What a place's map takes).
- **Go wide**: the tree folds to a 40px strip (`.bkPane--strip`) with one button, the tree icon, to bring it back; it stays wide while places are opened, and goes back when a node without a map is.
- **A place's row** in the tree shows, after its level, its **outline drawn small** (`.bkPThumb`: 16px, a light fill of the row's ink and its edge) and *2 places, 3 set here* (`.bkPGlance`; what is set in a place inside it counts too). A place's fields are its own (*Place fields*), then those of the places above it (*From place*), then Setting's. One made outside the tree goes to the first open spot of its element: its first category, the admin's first, then down its first subcategory and cluster that take plotlines (`plotlineHome`, and `_home` in the backend).

## The elements

Each of the six elements is a node too: the admin's description, keywords and fields on it are locked, with the writer's own beside them ([Plot presets](../PlotPresets/README.md)). Every plotline under an element answers its fields. The **Timeline** (ST9) is the eighth, after Setting: nothing is filed under it (its row has no +, and counts its calendars), and its pane has four tabs (ST10): **Lanes**, **Time systems**, **A moment** and **Element**, opening on its lanes.

## Time (ST9)

- **The time selector** (`TimePicker.tsx`): a button (`.wrTimeBtn`) with the time written out in its calendar's id (*Tuesday, March 3, 1885*), or its placeholder in italics; on a shelf it is the shelf's wash in its ink (`--bk-wash`, `--bk-lift` on hover). It opens a dialog (`.wrTimePopover`, `role="dialog"`, a page of `--paper` in `--paper-ink`, 230 to 320px): the calendar (a select, when there are several, else its name in small capitals), a row for each unit down to the calendar's precision (`.wrTimeRow`: a select of what it can be there, or a number box for a long range; each enabled once the one above is chosen), the weekday (*A Tuesday*), **Or type it** (the id, with the calendar's example as its placeholder), a status line saying the time or what is wrong (`.wrTimeSays`, bold when it is a problem), and **Clear** and **Set**. Escape or a click outside closes it; Enter in the typed box sets it.
- **Time systems** (`TimeSystemEditor.tsx`, `.bkTimeSystems`): a card with the calendar icon, what the calendars are for, the calendar to start from and **Add calendar** / **Blank calendar**; then a card for each calendar, on the shelf's inner fill in its ink, its badge *first calendar* or *calendar*, its name, **Make it the first calendar** (an up chevron) and its delete. In it, small-capital headings: **Units, largest to smallest** (each a row: up and down chevrons, its name, *Numbered | Named*, delete; under it its names, *Starts at*, how many of the next it holds, and for a named unit a grid of each name's length, the unit's own count as the placeholder), *Told apart to the* and *One minute is 1/60 hours*, **Leap rules** (a sentence of selects and number boxes: *Month February holds 1 more days when the year is a multiple of 4 but not of 100 unless of 400*), **Weekdays** (the unit, the names, *On* a day in the selector *it was* a name), **The id** (the pattern with units by name, what the braces can say, and *Reads:* an example) and **Anchor** (*a moment* in this calendar *is* a moment in another, each in the selector, and which; a warning when anchors go round).

## The Timeline's views (ST10)

Code: `writer/timeline/` (`LanesView.tsx`, `lanes.ts`, `timelineItems.ts`, `MomentPane.tsx`, `TimelineRows.tsx`, `TimelinePane.tsx`, `timeline.scss`). Everything with a time is read from where it is kept; nothing but the calendars and the eras is written here.

- **The lanes** (`.tlLanes`): the scale (`.bkSeg`, one button a level of the first calendar: *Millennia, Centuries, Decades, Years, Months, Days*; the middle kept when it changes) and **+ Era**; the **filters** (`.tlFilters`: a chip a group there is, `.tlGroup`, its colour as a dot and pressed with the accent ring, then selects for a plotline, a place, a character, a book and an era, small, and *Show everything*); then the line (`.tlScroll` on the inner fill, scrolling sideways): the **eras' row** (`.tlEras`, 30px, a crosshair; empty, it says *Drag across here to draw an era*), a **Scenes** lane and a lane for each calendar with something in it (`.tlLane`, a hairline under each). A lane's name sticks at the left (`.tlLaneName`, bold, on the inner fill; the Scenes lane's outline button opens the Outline's chapter Timeline); its ruler's ticks are hairlines (`.tlTick`, 14% of the ink; a major tick 36%, its label bold: *Oct 1884*), only those in view drawn.
- **Dots and bars**: a dot (`.tlDot`, 10px, a ring of the lane's ground, an invisible 4px more to hit) in its group's colour: the **stripe colour** of a fixed hue for each group (Scenes 210, Cast 0, Items 40, Setting 120, Timeline 240, Style 280, Conflict 330, Theme 180, My plots 60), lifted to read 3:1 on the inner fill for every hue; dots at one place stack up the lane, 12px apart. A span is a bar (`.tlBar`, 7px, rounded, packed into rows over the dots). Hover and focus ring them in the accent; the chosen moment's dots are a quarter bigger. A dot's name says what it is and when (*Plotpoint: The rope is cut, Monday, March 3, 1884*).
- **Eras**: in their row a band of the era's **accent colour** with the accent's ink (`.tlEra`, its name bold, ellipsed; 6px ends that drag, `.tlEdge`, the resize cursor), and down every lane a wash of it (`.tlBand`, 16%, its edges 55%). A drag draws one (a dashed ghost while it goes, `.tlEra--ghost`), then its name field takes the cursor. Under the lanes, **Eras** in time order (`.tlEraRow` on the inner fill): a colour slider (`.tlHue`), the name, its start *to* its end in the selector (*Still* when it has none) and a delete.
- **A moment** (`.tlMoment` on the inner fill): *A moment* in small capitals over its id written out (`.tlMomentTitle`, 15px bold), chevrons to the moment before and after, and what is at it (`.tlMomentList`: the kind in small capitals, 104px, then its words as a link-like button). Under the lanes once a dot is chosen, and alone on its tab.
- **The tree**: under the Timeline's row (folded until asked for) its moments, by calendar when there are several, then by year and month (`.bkPRow--time` on the inner fill, bold, folded at first), each moment (`.bkPRow--moment`, small) with how many things are at it.

## Who knows

A placed plotpoint has two switches, *the reader knows* and *the characters know*, and a pick of **which characters**, from those named in the scene. One the reader does not know is drawn hollow (`.dkcPoint--hollow`, `.dkGridPoint--hollow`: its edge in the ink, no fill). A character's editor lists what they know, chapter by chapter (`KnowsList`).

## Tokens

A category, a subcategory and a cluster are the level fill of their hue at the three saturation tiers, with white text; a plotline is its category's lighter colour with the zone's ink; the stripes at a row's left are 4px each (`nodeLook`, `plotCardColors.ts`; audited as *Plot colours*). The square is the row's own ink; pressed, `--bk-hot` with `--bk-on-hot`.

## Don't

- Don't show a plotline that does not matter to the chosen chapter in colour: it is drawn without it.
- Don't put a plotpoint on a book or an arc: it has no place in the text there.
- Don't give a node a window: its short card is under its row, and its editor widens the section.
- Don't ask for a category before an entry can be made: it is named first and filed after.
- Don't open a map in Editable: a place's map always opens to be read.
- Don't make a shape that is not a place answer the pointer when the map is read: only places have popups.
