# Items (the library of things that change hands)

**Back in version 1** (2026-12-04): the character creator's inventory brought Items back, improved (`wui-v1.md`, Items, slices I1 to I4). This page describes I1 and I2 (the items near writing); hand-overs and quick add (I3) and the names spotted in the draft (I4) join it as they are built, and item pictures come with the character creator's library (C2).

The **Items** console keeps the things of the story that pass from hand to hand: a sword, a letter, a ring, 30 silver coins. It is a tab of the Writer's **Project** level (after Characters, before History), with the bag icon. An item is a name, a **kind**, a description, notes and a colour; it may be **counted**; its **states** say how it is from a chapter or scene on; its **holdings** say who has it from when. It reuses the Characters console's page, list and panels (`characters.scss`); only what is its own is in `items.scss`.

Code: `writer/items/` (`ItemsConsole.tsx`, `CarriedItems.tsx`, `SceneItems.tsx`, `ChapterItems.tsx`, `PlaceItems.tsx`, `useItemWorld.ts`, `openItem.ts`, `itemModel.ts`, `itemKinds.ts`, `itemStore.ts`, `useItems.ts`, `items.scss`). Storage: the project's `items` section (`project.json`), one entry per item; the API is `/api/projects/{id}/items` (`GET ""` the list, `GET /all` every item whole, `POST ""`, `GET/PUT/DELETE /{id}`). The kinds are the admin's list at `/api/item-kinds` (the starting eight until the admin keeps one, slice C4). The preview runs against the pretend API in `designSystem/mockItems.ts`.

## Anatomy

`.charPage` holds a bar (the title and the **Save cluster**) and `.charSplit`: the **library** (`.charList`, 200px) and the open item's sheet (`.charSheet`) with four panels.

- **The library**: a choice of the point of the story to read it at (**Who has what at**: the end of the story, or a chapter or scene) and, when the items are of more than one kind, a kind to show (`.itemFilters`). Each item has its name and kind and, under them, who has it at that point (`.itemRowWho`): "Ada", "Ada and Bram", "Ada 18 · Bram 12", "Inside Satchel (Ada)", "Nobody known". A delete asks first; the plus makes a new item.
- **The item**: its name (saved when the field is left), a **kind** select from the admin's list (a kind the list has dropped stays, marked "no longer in the list"), **Counted** (no, one thing; yes, with an amount), a **colour** (the author's own, so it is drawn in its own colour), a description and notes.
- **States over the story** (`.charWide`): a state is a chapter or scene it starts at (or "From the start"), a few words (broken, mended, opened) and, if wanted, a colour of its own. It holds until the next. A line says the state at the end of the story.
- **Who has it** (`.charWide`): a line that says who has the item at the chosen point, and the holdings in book order. A holding names its **holder**: **characters** (one or more, together: chips with a cross to take one off, and *With…* to add one), **a place** (a vault, a shelf), **inside an item** (it goes wherever that item goes: the line reads "Inside Satchel (Ada)") or **nobody known** (lost, hidden, not made yet); the chapter or scene it starts at; a note; and, for a counted item, **how many** (`.itemAmount`). An item that is not counted has one holder at a time, the last holding that has started; a counted one keeps an amount for each set of holders, so it can be shared out, and an amount of 0 is none. A new holding starts at the point after the last one. A holder or a point that is gone from the project reads "A character who is gone", "An item that is gone" or "A part of the book that is gone" and can be changed.
- **Belongs to**: the generic two-way links (`WorldLinks`), to characters, places, plot nodes and chapters or scenes of the outline. A link is on both ends.

Edits save the way the Writer's do: the Save button, and autosave when the user has turned it on; typing in one field is one undo step.

## Near writing

An item is **in a scene** when a character tagged in the scene has it there (also inside something they carry), when it is kept at the scene's place (its own Location, else the one it takes from the scenes before it), or when one of its holdings starts at the scene (it changes hands there). Each list below opens the item here: **Open in Items** asks the Project level for its Items tab (`levels/levelNav.ts`, `requestTab`), the tile opens and the item waits there until the console has loaded; from another level the Project level comes up.

- **Outline**: an open scene card lists **Items in this scene** under its fields (`SceneItems`, `.itemNear`): the name (with how many, for a counted item) over who has it there. A folded scene card adds the count to its footer (*2 moments · 230 words · 3 items*).
- **Draft**: the page's **Items** tile (beside the draft) lists **Items in this chapter** (`ChapterItems`): who has each at the last scene it is in, and the scenes it is in (*Ada 18 · Bram 12 · Scenes 1, 2*); a chapter with no scenes is one scene. In the text, an item's **name** is marked with a 2px dotted line in the chapter's accent (`.wrItemName`, in the mirror under the text box). An item is named by its name (with or without *the*, *a* or *an*), by the name up to a *for*, *of*, *from*, *to*, *with*, a comma or a bracket (*Sealed letter* for *Sealed letter for the Harbourmaster*), in the singular or the plural, and by the last word of that (*letter*) when no other item has it (`nameKeys`, `findMentions`). A click on a name (or the arrow keys onto it; never typing) shows the item's **card** under it (`.wrItemCard`, the paper's frame with its ink, ringed by its line): its name, its kind and who has it in the moment's scene, **Open in Items**, and a cross; Escape closes it.
- **Characters**: under a character's **Story**, **Items they have had** (`CarriedItems`, `.itemCarried`) lists the items that character has held, alone or with others, from which chapter or scene and whether they still have them at the end (with how many, for a counted item); under one they still have, **what is inside it** then (`.itemCarriedInside`, *Letter · inside Satchel*).
- **Maps**: a place's panel lists **Items kept here** (`PlaceItems`) at the map's point of the story (the Journeys panel's *Where everyone is at*; the end of the story when none is chosen), with since when or what they are inside; on the canvas, a **badge** at the top right corner of each place says how many items are kept there then (the ink of the map's style on its halo, `drawItemCounts`).

## Elsewhere

- The link pickers of characters, places and plot nodes offer items too, and chapters and scenes (`item:<id>`, `scene:<outline node id>` refs).
- Deleting a character takes them off every holding: one they shared stays with the others, one they held alone is with nobody known. Deleting an item leaves what was inside it with nobody known, and removes its links.

## Rules

- Icon buttons only (with `aria-label` and a `title`); no text under 11px; theme tokens only. The colours of an item and its states are the one colour that is the author's data.
- A holding and a state are only data (holder refs, a point id, a note, an amount; a point id, words, a colour): who has what, what is inside what and how an item is at a point are worked out by `itemModel.ts`, never stored.
