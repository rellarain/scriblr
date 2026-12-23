# The Schedule, version 1: requirements

One **global Schedule** for planning and time, used in every interface in place of the separate calendars of today: the Writer's bookcase Schedule and the plan in Project settings, the UUI's Schedule console with the top bar's strip and drawer, the Reader's Nook and Learning's Desk, and the Helper's and Admin's shifts and the Office's Project Plan (see the [roadmap](../roadmap.md)).

**Interview**: the Schedule round (2026-12-20), after a look at well-rated planners, then eight rounds of questions. What was borrowed from where:

| Idea | From |
|---|---|
| A pace that is worked out again after missed or big days | Dabble |
| Routines that say how often and how long; time pledged ahead | Reclaim |
| Plan today, wrap up the day, weekly aims and a weekly review | Sunsama |
| Habits ticked beside the calendar, streaks, done out of planned | TickTick, Streaks |
| Milestones as stages of a piece of work, on a timeline | Linear |
| Phases that move together when one runs late; the plan as it was beside what happened | ClickUp, Asana, Monday |
| A start apart from a deadline; Today and Upcoming lists | Things |

The **mockup** was approved on 2026-12-21 (the Design canvas *Schedule: one Schedule for every interface*). The **pre-build interview** followed the same day, three rounds of questions: its answers are folded into this page and listed under Pre-build interview, below. The **new pieces** were then drawn in the mockup (a fifth row of boards: Lanes, Repeat, Checklist, Reminder; the banner on every board), approved the same day (roadmap GS3). Next: the build in slices, **interface by interface** (GS4 on).

## Where it is used, and what it plans

| Interface | The Schedule there |
|---|---|
| **WUI** | Replaces the bookcase's Schedule tile and the plan and schedule sections of Project settings. |
| **UUI** | The Schedule console, the top bar's strip and its drawer: every role's time together. |
| **RUI, LUI** | The Reader's Nook and Learning's Desk calendars. |
| **HUI, AUI** | Staff shifts, the support queues' weeks and the Office's Project Plan. |

The UUI round's rule stands (`uui-v1.md`, Schedule): the UUI's Schedule edits every role, each interface's its own.

It sets up and runs these plans:
- **Each project's plan.** Plans are always **kept on the project** and are independent of one another.
- **The writer's templates.** At the writer level, templates of whole plans and of items are copied into a project when it starts, and template items are copied in later as needed (Library, below).
- **The pledge across projects.** The writer pledges a range of writing time and shares it out among projects (Pledge, below).
- **The Office's Project Plan**, on the same kinds (Other interfaces, below).
- **Reading and learning plans.**

## The seven kinds

**Phases, milestones, processes, checklists, routines, exercises and tasks.** The six of the interview stay, and **checklists** come back as a seventh (the pre-build interview): a process's tasks are done **in order**, a checklist's **together**, in any order.

| Kind | What it is |
|---|---|
| **Phase** | A **container** of items, with an **id of 1 to 3 letters** (DR), a title, a description and a colour. It holds processes and tasks, routines just for it, a word goal and its pace, and three to five **weekly aims**. |
| **Milestone** | A **narrow strip** dividing a phase, named by its phase's id and two digits for its order in the phase (DR01, DR02), with its estimated or locked date. |
| **Process** | A collapsible card with its tasks nested in it, done **in order**. |
| **Checklist** | A collapsible card with its tasks nested in it, done **together**, in any order. |
| **Routine** | A collapsible card with its tasks nested in it, that comes back. |
| **Exercise** | A timed writing exercise (a prompt and its minutes), as built. |
| **Task** | One thing to do. |

### Phases and milestones

- **Milestones are stages in order.** DR01 is reached when the items before it are done, DR02 when the next stage's are, and the phase's last milestone ends the phase.
- **Reaching a milestone:**
  - It is reached when **every item in its stage is complete** and any conditions of its own are met.
  - It **gates** what comes after it.
  - It **marks the moment**: the milestone is logged in the activity, and a short look back is offered.
