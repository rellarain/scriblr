# Level colours

Every level of the Writer, every series, book, arc and chapter, and every plot category has a colour. It is **a hue in degrees, 0 to 360** (0 and 360 are both red), stored as one number (`OutlineNode.themeHue`, `ProjectSettings.themeHue`, `PlotNode.hue`). Saturation and lightness are the zone's, so the same colour is paler by day and deeper at night; the saturation comes in **three tiers** (below). Code: `frontend/src/theme/bookColors.ts`, `assets/Interfaces/writer/levelHues.ts`; mirrored in `backend/app/storage/schema.py` (`MIN_LEVEL_HUE` 0, `MAX_LEVEL_HUE` 360, `HUE_SCHEME` 4).

(Earlier versions also stored a brightness, darker, base or lighter, in the same number. It is gone: the backend converts those colours to their hue once, on load.)

## Who takes which hue

| Level | Hue |
|---|---|
| Dash | the app theme's own colour |
| Project | its own, else the app theme's hue + 120, so the Dash and the Project read as different tints. Its shelf in the column beside the Dash is this colour too: **each project's shelf is its own project's colour**, not the open project's |
| Series | within **90** degrees of the project's hue; a series with no hue of its own shows the project's. Its section on a shelf is a darkened shade of it, and its card in the Outline console and in Compare's outline panel are tinted with it |
| Book | within **90** degrees of its series' hue (the project's outside any series); a book with no hue of its own shows its series' (the project's) |
| Arc | within **60** degrees of its book's |
| Chapter | within **30** degrees of its arc's (its book's outside an arc) |
| Plot category | within **90** degrees of the project's hue |
| Plot subcategory | within **60** degrees of its category's |
| Plot cluster | within **30** degrees of its subcategory's (its category's when it sits straight under one) |

These are the **defaults** (`HUE_RANGES` in `bookColors.ts`, also published as the `hue-range-*` tokens). A range is a **choice per node, shared by its siblings** (the nodes of its kind under the same parent) (30, 60, 90, 120, 180 or 360 degrees either side of its parent's hue, kept in the project as `hueRange`), never wider than its parent's own range; the project's parent is the app theme's own hue, and the account's theme hues have no parent, so they are the whole wheel, locked at 360. A range is a **rule**: a colour is held inside it when it, or the colour above it, or its own range, is changed, and a colour already outside its range stays as it is until then, shown on the nearest end of the slider. A node with a range of 180 or 360 is never moved by its parent. A node can **inherit**: it then stores no colour of its own, shows its parent's and follows it (a series, a book, an arc, a chapter, a plot category, subcategory or cluster, and the project, which follows the app theme's hue); a node with a range of 360 cannot. A new series, arc or chapter takes a hue in its range, spread away from its siblings'; a **new book starts at the hue it is measured from** (its series', else the project's), a **new plot category at the project's**, and a new subcategory or cluster inherits. A series saved before series had colours has none: it shows the project's until one is chosen. Changing a parent pulls what is under it back inside its range, and nothing elsewhere.

The hue slider is **one row**: an Inherit toggle (a square in the parent's hue), a chip with the hue's degrees, the track (the whole wheel from 0 to 360, or the range either side of the parent's hue) and a range button (`HueSlider`, [the preview](components/HueSlider/README.md)).

## Saturation tiers

A tree's colours get louder the deeper they go. The tier is a factor of the zone's saturation (`SAT_QUIET` 0.5, `SAT_MIDDLE` 0.75, `SAT_LOUD` 1 in `bookColors.ts`):

| Tier | Plot tree | Outline |
|---|---|---|
| quiet, 0.5 | category (surface and stripe) | series (its shelf section, its card's tint and stripe) |
| middle, 0.75 | subcategory (fill and stripe) | book (spine and its cover on the shelf, card stripe) |
| loud, 1 | cluster (fill and stripe) | arc, chapter and everything under them |

The project and the Dash stay at the zone's own saturation. A fill's lightness cap (`fillCap`) holds white text readable at every tier in every zone, and the contrast audit takes the worst of the three.

## From a hue to a panel

A level is a **flat fill**: the hue at the accent's saturation times 0.62 (a little less loud), 8 points deeper than the accent's lightness, and **held dark enough that white text reads on it** (`fillCap` in `bookColors.ts`, worked out from every white text a level carries, in `levelContrast.ts`: its title, the nested shades, muted text at 90%, the header button's wash, the Outline's page and label, and the arc tab the four consoles retired: see [known-drift](known-drift.md)). Yellows and greens come out darker than blues and reds: the cap is lower where a hue is brighter at the same lightness. Token: `level-fill-<hue>`.

Text on a level is **always white** (`--on-accent: #fff` is set by `LevelPanel`, whatever the zone's own on-accent). What sits inside steps one shade deeper each time: `level-fill-1` to `-4` are the fill mixed with 10, 20, 30 and 40% black, ending in light inputs (`level-input`, near-white in the theme hue, with `level-input-ink`). A control on a level is lifted by a wash of the level's ink: `level-wash-lo` 10%, `level-wash` 16%, `level-wash-hi` 28% (hover), a rule is `level-line` 18%, and the softer ink for tab labels and markers is `level-ink-soft` 92%; the Writer's CSS defines them on `.wrLevel` from `--on-accent`. The Draft's page and Review's formatted copy are paper, not a fill.

## Scope

Everything inside a book is re-tinted for it: `BookScope` re-derives the theme tokens with the book's hue for both the theme and the accent (a book has the one colour), so surfaces, buttons, highlights and the paper take it, and the readability fitting runs for that hue. Inside the project's consoles a chosen chapter's outline, the Draft's page and the formatted copy are scoped to their book; the rest of the project to the project's colour; the Dash is the app theme.

## Where a hue shows up

- the level panel's fill, and its header;
- a book's **spine** and its cover on the shelf (`--wr-spine`, the same fill);
- a card's left stripe (7px; `--wr-node-color` on the Outline console's cards, `--wr-node-accent` on a 6px tag): the accent colour at the node's hue, lifted 12 points and never under 72% lightness (`stripeColorCss`), so it reads on the level's dark page in every zone (3:1, audited as "Card stripe"); on the series, book, arc and chapter cards of the Outline, and the tags of the titles above a chapter in the Settings column's Draft section;
- the child rows of a plot editor and a node's linked nodes (`PlotNodeChip`): each in **its own node's** colours (the same surfaces and ink as a parent chip, below), not the card's it sits in;
- a plotpoint's category and subcategory colours (`plotColors.ts`): a category is the theme's colour at its hue with the zone's ink on it (its row in the plot contents, `--wr-cat-fill`, is the level fill of its hue at the quietest tier with white on it, as a subcategory's or cluster's row is), a subcategory's or cluster's surface (`--wr-sub-fill`, `--wr-cluster-fill`) is the level fill of its hue with white on it, and the left edge of what is under it (`--wr-edge`) is **stripes stacked side by side, 4px each, left to right in the order of the tree**: the category's accent colour, the subcategory's, the cluster's (one for each it has; no gradient); and a plotpoint's awareness shade (`awareness.ts`), which is fitted to read too.
