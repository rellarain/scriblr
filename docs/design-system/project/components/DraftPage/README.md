# Draft: the page, its notes and reading it

The Draft tile is one page: whatever the Outline has chosen, written on paper in the book's own hue. A book shows its chapters under one another, each with its heading; a chapter shows a row for each act, scene and moment, with the text on the lowest level in use; until there is a book, the page is the project's own draft. The outline is never changed here.

Code: `writer/bookcase/draft/`: `DraftTile.tsx`, `pages.ts` (what is on the page), `DraftRow.tsx`, `DraftText.tsx`, `editor/` (ProseMirror on plain text), `spell/`, `Splitter.tsx`, `NotePop.tsx`, `ReadPage.tsx`, `MarkedText.tsx`, `Analysis.tsx`, `FindBar.tsx`, `draft.scss`; `lib/draftAnalysis.ts`; the texts and marks `DraftsProvider.tsx`, `useDrafts.ts`, `useMarks.ts`.

## The page `.bkPaper`, `.bkSheet`

Paper (`paper`, `paper-ink`) inside the shelf's tile, at most 760 wide, 1010 with the plot beside it. Rows are named in the sans, small and quiet; what is written is in the serif, in the book's own formatting (`--wr-pv-*`, from Project settings and the book's form).

- **A row** `.bkDRow`: its name (*Chapter 2*, *Act 1*, *Scene 3: The way down*), then its text `.bkProse`. An empty one says *Write here.* (drawn, not typed).
- **The plot beside it** `.bkDSide`: the row's relevant plotlines as chips, and its plotpoints, each in its plotline's colour with its assign square, its awareness eye on the lowest level, and where it is pinned. Beside the text at max; under it when the tile is under 660 wide; put away by its button.
- **Dots** `.bkDot` in the margin at the right, one for each pinned plotpoint, in its plotline's colour, ringed in the paper and in the ink.
- **The foot** `.bkDFoot`: what the page is, its words of its goal, and the words of this sitting.
- **Loose text** `.bkDLoose`: words that belong to no row (a chapter's draft from before it had scenes) stand first with the accent at their left: cut them into rows, or put them at the end of one.

## Writing

Text is plain: paragraphs, a heading (`# `), a quotation (`> `), a scene break (`***`). There is no bold, italic or link. **Enter** starts a paragraph with the project's indent, which Backspace does not take away; **Tab** goes to the next row, Shift+Tab back. Typed quotation marks and dashes become the printed ones (off in Project settings). A misspelled word has a wavy line in the alert colour, and a press on it offers what it might be, and *Add* for the project's dictionary; every plotline's title is in it already.

Tools, one line above the page: how it shows (Write, Book page, Manuscript, Read aloud), the paragraph's style, a scene break, notes on these words (Ctrl+M), cut into rows, the plot beside it, find and replace (Ctrl+F), only the page (Escape leaves it). At mini there is the page and its foot, and it is written on all the same.

**Cutting** (`.bkCut`): every gap between two paragraphs can be pressed to cut there; headings and scene breaks are suggested. It opens by itself when the first lower level is added under a written text, changes nothing until it is done, and can be put back.

## Notes on the words `.bkNotePop`

Highlight words, or press what is marked, and the popup shows what is there and adds to it: plotpoints pinned here, notes and revisions with a tick that resolves them, six hearts, and a box for a **note**, a **footnote** or a **revision** (Review, Add, Remove, Merge, Change, Simplify, Expand). A note is underlined in the accent on a wash of it (`.bkNoted`); a revision in the alert colour (`.bkFlagged`); a footnote is a raised number after its words. Marks move with the text as it is written; one whose words were deleted says so in the Scratchpad.

## Reading it `.bkRead`

**Book page** and **Manuscript** lay the same rows out as a reader or an editor gets them, on a day or a night page of its own (`.bkPaper--day`, `--night`: the audited page pairs, whatever the zone). Hearts stand in the left margin, notes and revisions at the right of the words, footnotes under their passage. A press on a sentence opens the notes on it; the up and down keys go from sentence to sentence, and Enter opens the one they are at. **Read aloud** speaks it in the computer's voice, at four speeds, with the sentence it is at on the page's highlight.

## Analysis `.bkAnalysis`

At the foot of the page, run when it is asked for and never by itself: reading level, the spread of sentence lengths, the share of dialogue, adverbs, filter words, words and phrases used often (a press marks them all on the page), and plotlines whose words are in the text but which are not on the chapter (accept, or not this one). It says when the text has changed since.

## Tokens

`paper`, `paper-ink`, `paper-ink2`, `paper-label`, `paper-line`, `paper-alert`; `page-day-*`, `page-night-*`; `accent`, `alert` (as washes under ink, and as lines); `ov-sink-1..2`; a plotpoint's own colour from `nodeLook`.

## Don't

- Don't change the outline here: rows are read from it.
- Don't put anything in the text that is not the writer's: marks, spelling and what is found are drawn over it.
- Don't run the analysis by itself, or praise and scold in it: it counts.
- Don't show the plot beside a page that is being read.
