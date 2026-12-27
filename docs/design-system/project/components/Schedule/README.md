# Schedule

The global Schedule: one tile for planning and time, used in every interface in place of the separate calendars. A day, a week or a month, and the timeline of the plan, are always there together: one in focus, the other a narrow banner that scrolls and, clicked, comes into focus. The pledge meter stands between them. It is not in the Writer: it is under the top bar, where its own settings hold the writer's pledge and library, and the Writer's Project tab shows only what a project has today. The User UI's drawer and console have a lane for each role (GS10), the Reader's and Learning's their one (GS11), and the Office's Project Plan is its Timeline (GS12).

Code: `schedule/global/`: `ScheduleTile.tsx` (the tile), `DayGrid.tsx` and `MonthGrid.tsx` (the schedule), `FocusTimeline.tsx` and `timelineLayout.ts` (the timeline in focus), `BannerTimeline.tsx` (the timeline as the banner), `Meter.tsx`, `Creator.tsx` (what dragging across a stretch of time makes), `ItemFloat.tsx` (an item opened on the grid), `PhaseEditor.tsx`, `GoalBuilder.tsx`, `Rituals.tsx` (Plan today, Wrap up, Weekly review), `ScheduleReminder.tsx` (the top bar's reminder), `planEdits.ts` and `libraryEdits.ts` (pure changes to a plan and the library), `schedule.scss`; classes `.sg*`, rooted at `div.sg`. The rules of time are in `lib/schedule/` (dates, repeats, spans, pledge, goals, expected times, tracking). The Writer's pledge and library: `writer/bookcase/WriterSchedule.tsx`. What it does: `docs/requirements/schedule-v1.md`.

## Anatomy

| Part | Where | What |
|---|---|---|
| **Head** `.sgHead` | top | The view (Day, Week, Month), the days it shows, Today, the rituals (Plan today, Wrap up, Weekly review), the tile's settings and Help. |
| **Schedule** `.sgGrid`, `.sgMonth` | in focus | The days as columns with an **anytime area** (`.sgAny`) over the hours; a timed item is a block (`.sgBlk`) in its project's or phase's hue. The pledged hours are a step toward the ink (`--sg-pledged`). |
| **Timeline** `.sgTl` | in focus | Lanes grouped by project, each a row (a column in a tall tile): phases as bands (`.sgPh`) with their id at the start, milestones (`.sgMs`) as keyed marks, cards inside, the estimate as a dotted range (`.sgEst`), the past folded away, today a line (`.sgTlToday`). |
| **Banner** `.sgBnr` | out of focus | The other one, narrow: in a wide tile down the left, in a tall one across the top. The timeline's banner has the phases as bands with their cards and task squares (`.sgBnSq`, 12px); the schedule's has today's items and *Now and next*. |
| **Meter** `.sgMeter` | between | The week's time used against the pledge, by project. Its link opens the Schedule's settings, where the pledge is. |
| **Floats** `.sgFloat` | over the tile | An item, a card, a lane or a phase opened where it stands, with Escape to close: its steps to tick, this time of it done or skipped, how a routine is kept (streak, week, month, a heat grid), and **Keep in your library**. |

## Look

Flat and square on the theme's own surfaces: the tile on `--surface-raised`, its head on `--surface-raised-b`, inputs a recess (`--ov-sink-1`). Buttons, banner cards and squares have a 4px radius. What is chosen is the user's accent. An item is a level fill (its project's or its phase's hue) with white text. A strong mark (the meter's ends, a milestone) is `--sg-mark`: the ink stepped back into the surface, never the ink as a ground. A milestone that is reached, or a later round's, is `--sg-mark-soft` (the ink at 64%: its key still reads on it for every theme hue). What is **now** (this week's label, the month's tick) is the user's accent as a fill under its own ink (`sg-now`). In the timeline a fill that is stepped back into the surface (a fresh card, the head of a finished phase or of a later round) is the item's fill at 45% under the **zone's ink**, since it is light by day and dark by night; a loose card steps back only to 88% and keeps its white; a group's head is the fill a shade deeper. No text is under 11px.

**Emphasis** follows the zone ([colour zones](../../colour-zones.md), Emphasised and de-emphasised): the pledged hours, and a task square still to do, are emphasised (darker by Dawn and Day, lighter by Dusk and Night); the rest of the day, and a finished square, step back toward the surface. Every ink on these steps is in the [contrast audit](../../contrast.md) (*schedule/…*).

A round of a repeating phase that may not be needed (back to back, or until a goal) is **hatched**; a set number of rounds is solid.

## Behaviour

- The timeline's direction follows the tile: across in a wide one, down in a tall one. Ctrl and the wheel zoom it; the zoom and the folded groups are kept.
- Dragging on the timeline moves and resizes phases, moves items between phases, links a phase after a milestone and, sideways onto the next lane, shares a milestone. Every drag has keys (Alt and the arrows). A drag that would break the plan is refused in words, in a toast (`.sgToast`).
- Dragging across a stretch of a day opens the **creator**: the kind first, then a template from the library or something new; its project and phase default to the phase running then.
- A reminder before a timed item shows in the top bar, to the left of the Clock's toggle, with **Open** and a dismiss button.
- The plan is set up here only: *Show the plan*, with the writer's pledge and library in its settings, brings the timeline into focus, and the Schedule back if it was hidden.

## Don't

- Don't make a second calendar: an interface's times go on this tile, in a lane of their own.
- Don't draw a mark in the ink or in black or white: use `--sg-mark` or the accent.
- Don't colour words with the accent: on a light surface it is under 3:1. Fill with it and write in its ink.
- Don't put a level's white on a fill that is mixed into the surface past 88%: use the zone's ink on one at 45% or less.
- Don't show a scrollbar: the grid, the timeline and the banner scroll without one.
