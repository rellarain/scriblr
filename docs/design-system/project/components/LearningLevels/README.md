# Learning: five stacked levels

Learning (LUI, at `/learn`) is where users learn the app. It was called Training (at `/train`, which now goes to `/learn`); it replaced the Translator in the page switcher, and it was the User panel's Training console before that. It is **five stacked levels** laid out as the Writer's are ([Level panels](../LevelPanels/README.md)): the deepest level on the path has the focus, and the ones above it stand in a side column.

Code: `assets/Interfaces/LUI.tsx` (the page, `.lUI.wr`), `learning/LearningLevels.tsx` (the levels and the side column), `learning/learningTabs.tsx` (each level's tabs), `learning/LearningPage.tsx` (a tab's body and its lists), `learning/learningPath.ts` (the path and the sizes, pure), `learning/useLearningState.ts` (what is kept), `learning/learningPages.ts` (what each page is), `learning/learningStore.ts` (the courses and progress, from the backend), `learning/learningContent.ts` (lookups, colour, progress), `learning/learning.scss`; the panels, tabs and side-column handle are the Writer's (`writer/levels/`).

## The levels

| Level | Tabs | Holds |
|---|---|---|
| **Desk** | Courses, Catalog, Schedule, Settings, Help | **Courses**: the ones enrolled in. **Schedule** (UUI U5): study sessions and learning deadlines on the [Schedule console](../AppShell/README.md). **Catalog**: every course, grouped by **curriculum** (a curriculum is a collection of courses), each with an Enrol button. |
| **Course** | Modules, Exams, Projects | One course's content: its modules (and, in them, the lessons), the exams (learning checks for the whole course) and the projects (a system of exercises that produces a working product). |
| **Module** | Lessons, Tests | A collection of specific topics within a course; its tests check the module's content. |
| **Lesson** | Material, Quizzes, Exercises | Focused learning material on one topic; its quizzes check it, to mark it complete; its exercises are repeated practice. |
| **Practice** | (none) | One exercise or one project, worked on. |

The levels shown are the ones **on the open path**: opening a course from the Desk shows Desk and Course; a module adds Module; a lesson adds Lesson; an exercise adds Practice. A **project opened from the Course level goes straight to Practice** (Desk, Course, Practice): it belongs to the course, not to a lesson.

## Sizes

The deepest level is **Max**, the one above it **Mid**, the others **Min** (the Writer's rule, `levelSizes.ts`). A level's chevron toggles it between Min and Mid; the **title** brings the focus back to that level and closes everything below it. At Max a level's tabs are tiles on the split grid; at Mid one tab at a time, in one column; at Min a level is its header and a line of what it is and what is in it. The side column is the Writer's: dragged from its right edge, double-click puts it back.

## Colours

The Desk is the theme's own hue. Every level below it is a **course's colour**: its own hue or its curriculum's (the Writer's `BookScope` re-tints the tokens), with the zone's own saturation and lightness and white text on the fill, so text stays readable for every hue (the audited level pairs in [Contrast](../../contrast.md)). Nothing here is a literal colour: the panel and the rows use `--wr-fill`, `--level-wash*` and `--on-accent`.

## Lists

A list of things to open (`.lrList`) is a row each (`.lrRow`, a faint wash of the level's ink): an **open button** with the icon, the title (bold) and a second line, and at the right end one **icon button** (18px icon in a 32px box, `aria-label` and `title`): **Enrol in …** and **Leave …** (pressed) on a course. The curriculum in the Catalog is a group (`.lrGroup`) with its name in capitals, what it is, and its courses.

## What is kept

On this machine (`scriblr.training.*`: the keys keep Learning's old name, `LEARNING_KEY_PREFIX`, so nothing saved before the rename is lost): where you are (the open course, module, lesson and exercise or project), the courses enrolled in, and the Min/Mid toggles. A stored path that names something that is gone is cut to what is.

## Data

The courses and one learner's progress come from the backend (`/api/training`; `training.json` and `training-progress.json`: the backend keeps the old name), through `learning/learningStore.ts`; the levels are not drawn until they have loaded (a **loading line** `.lrStatus`, or the error and a **try again** icon button). A **curriculum is a collection of courses** (a course may be in several, or none: those are listed under **Other courses** in the Catalog); a course has modules, projects and exams, a module has lessons and tests, a lesson has exercises, one quiz and its material (in the [markup](../Markup/README.md), as every description and an assessment's questions are); a project names exercises of its course. A course's colour is its own hue, else its first curriculum's.

- **Progress on the Desk**: an enrolled course's row says how far through it is ("2 of 5 lessons complete", or "Complete").
- **Completion buttons**: a lesson, module, exercise, project or course (the first tab's page head, and the Practice page's) has a button that marks it complete, `aria-pressed` when it is (a 32px box, the 18px checkbox icon, `aria-label` "Mark X complete" / "Mark X not complete").
- **Assessments**: Exams, Tests and Quizzes list each with its description, **pass mark** and how the learner did ("Not tried yet", "Best 85.5%, passed"), and a **Take** button (`PlayIcon`, *Take Quiz 1*). Taking one opens it in the tab (`.lrQuiz`, a region named by its title): **Back** (`ChevronLeftIcon`), its title, its About, then the questions on one page ([the quiz taker](../Markup/README.md#quiz-texts): Hint, never Show the answer, **Submit**, the review and **Take it again**). Submit keeps the score as a result through the API, and a pass marks the lesson, module or course it checks complete; Back shows the list with the new result.
- **Material**: a lesson's markup, formatted in the level's ink (`.lrMaterial`), with **Copy as plain text** above it; a knowledge check sits on the level's own wash. An About paragraph shows a description in full, a row's second line only its first line (`MarkupInline`).
- A failed change shows its message (`role="alert"`) on the Desk and leaves things as they were.

## Don't

- Don't open a level the path does not reach (a module with no course, a lesson with no module).
- Don't colour a level with a literal: take the level's tokens.
- Don't put Learning in the User panel again: it is an interface of its own.
