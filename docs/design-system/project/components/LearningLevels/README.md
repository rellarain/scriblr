# Learning: five stacked levels

Learning (LUI, at `/learn`) is where users learn the app. It was called Training (at `/train`, which now goes to `/learn`); it replaced the Translator in the page switcher, and it was the User panel's Training console before that. It is **five stacked levels** laid out as the Writer's are ([Level panels](../LevelPanels/README.md)): the deepest level on the path has the focus, and the ones above it stand in a side column.

Code: `assets/Interfaces/LUI.tsx` (the page, `.lUI.wr`), `learning/LearningLevels.tsx` (the levels and the side column), `learning/learningTabs.tsx` (each level's tabs), `learning/LearningPage.tsx` (a tab's body and its lists), `learning/learningPath.ts` (the path and the sizes, pure), `learning/useLearningState.ts` (what is kept), `learning/learningPages.ts` (what each page is), `learning/learningStore.ts` (the courses and progress, from the backend), `learning/learningContent.ts` (lookups, colour, progress), `learning/learningPlan.ts` (locks, what each needs, the next step, how far along, what to suggest; pure), `learning/CourseHome.tsx` (a course's Home), `learning/practiceChecks.ts` (a practice check in words), `learning/learning.scss`; the panels, tabs and side-column handle are the Writer's (`writer/levels/`).

## The levels

| Level | Tabs | Holds |
|---|---|---|
| **Desk** | Continue, Catalog, Schedule, Settings, Help | **Continue**: each course enrolled in with its next step and how far along it is ("Next: Wants and needs › The need · 13%"), the one worked on last first, complete courses last; its **Continue** button goes straight to the step. **Schedule** (UUI U5): study sessions and learning deadlines on the [Schedule console](../AppShell/README.md). **Catalog**: every course, grouped by **curriculum** (a curriculum is a collection of courses): its length and what it requires, a chip of its state (*Complete*, *Enrolled · 44%*, *Locked*, *Suggested next*) and Enrol or Leave. |
| **Course** | Home, Modules, Project, Exam | One course: its **Home** (below), its modules (each with its state), its **project**, which lists every article's practice (the article, its lesson and its checks; a row opens the article), and its exam (the course's check). |
| **Module** | Lessons, Test | A general skillset within the course (its lessons, each with its state); its test checks the module. |
| **Lesson** | Articles, Quiz | A topic within the module: its **introduction** above its articles (*Done* on each one done); its quiz checks the lesson. |
| **Article** | Reading, Exercises, Practice | One concept: the **reading**, its **exercises** (the questions that check it) and its **practice** (applying it to the course project: the task and its checks, each in words). |

## A course's Home

The Course level opens on **Home** (`CourseHome.tsx`), in parts with headings (`.lrSection`, `.lrSectionTitle`):

- **Details and prerequisites**: the description, then facts in label and value pairs (`.lrFacts`, a `dl`): *In* (its curricula), *Length* ("2 modules · 2 lessons · 3 articles") and *Requires* (each required course, complete or not; "Nothing: it can be started at once.").
- **Progress and Continue**: for a course enrolled in, what is done of each part (*Articles* done, *Quizzes* and *Tests* passed, *Practice* met, *Done* as a share), then the **next step** on the level's wash (`.lrNext`: "Next: **Collisions › When they collide**" and the Continue button). Not enrolled: Enrol, or what it still needs ("Locked: needs Story basics complete.", Enrol turned off). The course's mark-complete button is on Home's head.

The exam's and project's results, the certificate, the time spent and what to review join Home in their slices (LUI L3 to L6).

## Locks and the next step

A **module** that requires something not complete yet, and a **lesson** that does or whose module does, is **locked**: its row shows a lock in place of its icon and does not open (`.lrRowOpen--locked`), its second line says what it needs ("Needs: Goals and stakes complete"), its chip says *Locked*, and it has no mark-complete button. A page the path reaches while it is locked (a requirement added later) shows the lock and what it needs at its top (`.lrLocked`, `role="note"`) and nothing to take or mark. A **course** that requires others not complete is locked the same way in the Catalog and on its Home; the server refuses to enrol in it.

