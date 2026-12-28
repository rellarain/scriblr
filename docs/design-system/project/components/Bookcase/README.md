# Bookcase and desk

The Writer is one screen: a **bookcase** holding a shelf for each project. Nothing is a page of its own. A project opens by its shelf growing until it fills the bookcase, and is then a **desk**: three sections that do not move. It closes by shrinking back among the others.

Code: `writer/bookcase/`: `Bookcase.tsx` and `frame.ts` (where everything stands), `MiniShelf.tsx`, `OpenShelf.tsx`, `Meters.tsx`, `WriterSettings.tsx`, `bookcase.scss` and `cards.scss` (cards, fields, rows). `writer/desk/`: `Desk.tsx` and `deskFrame.ts` (the three sections), `deskLayout.ts` and `useDeskState.ts` (each side's tab and width), `useStoppedAt.ts` (where the writing stopped), `desk.scss`; `desk/project/LookInside.tsx` and `BringIn.tsx`. The Schedule is not in the Writer: it is in the top bar ([Schedule](../Schedule/README.md)).

## Anatomy

| Part | Where | What it is |
|---|---|---|
| **A look inside** `.bkCase.bkLookCase` | left | The project pointed at (hovered, or focused by key), on that project's own fill: its title, books, chapters and scenes, then three cards: **Next** (the line left for next time, where the writing stopped, Continue), **What is left** (placeholders, loose scenes, open notes, set-ups with no payoff; each opens the project on the tab that has them) and **Goal and pace**. Bring in a text takes its place while its form is open. |
| **Shelves** `.bkShelf` | right, stacked | A mini shelf for each project, in the writer's own order (dragged by its handle along its top, or the up and down keys on it). The line between them and the look inside is dragged, or moved with the left and right keys. |
| **New project** `.bkNew` | under the shelves | A title, a template when there is one, **+ Project**, and **Bring in a text** (the import icon): a new project from words written elsewhere, pasted or read from a plain text file, opened in the splitter cut at its chapter headings. |
| **Side rail** `.bkSide` | far right, always | **Close Writer** first (back to All Interfaces: the Writer has no title bar of the shell's), then **Help** and **Writer settings** (the pen name, the writer's own structure guides, the project templates). Each opens as one column (`.bkConsole`) beside the shelves. |

**A mini shelf**, top to bottom: its handle, the draft's bar, the plot's bar (a segment for each plotline, in its colour, filling as its plotpoints are assigned), the title, the **Continue line** (`.bkMiniGo`: where the writing stopped, then the line left; it opens the project with the caret there), then the series as dividers with their books' spines. Each part opens the project on what it shows: a bar the Draft or the Plot tab, the title the project, a spine the book.

## The desk

**An open shelf** has one line across the top: the title (it opens the Project tab), the pen name, search, Undo, Redo, Save and Close (the **one** Save and Undo of the desk, R0 FX5: a character, an item or a map open in the Plot tab has no Save of its own, its waiting edits are saved by this one, and Undo and Redo act on it while the pointer or the focus was last in it, `lib/toolSaves.ts`, `ShelfSave.tsx`); **under it the two bars**, the draft's progress and the plot's plotlines. Under them, three sections:

| Section | Tabs | What is in it |
|---|---|---|
| **Left** `.dkSide--left` | Project, Outline | [The Project tab](../ProjectSettings/README.md) and [the Outline tab](../OutlineTile/README.md). |
| **Centre** `.dkDraft` | none | [The Draft](../DraftPage/README.md): written or read. |
| **Right** `.dkSide--right` | Plot, Notes | [The Plot and Notes tabs](../PlotTile/README.md). |

- A side's **tab strip** (`.dkTabs`, `role="tablist"`) is along its top, with the widen button at its end. The tab chosen and the side's width are kept for each project; the sections themselves do not move.
- A side's **inner edge** is dragged to make it wider or narrower (a separator, with the left and right keys).
- **An editor opens in its own section and widens it** over the Draft (`.dkSide--wide`): a node's editor, a chapter's cards and the Grid from the Outline; a plot entry's editor and its tools from the Plot; the Project tab's Analytics and History. With both sides wide the Draft gives way.
- **A narrow window** folds the sides to their tab strips (`.dkSide--strip`); a tab pressed slides its side over the Draft as a drawer (`.dkSide--drawer`).
- **Only the page** (in the Draft) is a sitting: the sides fold, the Writer's rail is a 4px edge (`.bkSide--edge`), and the shell's bar and rails step back.
- A project **opens where the writing stopped**: the last project, its page, the caret. A part asked for by a shelf (a bar, a spine, a line of What is left) opens on that part instead.

When a part of the project's file could not be read, a line in the alert colour says so above the desk until it is closed.

## Motion

One movement of 0.42 s, eased out and in (`--bk-move`): the shelf that opens goes to the bookcase's edges while the others slide past the right edge. A side widens and a drawer slides in 0.32 s (`--bk-slide`). What is in a shelf is laid out at the size it is going to, so nothing reflows on the way. Nothing eases while something is dragged (`.bkStill`). With *reduce motion* on, everything is where it is going at once.

## Colour

A shelf is its project's level fill in white ink, one step deeper for each thing inside it: `--wr-fill-1` the shelf, `-2` a section, `-3` its head and its cards (`--bk-card`), `-4` what is in a card (`--bk-inner`). Inputs are a recess (`--bk-field`). What floats or is pressed is a white wash (`--bk-wash`, `--bk-lift`). The look inside is on the same fills, in the hue of the project it shows. The side consoles are on the theme's own surfaces, in the ink.

Pressed, or first to press: the user's accent. A focus ring on a shelf is that accent lifted toward white (`--bk-ring`), so it reads on the fill. The alert colour has three forms on a shelf: a mark (`--bk-hot`), the ink on it (`--bk-on-hot`) and text (`--bk-hot-text`).

A draft's bar that passes its goal turns the alert colour and says so in its name.

## Keys

Every drag has keys: a shelf's grip, the line between the shelves and the look inside, a side's inner edge, a spine, a row's grip. Shelves that have slid away are out of reach of the keyboard and the pointer. `Ctrl+Shift+F` opens the search.

## Don't

- Don't give a part a page or a window of its own: it is a tab of a section, and its editor widens that section.
- Don't move the sections, or let a part be dragged out of its side.
- Don't put Help or Settings inside a shelf: they are the writer's, in the rail at the far right.
- Don't put the Schedule back beside the shelves: it is in the top bar, and the Project tab shows only today.
- Don't animate what is inside a shelf while the shelf moves.
- Don't use the older parts of the Writer on a shelf without `.bkEdit` or `.bkForm` around them: those give them the shelf's ink, fields and washes.
