# AUI version 1: requirements

What the Admin UI must do to be complete for phase 1 (see the [roadmap](../roadmap.md)). AUI is a side interface with four modes by resizing (mini, small, medium, max); its meters are in the band under the header.

**The shell round (2026-12-06, [`shell-v1.md`](shell-v1.md))** gives AUI its own **rail** (Outbox, Inbox, Office, Plan, Designer, Instructor, Config; Settings at the bottom), on the side the user picks, in 300 px columns by dragging (in place of the four modes), several consoles at once. The **Outbox** is the work an admin has claimed or been assigned; the **Inbox** is the work no one has claimed yet and the completed cases and orders to put into use; Office › Desk's items move to them. **Dashboard folds away** (Notifications are UUI's, the Schedule is the Clock's drawer); **Resources** goes inside Instructor; a Help button in every console; AUI takes accent 1. Claiming, assigning and work orders are this round's to design.

**Interview**: the phase 1 round is done (2026-11-26). The AUI round (the open questions below) comes before its mockup. AUI is built last in phase 1.

## Admin levels

The plan's levels map onto the roles that exist, and AUI names them so. Only the missing pieces are added.

| Level | Role |
|---|---|
| Site, System | the owner, and admins with site rights |
| Department | director |
| Team | manager |
| Support | channel support |

## Consoles

| Console › tile | Today | Version 1 |
|---|---|---|
| Dashboard › Notifications | filler text | **Requests**, such as applications, schedule changes and promotions |
| Dashboard › Schedule | built (helper shifts) | **Stays, as a view of the one Schedule console for admin work** (UUI round, 2026-12-05): Project Plan items with dates, the Desk's action items that are due, and admin blocks of your own; helper time moves to HUI's Schedule |
| Project Plan | built | **On the one Schedule** ([`schedule-v1.md`](schedule-v1.md), 2026-12-20): procedures as phases with milestones, lanes per assignee, SLAs as the estimates, shifts on the grid |
| Office › Desk | Inbox, Voting, Toning, Explication | plus the **action items**: plan items due or late, escalated chats, and staff requests to act on. A request arrives as a notification; acting on it is on the Desk |
| Office › the "soon" tabs | eleven "soon" tabs | **all built**: Site › Site analytics; Department › Analytics; Team › Performance, Applications; Channel › Queue analytics, Resource analytics; Admin/Helper › Performance, Activity, Flags; User › Engagement, Learning |
| Organizer › Bookclub Management | filler text | **Phase 2**, with RUI. The Organizer console is hidden in phase 1, since that is its only tile |
| Configuration › Overview | filler text | **Site-wide settings** (the app name, the default theme, the switches for later-version features) and a **summary** of each Configuration page |
| Configuration › Plot, Maps, Channels, SLA | built | as built |
| Configuration › Dictionary | none | **New** (WUI's four consoles, 2026-12-09; nothing in the Writer reads it since Review went, 2026-12-20): the system-wide dictionary Review's selection used: **words** with their parts of speech (noun, article, verb, helping verb, coordinating conjunction…), **phrase types** (the parts of speech that make each, with their modifiers: prepositional, subject, object, verb phrase…) and **clause rules** (punctuation and conjunctions). Seeded with a starter English set; a tester tries a sentence. |
| Designer | one tile with tabs over one draft (2026-12-04): Parts (C4a to C4c: the library, drawing and pinning on the base body, published part by part) Poses (C5a: dragging the joints), Expressions (C5b: moving the landmarks the rigged face follows) and Items (C4d: the item pictures on their square, and the list of item kinds) | **the character creator's editor** (WUI's slices C4 and C5, `wui-v1.md`, The character creator): draw parts on one stretchable base body, pin them, give them a colour slot and a shadow shape, publish them as tiles; drag the joints into poses and move the face's landmarks into expressions; draw item pictures and keep the list of item kinds (`wui-v1.md`, Items) |
| Instructor | built (the early course shape) | **the LUI round's course shape** (`lui-v1.md`): modules and tests, lessons and quizzes, articles with exercises and practice, the project, the exam and its test bank; banks and their draw, what a question covers, accepted answers, keywords, free writing, practice checks, prerequisites, the wait between attempts, recertification. A course's console adds **question statistics**, **course progress** and its **qualified helpers, live**. **Instructor is a staff role**: only instructors write courses and judge disputes (which reach them through the feedback pipeline) |
| Resources, Help | built | as built |

## Open questions (AUI round)

- The plan's admin tools not placed yet: User Mgmt (Restrict, Report, Credit), Help Mgmt and Forum Mgmt. A forum may fit phase 5, working together.
- The metrics in each analytics and performance tab, which Dispatch shares.
- Applications: the LUI round (2026-12-05) settled that a role's courses gate it (Helper, Admin, Instructor, Designer, Organizer, Manager, Director, Planner) and expire after a time the admins set. Left for this round: how an application shows its courses, and who sets each role's courses and time.
- Which escalated chats reach the Desk: chats escalate up to tier 3 today, so which tiers count as admin support.

## Moved to a later phase

- **Phase 2**: Organizer › Bookclub Management, with RUI.
