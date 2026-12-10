# Interaction patterns

How the Writer responds. The rule behind all of it: **everything you can do with the pointer you can do with the keyboard**, and a state is shown in the control, not announced.

## Levels and their sizes

Two stacked levels, the Dash and the open project, each Min, Mid or Max (`levels/levelSizes.ts`). Exactly one has the focus (Max); with the project focused the Dash is Mid beside it. At Dash focus the project shelves sit beside it; at project focus they are under the collapsed Dash's facts in the side column, to switch the project being edited. Opening a project moves the focus to it; a book or a chapter opens in the project's consoles (a book in the Outline, a chapter in the Draft, its formatted copy in Review), not in a level of its own. A level's **title** brings the focus back to it; a Min level's header strip opens it to Mid; the chevron toggles Min and Mid.

## Tabs

A level's header carries its **tabs**: 30 x 30 icon buttons, then the quick actions (Search, and the Save component), then **Help and Settings** (the shell's round 2, SR3): two buttons in a container of their own at the header's right end, help first, then the gear. They are not tabs: pressed, the level's help or settings opens as **a column along the level's right side** (the shell's round 3, SC1: `components/SideColumn.tsx`, `.sideCol`; the Writer's `.wrSideCol`, a tile's step deeper on the level's colour with its title bar a step more, or a light surface for an editor made for one), **one column wide** (`clamp(280px, 30%, 400px)`) and **the full height of the level's body**, which narrows beside it (`.sideSplit`; nothing goes under or over it). Its title bar has the gear or help icon, what it is, and **Close**. In a level too narrow for both (under 600px of its own width, a container query) the column takes the body, what was there kept out of sight as it was. The button wears the accent while it is open (`aria-expanded`). Pressed again, Close, or Escape inside, it folds; one is open at a time (the gear swaps Help for Settings). A link that asks for a level's Settings opens its column; the project's is along the right side of its consoles. The User panel's Settings and Help, and the Schedule console's settings, open as the same column along their right side (the shell's round 3, PC1); HUI's and AUI's open it inside the panel, on its right, one of its 300px columns, covering the consoles only in a panel one column wide (PC2), and a console's own Help opens there too (PC3). There is no New button in the header: a tab adds things from its own body (+ Book, + Category, + Note, an add box). The tab bar and the Save component are rounded containers (`radius-button`) of rounded buttons.

- At **Mid** one tab shows at a time, in one column, and the current tab is remembered.
- At **Max** each tab is the minimised form of a tile: pressing it opens or closes that tile (`aria-pressed`), and the open tiles sit on a split grid. The project's consoles (Plot, Outline, Draft, Review) stand side by side this way, and hold no tiles of their own.
- **New** adds what the current tab holds (a note, a chapter) and puts the cursor in it. **Search** filters the current tab only, and appears only on tabs that can be searched.

## Moving and resizing tiles

Tiles on a split grid (`TileArea`) are moved by their **title bar**, not their body, so what is typed in a tile is never dragged.

| gesture | result |
|---|---|
| drag a title bar onto a tile's middle cell | the two swap places, each area keeping its size |
| onto a tile's top, bottom, left or right middle cell | inserted above, below, left or right of it |
| onto a tile's corner | a new row or column across the whole grid at the nearer outer edge (when the tile touches it; else the edge cell beside it) |
| onto a divider | the tile is wedged in as a new side there |
| onto the console's tab bar | the tile is minimized to its icon |
| press a tab icon in the rail (a tile has no Minimize button) | a tile is turned off or on, in its old slot |
| drag a tab icon into the grid | the tile is restored where it is dropped |
| drag a divider | the two tiles it separates resize; nothing else moves |
| arrow keys on a focused divider | resize it (Shift for bigger steps) |
| arrow keys on a focused title bar | focus moves to the neighbouring tile |
| Escape while dragging | the drag is cancelled |

While a tile is dragged it follows the pointer at full opacity and the other tiles slide aside (0.16s) to open an accent-tinted gap with a dashed outline where it will land. There is no keyboard way to rearrange tiles.

## The Outline: cards and editors

In the Outline console the project's series, books, arcs and chapters are nested cards, each a header (the number, the title to edit, its tools) over its counts. A series', a book's or an arc's **pencil** opens its editor in place under its header, one editor at a time; its **chevron** folds the card (remembered per card). A chapter's chevron **chooses** it: it becomes the Writer's open chapter, which the Draft and Review show too, and its outline (its acts, scenes and moments) opens under its header; its pencil then expands the chapter's own editor, and **Write** (the quill) opens it in the Draft. A chapter chosen anywhere (the Draft's outline pane, Review, a link) unfolds its book, arc and series and brings its card into view.

