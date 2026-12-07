# The shell, version 1: requirements

How every interface sits on the screen together: the top bar, the side rails, the centre and how one moves between them (see the [roadmap](../roadmap.md)). It replaces today's header switcher, the band under the header and the sidebar.

**Interview**: the shell round (2026-12-06), from the user's own drawing, the **12/6 Mockup** page of the *WUI Interface Design* canvas (ten boards), and six rounds of questions. The shell is built first, before the VUI, HUI and AUI rounds: a mockup, then slices (the roadmap's SH0 to SH4).

## The frame

| Part | Version 1 |
|---|---|
| **UUI bar** (across the top) | The **Account card** on the left expands to reveal UUI (today's drawer). The **Clock** on the right is today's sky toggle (the time of day, the time and the date), with a **schedule toggle** in it that opens the **Schedule drawer** (the one Schedule console). Only one drawer is open at a time, never both. Along the bar's bottom edge, the **Schedule strip**: today's timeline, every role's blocks (writing, helper time, admin work, reading, learning) with now marked. |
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

## Left for later rounds

- The WUI levels redesigned (Plot and Outline at the Project level): `wui-v1.md`, The levels redesigned.
- Reader roles and their shelves: the RUI round.
- The Inbox and Outbox's cases (claiming, assigning, work orders): the AUI round.
