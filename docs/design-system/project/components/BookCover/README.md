# Book editor (the Outline console)

In the Outline console a book is one card among the project's series, books, arcs and chapters, and its pencil opens **the book's editor** in place, under its header: its synopsis, colour, time system, chapter and word goals, Plotlines, goals and deadlines with their timeline, draft stats, preview formatting and Delete. One editor is open at a time (a book's, a series', an arc's).

Code: `writer/outline/OutlineConsole.tsx` (the cards and `BookPanel`), `GoalField.tsx`, `PlotlinesSection.tsx`, `BookGoals.tsx` (with `lib/bookGoals.ts`), `DraftStats.tsx`, `BookSettings.tsx` (`PreviewFormatFields`), `BookPublish.tsx` (held back for WUI v2); styles `.wrOutlineConsole`, `.wrProjCard`, `.wrOutlineEditor`, `.wrOutlineFold` and `.wrPlotlines` in `writer/styles/_plot.scss`, `.wrBookGoals*` and `.wrBookTimeline*` in `_book-goals.scss`, `.wrDraftStats` in `_outline-level.scss`.

## Anatomy

- **The console** `.wrOutlineConsole`: an editor's light surface in the ink, the cards at most 960px wide. Its head (`.wrOutlineHead`) stays in view while the cards scroll under it: **+ Series** and **+ Book**, then the circles (`LevelDots`) that fold every series, book or arc at once and show every card's synopsis. See [Outline cards](../OutlineCards/README.md) for the cards themselves.
- **A book's card** `.wrProjCard.wrProjBook`: raised (`--wr-card`), with a 7px stripe of the book's colour down its left edge (`stripeColorCss`, the middle tier). Its top row (`.wrProjTop`): the grip, *Book 2* in small capitals (`.wrProjNumber`) over the title, edited where it stands (`.wrProjInput`, a recess), and its tools (`.wrProjActions`): the **pencil** (*Edit book 2*; pressed while the editor is open, a step deeper with the user's accent under it) and the **fold chevron**. Under them its counts (`.wrProjStats`: "14 chapters · 41,200 words"), its synopsis as text (`.wrOutlineSynopsis`) while the head's synopsis circle is lit and the editor is closed, the editor when it is open, and, unfolded, its arcs and chapters with **+ Arc** and **+ Chapter** (`.wrProjFoot`). A book starts folded; each card's fold is kept.
- **The editor** `.wrOutlineEditor` (a region, *Book 2: its editor*): a step deeper than the card (`ov-sink-1`), its parts stacked 10px apart:
  - **Synopsis** ("What is this book about?", as tall as its text) and the **Book colour** slider ([HueSlider](../HueSlider/README.md));
  - **Time system**, a select, only when the project has more than one (the systems and their links are in the project's Settings);
  - **Chapter target** and **Word goal** (`GoalField`, side by side in `.wrProjGoals`: the count now beside the name, the goal in the field, a bar along its foot);
  - **Plotlines** (below);
  - three folds (`.wrOutlineFold`, each a bold summary that opens it): **Goals and deadlines** (below), **Stats**, whose summary says what the book holds ("14 chapters · 41,200 words · 21 plotpoints placed") and which opens the draft stats (`DraftStats`, `.wrDraftStats`: the book's words and chapters against their goals, each with a bar, then each chapter's words against the project's chapter goal), and **Preview formatting** (`PreviewFormatFields`: font, size, bold and italic, alignment, line spacing, paragraph indent in spaces and paragraph spacing; what Review's formatted copy is set in);
  - **Delete** at the foot (`.wrOutlineEditorFoot`), which asks first: "Delete Book 2 and everything in it?".
- **Publish** (`BookPublish.tsx`) is held back for WUI v2 with the Reader (`features.ts`): see [Level panels](../LevelPanels/README.md), Publishing a book.

A book opened from its spine on a shelf opens unfolded, with its editor open. A series' and an arc's editors are shorter: the summary, the colour and Delete (a series' Delete keeps its books).

## Plotlines

A book's and a chapter's **Plotlines** (`PlotlinesSection.tsx`, `.wrPlotlines`): the plotlines that matter to it. Series and arcs take none. A book's are its chapters' too: in a chapter's section they are ringed with a dashed line, ticked and fixed, "from" the book. The head (`.wrPlotlinesHead`) has the label and three ways to show them (`.wrPlotlinesModes`, icon buttons, the choice kept per user; the chosen one a step deeper with the user's accent under it):

- **Chips** (`.wrPlChips`): the chosen plotlines' titles in a row, read only, each a recess with a 4px stripe of its plot colours at its left;
- **Cards** (`.wrPlCards`): the chosen plotlines nested under their place in the plot (element, category, subcategory, cluster), each a recess with its stripe, its title, its description and its keywords; two more buttons in the head (**Descriptions**, **Keywords**) hide or show the last two;
- **Choose plotlines** (`.wrPlPick`): the plot tree as folds, each counting its plotlines, with a tick box on each plotline; at most 320px tall, it scrolls.

With none chosen, the chips and the cards say "None chosen for this book yet: choose them with the pencil."

## Goals and deadlines

The **Goals and deadlines** fold holds the book's **goals** (`.wrBookGoals`): a panel of the level's deepest step (`--wr-fill-4`) in the level's ink, rules in its line, the pace on its wash:

- **The head**: "Goals" and the choice of the two ways (`.wrChoice`, `aria-pressed`): **Goals without dates** (the default) and **Deadlines**, the writer's per book.
- **The goals**: Word count, Chapters, Scenes and Moments, each a goal field (the count now beside its name, the goal, a bar); no number is no goal.
- **The pace** on the level's wash: "Your usual pace: 1,450 to 1,900 words and about 1 chapter a week, from your writing activity over the last 8 weeks" (the slower and the faster of the usual weeks: the lower and upper quartiles of the last eight weeks of the project's activity, net words drafted and nodes made); a goal left without two weeks of activity is named as having no pace yet.
- **Without dates**: the estimate in the serif at 22px, "About 6 to 8 months at your usual pace", and "The book would be done between late May and mid-July 2027. The timeline below follows these estimates." (the book is done when its last goal is; "Every goal is met" when they all are).
- **With deadlines**: a row for the book and one for each arc (`.wrBookGoalsDates`: its name, a date field and what the date asks): "No date"; a tag, **Within reach** (the user's accent, like a chosen button) or **Above your pace** (ringed in the ink), **Done** or **Past its date**; and "needs 1,575 words a week", "after Arc 2 · The Toll" when the arc before it has a later date than today, and for a date above the pace "; at your pace it ends late Feb to mid-Mar". The arcs take dates only with a word goal (an arc's share of it is its share of the book's chapters); without one the book is planned in its first outline goal.
- **The timeline** (`.wrBookTimeline`): a month scale (the year under the first month and each January), then a row for each arc (and the chapters outside an arc) one after another at the writer's pace, or one row for the book: done up to today and solid at the faster pace, hatched up to the slower (all in the user's accent, on the track's recess), a tall 2px mark at a date, a dashed line at today; a legend under it. Each row's text alternative says when it would be done and its date. (The project's Timeline of chapters in story order is another thing: it is in Review.)
- **Narrow** (the panel is its own container; under 440px): a date row puts its status on a line of its own, the row names take 76px, and every second month is left out (the year moves to the next month shown).

## Behaviour

The pencil opens and closes the editor; opening another card's editor closes this one. Adding (the keys, + Arc, + Chapter) unfolds the card it adds into, so the new card shows. Cards are reordered and moved by their grips (a book into or out of a series, an arc into another book, a chapter into another arc or book). See [interaction](../../interaction.md).

The book cover, the stack of page edges and the arc and chapter edge tabs that the Book level had were retired with the four consoles (2026-12-10): a book is a card here, and its chapters open in place (see [Outline cards](../OutlineCards/README.md)). The Reader's book keeps its own cover and edge tabs ([Reader](../Reader/README.md)).

## Tokens

`surface-side` and `ink` (the console), `--wr-card` (a book's card), `ov-sink-1` (the editor), `level-fill-1..4`, `level-ink`, `level-wash`, `level-line` (the goals panel), `--user-accent` (pressed tools, the bars, the tags, the timeline). The stripe is the book's hue.

## Don't

- Don't open two editors at once: one card's editor is open at a time.
- Don't give the editor a radius or a shadow; it is a step deeper than its card.
- Don't put plotlines on a series or an arc: only books and chapters take them.
