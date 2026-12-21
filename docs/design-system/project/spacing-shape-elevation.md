# Spacing, shape and elevation

The Writer is **flat and square**. Depth is a step in colour, not a shadow; panels stand beside each other with a small gap. Code: `writer/bookcase/bookcase.scss`, `writer/styles/_flat.scss`, `components/tiles/` for the split grid.

## Shape

- **No radius on a surface or a field** (`radius-none`): shelves, levels, tiles (the tile grid, its minimised rail and its console too), tabs, cards, notes, project cards, the Theme panel (its hue swatches and cards are the exception: rounded at `radius-button`), the helper and admin screens' cards, fields and counts, **chips** (the tag with an x, the chip add box) and every field on a level. The level and card rules set `border-radius: 0` after their own, so a stray rounded rule does not leak through.
- **Buttons keep their small radius** where they have one (`radius-button`, 4px; the Theme panel's are 6px): `.bkBtn` on a shelf, the app's header, a tile's title button. On a level the **header tab buttons, the tab bar that holds them, and the Undo, Redo and Save buttons with the container that holds them** are rounded (`radius-button`); the other small, icon and toggle buttons on a level are square (`radius-none`).
- **Rounded only where it reads as a control on paper**: inputs and buttons on the sheet and the segmented switch (`radius-input`, 4px), the toggle switch and its knob.
- A pin's dot in the Draft's margin and a chapter's status ring are round: they are marks, not surfaces. A book's cover has a 3px right corner.

## Depth

A shelf is a flat fill. What sits inside steps one shade deeper each time: the shelf is `level-fill-1` (the fill mixed with 10% black), a tile `level-fill-2`, a tile's head and a card `level-fill-3`, what is in a card `level-fill-4`. One of Learning's levels does the same. The last step is an **input**, a recess (`ov-sink-2` on a shelf, `paper-field` on the paper).

Borders are mostly **inset shadows or 1px lines in a token colour**, not drawn borders: a tile's, card's or note's edge is `hairline` (a card is `surface-raised`, one flat colour, with that hairline where it would otherwise merge with its ground); a card on paper has a 1px `paper-line`; a row of the Outline and the Plot has a left stripe in its own colour, drawn as an inset shadow. Focus is `outline: 2px solid` in the accent's light shade, offset inside the control.

Shadows are few (`tokens.json`, `shadow-*`) and are for what floats over content or stands in front of it: a popup on a shelf (`.bkPop`), what is being dragged, the time popover. (`shadow-tab`, `shadow-tab-raised` and `shadow-cover` are left from edge tabs and a book cover that are gone.) They are black at a fixed alpha, softened by 0.55 in a light zone (`--shade-k`). A card, a tile and a note have none.

## Dragged and disabled

A dragged card or tile is 70% opaque, a disabled control 60%. Text inside stays readable (the quiet-text floor is 80%, and a test holds it).

## Spacing

Gaps are small and come from a short list (`space-*`): 2, 4, 6, 8, 10, 12, 14, 18. They are CSS custom properties on `:root` (`--space-1` to `--space-7`, `--space-base`, `--space-grid`, `--tab-size`, `--radius-*` and the `--text-*` sizes, in `frontend/src/theme/_tokens.scss`), and a gap, padding or margin in the Writer's stylesheets that is one of the scale's values is written as the token (`gap: var(--space-3)`); a test keeps the file equal to `tokens.json` and fails on a literal. The 8 is `space-base`, the base unit; the split grid's gap, `space-grid`, is the same 8px under its own name. A value between the scale's steps (3, 5, 7 and 16px) was moved onto the nearest one (4, 6, 8 and 18px); the larger values (20px and up) are page margins and indents, not gaps, and are written as numbers.

| Where | Value |
|---|---|
| from the bookcase's edge (`EDGE`); between shelves (`SHELF_GAP`) | 6; 8 |
| between tiles, on a shelf (`TILE_GAP`) and on a split grid (`space-grid`) | 8 |
| an open shelf's two bars, its line of tools | 46, 40 |
| the Schedule beside a project, a side console | 258, 300 wide |
| one of Learning's levels: header, body, tile | min height 40 and padding 6 / 14, 8 / 12 / 12, 10 |
| a step in the plot tree | 12 |
| the paper page | padding 24 / 34, at most 760 wide (1010 with the plot beside it) |

## The split grid

Tiles on a split grid (`SplitArea`) always fill their area exactly: a tree of splits, tiles at the leaves, dividers between. Nothing is ragged and nothing is left over. A divider is a 2px line that shows on hover and is wide enough to grab; dropping a tile on it wedges the tile in as a new column or row. Below **400px** the tiles stack in one column. Layout is remembered per level.

## Breakpoints

The Writer answers to the width of the **element** it is in, not the window, because its tiles are resized by their neighbours. The widths that change a layout:

| Width | Of | What changes |
|---|---|---|
| 240px (`TILE_MIN`) | a column of tiles | the narrowest it is drawn; a shelf with no room for its columns at that puts the narrowest pair over one another |
| under 560px | the Plot or the Outline tile | its second part (the node, the chapter) goes under the first, each scrolling on its own |
| under 380px | the Outline tile | a row's numbers and tools go under its name |
| under 660px | the Draft tile | the plot beside a row goes under it |
| under 700px (`SLIM_UNDER`) | an open shelf | its tools go on a second line, so the title and Close always show |
| under 640px (`SHELF_NEEDS`) left for the shelf | the bookcase with a project open | the Schedule steps aside while Help or the writer's settings are open |
| under 760px | a page to read | the notes go under the passage they are on |
| under 660px | the Draft | the plot beside the text goes under each row |
| 200px to 60% | Learning's side column | the range its drag handle holds it in (`SIDE_MIN_W`, `SIDE_MAX_FRACTION`) |
| 160px to 40% | the cast list | the range its drag handle holds it in (`LIST_MIN_W`, `LIST_MAX_FRACTION`, never over 420px; 200px by default). Only a console of 860px and up has the list beside the page |
| under 400px | a split grid | the tiles stack in one column |

## Motion

Short and quiet. A shelf opens and closes over 0.42s (`--bk-move`), in one movement with the shelves that slide away; tiles slide in 0.32s (`--bk-slide`). The theme fades between palettes over 1s (off while a settings slider is dragged, and under `prefers-reduced-motion`). A spine on the Reader's shelf turns to its cover over 0.45s, a drop gap opens in 0.15s, a bar fills in 0.3s, a divider changes in 0.1s. Nothing bounces. Motion is dropped for `prefers-reduced-motion`, everywhere, by one rule in `style/base.css`.
