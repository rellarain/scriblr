# Project settings

Everything about a project on one page, in its tile: Details, Outline levels, Setting levels, Plan, Draft formatting, Time systems (a pointer), Analytics, History, Export, Delete. The same at every width: side-by-side sections go one under the other when it is narrow.

Code: `writer/bookcase/settings/`: `SettingsTile.tsx` (the page), `Levels.tsx`, `SettingLevels.tsx`, `parts.tsx`, `settings.scss`.

**Setting levels** (ST3): the ten levels of the Setting element, dimensional down to interior, each a switch (a level a place is at is locked on: `LockIcon`), its name, how many places are at it (or what it holds), and a **swatch** of the colour a new place of it starts with (`.bkSwatch`, the level fill at the quietest tier), which opens a hue slider with Inherit (the level's usual hue). Places to sort is gone: the upgrade to file version 14 links every name to a place. (`Plan.tsx` and `Passes.tsx` are the plan as it was, shown only while the global Schedule is switched off.)

## Anatomy

A section (`.bkSec`) is a card of the shelf with its name in small capitals and, at the right of it, the button that adds to it. Things that open do so where they stand: a full-width row (`.bkOpener`, `.bkPhase`) over a recess with its form (`.bkDetails`). Escape closes it.

- **A switch** (`.bkSwitch`) is for what is on or off at once: the outline's levels. Off, it is a recess with an outline; on, the user's accent. A level that is always there has a lock in its place.
- **A level in use** asks before it goes, says what its nodes hold and where that goes, and puts the focus on *Keep them*.
- **The plan** is set up on the [Schedule](../Schedule/README.md)'s timeline: its phases, milestones, word goals and pace, measured goals, lanes and repeats. Here it is one short section, with **Show the plan**, which brings the timeline into focus.
- **Time systems** (ST9) are on the Timeline element now ([Plot](../PlotTile/README.md), Time): one line says so, and **Open the time systems** (the calendar icon) shows the Plot tile with the Timeline element on its Time systems tab.
- **Deleting** is pressed twice: the button becomes what it will do (*Delete it, keep its items*).

Analytics and History are drawn when they are scrolled to.

## Don't

- Don't add a page of settings elsewhere: what is the project's is here, what is the writer's is in the rail.
- Don't ask before something that Undo takes back.
