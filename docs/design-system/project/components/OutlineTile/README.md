# Outline: spines, rows and their forms

The Outline tile carries the books as spines along its top. A book chosen opens **the book outline** under them: rows for its arcs and chapters. A chapter chosen narrows it and opens **the chapter outline** beside it: rows for its acts, scenes and moments. In a narrow tile the chapter outline is under the book's, each scrolling on its own; narrower still, a row's numbers and tools go under its name. The tile is the same at every size: every row opens to change it.

Code: `writer/bookcase/outline/`: `OutlineTile.tsx`, `OutlineSpines.tsx`, `OutlineRow.tsx`, `NodeForm.tsx`, `chapterStatus.ts`, `settingsUp.ts`, `levels.ts`, `StatusMark.tsx`, `outline.scss`; `lib/wordGoals.ts`.

## The spines `.bkStrip`

A series is a divider with its name down its side; its settings open beside it. A book is its [spine](../Shelf/README.md), as wide as its goal, and its cover when it is chosen. They are put in order by dragging or with the arrow keys, also into and out of a series. + Series and + Book are at the end.

## A row `.bkORow`

One line: the fold, *Chapter 4* and its working title, its status ring, its words and goal, **+** for what can go in it, and its grip. Plotpoints assigned to it are chips under it. A row opens to its form where it stands (`.bkForm`).

**The status ring** fills as a chapter comes along: *idea, outlined, drafted, revised*. It is worked out (a plotpoint or a lower level; its word goal reached; every revision on it resolved since), or said by hand until that is cleared.

## The form

The working title; the colour (series to chapters); the description (a chapter and above, and an act: scenes and moments have a title only); then as the level has them:

- **Setting**: a scene has one place and one time. They are read on its chapter and its book as outlined chips, beside the ones those have of their own as filled chips (a chapter's and a book's own times each a chip with the selector in it, and **+ Time**). A time is given in the **time selector** ([Plot](../PlotTile/README.md), Time); **+ Place** opens the **place picker** (`PlacePicker.tsx`, `.bkPlacePicker`, on the shelf's inner fill, 320px tall at most): *Recent* (the places used nearest before it in its book) as chips, then a search box (`.bkPlaceFind`) and the **Tree | Level by level** segment; the tree's rows are place chips in their own colours with their level after the name (`.bkPlaceLevel`) and a chevron that folds them; level by level shows one place's places, each with a chevron that goes into it, under a trail of chips back up. A place it has already is dimmed (*Here already*).
- **Relevant plotlines**, each with an X, or a + where it is switched off.
- **Who and what is here**, read from the plotpoints.
- **Word goal**: a chapter without one shows its book's estimate as the placeholder. When every chapter has its own, the book's is locked and is their sum.
- On a book: the number of chapters, its stats, and its page formatting. (A book no longer picks a calendar: every time carries its own, ST9.)

## Levels

Series, arcs, acts, scenes and moments are switched on in Project settings. Only those in use are offered by a **+**. Adding a first lower level under something that is written in asks where to cut its text.

## Timeline

The view buttons over the tile (*Shelf*, *Timeline*) switch to the chapters as they happen (`shelf/TimelineTile.tsx`: story or reading order, a lane a book, flashbacks marked). Beside them, in the Timeline view, **The Timeline element** (the calendar icon) opens the Plot's Timeline on its lanes, where everything with a time is (ST10); its Scenes lane links back here.

## Don't

- Don't edit the text of a scene here, or the outline in the Draft.
- Don't show a setting that comes from below as if it could be changed: it has no X, and its tooltip says where it is from.
