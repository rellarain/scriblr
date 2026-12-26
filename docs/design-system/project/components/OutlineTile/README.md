# The Outline tab

The left section's second tab: the structure and order the story is delivered in. It goes between books and chapters only; a chapter's acts, scenes and moments are in the [Draft](../DraftPage/README.md), as containers.

Code: `writer/desk/outline/`: `OutlineTab.tsx`, `ChapterCards.tsx`, `Grid.tsx`, `deskStatus.ts`, `UnitStatusMark.tsx`, `outlineTab.scss`; `writer/desk/guides/` (the guide's picker and markers); `bookcase/outline/`: `OutlineSpines.tsx`, `NodeForm.tsx`, `useOutlineDesk.ts`; `lib/wordGoals.ts`, `lib/desk/unitStatus.ts`, `lib/desk/guides.ts`.

## The spines `.bkStrip`

A series is a divider with its name down its side; its settings open beside it. A book is its [spine](../Shelf/README.md), as wide as its goal, and its cover when it is chosen. They are put in order by dragging or with the arrow keys, also into and out of a series. + Series and + Book are at the end.

## The list `.dkoList`

Under the spines, the chosen book: its name (it shows the whole book in the Draft), its words and goal, the **Grid** button and its editor's pencil; then its arcs as rows that fold, and its chapters.

- **A chapter's row** `.dkoRow`: its status mark, its number and title, a flag when it has an open note, its words, the cards button, the pencil and its grip. The row chosen has the accent at its left.
- **The status mark** (`UnitStatusMark`) is the desk's five: *empty, sketched, drafted, revised, done*. It is read from the work (a summary or a plotpoint; words; every note on it resolved), or said by hand in the editor until that is cleared.
- **Loose scenes** `.dkoLoose`: scenes written before they have a chapter, each with a button that puts it into one.
- **The guide** `.dkGuidePick`: one structure guide for the project, chosen under the book's name. Its beats are **markers** above the chapters they fall in (`.dkBeat`: a small label on a wash with an edge at its left; a stretch is underlined as well), by share of the book's words. They are only to look at.
- **Ticks**: while a plotline's editor is open in the Plot, every book, arc and chapter here has a checkbox for where it is relevant (`TickBox`: on, in part, off).

## Beside the list

The section widens over the Draft for one of three things, the list staying at its left:

- **A node's editor** `.dkoPane`: the form below, with the status and, for a book, an arc or a chapter, the Plot tab turned into ticks for the plotlines relevant to it.
- **A chapter's cards** `.dkCards`: its acts, scenes and moments as stacked and nested cards, one chapter at a time. A card is the container's head, the same as in the Draft, with no text.
- **The Grid** `.dkGrid`: the book's chapters down (a row unfolds to its scenes), its plotlines across. A cell where a plotline is intended has a ring (`.dkGridMeant`) until a plotpoint is there; a plotpoint the reader does not know is hollow. The guide has a column of its own.

## The form

The working title; the colour (series to chapters); the description (a chapter and above, and an act; a scene and a moment have a one-line **Summary**); then as the level has them:

- **Setting**: a scene has one place and one time. They are read on its chapter and its book as outlined chips, beside the ones those have of their own as filled chips (a chapter's and a book's own times each a chip with the selector in it, and **+ Time**). A time is given in the **time selector** ([Plot](../PlotTile/README.md), Time); **+ Place** opens the **place picker** (`PlacePicker.tsx`, `.bkPlacePicker`, on the shelf's inner fill, 320px tall at most): *Recent* (the places used nearest before it in its book) as chips, then a search box (`.bkPlaceFind`) and the **Tree | Level by level** segment; the tree's rows are place chips in their own colours with their level after the name (`.bkPlaceLevel`) and a chevron that folds them; level by level shows one place's places, each with a chevron that goes into it, under a trail of chips back up. A place it has already is dimmed (*Here already*).
- **Relevant plotlines**, each with an X, or a + where it is switched off. They are ticked in the Plot while this editor is open.
- **Who and what is here**, read from the plotpoints.
- **Word goal**: a chapter without one shows its book's estimate as the placeholder. When every chapter has its own, the book's is locked and is their sum.
- On a book: the number of chapters, its stats, and its page formatting. (A book no longer picks a calendar: every time carries its own, ST9.)

## Levels

Series, arcs, acts, scenes and moments are switched on where they are first used; the Project tab's Levels lists them and switches one off. Adding a first lower level under something written offers to cut its text into it (the splitter).

## Don't

- Don't list acts, scenes or moments here: they are the Draft's containers, and a chapter's cards.
- Don't make a guide's marker something to press or to fill.
- Don't show a setting that comes from below as if it could be changed: it has no X, and its tooltip says where it is from.
