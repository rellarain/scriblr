# Plotpoint tiles

A plotpoint is a value of a plot field: a beat of the story. It can be **placed as many times as the story needs**, on **a scene or a moment** only (once on each); each place is a **placement** that stands alone, and the plotpoint itself stays in its field. A placement is shown as a small tile **in its category, subcategory and cluster colours**, boxed inside the scene or moment it is on: in the Outline console's cards and in the Draft's page boxes. Review's Compare lists the plotpoints themselves as the same tiles.

Code: `writer/PlotpointTile.tsx`, `plotPlacement.ts` (the placements), `AwarenessEye.tsx`, `plotColors.ts`, `awareness.ts`; where they are dragged from: `PlotValueCard.tsx` (the Plot console) and `draft/PlotPane.tsx` (the Draft); where they land: `outline/OutlineCards.tsx`, `draft/DraftCards.tsx`, `draft/MomentDraft.tsx` (pins).

## Anatomy

`.wrPointTile`: a coloured ground (the category's, with its left edge as stacked 4px stripes, left to right: the category's accent colour, the subcategory's, the cluster's, one for each it sits in), an ink fitted to read on it, then:

- the **two heading lines of its value card** (`PlotValueHead.tsx`, see [LevelPanels](../LevelPanels/README.md)): **category › subcategory › cluster** along the top right (`.wrValuePlace`, small bold capitals at 11px in the subtle ink, ending in … when it does not fit), then the **plotline · fieldset · field** (`.wrValueHead`, 12px, the plotline in the tile's ink, the fieldset and field subtle), on both variants;
- the **title** in bold (13px) and the **description** (`.wrPointTileBody`, 11px, the tile's ink, line breaks kept; a reference's is its original's, then the plotline's own);
- tools at the top right, after the place: a **counter**, the **awareness eye** of this placement (on a moment only) and an **x** that takes this placement away (*Take this placement away*). A tile that opens something (Compare) gains a **ring** under the pointer, so the colour under its text stays the audited one;
- variants: `placed` (one placement, boxed inside a scene or moment card in the Outline and a scene or moment box in the Draft, `.wrCardPoints`: it drags to another scene or moment, which moves it, onto a sentence in the Draft, which pins it there, or back onto the Plot console's tree, which takes it away) and `margin` (the plotpoint itself, now only in Review's Compare list: with its counter and where it is placed: its first chapter in story order, "2 · Storm", with "and 1 more" when there are others, or "Not placed yet"; a click opens its plotline in the Plot console).

## Placing

- **From the Plot console**: an open plotline's value cards (and its choice fields' answers) drag by their grip onto a scene or moment card of the Outline console beside it, or onto a box of the Draft's page.
- **From the Draft's plot pane** (`.wrPlotPane`): the chapter's plotlines (its own and its book's), each a fold of its plotpoints (`.wrPanePoint`: a grip, the title, and where it is placed already: "Sc 2", "M 4 · pinned +1", "ch 7" or "—"). Dropped on a scene's or a moment's box it is placed there; dropped on a sentence it is **pinned** to that sentence (in the sentence's moment).
- **A drop target** is outlined with a 2px dashed accent while a plotpoint is over it (`.wrOutlineCard--plotOver`); a chapter, an act, an arc or a book takes none. A plotpoint is placed once on a node at most: dropping it where it already is does nothing.
- **Unplacing**: the x on a placed tile, or dragging the placement back onto the Plot console's tree (its rows ringed in the accent while it is over them, `.wrPlotNavRows--unplace`).
- **Pins**: a sentence with a pin is underlined in the accent on the Draft's page (`.wrSentPinned`); while a plotpoint is dragged, the sentence under the pointer lights in the page's highlight with the accent under it (`.wrSentOver`). The paragraph tools list a paragraph's pins ([Draft page](../DraftPage/README.md)). Older pins on a paragraph are on its first sentence.

Plotpoints placed on a chapter or an act before the four consoles (2026-12-10) moved to the first scene inside it (one was made where there was none). The plotpoint tray (the Plotpoints tile, *Still to place*, *Placed in the book*) was retired with them: a plotline's fields show what is placed (the counters, "unplaced / total" and **Show assigned**) and the plot pane says where each plotpoint is.

## Counters

How often a plotpoint is placed shows as an outlined pill (`.wrCount`, small bold text in the tile's own ink, so nothing about the contrast changes): **x3** on the value card in the plot editor and on the compare tile (not shown while it is placed nowhere; *Placed once* for one place), and added up as **x5** beside a field's "unplaced / total" count. A placement boxed in the Outline carries **2 of 3**, its place among the plotpoint's placements in story order, whenever there are several.

## Awareness

On a moment each placement has one of four states, by clicking its eye: **front-stage** (known to the audience and the characters), **back-stage**, **mid-stage**, **off-stage**. A plotpoint placed on two moments has two states. The state is a shade of the book's hue: saturated or desaturated, bright or dark. The shade is fitted so its text reads, in every zone.

## Tokens

`--wr-cat` and `--wr-sub` (the plot colours), `--wr-point-bg` and `--wr-point-ink` (awareness), `level-fill-*`, `ink`; on the Draft's page `frame-*` and `paper-ink` for the plot pane and the pins.

## Don't

- Don't recolour a tile by hand: it takes its category's hue.
- Don't use the eye for anything but awareness.
- Don't let the title wrap under the tools: it has `overflow-wrap: anywhere` and the tools stay top right.
- Don't make a chapter, an act or anything above them a drop target: only scenes and moments take a plotpoint.
