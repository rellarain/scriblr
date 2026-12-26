# The Project tab

The left section's first tab. At rest it answers what to do now; what is only set up once is folded beneath. Formatting and export are beside Read ([Draft](../DraftPage/README.md)), the Setting levels on the Setting element ([Plot](../PlotTile/README.md)).

Code: `writer/desk/project/`: `ProjectTab.tsx`, `projectParts.tsx` (Details, Analytics, Delete), `projectTab.scss`; `bookcase/settings/Levels.tsx` and `parts.tsx`; the rules in `lib/desk/whatIsLeft.ts` and `lib/desk/measures.ts`.

## Anatomy

A card (`.bkSec`) is a card of the shelf with its name in small capitals.

- **Next**: the line left for next time (`.dkpNext`, in the serif; the same line as the Draft's status line), where the writing stopped, and **Continue** (the accent), which puts the caret back there.
- **What is left**: the scenes by how far they have come (`.dkpStatus`: the five status marks with their counts), then a line for each thing still open (`.dkpRow`: its number, what it is, a chevron). A line is a button that goes to what it counts: the Notes tab, the Outline tab, the words in the Draft, a chapter. Set-ups with no payoff and the chapters where a plotline is intended are listed under their line (`.dkpSub`).
- **Goal and pace**: one measure in large figures with a bar under it (`.dkpBar`, the accent on the inner fill): words against the book's goal while a scene is still to draft, scenes revised after. Under it the trend in a sentence, the usual pace and when the book would be done, and **Sittings**, a fold with the days something was done (`.dkpLog`). A switch at the right of the card's name hides every count.
- **Today**: what the Schedule has for this project today, by its time; the calendar button opens the Schedule in the top bar.
- **Folded beneath** (`.dkpFold`): Details, Levels, Analytics, History, Delete. A name in small capitals with a chevron is the button; what was left open stays open. Analytics and History widen the section over the Draft. History holds the **removed texts**, each put at the end of another text or deleted for good.

**A switch** (`.bkSwitch`) is for what is on or off at once. **A level in use** asks before it goes, says what its nodes hold and where that goes, and puts the focus on *Keep them*. **Deleting** is pressed twice.

## Words

The trend compares the last seven days with the seven before and never says what was missed: no streaks, no chains. A day away is not in the log.

## Don't

- Don't add a page of settings elsewhere: what is the project's is here, what is the writer's is in the rail.
- Don't count a day with no writing against the writer, or draw a chain that can break.
- Don't put a section here that only points somewhere else.
- Don't ask before something that Undo takes back.