The **next step** (`nextStep`) is the first thing not done in reading order, past what is locked: each lesson's articles (the article's Reading), then its quiz (the lesson's Quiz tab), each module's test after its lessons (the module's Test tab), then the practice not met (the article's Practice tab), then the exam (the course's Exam tab). Continue opens that level and tab (`levelNav.requestTab`). A course was **worked on last** by the latest of its enrolment, what in it was marked complete and the attempts at its checks.

The levels shown are the ones **on the open path**: opening a course from the Desk shows Desk and Course; a module adds Module; a lesson adds Lesson; an article adds Article. A **practice opened from the course's Project** goes straight to its article (Desk, Course, Module, Lesson, Article).

## Sizes

The deepest level is **Max**, the one above it **Mid**, the others **Min** (the Writer's rule, `levelSizes.ts`). A level's chevron toggles it between Min and Mid; the **title** brings the focus back to that level and closes everything below it. At Max a level's tabs are tiles on the split grid; at Mid one tab at a time, in one column; at Min a level is its header and a line of what it is and what is in it ("2 modules and 3 articles; 1 of 2 lessons complete."). The side column is the Writer's: dragged from its right edge, double-click puts it back.

## Colours

The Desk is the theme's own hue. Every level below it is a **course's colour**: its own hue or its curriculum's (the Writer's `BookScope` re-tints the tokens), with the zone's own saturation and lightness and white text on the fill, so text stays readable for every hue (the audited level pairs in [Contrast](../../contrast.md)). Nothing here is a literal colour: the panel and the rows use `--wr-fill`, `--level-wash*` and `--on-accent`.

## Lists

A list of things to open (`.lrList`) is a row each (`.lrRow`, a faint wash of the level's ink): an **open button** with the icon, the title (bold) and a second line, then its state in a framed chip (`.lrBadge`: the row's own ink on its own wash, framed by `--level-line`, so no new colour pair), and at the right end its **icon buttons** (18px icon in a 32px box, `aria-label` and `title`): **Continue …** (`PlayIcon`), **Enrol in …** and **Leave …** (pressed) on a course. A button turned off (Enrol on a locked course) is dimmed, with what it needs in its tooltip. A row that opens nothing (a practice's check) is `.lrRow--static`; a locked row is `.lrRow--locked`. The curriculum in the Catalog is a group (`.lrGroup`) with its name in capitals, what it is, and its courses.

## What is kept

On this machine (`scriblr.training.*`: the keys keep Learning's old name, `LEARNING_KEY_PREFIX`, so nothing saved before the rename is lost): where you are (the open course, module, lesson and article), the courses enrolled in, and the Min/Mid toggles. A stored path that names something that is gone is cut to what is (a path kept before articles is cut at its lesson).

## Data

The courses and one learner's progress come from the backend (`/api/training`; `training.json` and `training-progress.json`: the backend keeps the old name), through `learning/learningStore.ts`; the levels are not drawn until they have loaded (a **loading line** `.lrStatus`, or the error and a **try again** icon button). A **curriculum is a collection of courses** (a course may be in several, or none: those are listed under **Other courses** in the Catalog). A course has modules, one project and one exam; a module has lessons and one test; a lesson has an introduction, articles and one quiz; an article has its reading, its exercises and at most one practice. Everything written is [markup](../Markup/README.md). A course's colour is its own hue, else its first curriculum's.

- **Progress on the Desk**: an enrolled course's row in Continue says its next step and how far along it is, or "Complete"; the Course level folded to Min says "2 modules and 3 articles; 1 of 2 lessons complete."
- **Completion buttons**: a course, module, lesson or article (its first tab's page head) and a practice (its Practice tab) has a button that marks it complete, `aria-pressed` when it is (a 32px box, the 18px checkbox icon, `aria-label` "Mark X complete" / "Mark X not complete").
- **Assessments**: the Exams, Test and Quiz tabs list each with its description, **pass mark** and how the learner did ("Not tried yet", "Best 85.5%, passed"), and a **Take** button (`PlayIcon`, *Take Quiz 1*). Taking one opens it in the tab (`.lrQuiz`, a region named by its title): **Back** (`ChevronLeftIcon`), its title, its About, then the questions on one page ([the quiz taker](../Markup/README.md#quiz-texts): Hint, never Show the answer, **Submit**, the review and **Take it again**). Submit keeps the score as a result through the API, and a pass marks the lesson, module or course it checks complete; Back shows the list with the new result.
- **Reading**: a lesson's introduction, an article's reading, its exercises and a practice's task are markup, formatted in the level's ink (`.lrMaterial`), with **Copy as plain text** above it; a knowledge check sits on the level's own wash. An About paragraph shows a description in full, a row's second line only its first line (`MarkupInline`).
- A failed change shows its message (`role="alert"`) on the Desk and leaves things as they were.

## Don't

- Don't open a level the path does not reach (a module with no course, an article with no lesson).
- Don't let a locked module or lesson open from its row, or show checks to take on a locked page.
- Don't make a state chip a filled block of a new colour: frame it, in the row's ink.
- Don't colour a level with a literal: take the level's tokens.
- Don't put Learning in the User panel again: it is an interface of its own.
