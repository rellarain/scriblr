# Tiles, split grid and dividers

Outside the Writer every console is **one global tile** on a split grid: All Interfaces, Learning's levels at Max, the Schedule console, the Reader's pages and the User, Admin and Helper panels. (An open shelf of the Writer has tiles of its own, in columns, with a mini and a max form: [Bookcase](../Bookcase/README.md).) The grid always fills its area exactly; you rearrange it by dragging, and every console has a **tab bar** with one icon per tile.

Code: `components/tiles/TileArea.tsx` (with the level's look, `writer/SplitArea.tsx`) on `splitTree.ts`, `tileDrop.ts`, `Divider.tsx`, `useSplitLayout.ts`, `TileTabBar.tsx`.

## Anatomy

- **Area** `.gtScroll` (`.wrSplit` on a level): a stage the size of its container; tiles and dividers are positioned from a **split tree** (rows and columns, tiles at the leaves).
- **Tile** `section.gtTile` (`.wrTabTile.wrSplitTile` on a level): a `level-fill-2` ground on a level, the raised surface elsewhere. A **title bar** `.gtTitle` (11px bold uppercase, 1px tracking, `level-fill-3`) holds a grip, the tile's icon at 14 and its name, the tile's own controls, then **Maximize** where a tile asks. There is **no Minimize button**: a tile is turned off and on in its rail. It is the **drag handle**. The **body** `.gtBody` scrolls on its own.
- **Rails** `.tileTabBar`: 30px icon buttons (24px in a title bar), one per tile, pressed while the tile is open (a pressed icon is filled with the user's own accent, `--user-accent`, with `--user-on-accent` ink, in a level too). A minimized tile is an icon here that is not pressed. There are two tiers: the **console tabs** of a panel or level (Settings and Help always among them, last, never in a tile rail) and the **tile tabs** of a console, which sit in the console tile's own title bar (`barHost`); a tile area always has a rail.
- **Gap** `.gtGap`: the dashed, accent-tinted slot a dragged tile would land in.
- **Divider** `.tileDivider` between two tiles: a 2px line, shown on hover and focus; row dividers resize columns, column dividers rows.
- **Spacing** 8px between tiles, nowhere else (`space-grid`). **The Admin consoles** are the one exception (the user, 2026-11-15): their tiles are **10px apart and 10px from the console's edge** (`TileArea`'s `gutter`, given by `consoleTile`), the console's body round them takes **the colour of its title bar**, so the console reads as one frame (`.gtBody--framed`), and **each tile in it is one colour**, its title bar the same as its body (`.gtTile--even`).

## Behaviour

Every tile has a **handle** along its top (10px high, the theme's title fill, with a **notch** in its middle: a 32 by 4 rounded bar, black, a white overlay while the handle is hovered or focused; `--handle-notch`, `--handle-notch-hover`), the one place it is dragged from (the user's word, 2026-12-20); its title bar under it does not drag. Drag a handle. The tile under the pointer is cut into nine zones:

| zone | drop |
|---|---|
| middle | the two tiles swap places |
| top, bottom (middle cells) | inserted above or below it, in its column |
| left, right (middle cells) | inserted left or right of it, in its row |
| a corner | a new row or column **across the whole grid** at the nearer outer edge, when the tile touches that edge; otherwise the edge cell beside it |
| a divider | wedged in as a new side there |
| the tab bar | minimized |

While dragging, the others **slide** (0.16s, none under reduced motion) to open the gap, and the dragged tile follows the pointer at full opacity; Escape puts everything back. Turn a tile off by un-pressing its icon in the rail or by dropping it on the rail; press its icon to restore it to its old slot, or drag the icon into the grid to put it where it is dropped; icons can be dragged to reorder where a console allows. Where there is no room nothing is offered. Below 400px the tiles stack in one column. The layout is remembered per console. There is **no keyboard shortcut for rearranging**: arrows move focus between title bars, and a focused divider is nudged with the arrow keys. See [interaction](../../interaction.md).

## Tokens

`level-fill-2`, `level-fill-3`, `level-ink`; a console sets `--gt-fill`, `--gt-title-fill`, `--gt-ink` and `--gt-accent` for its own colours. `space-grid`, `one-column-below`.

## You provide

`gridId` (the key the layout is remembered under), `tiles` (`id`, `title`, `Icon`, `children`; `bodyClassName` for a surface or flush body; `titleExtras`; `maximizable`; `help` and `settings` (SR4: a Help button and a gear in the title bar, each growing the title bar's band, `.gtBand`, under it in the title bar's colour, the body staying below; one at a time, pressed again or Escape folds it, the pressed one in the user's accent); `railless` for a tile its console turns on and off), `helpColumn` on the area (a side panel's consoles, the shell's round 3, PC3: `{ open, toggle }`; the Help button then opens the tile's help in the panel's column, pressed while it shows, and no band grows under the title bar), `bar` for the inline rail and `barHost` to put it in a title bar, and optionally `defaultTree`, a split tree to start from (`columnsTree(ids)` makes two alternating columns), and `minimized` / `onMinimizedChange`, `maximized` / `onMaximizedChange` when the console decides those itself, and `keepMounted` (the shell's interfaces, SR7): the tiles a maximized one hides stay mounted, hidden, so what is open in them stays as it was.

## Don't

- Don't make the whole tile draggable: it holds fields and text.
- Don't put padding on the area or gaps between tiles beyond `space-grid` (the Admin consoles' 10px gutter is the one exception, set through `gutter`); the grid is exact.
- Don't use it for a list: a tile is a panel of a screen, not a row.
- Don't add a keyboard way to rearrange tiles, or a second tile look: every console uses this one.
