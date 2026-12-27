# Typography

Two roles, both system fonts: there are no font files to load.

| Role | Family | Used for |
|---|---|---|
| Interface | `system-ui, -apple-system, 'Segoe UI', sans-serif` | everything you operate: labels, buttons, fields, tabs, tiles, headers |
| Writing | `Georgia, 'Times New Roman', serif` | what you write and read: chapter titles, the draft, the page to read, descriptions, a book's title on its cover |

The reset in `App.scss` names the interface family on every element, so a piece of text has it wherever it is drawn (until 2026-12-27 it named plain `sans-serif`, and the interface was in the browser's default face). Buttons, inputs and selects inherit the family (`font-family: inherit`); the app has no global button reset, so `:where(button)` in `writer/styles/_base.scss` zeroes them at no extra specificity.

## The scale

The scale is small: most of the app is 11 to 13px, and **11px is the floor**: nothing in the app is set smaller, whichever interface it is for (a test reads every stylesheet and fails on a smaller size). The sizes are CSS custom properties (`--text-small` 11, `--text-ui` 12, `--text-field` 13, `--text-title` 15, `--text-heading` 18, `--text-draft` 16, `--text-preview` 17, `--text-chapter` 22, `--text-display` 30 in `frontend/src/theme/_tokens.scss`), and a `font-size` in the Writer's stylesheets that is one of them is written as the token. All styles are in `tokens.json` (`type.groups`).

| Style | Size / line | Weight | Notes |
|---|---|---|---|
| label | 11 / 15 | 700 | uppercase, 1px tracking; section labels (`.bkLab`, `.wrLabel`), a row's number over its title, series labels on the shelf (there was a smaller `label-small`, 9px, under the floor) |
| button | 11 / 16 | 700 | `.bkBtn`, `.wrSmallBtn`, chips |
| ui | 12 / 17 | 400 | muted text, hints, rows |
| field | 13 / 18 | 400 | `.wrField`, titles in rows |
| level-title | 15 / 20 | 700 | an open shelf's title, the Schedule's, a level's header |
| console-title | 18 / 24 | 700 | uppercase, 1.5px; a console's title |
| writing-input / writing-note | 13 / 18 | 400 | serif; descriptions (`.bkSerif`), and words quoted from the draft in italic |
| banner-title | 18 / 23 | 400 | serif; a heading inside an editor (a plot preset's name in AUI) |
| chapter-title | 22 / 28 | 700 | serif; a chapter's title on paper (the Draft's page sets it at 26) |
| draft-text | 16 / 26 | 400 | serif; the draft, before its project says otherwise |
| preview-body | 17 / 28 | 400 | serif; a page to read, set by the project's draft formatting |
| preview-title | 30 / 36 | 700 | serif; a chapter's title on a page to read |

## Rules

- **Section marks are bold uppercase small text with tracking**: 9 to 12px, 700, 1px (1.5px for a console title). Little else is uppercase (a kind badge).
- **Weights**: 700 for labels, buttons and titles; 400 for everything else. Nothing is lighter.
- **Muted is a colour, not a size**: use `ink-muted` or `paper-muted`, which are held to 4.5:1. The old habit of lowering opacity for secondary text is kept only where the audit covers it (90% on a level, 88% for the page's muted text).
- **The draft's look is the project's**: font, size, bold or italic, alignment, line spacing, paragraph indent and spacing (the page's set-up, beside Read; a book can have its own in its form), applied as `--wr-pv-*` on the paper. The indent is measured in spaces, 0 to 16, each as wide as a space in the font; a new project has 6. Read's **Manuscript** look sets all that aside: Courier New 15, double spaced.
- **Numbers that line up** (the save time, counts in columns) use tabular numerals.
- **Vertical text** is for the shelf only, its spines and series labels (`writing-mode: vertical-rl`), and the Reader's page rails.
