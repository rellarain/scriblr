# Bookcase

The Writer is one screen: a **bookcase** holding a shelf for each project. Nothing is a page of its own. A project opens by its shelf growing until it fills the bookcase, and closes by shrinking back among the others.

Code: `writer/bookcase/`: `Bookcase.tsx` and `frame.ts` (where everything stands), `MiniShelf.tsx`, `OpenShelf.tsx`, `ShelfTiles.tsx` with `columns.ts` (the tiles), `arrangements.ts` (the tiles a new project starts with), `Meters.tsx`, `WriterSettings.tsx` with `WriterSchedule.tsx` (the pledge and the library), `bookcase.scss` and `cards.scss` (cards, fields, rows); the Schedule is the global one (`schedule/global/`, its own [page](../Schedule/README.md)); classes `.bk*`, always inside `.wr .bk`.

## Anatomy

| Part | Where | What it is |
|---|---|---|
| **Schedule** `.bkCase` | left | The global [Schedule](../Schedule/README.md): every project's plan with no project open; with one open, a column with that project's, its timeline banner across the top. It can be hidden, and brought back by the calendar button in the rail. |
| **Shelves** `.bkShelf` | right, stacked | A mini shelf for each project, in the writer's own order (dragged by its handle along its top, or the up and down keys on it). The line between them and the Schedule is dragged, or moved with the left and right keys. |
| **New project** `.bkNew` | under the shelves | A title, a template when there is one, **+ Project**. |
| **Side rail** `.bkSide` | far right, always | **Close Writer** first (back to All Interfaces: the Writer has no title bar of the shell's), then **Help** and **Writer settings** (the pen name, the pledge with its pledged times and each project's share, the library of templates, and the project templates). Each opens as one column (`.bkConsole`) beside the shelves. In a small window the Schedule steps aside for it. |

**A mini shelf**, top to bottom: the draft's bar, the plot's bar (a segment for each plotline, in its colour, filling as its plotpoints are assigned), the title, then the series as dividers with their books' spines. Each part opens its own component at full size: a bar the Draft or the Plot, the title the project, a spine the book.

**An open shelf** has one line across the top: the title (it opens Project settings), the pen name, search, Undo, Redo, Save and Close, at every width (the pen name gives way first); **under it the two bars**, the draft's progress and the plot's plotlines (the user's word, 2026-12-20). Under it is the stage with the tiles. When a part of the project's file could not be read, a line in the alert colour says so over the stage until it is closed (`.bkWarn`). In a narrow window the tools go on a second line, so the title and Close always show.

## The tiles

Five: **Project settings, Outline, Plot, Draft, Scratchpad**. They stand in columns; each is out on the stage or *hidden* (a square button in the left rail, `.bkRail`). A tile has **one size**: it has everything it has at any width, and lays itself out for the room it has.

- Each tile has a **handle** along its top (`.bkHandle`: 10px on the shelf's fill, a 32 by 4 notch in its middle, black, a white overlay while hovered), and its title bar under it. Dragging the handle moves the tile beside, above or below another; the arrow keys on it do the same. The title bar does not drag. Lines between columns and tiles are dragged, or moved with the arrow keys.
- A column is never drawn narrower than 240 (`TILE_MIN`). A shelf with no room for that many columns puts the narrowest pair over one another.
- A hidden tile comes back as a column beside the one last worked in.
- Each project keeps its tiles as they were left: which are out and how wide each is. A new project starts with the Outline, the Draft and the Plot. There are no arrangements to choose from (taken out 2026-12-20).
- **Only the page** (in the Draft) gives the Draft the stage until it is pressed again.

Narrow, a tile with two parts side by side puts the second under the first, each scrolling on its own and each keeping some height, so a short tile scrolls as a whole: the Plot's node under its tree, the Outline's chapter under its book, the Draft's plotlines and plotpoints under each row.

## Motion

One movement of 0.42 s, eased out and in (`--bk-move`): the shelf that opens goes to the bookcase's edges while the others slide past the right edge and the Schedule narrows. Tiles slide in 0.32 s (`--bk-slide`). What is in a shelf is laid out at the size it is going to, so nothing reflows on the way. Nothing eases while something is dragged (`.bkStill`). With *reduce motion* on, everything is where it goes at once.

## Colour

A shelf is its project's level fill in white ink, one step deeper for each thing inside it: `--wr-fill-1` the shelf, `-2` a tile, `-3` its head and its cards (`--bk-card`), `-4` what is in a card (`--bk-inner`). Inputs are a recess (`--bk-field`). What floats or is pressed is a white wash (`--bk-wash`, `--bk-lift`). The Schedule and the side consoles are on the theme's own surfaces, in the ink.

Pressed, or first to press: the user's accent. A focus ring on a shelf is that accent lifted toward white (`--bk-ring`), so it reads on the fill. The alert colour has three forms on a shelf: a mark (`--bk-hot`), the ink on it (`--bk-on-hot`) and text (`--bk-hot-text`).

A draft's bar that passes its goal turns the alert colour and says so in its name.

## Keys

Every drag has keys: a shelf's grip, the line between the shelves and the Schedule, a tile's head, the lines between tiles, a spine, a row's grip. Shelves that have slid away are out of reach of the keyboard and the pointer. `Ctrl+Shift+F` opens the search.

## Don't

- Don't give a component a page or a window of its own: it is a tile, with a mini form that works.
- Don't put Help or Settings inside a shelf: they are the writer's, in the rail at the far right.
- Don't animate what is inside a shelf while the shelf moves.
- Don't use the older parts of the Writer on a shelf without `.bkEdit` or `.bkForm` around them: those give them the shelf's ink, fields and washes.
