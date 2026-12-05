# Designer: the character creator's parts (Admin > Designer > Parts)

The admin's editor of the character creator's library (WUI slice C4; the requirements are in `docs/requirements/wui-v1.md`, The character creator, and `aui-v1.md`). Writers pick from the parts as tiles in the [Characters](../Characters/README.md) console's Look section; the admin draws them here on **one grey base body** that the writers' sliders stretch and the poses move, so a part follows every body. The figure itself, the flat style and the renderer are on the [Character creator: the figure](../CharacterFigure/README.md) page.

Code: `admin/creator/` (`CreatorEditor.tsx`, `EditorStage.tsx`, `useCreatorEditor.ts`, `editorModel.ts`, `creatorEditor.scss`); the writers' tile of a part comes from `writer/characters/creator/tiles.ts`, which the writers' creator uses too. Storage: the starter set (`backend/app/seed/character_library.json`) with the admin's changes over it in `character-library-edits.json` in the app's data folder (backend `storage/character_library_store.py`): the parts and item pictures added or changed, and the ones taken out, as **published** (what writers draw with) and as a **draft** over that. Only the changes are kept, so a newer starter set from a later build comes in under them. The API is `/api/character-library` (GET: what writers draw with; GET `/editor`: the published library and the draft; PUT `/draft`; POST `/publish` and `/discard`, each with the parts and items to act on, or all of them).

## The page

`.crEd` is the Designer console's Parts tile, as the approved mockup has it (the board "Character creator · the parts library"): a bar on top, three columns, and the stage's tools and view at the bottom. Below 940px wide (the Admin panel beside the Writer) the three columns stack and the page scrolls.

- **Bar** (`.crEdBar`): the **Save cluster** (Undo, Redo, Save, autosave; Ctrl+Z and Ctrl+S work in the page), **Publish to writers** (the primary button: publishes the part open, disabled with the reason as its title while it is published as it is or has no shape yet), the title "Character creator · the parts library" and the part's state ("Blazer · changed · not published").
- **Library** (`.crEdTree`, a complementary region "Library"): **Search the library** (by name or id; the categories with a part found open); a **changes row** while something is not published ("3 changes not published", **Publish all**, **Put all back**); then the groups (Base body, Face, Hair, Clothes, Accessories), each with its categories as rows that open (a chevron, the name and how many parts) and **+** to make a new part in it. A part's row shows its name and, unless it is published as it is, a tag: **Draft** (never published) or **Changed** (in the accent). The part open is marked with the accent bar. **Taken out, not published** lists the published parts taken out, each with **Put back**.
- **Stage** (`.crEdStage`): the part on the base body (an image, "Blazer on the base body"). The base body is grey (`--crEd-body`, the ink mixed into the raised surface, and a step darker, `--crEd-body-shadow`, for its shadow tone); the part is in its own colours (the starter character's). Over them: the **widths** (dashed lines across the torso, the neck and each limb; Shoulders, Chest, Waist, Hips and Crotch named on the left), the **joints** (rings: shoulders, elbows, wrists, hips, knees, ankles) and the part's **points** (handles in the accent: hollow, filled where the point is pinned to another area, dimmed on the side a mirrored part copies). Clicking a shape of the part picks it (outlined in the accent); clicking elsewhere lets it go. With nothing open, a callout says how to start.
- **Part** (`.crEdPanel`, a complementary region "Part"), in sections:
  - the **name** (60 characters; typing is one step of undo) with its state tag; **Category** (grouped, "Clothes › Outer"); **Layer** (named layers in drawing order, from "Hair, behind the body" to "Hair, in front"; a part on another layer keeps it as "Layer 12.6"); **Duplicate**, **Take out** (asks in place: a draft is deleted, a published part stays for writers until that is published) and **Put back** for a changed part;
  - **Colour**: the **Colour slot** (skin, hair, eyes, lips, three clothes colours, accent, metal, and the fixed white and dark) and what writers pick it from ("Writers pick the colour from the clothes swatches; the shadow tone follows it.");
  - **Shadow**: the part's shadow shapes as chips (their names, else "Shadow 1"…); a chip picks the shape on the stage;
  - **Pinning**: **Follows** (the area the part is drawn in), the areas in words ("Torso, both arms"), and the pinned points by where they are pinned ("2 points → Neck");
  - **Check the fit**: the part on the starter character with a slim, a heavy and a child's body (the face's parts close up);
  - **Writers' tile**: the tile writers will see (the part on the starter character, cropped as the creator crops its category, on the default card tile) and which tab of the creator it is on. A part of the base body has no tile.
- **Tools and view** (`.crEdView`, a toolbar "Stage"): **Select** and **Mirror** (the part drawn on both sides, the left following the right; it is the part's `paired`), then **Show**: **Widths**, **Joints**, **Other parts** (the starter character wearing the part, faded around it), **Close up** (the part's own square; on by itself for a part of the head), and **Preview body** (Average, the writers' body presets, a child, an elderly body). The drawing tools (Draw, Points, Pin, Shadow) come with C4b and C4c.

## Saving and publishing

As the other admin pages: edits save to the **draft** by the shared autosave (`useAutosave`, off by default, so the Save button is in the bar). A part made the same as it is published again is no change. **Publish to writers** publishes the part open, **Publish all** every change, **Put back** forgets the changes to a part (or all of them); each saves what is waiting first. A publish has every open creator read the library again (`reloadCharacterLibrary`). Writers never see a draft.

## Tokens

Surfaces `surface-raised`, `ov-sink-1`, `ov-sink-2`, `ov-sink-3`, `hairline`; text `ink`, `ink-muted`; the admin accent (`accent`, `accent-hover`, ink `on-accent`) for Publish, the pressed tools, the state tags, the part open, the points and the picked shape; `alert` for faults and the take-out bar. The base body's grey is mixed from `ink` and `surface-raised`. A part's colours are data and appear only in the drawing.

## Don't

- Don't draw a part on a character: draw it on the grey base body, so it fits every body the sliders make.
- Don't give a part a fixed colour: give it a colour slot (only the eye whites and pupils are fixed), and let its shadow follow.
- Don't publish a part without a shape.
- Don't copy the starter set into the admin's file: keep only the changes, so a later starter set still comes in.
