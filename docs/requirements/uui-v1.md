# UUI version 1: requirements

What the User UI must do to be complete for phase 1 (see the [roadmap](../roadmap.md)). UUI lives in the header's drawer and holds what belongs to the user across every role: their activity, their schedule, their requests, and their account.

**Interview**: the phase 1 round is done (2026-11-26), and the UUI round (seven rounds of questions, 2026-12-05) settled the open questions; its decisions are below. The mockup (the WUI v1 mockup canvas, page UUI: User panel) was approved on 2026-12-05. UUI is built after WUI.

## Rules it follows

- **No placeholders**: every tile works end to end, or is moved to a later phase here, by name.
- **Accounts are local in phase 1**: the account lives on this machine; plans are shown and chosen but never charged. Phase 4 connects real accounts and payment.
- **UUI comes before VUI**, so UUI adds the local account record that Profile and Subscription need. VUI then builds Registration and Login on top of it.

## The account and its plan (UUI round, 2026-12-05)

**The local account** holds the name, the email, a picture, the sign-in (a password and passkeys, which VUI's Login uses), the plan and the roles held (writer, reader, helper, admin). The existing local account (the owner) starts on **Both**, so nothing used today closes.

**Plans** open interfaces and set limits:

| Plan | Opens | Its steps |
|---|---|---|
| Free | UUI, VUI, and HUI and AUI for the roles that have them | none |
| Reader | the Reader (RUI) as well | **Reader, Reader+, Reader++ …**: each step adds **borrowing credits a month** |
| Writer | the Writer (WUI) as well | **Writer, Writer+, Writer++ …**: Writer holds **3 project shelves** and each step adds 3; each step also raises the **worldbuilding** limits of a project (maps, characters, items) |
| Both | the Reader and the Writer | a **Writer step and a Reader step, picked separately** (say Writer++ with Reader+) |

- **A shelf is one project's place** (the Dash shows each project as its shelf). The limits are the same on Writer and Both at the same Writer step.
- **Borrowing credits** are granted each month; unused credits **roll over, capped at three months' worth**.
- **An interface the plan does not open is hidden** (not in the header at all).
- **Learning (LUI) follows the service**: writer courses with Writer or Both, reader courses with Reader or Both; user training on every plan.
- **The numbers** (the mockup, approved 2026-12-05): a Reader step gives **10 credits a month** (kept up to 30, 60, 90 …); a Writer step adds **3 shelves** and, for each project, **5 maps, 30 characters and 100 items** (Writer: 3 shelves, 5, 30, 100; Writer+: 6, 10, 60, 200 …).
- **A step down is refused** while you keep more than it allows (more projects than its shelves, or a project with more maps, characters or items than its limits): clear some first.
- **Clearing a shelf** deletes the project on it (the dialog offers to export it first). A course project's dialog can also be put off: **Decide later** leaves the project waiting in Portfolio.

## Dashboard console

| Tile | Today | Version 1 |
|---|---|---|
| Activity Log | filler text | **Every role's activity** (writing, reading, learning, helper, admin), grouped by day, with a filter by role. **A day is a summary line per role** ("Writing: 1,240 words in 2 projects"), each opening to that day's events |
| Schedule | filler text | **One calendar of every role, all editable here** (see Schedule, below) |
| Notifications | your feedback and staff's questions about it | **Four kinds**: feedback replies (as built), **schedule reminders** (a writing session, a revision pass or a helper shift about to start, or missed), **requests and their answers** (applications, schedule changes, promotions; admins act on them at the Office's Desk) and **goals and streaks** (a goal reached, a deadline near, a streak at risk, a book's estimate slipping). An **unread count** on the header's user card; **mark read** (one or all) and **dismiss**; each **opens what it is about**; each kind **turned on or off** in Settings |
| Settings, Help | built | as built, plus the notification kinds |

## Schedule: one console, every role (UUI round)

The Schedule round (2026-12-20, [`schedule-v1.md`](schedule-v1.md)) makes it **one global component**, with a timeline beside the calendar and plans set up in it; the rule below stands.

The Schedule is **one reusable console** across the interfaces. **UUI's edits every role at once**; each interface's own Schedule shows and edits **its own role only**:

| Interface | Its Schedule edits |
|---|---|
| UUI | every role together |
| WUI | writing: goals, sessions, routines, revision passes (the Dash's and a project's Agenda, as built) |
| HUI | **helper time** (new in HUI: the week's helper shifts, within the hours the Office allots; HUI's Workweek and Workday become this) |
| AUI | **admin work**: Project Plan items with dates, the Desk's action items that are due, and admin blocks of your own (repeating or not). AUI's Dashboard › Schedule stays, as this view of the same calendar |
| RUI | **reading**: reading sessions, book club meetings, and when borrowed books are due |
| LUI | **learning**: study sessions, and course and exam deadlines |

## Account console

| Tile | Today | Version 1 |
|---|---|---|
| Profile | filler text | **Account details**: name, email, picture, sign-in (change the password, add or remove a passkey), and the plan and roles held (read-only). An **author profile**: pen name, bio, links |
| Subscription | filler text | **The local flow**: the plans and their steps, the one chosen, what it opens and its limits (with what is used), and changing it (no charge) |
| Portfolio | filler text | **Learning progress only** (no books): what each course **built** (a writing course's exercises build a project shelf; a reading course an annotated copy of its text), the **courses** with how far along each is, the **exams** passed with their scores, a **certificate** for each course finished, and **time spent learning** by week |
| Flags (how each content flag shows) | built | as built |
| Settings, Help | built | as built |

**A course's project shelf**: while the course runs it is in Portfolio (the LUI round, 2026-12-05: a writing course's project is a Writer project made at enrolment, using no shelf until then). **When the course is complete, its project takes an empty shelf.** With no shelf free, the writer chooses: **clear a shelf**, **clear the course project**, or **buy another shelf** (a step up in the plan).

**Where the author profile shows** in phase 1: the **header's user card** (the picture, and the **pen name, else the name**), **HUI's Chat › User** (helpers see it beside a chat), and **exports**: an "About the author" page whose place the export form asks for each time (**at the end, in the front matter, or none**). Readers see it in RUI from phase 2.

## Learning console

LUI, at `/learn`. Its round (2026-12-05) moved its version 1 into phase 1, after UUI: see [`lui-v1.md`](lui-v1.md). Portfolio reads its courses, exams, projects and time.

## Moved to a later phase

- **Phase 2**: the Learning console (LUI); the author profile in RUI.
- **Phase 4**: real accounts and payment for Subscription.
