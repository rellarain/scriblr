# Project settings

Everything about a project on one page, in its tile: Details, Outline levels, Places to sort (only while there are any), Plan, Checklists, Routines, Goals, Schedule, Draft formatting, Time systems, Revision passes, Analytics, History, Export, Delete. The same at every width: side-by-side sections go one under the other when it is narrow.

Code: `writer/bookcase/settings/`: `SettingsTile.tsx` (the page), `Levels.tsx`, `PlacesToSort.tsx`, `Plan.tsx` with `phaseLines.ts`, `Passes.tsx`, `parts.tsx`, `settings.scss`.

## Anatomy

A section (`.bkSec`) is a card of the shelf with its name in small capitals and, at the right of it, the button that adds to it. Things that open do so where they stand: a full-width row (`.bkOpener`, `.bkPhase`) over a recess with its form (`.bkDetails`). Escape closes it.

- **A switch** (`.bkSwitch`) is for what is on or off at once: the outline's levels. Off, it is a recess with an outline; on, the user's accent. A level that is always there has a lock in its place.
- **A level in use** asks before it goes, says what its nodes hold and where that goes, and puts the focus on *Keep them*.
- **Phases** are bars along the days they cover together, with a line for today. The filled part is what is done on their checklists. What it says is under the bar, at the right: dates, and *1 of 3 done*.
- **Deleting** is pressed twice: the button becomes what it will do (*Delete it, keep its items*).

Analytics and History are drawn when they are scrolled to.

## Don't

- Don't add a page of settings elsewhere: what is the project's is here, what is the writer's is in the rail.
- Don't ask before something that Undo takes back.
