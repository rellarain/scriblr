# Outline cards

The Outline console is the project's outline as nested, editable cards: a **series** holds its books, a **book** its arcs and the chapters outside any arc, an **arc** its chapters. A chosen **chapter** opens into its outline, cards again: **acts** holding **scenes**, scenes holding **moments**. Each step is one shade deeper than the one it sits in and the last is an input, a recess of its card.

Code: `writer/outline/OutlineConsole.tsx` (the series, book, arc and chapter cards and their editors), `OutlineCards.tsx` (what a chapter holds), `SceneFields.tsx`, `PlotlinesSection.tsx`, `useOutlineOpen.ts`, `writer/useNodeDnd.tsx`, `lib/nodeKeys.ts`; classes `.wrProjCard` (`.wrProjSeries`, `.wrProjBook`, `.wrProjArc`, `.wrProjChapter`), `.wrOutlineEditor`, `.wrChapterOutline`, `.wrActCard`, `.wrSceneCard`, `.wrMomentCard`, `.wrOutlineCard`, `.wrDropGap`.

## Anatomy

The console is an editor's light surface in the ink. Its head (`.wrOutlineHead`, it stays in view) has **+ Series**, **+ Book** and four circles (`LevelDots`): three fold every series, book or arc at once (lit while any card of the level is open), and the fourth shows every card's synopsis under its counts.

| Card | Ground | Padding | Holds |
|---|---|---|---|
| Series `.wrProjSeries` | tinted in its own colour (`--wr-node-tint`, the series' quiet tier) | 12 / 14, the stripe's 4 more on the left | *Series 1* over its title, the pencil and the fold chevron; its counts (*2 books*); its editor (summary, colour, Delete: its books stay); its books and **+ Book** |
| Book `.wrProjBook` | raised (`--wr-card`) | 10 / 12 | the same head; its counts (chapters, words); its [editor](../BookCover/README.md); its arcs and chapters, **+ Arc** and **+ Chapter** |
| Arc `.wrProjArc` | a recess in its book (`ov-sink-1`) | 10 / 12 | the same head; its counts (*2 chapters*, words); its editor (summary, colour, Delete); its chapters and **+ Chapter** |
| Chapter `.wrProjChapter` | raised (`--wr-card`) | 10 / 12 | *Chapter 3* over its title, then **Open its outline** (a chevron) or, once chosen, the **pencil** that expands its editor, and **Write** (the quill: opens it in the Draft); its counts (acts, scenes, moments, words) |
| Act | `frame-3` | 12 | grip, fold chevron, ACT 1, a title input, its scenes; footer: **+ Scene**, word count, trash |
| Scene | `frame-4` | 10 / 12 | grip, chevron, SCENE 1, its **Location**, **Time** and **Action** fields, the plotpoints placed on it, **Items in this scene**, its moments; footer: **+ Moment**, word count, trash |
| Moment | `frame-5` | 8 / 10 | the grip centred down its left; a one-line preview of its synopsis (serif italic) with MOMENT 1 at the right, the synopsis input, the plotpoints placed on it; footer: word count, trash |

Every series, book, arc and chapter card has a 7px stripe of its colour down its left edge (`stripeColorCss`, lifted brighter so it reads on every ground), and a card inside another keeps 10px on its right and 17px on its left, so four levels deep still fit a narrow console. The top row (`.wrProjTop`) is two lines: the number in small capitals over the title (edited where it stands, `.wrProjInput`, a recess), with the grip at the left and the tools (`.wrProjActions`) at the right of the title's line. A pressed tool is a step deeper with the user's accent under it.

**The chosen chapter** (the Writer's one open chapter: the Draft and Review show it too) is ringed 2px in the user's accent (`.wrProjChapter--active`). Its pencil expands **its editor** above its outline (`.wrOutlineEditor`: the synopsis, the **Chapter colour**, its **Plotlines**, with the book's ringed and fixed, and Delete). Under that, **its outline** is its book's own panel (`.wrChapterOutline`, the book's level colour in white, as the Book level drew it): a card of the chapter's free draft with its words when it has text, then its acts as cards, and **+ Act** at the foot. Choosing a chapter anywhere (here, the Draft, Review) unfolds its book, arc and series and scrolls its card into view.

Every act, scene and moment card has a **word count** (the draft's), a quiet trash that asks first ("Delete Scene 2 and its 3 moments?"), a grip to drag it, and a footer. A scene that repeats the previous scene's place or time shows it faded, as inherited; a field with a value of its own is filled with the book's accent colour. A folded act or scene keeps a count of what it holds in its footer (a scene's with its items and the names in its draft to record, *3 moments · 1,240 words · 3 items · 1 to record*). An open scene card lists **Items in this scene** (see [Items](../Items/README.md), Near writing).

Only **scenes and moments** take a plotpoint ([Plotpoint tiles](../PlotpointTiles/README.md)): one dragged from an open plotline in the Plot console, or a placement from another card, is boxed inside the card it is let go on (`.wrCardPoints`). Chapters, acts and everything above them take none.

## States

Dragging: the card follows the pointer as it is (full opacity) and the gaps it can land in open (10px, accent tint); only the gaps its kind belongs in (a book into or out of a series, an arc into another book, a chapter into another arc or book, an act, scene or moment inside its chapter). A plotpoint (or one of its placements) being dragged onto a scene or moment outlines the target with a 2px dashed accent (`.wrOutlineCard--plotOver`). Folds are remembered per card: a series and an arc start open, a book folded until a chapter in it is chosen; adding inside a folded card opens it. A series', a book's or an arc's pencil opens its editor in place, one at a time.

## Keys

`lib/nodeKeys.ts`, as everywhere ([interaction](../../interaction.md)): Enter adds a sibling, Shift+Enter a child (a series a book, a book or an arc a chapter), Ctrl+Enter a sibling of the parent; in an empty card Backspace and Delete remove it.

## Tokens

`--wr-card`, `ov-sink-1`, `surface-side` and `ink` for the series, book, arc and chapter cards on the console's light surface; `level-fill-1..4` and `frame-1..5` under a chosen chapter; inputs `paper-field` or `level-input` (both recesses); text `ink`, `level-ink` / `paper-ink`; stripes the node's hue.

## Don't

- Don't let a card be wider than its parent's content: cards nest by padding.
- Don't give a card a radius or a shadow; depth is the step.
- Don't add a fifth level inside a chapter: moments are the writing unit.
- Don't make a chapter or an act take a plotpoint: only scenes and moments do.
