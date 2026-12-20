# Bookcase

The Writer is one screen: a **bookcase** holding a shelf for each project. Nothing is a page of its own. A project opens by its shelf growing until it fills the bookcase, and closes by shrinking back among the others.

Code: `writer/bookcase/`: `Bookcase.tsx` and `frame.ts` (where everything stands), `MiniShelf.tsx`, `OpenShelf.tsx`, `ShelfTiles.tsx` with `columns.ts` (the tiles), `arrangements.ts`, `Meters.tsx`, `schedule/`, `WriterSettings.tsx`, `bookcase.scss`; classes `.bk*`, always inside `.wr .bk`.

## Anatomy

| Part | Where | What it is |
|---|---|---|
| **Schedule** `.bkCase` | left | With no project open, every project's sessions, checklists, goals and activity. With one open, a column 258 wide with that project's day; it can be hidden, and brought back by the calendar button in the rail. |
| **Shelves** `.bkShelf` | right, stacked | A mini shelf for each project, in the writer's own order (dragged by its grip, or the up and down keys on it). The line between them and the Schedule is dragged, or moved with the left and right keys. |
| **New project** `.bkNew` | under the shelves | A title, a template when there is one, **+ Project**. |
| **Side rail** `.bkSide` | far right, always | **Help** and **Writer settings**. Each opens as one column (`.bkConsole`) beside the shelves. In a small window the Schedule steps aside for it. |

**A mini shelf**, top to bottom: the draft's bar, the plot's bar (a segment for each plotline, in its colour, filling as its plotpoints are assigned), the title, then the series as dividers with their books' spines. Each part opens its own component at full size: a bar the Draft or the Plot, the title the project, a spine the book.

**An open shelf** has the two bars across the top, then one line: the title (it opens Project settings), the pen name, the arrangements, search, Undo, Redo, Save and Close. Under it is the stage with the tiles. When a part of the project's file could not be read, a line in the alert colour says so over the stage until it is closed (`.bkWarn`). In a narrow window the tools go on a second line, so the title and Close always show.

## The tiles

Five: **Project settings, Outline, Plot, Draft, Scratchpad**. They stand in columns; each is *hidden* (a square button in the left rail, `.bkRail`), *mini* or *max*.

- Dragging a tile's head moves it beside, above or below another; the arrow keys do the same. Lines between columns and tiles are dragged, or moved with the arrow keys.
- As many at max as fit: one that is made narrower than it can be at max becomes mini by itself, and max again when there is room. When a tile that is opened still has too little room, others are put away, the one last worked in last.
- **The whole shelf** gives one tile the stage; Restore puts the others back.
- Four arrangements, **Plotting, Outlining, Drafting, Reading**, and the writer's own (+ keeps the one on the screen).
- The last arrangement of each project is kept.

Mini is not a picture of the tile. It is the same component with less in it, and it still works: plotpoints are dragged from a mini Plot, a chapter is chosen in a mini Outline, the mini Draft is written in.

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
