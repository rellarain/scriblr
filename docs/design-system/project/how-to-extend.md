# How to extend it

Short recipes for the changes that come up. Each ends the same way: **regenerate, test, republish**.

```bash
cd scriblr/frontend
npm run design-system     # tokens.json, contrast.md, icons, previews, the bundle
npx vitest run            # includes the contrast audit and the design-system tests
```

## Add to a tile of the shelf

1. Find the tile's folder: `writer/bookcase/plot`, `outline`, `draft`, `scratch` or `settings`. A setting of the project is a section in `settings/SettingsTile.tsx`; one of the writer's is in `WriterSettings.tsx`, in the rail.
2. Draw it with the bookcase's classes: `.bkCard` and `.bkSec` for a block, `.bkBtn` (`--main` for the one to press first), `.bkIcon`, `.bkSeg`, `.bkChip`, `.bkField` round a plain field, `.bkTools` for a line of tools, `.bkLab` for a small heading. On a shelf the colours are the shelf's (`--bk-card`, `--bk-field`, `--bk-wash`); in the Schedule and the side consoles the same names are the theme's.
3. Make it work at every width a tile can have, from 240 up: no mini or max. Narrow, what stands side by side goes one under the other (container queries on `.bkTileBody`).
4. Everything that is dragged has keys.

## Add a tile to the shelf

A tile is an entry in the list in `bookcase/OpenShelf.tsx` (its id, title, icon and body, the same at every size), and in the first arrangement a new project has (`arrangements.ts`) if it belongs there. Think twice: every column keeps 240px at least (`TILE_MIN`, `columns.ts`), and five is what fits.

## Add a tile or a tab outside the Writer

- A console of the Reader, Learning or a side panel is a tile of `TileArea` (`SplitArea` on a level): `{ id, title, Icon, children }`, in a grid with a `gridId` so its layout is remembered, and a `defaultTree` if it should start somewhere other than even columns.
- A tab of one of Learning's levels is an entry in `learning/learningTabs.tsx` (`id`, `label`, `Icon`, `render`); it works at Mid and Max with nothing else to do.
- A card is a flat box one step deeper than the one it sits in (`--wr-fill-N` on a level or a shelf). Don't give it a radius or a shadow.

## Add a colour

1. A new **colour for something the user chooses** (a hue) needs nothing new: use `fillColorCss(hue)` for a panel, `themeColorCss(hue)` for a tint, `stripeColorCss(hue, tier)` for a row's stripe, and keep white on a level or a shelf.
2. A new **fixed colour** is a token: derive it in `theme/tokens.ts` / `theme.scss` from the zone (never from a fixed lightness), and register it with `@property` if it should fade between zones.
3. Every text on it is a **pair**: add it to `frontend/src/theme/contrastAudit.ts` (`paletteRatios` or `levelRatios`). The audit runs it over every hue in every zone; if it fails, fit the colour (`fitLightness` in `readable.ts`) rather than choosing a lightness by eye.
4. Add it to `scripts/design-system/colors.ts` so it is in `tokens.json` for all four zones, with a usage note.

## Add an icon

Draw it on the 24 grid, 1.8 stroke, round caps, no fill, and add it to `assets/icons/index.tsx` with `IconBase`. Use it at 14, 16 or 18. `npm run design-system` exports it to `assets/Icons`.

## Add a component to this system

1. Add a card to `frontend/src/designSystem/cardMeta.ts` (id, folder, title, group, summary, height) and to `cards.tsx` (its render, and the zones and views it opens with). The card runs the real component against `mockBackend.ts`; use real labels and lorem ipsum for what is inside. A card is drawn in the Writer's own frame (`main.wUI.wr`; the Writer's styles are scoped to `.wr`, so a part of the Writer drawn outside it comes out unstyled) unless it sets `frame: 'plain'`, for the pages that bring their own scope (the app shell, the Admin page); a view of a plain card can ask for the Writer's frame with `views[].frame`, as the Plot presets card's *+ Preset* does. A part of the bookcase is drawn inside `.bk`, on a shelf (`ShelfCardBody` in `cards.tsx`).
2. Write `components/<Name>/README.md`: what it is, its anatomy with class names, the tokens it uses, its states, what the consumer provides, and what not to do.
3. `npm run design-system` writes its `preview.html`. Open `docs/design-system/dev.html?card=<id>` to see it.

## Keeping it true

The generated files are never edited by hand; change the code and regenerate. `tokens.json`, `contrast.md`, the icons and the previews are compared with the code in `designSystem` tests, so a stale file fails the suite. The large generated bundle (`components/bundle.js`, `bundle.css`) is not committed: it is built when the system is published.
