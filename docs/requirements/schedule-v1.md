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

Next, as for every phase 1 piece: a **mockup**, approved before any code, then a **pre-build interview** on the open questions at the end of this page, then the build in slices.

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
- **The Office's Project Plan**, on the same six kinds (Other interfaces, below).
- **Reading and learning plans.**

## The six kinds

All six stay: **phases, milestones, processes, routines, exercises and tasks**.

| Kind | What it is |
|---|---|
| **Phase** | A **container** of items, with an **id of 1 to 3 letters** (DR), a title, a description and a colour. It holds processes and tasks, routines just for it, a word goal and its pace, and three to five **weekly aims**. |
| **Milestone** | A **narrow strip** dividing a phase, named by its phase's id and two digits for its order in the phase (DR01, DR02), with its estimated or locked date. |
| **Process** | A collapsible card with its tasks nested in it, done together or in order. |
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

## Schedule and timeline together

**Both are always open, one in focus.** The one out of focus is a **narrow banner**:
- It can be scrolled.
- It is read-only, except that **clicking it brings it into focus**.

**With the schedule in focus**, the timeline is the banner:
- **Where it sits.** In a wide tile it stands **down the left**, with the weeks as rows. In a tall tile it lies **across the top**, with the weeks as columns.
- **What it shows.** A simple view of the phases, milestones, processes, routines and tasks, week by week.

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
- **Lanes:** one lane per project at the writer level, and one per role in the UUI.
- **Past and present:**
  - the past **folds away**;
  - **today can always be found**;
  - the estimate shows as a dotted range.

**Dragging on the timeline:**
- Move and resize phases.
- Move items between phases.
- Stack cards to run together, or chain them to run in order.
- Link a phase to a milestone, so that it starts there.

### Making things

**Dragging across a stretch of time** on the day or week grid opens the **creator**:
1. It asks for the **kind** first.
2. Then it uses a template or makes something new.
3. Its project and phase fields default to the phase running at that time.

## The library

The **writer-level library** is kept in the Writer's settings. It holds:
- processes;
- routines and exercises;
- eventual templates;
- whole plans.

When a template changes, items **already under way stay as they are**. **Future** ones follow the template as it is set at the writer or the project level.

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
- **Reminders** before a timed item.

## Other interfaces

**The Office's Project Plan** maps onto the six kinds:
- a **procedure** becomes a phase with milestones;
- the timeline has **lanes per assignee**;
- each item's **SLA** is its expected time, so milestones get estimated dates;
- **staff shifts** and support weeks are on the grid.

**Reading and learning:**
- **Reading plans** are phases, with books as their items and a pace in pages or minutes.
- **Courses** are phases, with their lessons and practice as items and their due dates as milestones.
- **Due dates** (book returns, course deadlines) are on the grid and the timeline.
- **Blocks** (reading sessions, book clubs, study) stay as they are now, made with the same creator.

## Open questions (for the pre-build interview)

**The data:**
- **What today's checklists become.** In B9, milestones became dated items in a phase's list, processes became reusable lists and exercises became one *Writing exercises* list. Proposed: they go back to milestones, processes and exercises.
- **The data shape.** This covers the file version, where the writer's library and pledge are kept, and phase ids being unique in a project.
- **Today's pieces.** It needs deciding what happens to sessions (shifts), revision passes and book goals: whether each becomes a kind, a phase or a goal.

**The creator:**
- Which kinds a drag on the grid can make. Phases and milestones may be made on the timeline only.

**Measured goals:**
- **The presets that come with the app**, and how a definition picks its part (a plot category, a book).
- **How an item's expected time is learnt** from logged activity, and how much activity it needs first.

**Other:**
- **Reminders in the desktop app:** the computer's notifications or the app's own.
- **The top bar's strip:** how it sits beside the banners.
- **The Office:** how its claims, statuses and assignees show on the cards.
