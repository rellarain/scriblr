# Interaction patterns

How the Writer responds. The rule behind all of it: **everything you can do with the pointer you can do with the keyboard**, and a state is shown in the control, not announced.

## The bookcase and the shelf

A project opens by its shelf growing over the bookcase, and closes with the X on its bar. The Schedule stands beside the open project, and Help and the writer's settings open as one column beside whatever is there, from the rail at the far right, one at a time.

Each part of a mini shelf opens its own component at full size (the draft's bar the Draft, the plot's bar the Plot, the title the settings, a spine the book), and each project's tiles come back as they were left.

A tile of the open shelf is out or *hidden* ([Bookcase](components/Bookcase/README.md)), and has everything it has at any width: made narrow, it lays itself out again. What is chosen in the Outline is what the Draft shows and what the Plot measures against.

| Keys | Where | What |
|---|---|---|
| arrows | a tile's head | move the tile beside, above or below another |
| arrows | a line between tiles, or between the shelves and the Schedule | move the line |
| up, down | a shelf's grip, a row's grip in the Plot and the Outline | move it in its order |
| left, right | a spine | move the book |
| Enter | a plotpoint's square | light its places and list them, with *Assign to…* |
| Ctrl+Shift+F | the open shelf | search the project |
| Ctrl+F, Ctrl+M | the Draft | find and replace; the notes on the chosen words |
| Escape | anywhere | close what is open in front: a popup, a form, the page alone |

## Levels and tabs

Learning is stacked levels, each Min, Mid or Max, with its tabs in its header ([Learning](components/LearningLevels/README.md)). Help and Settings there, in the User panel and in HUI's and AUI's open as **a column along the right side** (`components/SideColumn.tsx`): its title bar has what it is and **Close**, the button that opened it wears the accent (`aria-expanded`), and Escape closes it.

## Moving and resizing tiles

Every tile and console on a grid (`TileArea`), every Writer tile and every closed project shelf is moved by its **handle**, the 10px strip along its top with a notch in its middle (black; a white overlay while hovered), not by its title bar or its body, so what is typed in a tile is never dragged.

| gesture | result |
|---|---|
| drag a handle onto a tile's middle cell | the two swap places, each area keeping its size |
| onto a tile's top, bottom, left or right middle cell | inserted above, below, left or right of it |
| onto a tile's corner | a new row or column across the whole grid at the nearer outer edge (when the tile touches it; else the edge cell beside it) |
| onto a divider | the tile is wedged in as a new side there |
| onto the console's tab bar | the tile is minimized to its icon |
| press a tab icon in the rail (a tile has no Minimize button) | a tile is turned off or on, in its old slot |
| drag a tab icon into the grid | the tile is restored where it is dropped |
| drag a divider | the two tiles it separates resize; nothing else moves |
| arrow keys on a focused divider | resize it (Shift for bigger steps) |
| arrow keys on a focused handle | focus moves to the neighbouring tile (on a Writer tile or a shelf: the tile or the shelf moves) |
| Escape while dragging | the drag is cancelled |

While a tile is dragged it follows the pointer at full opacity and the other tiles slide aside (0.16s) to open an accent-tinted gap with a dashed outline where it will land. There is no keyboard way to rearrange these tiles.

## Assigning

A plotline's and a plotpoint's **square** says how many places it is in, and is how it gets there. Dragged, what can take it is outlined as it passes: rows and spines of the Outline, rows of the Draft, and, for a plotpoint, a sentence, which pins it there. Pressed, every place it is in lights up in the alert colour and is listed with an X. The same list has *Assign to…*, so nothing needs the pointer. Plotlines go on books, arcs and chapters; plotpoints on a chapter or its lowest level in use.

**Adding never chooses.** A + adds where it belongs and puts the cursor in the new title; what the Draft shows stays as it is. Adding a first lower level under a written text asks where to cut it, and can be put back.

## Editing a list of nodes

