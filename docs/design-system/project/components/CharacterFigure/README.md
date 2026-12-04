# Character creator: the figure (the renderer)

**Version 1, slice C2** (2026-12-04): the character creator's library and its renderer. Writers pick a look from tiles and sliders (C3); the admin draws the parts (C4); this page is how any look is drawn. C2a brought the base body and the bare body's parts, C2b the face and hair and the six poses; clothes (C2c) and item pictures (C2d) join the starter set as they are drawn.

Code: `writer/characters/creator/` (`render.ts` the renderer, `figure.ts` the body and the skeleton, `geometry.ts` outlines and the shadow tone, `starterSet.ts` the starter set, `starterFace.json` its face and hair, `libraryStore.ts`, `CreatorArt.tsx`). The library is app-level at `/api/character-library` (`backend/app/storage/character_library_schema.py`, seeded from `backend/app/seed/character_library.json`, which `npm run creator-seed` writes from the starter set).

## The look

- **Flat**: every shape is one fill, no lines. A colour has its base and **one shadow tone** (`shade`, 15% darker, a little warmer), the portrait builder's.
- **The light comes from the upper left**: shadows lie on the right of the picture (the outer side of the right limbs, the inner side of the left ones, the right side of the torso and neck), as bands that taper off at their ends, never cut.
- **Front on**, in the figure's own units: x from 0 to 200 with the middle at 100, y down from the crown. The colours are the character's own (author data), so a figure is the same in every zone.

## How it draws

- **One base body** (the average adult standing, measured from the portrait builder's adult with the C1 prototype's proportions): the head's frame (it never stretches), the body below the chin, widths down the torso (shoulders, chest, bust, ribs, waist, belly, hips, crotch) and along each limb, the shoulder and hip joints, and the face's landmarks.
- **The sliders** stretch it: the age (the body below the chin is as many heads tall as the age says, and narrower for a child), the height (half a head either way), the build (each width by its own share) and the widths (neck, shoulders, waist, hips, thighs, calves, 0.7 to 1.3), and the chest.
- **A pose** swings each segment from hanging down (shoulder, elbow, wrist, hip, knee, ankle, each side), with a reach for one that comes toward the viewer; **an expression** moves face landmarks.
- **Parts** are shapes in a body area's frame (the head, the neck, the torso, or a limb segment from joint to joint): across (*u*, 1 its edge) and along (*v*). So a part follows the body when it stretches or moves. A paired part is drawn on both sides; a shape can be kept to the right or the left side (a shadow). A point can be **pinned** to another area (the torso's neck points to the neck, so the shoulders slider never moves them) or to a **landmark** (moved by the expression). Shapes are layered by `z`; a limb's shadows lie a half layer over its bases so the next segment's round end never covers them.
- **A look with no part named** in a category draws the bare body and the first head shape, ears, eyes, brows, nose and mouth (a whole face); an empty list is a choice of none (no brows). Hair, facial hair and marks are drawn only when named.
- **CreatorArt** draws a look as the whole figure or its **portrait crop** (a square on the head and shoulders), named for a screen reader or hidden beside a name.

## The starter set's face, hair and poses (C2b)

- **Taken from the portrait builder**, whose look the user preferred: each of its options is drawn by the portrait's own code and turned into a part in the head's frame (`scripts/creator-seed/fromPortrait.ts`, `npm run creator-portrait`): 13 head shapes, 12 ears, 14 eyes, 12 brows, 14 noses, 13 mouths, 13 kinds of facial hair, 7 marks (freckles, a mole, a scar, forehead lines, crow's feet, lines under the eyes, smile lines) and 45 hairstyles (lengths from buzzed to the hip, the four textures, buns, tails, braids, locs, twists, cornrows and the shaved styles).
- **Colours to slots**: each colour the portrait draws goes to the slot it follows (skin, hair, eyes, lips) as its base or its one shadow (the portrait's several shades become the one); the white of the eye and the teeth are the white slot, the pupils and lashes the dark one; the brows are the hair's shadow; a faint wash over the skin (stubble) and the scalp under buzzed or shaved hair are the skin's shadow; the portrait's highlights are left out, as the flat style has none.
- **Layers**: hair behind the body (1), the ears (19), the head (20), marks (21), brows (22), eyes (23), nose (24), beard (25), mouth (26), moustache (27), hair in front (30). The ears, eyes and brows are paired: drawn once and mirrored, except a shape that differs (the catch light keeps to the same side of each eye, as the light comes from the upper left).
- **Long hair** is drawn whole down the body, in the head's frame (it never stretches with the body).
- **The six poses** (standing, sitting, walking, arms crossed, hands on hips, pointing) are the C1 prototype's, as each segment's angle and reach. The eight expressions come with C5, with the landmark pins the eyes, brows and mouth need to follow them.

## Rules

- The renderer is pure: the figure, the portrait, a tile and the character sheet all come from the same shapes.
- New starter parts are drawn in `starterSet.ts` (raise `SEED_VERSION`, run `npm run creator-seed`); the admin's own come with the editor (C4).
