# The shell, version 1: requirements

How every interface sits on the screen together: the top bar, the side rails, the centre and how one moves between them (see the [roadmap](../roadmap.md)). It replaces today's header switcher, the band under the header and the sidebar.

**Interview**: the shell round (2026-12-06), from the user's own drawing, the **12/6 Mockup** page of the *WUI Interface Design* canvas (ten boards), and six rounds of questions. The shell is built first, before the VUI, HUI and AUI rounds: a mockup, then slices (the roadmap's SH0 to SH4).

## The frame

| Part | Version 1 |
|---|---|
| **UUI bar** (across the top; its strip and drawer become views of the one Schedule, [`schedule-v1.md`](schedule-v1.md)) | The **Account card** on the left expands to reveal UUI (today's drawer). The **Clock** on the right is today's sky toggle (the time of day, the time and the date), with a **schedule toggle** in it that opens the **Schedule drawer** (the one Schedule console). Only one drawer is open at a time, never both. Along the bar's bottom edge, the **Schedule strip**: today's timeline, every role's blocks (writing, helper time, admin work, reading, learning) with now marked. |
| **HUI rail** and **AUI rail** | A rail of console buttons down each side. Always shown to whom it belongs (HUI to people with helper time, AUI to admins) and hidden otherwise, the centre taking its room. No on/off toggle: the header's switcher (Admin, Helper, Writer, Reader, Learning) and the band under the header go. **Each user picks the side** each rail is on. |
| **The centre** | One main interface at a time between the rails, or **All Interfaces** when none is selected. |

## All Interfaces

What the centre shows when no interface is selected: every interface the account's plan opens, **minimized**, each with a button that expands it. An interface the plan does not open is **hidden**.

| Minimized | Shows |
|---|---|
| WUI | the Writer Dashboard as a bar, then a card per project with its series dividers and book spines |
| RUI | the Reader Dashboard as a bar, then shelves per reader role (reader roles are explored in the RUI round) |
| LUI | the Desk's Continue and To review |
| VUI | news and the welcome |

An **expanded** interface fills the centre and has a **minimize button**, back to All Interfaces.

## Rails and panels

- **Meters**: a rail's tall buttons show live counts (HUI's Queue, AUI's Outbox and Inbox), as today's queue meter does.
- **Opening a console**: the active console's rail button grows into the console itself.
- **Sizes**: both panels resize by dragging, in **300 px columns**, and tiles in 300 px rows (in place of today's 400 px). The centre narrows; when the panels take all of it, it is covered.
- **Several consoles at once**: a panel wider than one column holds another open console in each extra column (click a second rail button and it opens beside the first).
- **Help**: a Help button in every console; no separate Help console.

## HUI's rail

Settings at the top (the queue and chat settings); the chat heads and **New chat**; the **Queue** meter; the **work and break meters** with the Break button (for everyone with helper time); the **Outbox** at the bottom. Helper time moves to the Clock's Schedule drawer.

## AUI's rail

| Console | Version 1 |
|---|---|
| **Outbox** (top, a meter) | The work the admin has **claimed or been assigned**: responding to feedback, completing cases for tasks, work orders for designers and instructors. |
| **Inbox** (a meter) | Work **no one has claimed yet** (feedback sent up from helpers, disputes, staff requests, escalated chats), and **completed** cases and orders to put into use (completed work orders, approved feedback to integrate into plans). Office › Desk's items move here and to the Outbox. |
| Office, Plan, Designer, Config | as today |
| Instructor | as today, with **Resources** (the help article and quiz builder) inside it |
| **Settings** (bottom) | The admin's own preferences (which cases notify them, their Inbox filters, the panel's default width), the rail's setup (which consoles show, in what order) and the rail's side. |

**Dashboard folds away**: its Notifications are UUI's, its Schedule (admin work) is the Clock's Schedule drawer. Claiming, assigning and work orders are designed in the AUI round; the shell moves today's pieces onto the new rail.

## Colours

The 12/6 Mockup's colours label its boxes only. **LUI, UUI and VUI** use the theme; **RUI and WUI** a mix of the theme and the project's own colours (as today); **AUI** accent 1; **HUI** accent 2, offered to every user and no longer called the admin accent.

**An interface's consoles sit inside its own colour** (the user, on the mockup): HUI's and AUI's rail, panel and consoles are all their accent, with no theme surfaces inside. The panel is the accent itself; a console, and what sits in it, are opaque steps deeper (as a Writer level steps its tiles: the fill mixed with 10, 20 and 30% black), held dark enough for light text in every zone; the open console's rail button takes the console's step and meets it across the rail's edge.

## Round 2 (2026-12-07): tiles, headers, rails

From the user's word ("the interfaces should have the same resizable and rearrangable functionality of consoles and tiles. the interface area shouldn't scroll, the minimized interfaces should scroll instead"; "move settings into the header of the tile/consoles, and clicking the settings button expands the settings button into an editor that causes the header band to expand"; "all the rails should be 40px"; "the title of a plot node should be an automatic, unremovable keyword"), a round of questions and the mockup on the WUI v1 canvas's page **Shell: tiles, headers, rails (12/7)** (eight boards), approved 2026-12-07. Slices SR1 to SR7 in the roadmap.

| Part | Round 2 |
|---|---|
| **Every rail 40 px** | The UUI bar is a **40 px row** (the account card on one line, the Clock 32 px tall) with the 10 px Schedule strip under it as before; HUI's and AUI's rails are **40 px wide** with 32 px buttons, an open console's button reaching 36 px across to its panel. |
| **The interfaces as tiles** | All Interfaces shows every interface in its minimized state and **fills the height under the header**: the centre never scrolls, each interface scrolls inside itself. The interfaces are **tiles**, as a console's are: dragged by the grip in the title bar beside, over or under another, resized by the dividers, the layout kept per user. Each has three states: **minimized** (its preview), **open here** (the whole interface in its tile, beside the others; several at once) and **maximized** (the centre to itself; the header shows a button for each interface to switch, **Restore** puts the layout back). A link to an interface (`/write`) opens it maximized. |
| **Settings and Help in the headers** | Every **Settings** and **Help** tab leaves its tab bar: a help button and a gear sit at the right end of the header (a level's, a console's, a tile's). Pressed, the **header band grows into the editor** and pushes what is under it down; pressed again, or Escape, it folds; one open at a time in a header. For the levels (the Dash's, the project's and the book's settings and help), for the consoles and tiles (the Schedule's settings; every console's Help), and for HUI and AUI: each panel gets a **header of its own** with help and the gear (HUI's Settings button and AUI's Settings at the rail's foot go); with no console open, the interface's **mark** at the top of its rail (H, A) opens the panel's header alone. |
| **A plot node's name is its first keyword** | Every plot node that has keywords (all but a plotpoint) shows its name as its **first keyword**: outlined in the ink, with no remove (and, since 2026-12-09, no lock on it); a rename renames it. It is shown, not stored, so it never falls out of step; the old name is not kept. |

## Round 3 (2026-12-09): Settings and Help as a column

From the user's word ("move the project tile in WUI into WUI Settings in the header. the settings tile should be one column wide, and expand in height along the right side of the console"), a round of questions and the mockup on the WUI v1 canvas's page **Shell: settings and help in a column (12/9)** (five boards), approved 2026-12-09. Slices SC1 to SC3 in the roadmap.

| Part | Round 3 |
|---|---|
| **Settings and Help as a column** | A level's gear (or help button) opens its Settings (or Help) as **one column, the full height of the level's body, along its right side**, in place of the band that grew under the header. The tiles **narrow beside it** (nothing goes under or over them); in a level too narrow for both, the column takes the body. Its title bar has the gear or help icon, what it is, and **Close**; the button again, Close or Escape folds it. **One at a time**: with Help open, the gear swaps it for Settings. On **every Writer level** (the Dashboard, the Shelf level, the Book level and the Draft level), in **Learning** and in the **Reader**. The User panel and HUI's and AUI's panels followed in the round's second part (below). |
| **The Shelf level's Project console in its Settings** | The Shelf level's **Project** tab goes (Plot and Outline stay). Its Settings holds, stacked in one scroll: the project's own settings first (**Time systems**), then the Project console's **Summary**, **Plan** and **Analytics**, and **Delete project** last. The Dashboard keeps its own Project tab (the account's, the projects' and the template's plans). |

### Round 3, part 2 (2026-12-09): the panels' Settings and Help as a column

From the user's word ("put the UUI, HUI and AUI settings in the column too"), a round of questions and the mockup on the WUI v1 canvas's page **Shell: the panels' settings and help in a column (12/9)** (five boards), approved 2026-12-09. Slices PC1 to PC3 in the roadmap.

| Part | Round 3, part 2 |
|---|---|
| **The User panel** | Its gear and Help open as the column along the right of the drawer, the full height under its title row, in place of the band; the consoles narrow beside it. Its Settings stack each console's (Dashboard, then Account). |
| **The Schedule console's gear** | The Writer's Schedule console (the Dashboard's Schedule tab, a project's schedule) opens its settings (the week, the facet colours, the planner, rest days) as the column along its right side, its tiles narrowing beside it. The Schedule drawer (the account's calendar on the Clock) has no settings of its own. |
| **HUI's and AUI's panels** | The panel's gear and Help open the column **inside the panel, always on its right**: it takes one of the panel's 300px columns and the consoles narrow into the rest; the panel keeps its size. In a panel one column wide it **covers the consoles** until it closes; with no console open it takes the panel. The header keeps Help and the gear; the band under it goes. |
| **A console's own Help** | The Help button in a Helper or Admin console's title bar opens that console's help in the panel's column (titled with the console's name), not in a band under the title bar; its button stays pressed while it shows. The panel's Help, its Settings and a console's Help share the one column: opening one swaps out the other. |

## Round 4 (2026-12-20): one interface at a time

From the user's word (pointing at the bar's interface buttons and the Writer's title bar: "remove these"), and two rounds of questions:

| Part | Round 4 |
|---|---|
| **One at a time** | "You can only have one open at a time (WUI, UUI, RUI, LUI, VUI, etc.)": *Open here* goes. An interface opened from its tile fills the centre on its own, at its address. |
| **Closing** | "Close out of the current interface to open another interface": each interface has a **close button of its own**, "nothing in the top bar, just the close button in the interface itself". It goes back to All Interfaces. |
| **The top bar** | The buttons for each interface go. |
| **The title bar** | The open interface has no title bar of the shell's (its grip, name, Minimize and Restore go). |
| **All Interfaces** | As before: the tiles, dragged and resized, each its preview, with an **Open** button. |
| **The User UI** | Stays a drawer from the account card, over whatever is open. |
| **Helper and Admin** | Their rails stay beside the open interface. |

## Left for later rounds

- The WUI levels redesigned (Plot and Outline at the Project level): `wui-v1.md`, The levels redesigned.
- Reader roles and their shelves: the RUI round.
- The Inbox and Outbox's cases (claiming, assigning, work orders): the AUI round.