**Adding never chooses.** Enter, Shift+Enter and Ctrl+Enter in a title, and the **+** buttons, add a card where it belongs and unfold the card it goes into, so the new card shows (with the cursor in its title, for the keys); the open chapter stays as it is. Only a chapter's chevron, or opening it from elsewhere, chooses a chapter.

The Draft's and Review's outline panes only pick: a row opens that chapter (or a book's free draft, or in Review the project or a book); nothing is added or moved there.

## Editing a list of nodes

Every editor that lists nodes (scratchpad notes, series, books, arcs and chapters, acts, scenes, moments, plot nodes, and the cards of a plot preset in the Admin) shares one set of keys (`lib/nodeKeys.ts`):

| Key | In a field with text | In an empty node |
|---|---|---|
| Enter | a new sibling after this node | delete it, focus its parent |
| Shift + Enter | a new child, one level down (a new line in a multi-line field) | delete it, focus its parent |
| Ctrl + Enter | a new sibling of the parent | delete it, then a new sibling of its parent |
| Backspace | (as usual) | delete it, focus the previous sibling |
| Delete | (as usual) | delete it, focus the next sibling |
| Tab, Shift + Tab | next or previous field, else the next or previous sibling | the same |

Draft text is for writing: Enter and Shift + Enter are plain paragraphs there; only Tab is handled.

**One drag for every list** (`lib/pointerDrag.ts`): a thing reordered in a list (an option chip, a field or option row, a fieldset, an outline card, a preset in the Plot presets console or a card in its tree) is dragged by its **grip**, with the pointer: it moves a few pixels before the drag starts, the thing follows the pointer **as it is, at full opacity** (a picture of it, `dragPicture`), and the place it would land is a **dashed, accent-tinted gap** (`dragGap`, the same as a dragged tile's) that the others slide aside to open (0.16s, none under reduced motion); the thing itself leaves its place (hidden). Escape puts everything back. In the Plot editor a field dragged by its grip **sorts among its group**: the rows it passes slide out of the way to open the gap (a line shows the place in another group, which a slide would grow). A choice field's option chips, the option rows of a multi-select, and the field and option chips of the Plot presets console slide the same way (the chips wrap, so each moves to the place the wrapped new order gives it); the Plot presets console's preset list, fieldsets, subcategories and clusters slide too. Outline cards are reordered and moved by dragging their **grip**; the gaps a card could land in open as it is dragged (`wrDropGap--open`), and only the gaps its kind belongs in. A plotpoint dragged from an open plotline in the Plot console, or from the Draft's plot pane, lands on a scene or a moment (a card in the Outline, a box on the Draft's page) and is boxed inside it as one more placement (as often as it is wanted, once to a node), or on a sentence on the Draft's page, which pins it there; a boxed placement dragged to another scene or moment moves, dragged back onto the Plot console's tree it is taken away, and its x takes it away. An answer to a choice field (a ticked option, a dropdown pick, a short text) is dragged like any plotpoint, and taking one away that is placed asks first, because its places go with it (a dropdown's answer is a chip with an x while it is unplaced, and its count where the x was once placed, so it cannot be taken away until it is unplaced). Deleting asks first: the quiet trash icon is replaced in place by the question ("Delete Chapter 1 and everything in it?") with Confirm and Cancel.

## Saving

The **Save component** (`components/SaveCluster.tsx`) is one rounded container for Undo, Redo, Save and Autosave; only what applies shows, each button 30 x 30.

- **Saved:** a disabled Save button. Hover (or focus, or a long press on touch) opens the time of the last save inside it, left of the icon; it is the only text. There is no state text, bubble or dot, and nothing before the first save.
- **Unsaved:** Save is enabled and turns the **accent** colour (ink `zone-on-accent`). A failed save rings it in the alert colour, with the reason as its tooltip, and shows as an alert message in the level ("Save failed").
- **Undo** appears when there is something to undo: an unsaved edit, or, once those are used up, a change in **today's activity log** (UTC day: outline and plot snapshots, a chapter's editing session, the settings log). Undoing a logged change loads the earlier state as an unsaved edit, so Save is enabled. There is no Reset; Undo is never confirmed.
- **Redo** appears after an Undo and goes with the next change.
- Steps are committed edits: a burst of typing is one step, a structural edit is one, and a save is a boundary. The histories start afresh when the project, level, book or chapter changes; after a reload Undo is rebuilt from the log (Redo is not).
- Undo and Redo act on the **focused tile** (the one last clicked or typed in): in the project, on what the console last used edits (the plot in Plot, the outline in Outline, the text in the Draft, the revision flags made and changed in Review); Save and autosave are level-wide. Keys: Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y, Ctrl+S (text fields keep the browser's own undo while typing).
- **Autosave** is off by default and one per-user setting. Hovering (or focusing, or long-pressing) Save reveals Off / 1 / 5 / 10 min; once on, the toggle is a **4 x 24 vertical pill** beside Save that fills on each edit, starts to deplete when input stops and saves at zero. A failed autosave retries when the next wait ends, and leaving the page (tab, level, book) or hiding the tab saves at once.

## Reactions

With the Reaction tool, click a sentence in Review's formatted copy, then click the bar in the left margin: each click raises the reaction one level; a fourth click clears it. Likes and dislikes are separate bars.

## Scrolling

- **No scrollbars, anywhere.** A scrolling area (a list, a tile body, the shelf's row, a calendar wider than its box) shows no scrollbar, track or arrows: the app sets `scrollbar-width: none` and hides `::-webkit-scrollbar` on every element, and a new surface does not turn it back on. The area is still scrolled by the wheel, a trackpad, a finger and the keyboard (arrows, Page Up and Down, Space, Home and End).
- **Show that there is more by the content, not the bar.** Let a row or a card be cut at the edge of the area, keep a header or a tab strip in place above the scrolling part, and never pad the area to make room for a bar.
- **Wheel and touch both work.** A sideways row (the shelf's books) also turns the vertical wheel into a sideways scroll; it keeps `overscroll-behavior` so the page does not move behind it. The Schedule console's activity grid (`useWheelScrollX`) does the same in a landscape tile (the plain wheel scrolls it sideways, and at an end the page gets the wheel) and scrolls down by the plain wheel in a portrait one. The Reader's calendar (`useWheelScrollX` too) does the same: the plain wheel scrolls it sideways (as does touch), and at an end the page gets the wheel.
- **Nothing important only scrolls into view.** An action a reader needs is on screen without scrolling; the scrolling part holds lists, text and data.

## Focus and hover

- Focus is a 2px outline in the **user's accent** (`--user-accent`, which a level keeps; never the ink, black or white: the user, 2026-12-06) on every button, tab, title bar and divider; a control that draws no ring of its own still gets one (`App.scss`, `:where(:focus-visible)`, 2px out). In the Writer the buttons, tabs, links and summaries show it with the keyboard (`:focus-visible`: a click shows nothing) as a 2px outline inside the edge, and the fields (inputs, text areas, selects) as a 1.5px inset ring. A ring that sits on any hue (the colour sliders' thumb, the theme timeline's handle) has the page's own colour between it and the control.
- Hover brightens (a spine by 15%) or washes (a header button by white at 16%); it never moves anything.
- Pressed is `aria-pressed`, and looks like the pressed-in wash of the same control.
- Motion stops under `prefers-reduced-motion`: one rule in `style/base.css` ends every transition and animation in the app at once (the sky toggle and the spine keep their own rules besides).
