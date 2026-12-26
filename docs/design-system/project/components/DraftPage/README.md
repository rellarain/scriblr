# The Draft: writing and reading

The centre section: the written text, and reading it as a reader would. It is one page of whatever the Outline has chosen, on paper in the book's own hue. **The outline is the container for the draft**: a chapter's acts, scenes and moments are nested containers, each with its head and its text inside.

Code: `writer/bookcase/draft/`: `DraftTile.tsx`, `pages.ts` (what is on the page), `DraftText.tsx`, `editor/` (ProseMirror on plain text), `spell/`, `Splitter.tsx`, `NotePop.tsx`, `ReadPage.tsx`; `writer/desk/draft/`: `Container.tsx`, `useTreeKeys.ts`, `DeskMenu.tsx`, `headPoints.tsx`, `StatusLine.tsx`, `Sitting.tsx`, `DeskRead.tsx`, `ReadCols.tsx`, `deskDraft.scss`, `deskRead.scss`; the rules in `lib/desk/` (`treeMoves.ts`, `inlineMarks.ts`, `recognise.ts`, `readPages.ts`).

## The page `.bkPaper`, `.bkSheet`

- **A container** `.dkc`: a head and what is in it. The head always has the fold arrow, the grip, the level and number with the **title** to type, the status mark and the words. Folded or shown from the **View** menu: the summary line, its plotpoints, place and time, and who is named. The text (`.bkProse`, in the serif) is inside the lowest level in use.
- **Plotpoints in a head** `.dkcPoint`: each in its plotline's colour; hollow when the reader does not know it. The **+** adds one, starting by picking its plotline from those assigned to the chapter.
- **Loose text** `.bkDLoose`: words that belong to no container stand first with the accent at their left: cut them into rows, or put them at the end of one.
- **The status line** `.dkFoot` under the page: where the caret is, its words and those of this sitting, the placeholders still to fill, a note to self, and **Next**, the line left for when the writer is back.

## Writing

Text is plain: paragraphs, a heading (`# `), a quotation (`> `), a scene break (`***`), and **bold** and *italic*, kept in the text as markup. Names of the plot are recognised in the text: underlined where their plotline is assigned, dotted with an offer to assign where it is not.

- **Keys** on a container: Enter a paragraph (in a blank node: remove it), Shift+Enter a new node after this one, Ctrl+Enter a new parent, Ctrl+Shift+Enter break it down a level at the caret, Backspace at the very start joins to the node above, Tab and Shift+Tab the next and the previous node, Alt+arrows move it, F2 its head. The grip's menu holds the same.
- **The menu on words** (`Menu` in `DeskMenu.tsx`, by right-click or Ctrl+.): Bold, Italic; Note; Pin a plotpoint; Mark as a placeholder, a set-up, a payoff, a reaction, a footnote; Make a character, a place, an item or a plotline. There is no bar over the words.
- **A placeholder** (Ctrl+K) is a box round its words, listed in Notes until it is filled.
- **Cutting** (`.bkCut`): every gap between two paragraphs can be pressed to cut there; headings and scene breaks are suggested. A text brought in opens here, cut at its chapter headings.
- **A sitting** (`Sitting.tsx`): a timer, with or without a prompt; Draft only hides what is drawn on the words; the tools and the status line dim while typing.

## Notes on the words `.bkNotePop`

Note in the menu opens one popup: what is noted there already, the seven flag types with Review chosen, a message that may be empty, and Add note. Footnote is the eighth choice and is text for the reader.

## Read `.dkRead`

The Draft's bar has **Write** and **Read**. Read, nothing can be typed: a sentence pressed is noted.

- **Real pages** `.dkLeaf`: the text set in pages of the size that is set up, one or two on show, turned by the buttons at their sides or the arrow keys, each with its running head and its number.
- **Looks**: Book (the page as it is set up), Manuscript, E-reader; another typeface; the night page. Read aloud is a switch.
- **Columns beside the page** (`.dkReadCol`): the page's set-up (size, margins, how a chapter opens, running heads and numbers, front and back pages), the **findings** (the analysis as a list: nothing is marked on the page, a finding goes to its sentence and can be made a note), and Export.

## Tokens

`paper`, `paper-ink`, `paper-ink2`, `paper-label`, `paper-line`, `paper-alert`; `page-day-*`, `page-night-*`; `accent`, `alert` (as washes under ink, and as lines); `ov-sink-1..2`; a plotpoint's own colour from `nodeLook`.

## Don't

- Don't put a bar of buttons over the words: what acts on them is in the menu.
- Don't put anything in the text that is not the writer's: marks, spelling and what is recognised are drawn over it.
- Don't let the text be changed in Read: the only thing to do there is note.
- Don't run the analysis by itself, or praise and scold in it: it counts.
