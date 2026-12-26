# Iconography

Every icon is a component in `frontend/src/assets/icons/index.tsx`, drawn by one base (`IconBase`) so they match: a **24 by 24 grid**, **stroke 1.8**, **round caps and joins**, **no fill**, in the current text colour (`stroke="currentColor"`). The same files are in `assets/Icons` as SVG (with a plain dark ink, because an image cannot inherit a colour).

## Sizes

| Size | Where |
|---|---|
| 14 | a tile's head and its tools, small buttons with words |
| 16 | buttons in a header, hearts in the popup, level toggles |
| 18 | the rails' buttons, a level's header tabs (a 30 to 32px button) |
| 21 | the default, when no size is given |
| 32 and up | only in this system's own pages |

An icon is never smaller than 13 (the grip) and never coloured on its own: it takes the text colour of the control it is in, so it reads at the same ratio (3:1 at least, per [contrast](contrast.md)). A toggled-on tab is the same icon on a darker wash, not a filled icon.

## The set

| Group | Icons |
|---|---|
| Writing | `book-face`, `pencil`, `outline` (boxes in boxes), `plot` (its levels, indented), `draft` (a quill), `revision` (stacked pages with a caret), `folder` (a project), `arc`, `sentence`, `page`, `pages`, `bookmark`, `reaction`, `flag`, `export`, `save`, `restore`, `pin` (a pushpin: a plotpoint pinned to a sentence), `split-paragraph`, `move-to`, `stamp` (the Maps console's Place a shape, and the admin's map Shapes) |
| Header tabs | `calendar`, `checkbox`, `bar-chart`, `list`, `clock`, `gear`, `help`, `info`, `layout-mini`, `layout-midi`, `layout-max`, `book-open` |
| Actions | `plus`, `close`, `search`, `trash`, `grip`, `swap`, `expand`, `chevron-right`, `chevron-down`, `chevron-left`, `check` |
| Time of day | `sunrise`, `sun`, `sunset`, `moon` |
| Showing and hiding | `eye`, `eye-closed` (a layer of a map, a book kept from the shelf). `eye-forward`, `eye-left` and `eye-right` were a plotpoint's awareness: they are in the set and not in use, since who knows of a plotpoint is two switches |
| People and shell | `user`, `people`, `team`, `building`, `library`, `briefcase`, `graduation-cap`, `shield`, `globe`, `lock`, `unlock`, `wrench`, `configuration`, `inbox`, `envelope`, `chat-bubbles`, `question` |
| Feedback pipeline | `toning`, `sorting`, `explicating`, `voting`, `integrating`, `frown`, `mixed-face`, `neutral-face`, `queue` |

## The six reaction hearts

A reaction on a sentence is one glyph per level, never a stack (`ReactionHeartIcon`, `kind` and `level`):

| Level | Like | Dislike |
|---|---|---|
| 1 | a heart outline | an outline with a crack down it |
| 2 | the outline, filled halfway | two outlined halves, broken apart |
| 3 | a filled heart | two filled halves, falling apart |

On a page to read, a heart stands in the left margin beside its sentence, in the page's like or dislike colour (`--bk-like`, `--bk-dislike`), fitted to read on it. In the popup the six are buttons in the ink, the chosen one on the user's accent.