Every form of a node (a row of the Outline that is open, a plot node's fields, and the cards of a plot preset in the Admin) shares one set of keys (`lib/nodeKeys.ts`):

| Key | In a field with text | In an empty node |
|---|---|---|
| Enter | a new sibling after this node | delete it, focus its parent |
| Shift + Enter | a new child, one level down (a new line in a multi-line field) | delete it, focus its parent |
| Ctrl + Enter | a new sibling of the parent | delete it, then a new sibling of its parent |
| Backspace | (as usual) | delete it, focus the previous sibling |
| Delete | (as usual) | delete it, focus the next sibling |
| Tab, Shift + Tab | next or previous field, else the next or previous sibling | the same |

Draft text is for writing: Enter is a new paragraph there and Tab goes to the next row.

**Dragging in a list**: a thing is dragged by its **grip** (or, with nothing in it to type in, by itself: a spine, a square). It moves a few pixels before the drag starts, what it can land on is marked as it passes (a line before or after a row, an outline on what it would go into), and Escape puts everything back (`bookcase/rowDrag.ts`). Where things flow or wrap (option chips, fields, presets in the Admin) the others slide aside to open a dashed, accent-tinted gap (`lib/pointerDrag.ts`; 0.16s, none under reduced motion).

**Deleting asks first**: the trash icon is replaced in place by the question, with Confirm and Cancel. An answer to a choice field that is assigned asks too, because its places go with it. What Undo takes back is not asked about.

## Saving

The **Save component** (`components/SaveCluster.tsx`) is one rounded container for Undo, Redo, Save and Autosave; only what applies shows, each button 30 x 30.

- **Saved:** a disabled Save button. Hover (or focus, or a long press on touch) opens the time of the last save inside it, left of the icon; it is the only text. There is no state text, bubble or dot, and nothing before the first save.
- **Unsaved:** Save is enabled and turns the **accent** colour (ink `zone-on-accent`). A failed save rings it in the alert colour, with the reason as its tooltip, and shows as an alert message ("Save failed").
- **Undo** appears when there is something to undo: an unsaved edit, or, once those are used up, a change in **today's activity log** (UTC day: outline and plot snapshots, a chapter's editing session, the settings log). Undoing a logged change loads the earlier state as an unsaved edit, so Save is enabled. There is no Reset; Undo is never confirmed.
- **Redo** appears after an Undo and goes with the next change.
- Steps are committed edits: a burst of typing is one step, a structural edit is one, and a save is a boundary. The histories start afresh with each project; after a reload Undo is rebuilt from the log (Redo is not).
- Undo and Redo act on **what was last worked in**: the plot, the outline, the text of the Draft or the project's settings. Save and autosave are the whole project's, its texts and notes too. Keys: Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y, Ctrl+S (text fields keep the browser's own undo while typing).
- **Autosave** is off by default and one per-user setting. Hovering (or focusing, or long-pressing) Save reveals Off / 1 / 5 / 10 min; once on, the toggle is a **4 x 24 vertical pill** beside Save that fills on each edit, starts to deplete when input stops and saves at zero. A failed autosave retries when the next wait ends, and closing the project, leaving the page or hiding the window saves at once.

## Reactions

Six hearts, from *Like, 3 of 3* to *Dislike, 3 of 3*, in the popup of the chosen words or of a sentence that is being read. A press puts one on, the same press takes it away, and it shows in the left margin of the page to read.

## Scrolling

- **No scrollbars, anywhere.** A scrolling area (a list, a tile body, the shelf's row, a calendar wider than its box) shows no scrollbar, track or arrows: the app sets `scrollbar-width: none` and hides `::-webkit-scrollbar` on every element, and a new surface does not turn it back on. The area is still scrolled by the wheel, a trackpad, a finger and the keyboard (arrows, Page Up and Down, Space, Home and End).
- **Show that there is more by the content, not the bar.** Let a row or a card be cut at the edge of the area, keep a header or a tab strip in place above the scrolling part, and never pad the area to make room for a bar.
- **Wheel and touch both work.** A sideways row (the shelf's books) also turns the vertical wheel into a sideways scroll; it keeps `overscroll-behavior` so the page does not move behind it. The Reader's calendar (`useWheelScrollX`) does the same: the plain wheel scrolls it sideways (as does touch), and at an end the page gets the wheel.
- **Nothing important only scrolls into view.** An action a reader needs is on screen without scrolling; the scrolling part holds lists, text and data.

## Focus and hover

- Focus is a 2px outline in the **user's accent** (`--user-accent`, which a level and a shelf keep, lifted toward white on a shelf's fill (`--bk-ring`); never the ink, black or white: the user, 2026-12-06) on every button, tab, title bar and divider; a control that draws no ring of its own still gets one (`App.scss`, `:where(:focus-visible)`, 2px out). In the Writer the buttons, tabs, links and summaries show it with the keyboard (`:focus-visible`: a click shows nothing) as a 2px outline inside the edge, and the fields (inputs, text areas, selects) as a 1.5px inset ring. A ring that sits on any hue (the colour sliders' thumb, the theme timeline's handle) has the page's own colour between it and the control.
- Hover brightens (a spine by 15%) or washes (a header button by white at 16%); it never moves anything.
- Pressed is `aria-pressed`, and looks like the pressed-in wash of the same control.
- Motion stops under `prefers-reduced-motion`: one rule in `style/base.css` ends every transition and animation in the app at once (the sky toggle and the spine keep their own rules besides).
