# Item pictures

**Version 1, slice C2d** (2026-12-04): the pictures of the things of the story (the Items library), drawn in the character creator's flat look and kept in its library. A writer picks an item's picture from tiles and its colour from swatches, like clothes (`wui-v1.md`, Items); the admin draws more in the creator's editor (C4). This page is the starter set Claude drew: the 22 pictures of the Items mockup (I0) and 13 common things of any story.

Code: `writer/characters/creator/` (`renderItem.ts` the renderer, `ItemArt.tsx`, `starterItems.json` the starter pictures, read by `starterSet.ts`). The drawings are in `scripts/creator-seed/itemArt.ts` as SVG path data on a 64-unit square; `npm run creator-items` turns them into the library's points (a stroke into a band with round ends, a ring with a hole into one outline round and back inside) and writes `starterItems.json`; `npm run creator-seed` puts them in the seed. The library serves them at `/api/character-library` (`items`).

## The look

- **Flat**, as the creator's figures: every shape one fill, no lines. A shape is **the item's colour** (the writer's, else the picture's first) or **a fixed colour** (a brass clasp, a red seal, the glass of a lantern), as its base or its **one shadow tone** (`shade`, 15% darker).
- **The light comes from the upper left**: the shadow lies on the right of each thing.
- **On a square**: x across and y down, 0 to 1; drawn at 64 units, so a picture is sharp from 20 to 132 pixels.
- The colours are the author's data, so a picture is the same in every zone.

## A picture

- **Its kind** is one of the admin's item kinds (weapon, tool, clothing, jewel, document, vehicle, treasure, other to start): an item of that kind is offered those tiles first.
- **Its colours** are the swatches a writer picks from, its own first: paper for a letter, leather for a satchel, metals for a key or a ring, woods for a staff.
- **ItemArt** draws it in a colour at a size, named for a screen reader or hidden beside a name.

## Sizes

132 for the open item, 52 for a state, 40 for a row of the library, 20 beside a name in a list or a holder.

## Rules

- The renderer is pure: the library, an item, its states and every list draw the same shapes.
- New starter pictures are drawn in `itemArt.ts` (run `npm run creator-items`, raise the starter set's `SEED_VERSION`, run `npm run creator-seed`); the admin's own come with the editor (C4).
