# Character creator: the figure (the renderer)

**Version 1, slice C2** (2026-12-04): the character creator's library and its renderer. Writers pick a look from tiles and sliders (C3); the admin draws the parts (C4); this page is how any look is drawn. C2a brings the base body and the bare body's parts; the face and hair (C2b), clothes (C2c) and item pictures (C2d) join the starter set as they are drawn.

Code: `writer/characters/creator/` (`render.ts` the renderer, `figure.ts` the body and the skeleton, `geometry.ts` outlines and the shadow tone, `starterSet.ts` the starter set, `libraryStore.ts`, `CreatorArt.tsx`). The library is app-level at `/api/character-library` (`backend/app/storage/character_library_schema.py`, seeded from `backend/app/seed/character_library.json`, which `npm run creator-seed` writes from the starter set).

## The look

- **Flat**: every shape is one fill, no lines. A colour has its base and **one shadow tone** (`shade`, 15% darker, a little warmer), the portrait builder's.
- **The light comes from the upper left**: shadows lie on the right of the picture (the outer side of the right limbs, the inner side of the left ones, the right side of the torso and neck), as bands that taper off at their ends, never cut.
- **Front on**, in the figure's own units: x from 0 to 200 with the middle at 100, y down from the crown. The colours are the character's own (author data), so a figure is the same in every zone.

## How it draws

- **One base body** (the average adult standing, measured from the portrait builder's adult with the C1 prototype's proportions): the head's frame (it never stretches), the body below the chin, widths down the torso (shoulders, chest, bust, ribs, waist, belly, hips, crotch) and along each limb, the shoulder and hip joints, and the face's landmarks.
- **The sliders** stretch it: the age (the body below the chin is as many heads tall as the age says, and narrower for a child), the height (half a head either way), the build (each width by its own share) and the widths (neck, shoulders, waist, hips, thighs, calves, 0.7 to 1.3), and the chest.
- **A pose** swings each segment from hanging down (shoulder, elbow, wrist, hip, knee, ankle, each side), with a reach for one that comes toward the viewer; **an expression** moves face landmarks.
- **Parts** are shapes in a body area's frame (the head, the neck, the torso, or a limb segment from joint to joint): across (*u*, 1 its edge) and along (*v*). So a part follows the body when it stretches or moves. A paired part is drawn on both sides; a shape can be kept to the right or the left side (a shadow). A point can be **pinned** to another area (the torso's neck points to the neck, so the shoulders slider never moves them) or to a **landmark** (moved by the expression). Shapes are layered by `z`; a limb's shadows lie a half layer over its bases so the next segment's round end never covers them.
- **CreatorArt** draws a look as the whole figure or its **portrait crop** (a square on the head and shoulders), named for a screen reader or hidden beside a name.

## Rules

- The renderer is pure: the figure, the portrait, a tile and the character sheet all come from the same shapes.
- New starter parts are drawn in `starterSet.ts` (raise `SEED_VERSION`, run `npm run creator-seed`); the admin's own come with the editor (C4).
