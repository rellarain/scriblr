# Buttons, inputs and alerts

The small controls of the Writer. They sit inside a level (white text on the level's fill) or on the paper (dark ink on the sheet), and follow it.

Code: `writer/styles/` (`.wrSmallBtn`, `.wrChip`, `.wrField` and `.wrError` in `_shared.scss`; `.wrTabBtn` in `_level-tabs.scss`; `.wrSegmented` in `_levels.scss`; `.wrIconBtn`, `.wrOutlineInput`), `components/SaveCluster.tsx`, `components/AutosaveToggle.tsx`, `writer/shared.tsx` (`DeleteControl`).

## Buttons

| Control | Class | Look |
|---|---|---|
| Small button | `.wrSmallBtn` | 11px bold, padding 4 / 10, a black wash at 30%; hover takes the accent's light shade |
| Accent button | `.wrSmallBtn--accent` | the accent fill with `on-accent` text |
| On paper | `.wrSmallBtn--light` | a wash a step off the sheet, `paper-ink` |
| Icon button | `.wrIconBtn` | 28 x 28, icon 16 |
| Tab | `.wrTabBtn` | 30 x 30, icon 18; pressed = a darker wash |
| Segmented | `.wrSegmented` + `.wrSegBtn` | two or three options on a recess (`--wr-field`); the selected one expands to show its name; hover deepens the recess (`ov-sink-1`) |
| Trash | `.wrTrashBtn` | a quiet 24 x 24 icon; on click, the question and *Confirm* / *Cancel* replace it |

Inside a level's body the buttons take `on-accent` text on `level-wash` (the ink at 16%, 28% on hover), except in a light tile inside it (the Plot console's), where a small button is the surface's own: the ink on a recess. A disabled control is 60% opaque.

## Inputs

`.wrField`: a black wash at 25%, 13px, padding 8 / 10, focus = a 1px inset accent. `::placeholder` is `ink-faint`. On a level the Outline's inputs are a **recess of the fill** (`level-input`, which is `ov-sink-2`, with `level-input-ink`, the level's white, and `level-input-hint` for the placeholder; never a light box: no background is black or white, [colour-zones](../../colour-zones.md)); on paper they are `paper-field` with `paper-ink`, a 1px `paper-line` and a 4px radius. A title input is serif, 13px. A chip (`.wrChip`) is a flat, square tag with an optional x.

## In the Schedule console

The app resets native form controls, so the console draws its own.

- **Tick** (`.wrSchedConsole input[type='checkbox']`): a 16px box outlined in the level's soft ink, filled with the level's ink and a tick in the card's colour when ticked; disabled = 40% opaque.
- **Day chips** (`DayChips`, `.wrSchedDays`): seven 28px circles, Monday first, M T W T F S S; a day that is on is filled with the level's ink. One stays on.
- **Repeat picker** (`RepeatPicker`, `.wrRepeat`): a segmented choice (Does not repeat, Every day, Weekdays, Weekly, Custom, After an interval; the first only for a shift, the last only for a routine) and under it only what the choice needs: the day chips for Weekly, "Every N days or weeks" for Custom, "Every N to M days, weeks or months" for After an interval, and an end date. Its fields are `.wrField`.
- **Choice chips** (`.wrChoice`): a choice of one among several words, as chips that wrap in a narrow panel (a change's scope, how a shift repeats); the chosen chip is the user's accent with its own ink (`--user-accent`, `--user-on-accent`). A short choice that always fits stays a joined segmented control (`.wrSchedSeg`).
- **Time range** (`TimeRange`, `.wrTimeRange`): two `.wrField` pickers of 10-minute times with the length beside them; moving the start moves the end with it.
- **Fold** (`.wrFold`): a row with a chevron, a name and its summary on the right, opening into its fields; the panel's less-used fields are folded.
- **Project colour** (`--wr-pc`): a project's hue at the facet colours' saturation and lightness (`FACET_COLOR`), drawn as a 4px inset edge or a dot beside the text, never behind it; it is audited with the facet lines (3:1 on the tile, every hue).
- **Priority flag** (`.wrPrio`): a flag drawn by shape (filled High, half-filled Medium, dashed Low, faint None); pressed it opens into the four choices as a small segmented control.

## Alerts and quiet text

- **Alert** `.wrError` / `.wrPageError`: the **alert colour as the ground**, text and a 1px inset outline in `on-alert`, 12px bold. Never red text on a coloured ground.
- **Muted** `.wrMuted` (12px), **hint** `.wrHint` (10px), **label** `.wrLabel`: the ink at 90%.

## Save, undo, redo and autosave

One rounded container (`.saveCluster`, `radius-button`) of 30 x 30 buttons: **Undo** (when something can be undone), **Redo** (after an Undo) and **Save**, with the **Autosave** toggle revealed under Save on hover, focus or a long press. Saved = a disabled Save (and, on hover, the time of the last save inside it, left of the icon: the only text); unsaved = Save in the accent colour; failed = Save ringed in the alert colour. With autosave on, a 4 x 24 vertical pill (`.autosavePill`) beside Save empties as the save approaches. No bubble, dot or state text. The container is a recess (`ov-sink-1`, the pill's track `ov-sink-2`) except on a level's header, where it is the level's wash (`level-wash-lo`, the track `level-wash`). (The book cover's and the chapter tile's Save went with the four consoles, 2026-12-10: the project's Save is its header's.) Behaviour: [interaction](../../interaction.md).

## Tokens

`accent`, `accent-hover`, `on-accent`, `alert`, `on-alert`, `ink`, `ink-faint`, `paper-field`, `paper-line`, `paper-ink`, `level-wash`.

## Don't

- Don't set a button's colour directly; take the level's.
- Don't use red for an error: the alert hue is the user's.
- Don't put an alert text in a colour other than `on-alert`.