- **Phases are a chain of lengths** that end and begin at their milestones.
  - An **open phase** has no phase before it. It starts whenever one of its tasks is first completed.
  - A **sequential phase** starts after the milestone of the phase or phases it needs.
- **Phases can run at the same time**, and phases that do are stacked.
- **Phases can be copied and put in another order** within their lane.
- **A phase can repeat** (a revision phase, say): **rounds back to back** (the next round starts when the last one's final milestone is reached, its items fresh), **a set number of rounds**, or **until a goal is met** (a measured goal, such as no revisions left open).

### Lanes in a project

A project's plan has **lanes of its own**, which the writer defines (a book, research, the marketing).
- **Shared milestones.** Phases in different lanes can **share a milestone**, to show they run together. A milestone is **dragged across to the next lane** to link the lanes and their phases. A shared milestone:
  - has **one date** for all of them, and moving it moves them together;
  - is **reached when all are** (every phase sharing it has finished the items before it);
  - **gates them all**: a phase that starts after it waits for every lane;
  - is **drawn across** every lane that shares it.
- **Separate lanes.** A lane can also stand **on its own**, with routines, processes, checklists and tasks done in the project but not tied to the other lanes.
- **At the writer level**, each project is a **group** with its lanes inside, and it **folds** to one line with its phases end to end.

### Repeats

Every item on the Schedule is one of four:

| Repeat | Meaning |
|---|---|
| **Regular** | On set days. These can be days of the week or of the month, the 2nd Tuesday, or the last day of the month. |
| **Irregular** | Every so many days or weeks. The count can start from **when it was last done**. |
| **Spontaneous** | Once, and not kept. |
| **Eventual** | Once, and **kept as a template** to use again from the creator. |

A repeating item **ends** on a date, after a number of times, or when its phase ends.

### Outside a phase

An item can also sit outside every phase:
- in its project's **Ongoing** lane, such as a weekly backup;
- at the **writer level**, across every project, such as daily journaling.

## Deadlines, estimates and progress

- **Estimates.** The writer builds out a phase's items and estimates how long they will take. Each phase chooses whether an item's expected time (its SLA) comes from the writer's **goals** or from their **logged activity**.
- **Three kinds of deadline**, chosen per phase:

| Deadline | Meaning |
|---|---|
| **Strict** | A locked date. |
| **Loose** | A date, plus a **review date**. When the review date comes, the writer decides whether to set a new date. |
| **Free** | The date moves. It is today plus the time left (estimate × (1 − progress)), laid on the writer's pledged time. |

- **The estimate range** shows as a **dotted line**.
- **Progress** of a phase counts its ticked items and its measured goals together, **each weighted by its estimate**. Something partly done counts for **the share it has met**.

### Goals measured from the project

A plan sets **goals that read the project as it is**, so completion is worked out from the work itself.

**What a goal can count:**

| Part of the project | What it counts |
|---|---|
| **Plot** | Plotlines, plotpoints, characters, items and places. |
| **Outline** | Chapters, scenes and moments. |
| **Draft** | Words, chapters at their goal, and chapter status. |
| **Revision** | Revisions resolved, passes finished and notes cleared. |

**Definitions:**
- A definition is made in one builder, either from a **preset** or **from blank**.
- For example, a *complete plotline* has a title, an optional description, 1 to 3 keywords and at least 20 plotpoints. Plotting is then as complete as the share of active plotlines that meet it.
- Customising must not make the definitions complicated. Even so, one part can have a definition of its own: a category of plotlines can count as complete differently from the rest.

## The pledge

At the writer level, in the Writer's settings, the writer gives:
- a **range of time** they pledge to writing, per day, week or month;
- a **share** of it for each project.

The Schedule then shows the pledge in two ways:
- **A meter** between the schedule and the timeline shows the time used and the time left of the pledge.
- **Pledged times on the grid.** Where the pledge is set at particular times of the day or week, the grid **brings those times forward** and **sets the rest back**:

| Sky | Pledged times | The rest |
|---|---|---|
| Night and dusk | Lighter | Darker |
| Day and dawn | Darker | Lighter |

This is the design system's **emphasis rule** (`colour-zones.md`, the user, 2026-12-21): **emphasised** is darker in Dawn and Day and lighter in Dusk and Night; **de-emphasised** is lighter in Dawn and Day and darker in Dusk and Night.

## Schedule and timeline together

**Both are always open, one in focus.** The one out of focus is a **narrow banner**:
- It can be scrolled.
- It is read-only, except that **clicking it brings it into focus**.

**With the schedule in focus**, the timeline is the banner:
- **Where it sits.** In a wide tile it stands **down the left**, with the weeks as rows. In a tall tile it lies **across the top**, with the weeks as columns.
- **What it shows** (the pre-build interview). Week by week, the phases running as **bands** with their **milestone strips**, and inside them **cards**:
  - processes, routines and checklists are cards with their **tasks nested in them as squares**;
  - a task on its own is a **square**, smaller than the cards;
  - all are **rounded rectangles with a 4px radius**;
  - a square still to do is **emphasised**, a finished one **de-emphasised** (the design system's rule, below).

**With the timeline in focus**, the schedule is the banner. It shows **today's items** and **now and next**.

The focused timeline's direction **follows the tile**: across in a wide one, down in a tall one.

### The views

| View | Shows |
|---|---|
| **Timeline** | Several months, in weeks, with smooth zoom. |
| **Month** | Every day of a month. |
| **Week** | Seven days. The week starts on a set weekday, or **today**, or **1 to 6 days ago**. |
| **Day** | One day. |

**The grid:**
- The schedule **always fills the tile's height**.
- Each day has an **anytime area** for items with no time of day. Routines can be there too.
- **When something isn't done by the end of the day:**
  - irregular items, tasks and eventual items carry over to the next day;
  - a regular item stays **missed** until it is moved.

### The timeline

**How it is laid out:**
- **Phases are colour-coded containers** with their items nested in them. Phases that run together are stacked.
- **Processes and routines inside a phase** stack together or follow in order. Each is a collapsible card. Clicking one **floats it over** the cards beside it to show its tasks.
- **Lanes:** a project's own lanes (above), grouped by project and foldable at the writer level; one per role in the UUI.
- **Past and present:**
  - the past **folds away**;
  - **today can always be found**;
  - the estimate shows as a dotted range.

**Dragging on the timeline:**
- Move and resize phases.
- Move items between phases.
- Stack cards to run together, or chain them to run in order.
- Link a phase to a milestone, so that it starts there.
- Drag a milestone across to the next lane to share it.
- Copy a phase, and put phases in another order within their lane.

**The plan is set up on the focused timeline** (the pre-build interview): phases, milestones, word goals and pace, measured goals, lanes and repeats are all made and changed there, in the phase editor that opens from a phase. Project settings no longer holds the plan.

### Making things

**Dragging across a stretch of time** on the day or week grid opens the **creator**:
1. It asks for the **kind** first.
2. Then it uses a template or makes something new.
3. Its project and phase fields default to the phase running at that time.

Phases and milestones are made on the timeline only; the creator shows them greyed (the mockup).

## The library

The **writer-level library** is kept in the Writer's settings. It holds:
- processes and checklists;
- routines and exercises;
- eventual templates;
- whole plans.

When a template changes, items **already under way stay as they are**. **Future** ones follow the template as it is set at the writer or the project level.

An item's **expected time is learnt from its template** (the pre-build interview): items from the same template, or with the same title, give the average of their last five times once done three times; until then the typed estimate holds.

## Tracking and the day's routines

**Routines are tracked in four ways:**
- **Streaks.**
- **Completion rate.**
- **A simple day grid.** It switches between each day's **share of tasks done** and how much **activity** the day had, compared from the activity log.
- **Just ticks.**

**The Schedule offers these routines of the writer's own:**
- **Plan today**: pick carried and anytime items and place them.
- **Wrap up the day.**
- **Weekly review**: the aims, phase progress, and loose deadlines whose review date has come.
- **Reminders** before a timed item, **inside the app**: they appear in the top bar, **to the left of the Clock's toggle** (the pre-build interview).

## Other interfaces

**The Office's Project Plan** maps onto the kinds:
- a **procedure** becomes a phase with milestones;
- the timeline has **lanes per assignee**;
- each item's **SLA** is its expected time, so milestones get estimated dates;
- **staff shifts** and support weeks are on the grid.

**Reading and learning:**
- **Reading plans** are phases, with books as their items and a pace in pages or minutes.
- **Courses** are phases, with their lessons and practice as items and their due dates as milestones.
- **Due dates** (book returns, course deadlines) are on the grid and the timeline.
- **Blocks** (reading sessions, book clubs, study) stay as they are now, made with the same creator.

## Pre-build interview (2026-12-21)

Three rounds of questions after the mockup was approved. What it settled, beside what is folded in above:

| Point | Decision |
|---|---|
| **B9's lists in the upgrade** | By what they hold: a phase's milestone list becomes **milestone strips**, its items tasks in their stages; an ordered list becomes a **process**; an unordered list stays a **checklist**; *Writing exercises* become **exercises**. |
| **Writing sessions** | A repeating session becomes a **routine** at its time (regular or irregular), its word target a task inside it; a one-off session becomes a **task** at its time; session templates go into the **library**. |
| **Revision passes** | **Revision is a phase.** A pass's goals (revisions resolved, words cut or added, chapters read) become the **conditions of its milestones**, and the phase can **repeat** (above). The recipes for phases that come round become phase templates in the library. |
| **Word goals** | Set on the focused timeline: a project's word goals become its phases' **word goals and pace**, or measured goals; the outline's own book and chapter goals stay on the outline and are read by them. |
| **Lanes** | A project's own lanes, shared and separate (above); nested and foldable at the writer level. |
| **Reminders** | Inside the app, to the left of the Clock's toggle. |
| **Expected time** | Learnt from the item's template (above). |
| **Rollout** | **Interface by interface**: each interface moves to the new Schedule as soon as its slices are done (the Writer first). |
| **The banner** | Cards inside the phase bands, with the emphasis rule (above). |

**Settled while planning** (for approval with the new boards of the mockup):
- The writer's **library and pledge** are kept beside the account, as the writer's project templates already are (`project-templates.json` grows to hold them), not in a project.
- A measured goal's definition picks its part by **plot category or element** (as drawn), or by **book**; the presets that come with the app are a complete plotline, character, item and place, an outlined, a drafted and a revised chapter, and words written.
- The Office's cards show the **assignee's initials** and the **status**, with **Claim** in the opened card and the SLA's due time as the card's date.
- The top bar's **strip** is the schedule banner's *Now and next* (the mockup).
- A phase's id is suggested from its title's first letters, and kept unique in the project.

**Settled while building** (GS8, 2026-12-21):
- Wrap up's **note for tomorrow** is kept as a task on tomorrow, any time, among the writer's own items ("Where to start: …"): the activity log has no notes to write to yet.
- A routine's week and month count **what has come round**: a time still to come today counts once it is done, and a time skipped is not counted either way.

**Settled while building** (GS9, 2026-12-23):
- **Project settings** keeps one short *Plan* section: where the plan is set up, and **Show the plan**, which brings the timeline into focus and the Schedule back if it was hidden.
- **The library's sections** in the Writer's settings: *Processes and checklists*, *Routines and exercises*, *Eventual tasks* and *Phases*. A **whole plan** is kept as a project template with its plan ticked (the templates already hold one), not as a fifth section.
- Something is put in the library from the Schedule: the **library button** on an opened item, card or phase keeps it there, fresh, with no dates (a measured goal is not kept). An entry is copied into a project's plan from the Writer's settings: a phase after the last phase of the project's lane, with its milestones and items; anything else as an item not yet in a phase.
- A planner that held nothing leaves an older file as it is until its next save; one that held only templates gives them to the library.

**Settled while building** (GS10, 2026-12-23):
- **The roles in the UUI** are groups on the timeline after the projects: Reading, Learning, Helper, Admin, each with its lane in the role's colour. Writing is the projects' own groups and the writer's own items.
- **A role's blocks** stay in `calendar.json`. On the Schedule a repeating block is a routine and a one-off a task; a deadline is a task with no time. A time of one done, skipped, or moved to another time is kept with the block; moved to another day, it becomes a block of its own there. Made with the creator, a role's item has no phase or lane to choose; with no time it is a deadline where the role has them (learning, admin).
- **Helper time and what falls due** are shown in their lanes and not changed there: helper time is set in the Helper's settings, within the Office's allotment; a book's return and a Project Plan item's dates come from the Reader and the Project Plan.
- **The strip** is a 22px line under the bar: *Now* and what is on, until when; *Next* and what comes next today, at what time and how soon; across every role.
- **The account's old planner** goes into the writer's own items once, when the writer's schedule is first read; the planner itself is kept.

**Settled while building** (GS11, 2026-12-23):
- **The Reader's and Learning's Schedule** are the same tile with their one role's lane; the writer's own items and the pledge are not shown there.
- **A course is a phase** worked out from Learning: from the day of enrolment; its modules are its milestones, reached as each is complete; each module is a checklist of its lessons. An unfinished course ends by estimate, at half an hour of study a day for the lessons left (twenty minutes each), or by the day a staff course is to be recertified when that is sooner. It is read, not changed, on the Schedule.
- **The reading plan is a phase** worked out from the Reader: *Reading now*, the books opened and not finished as its items, from the first opened to the last one due back (a month on when none is borrowed), with the reader's goal of pages or minutes a day as its pace. Reading plans of the reader's own making are not built yet.

**Settled while building** (GS12, 2026-12-23):
- **The Office's Project Plan** is shown on the Schedule, not changed there: a procedure is a phase (its parts its milestones), a card says who has it (initials) and its status, and an opened card offers **Claim** and **Done** where the staff member may. A procedure's SLA is its strict deadline and its expected time; a due day without an SLA is a loose deadline.
- **Helper time**: next week's is set on the grid, in whole hours, within the Office's allotment; this week's is fixed. Everyone's shows in the Office's Timeline, in their lanes.
- **The old schedules** went once every interface had switched; the old planner stays in each file.

**Settled while drawing the new pieces** (2026-12-21, approved with the mockup's new row):
- **The banner:** each lane is a column in a wide tile (a row in a tall one) with its name, and at the writer level its project's, kept in view. A phase is a band with its id at its start; a process, checklist or routine is a card with its tasks as **12px squares** in it, a task on its own a square; a week too full for its cards shows **+n**; a lane on its own, with no phases, is one faint band the whole time.
- **Sharing a milestone:** dragged **along** the timeline, a milestone moves; dragged **sideways** onto a phase in the next lane of the same project, it is shared. It is drawn once, across both lanes, and the phase that ends at it says *Ends at DR01* in its head. The phase's editor offers the same choice (*Ends at a milestone shared with another lane*). A milestone already reached, one in the same lane, or one that would make a loop cannot be shared.
- **Repeats:** a phase's later rounds carry on its **milestone numbering** (round two of RV has RV03 and RV04), each round as long as the first, its items fresh. A set number of rounds is drawn solid; a round that may not be needed (back to back, or until a goal) is drawn **hatched**. A repeat set in the editor: Once, Back to back, Rounds (2 to 9), Until a goal (no revisions left open, every chapter revised, or one of the phase's measured goals).
- **Copy and order:** *Copy* puts the copy after the phase's last round, its deadline free, its milestones and items fresh, its id from its title's letters (RE for a copy of Revising). The editor's arrows swap a phase with the one before or after it in its lane's chain; a phase that has started stays where it is.
- **Lanes in the editor:** the phase's lane is picked there, named there, or made with *New lane*; a lane on its own holds no phases. *+ Lane* is on each project's group at the writer level.
- **The creator:** *In order* and *Together* switch the new item between a **process** and a **checklist**; the library lists both under *Processes and checklists*.
- **The top bar:** the strip shows *Now* and *Next* across every role; a reminder shows the item, its time and how soon, with **Open** (opens the item) and a dismiss button.
