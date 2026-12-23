# Learning: five stacked levels

Learning (LUI, at `/learn`) is where users learn the app. It was called Training (at `/train`, which now goes to `/learn`); it replaced the Translator in the page switcher, and it was the User panel's Training console before that. It is **five stacked levels** ([The panels](#the-panels), below): the deepest level on the path has the focus, and the ones above it stand in a side column.

Code: `assets/Interfaces/LUI.tsx` (the page, `.lUI.wr`), `learning/LearningLevels.tsx` (the levels and the side column), `learning/learningTabs.tsx` (each level's tabs), `learning/LearningPage.tsx` (a tab's body and its lists), `learning/learningPath.ts` (the path and the sizes, pure), `learning/useLearningState.ts` (what is kept), `learning/learningPages.ts` (what each page is), `learning/learningStore.ts` (the courses and progress, from the backend), `learning/learningContent.ts` (lookups, colour, progress), `learning/learningPlan.ts` (locks, what each needs, the next step, how far along, what to suggest; pure), `learning/CourseHome.tsx` (a course's Home), `learning/LearningCheck.tsx` (taking a quiz, test or exam, and an article's exercises), `learning/ExamPanel.tsx` (the exam as the pre-test and the post-test), `learning/learningSitting.ts` (a bank's questions, the drawn sitting, what each covers, the wait, what to review; pure), `learning/practiceChecks.ts` (a practice check in words), `learning/learning.scss`; the panels, tabs and side-column handle are in `writer/levels/` (the Writer was laid out in levels until it became a [bookcase](../Bookcase/README.md)).

## The levels

| Level | Tabs | Holds |
|---|---|---|
| **Desk** | Continue, To review, Time this week, Catalog, Schedule; Help and Settings open as the column on the level's right (SR3, SC1) | **Continue**: each course enrolled in with its next step and how far along it is ("Next: Wants and needs › The need · 13% · 1 to review"), the one worked on last first, complete courses last; its **Continue** button goes straight to the step. **To review**: what wrong answers point to, by course, each opening its place. **Schedule**: the global [Schedule](../Schedule/README.md) with the learning lane alone (GS11): study sessions and learning deadlines (made with its creator), and each course enrolled in as a **phase** from the day of enrolment, its modules its milestones (reached as each is complete) and each module a checklist of its lessons; an unfinished course ends, by estimate, after half an hour of study a day for what is left, or by the day a staff course is to be recertified. **Catalog**: every course, grouped by **curriculum** (a curriculum is a collection of courses): its length and what it requires, a chip of its state (*Complete*, *Enrolled · 44%*, *Locked*, *Suggested next*) and Enrol or Leave. |
| **Course** | Home, Modules, Project, Exam | One course: its **Home** (below), its modules (each with its state), its **project** (below), which lists every article's practice (the article, its lesson, how many of its checks are met and Met or Not yet; a row opens the article), and its **exam**, taken as the pre-test and the post-test (below). |
| **Module** | Lessons, Test | A general skillset within the course (its lessons, each with its state); its test checks the module. |
| **Lesson** | Articles, Quiz | A topic within the module: its **introduction** above its articles (*Done* or *Tested out* on each); its quiz checks the lesson. |
| **Article** | Reading, Exercises, Practice | One concept: the **reading**, its **exercises** (the questions that check it, answered here: below) and its **practice** (applying it to the course project: the task and each check in words, with how much the project has of it and Met or Not yet: below). |

## A course's Home

The Course level opens on **Home** (`CourseHome.tsx`), in parts with headings (`.lrSection`, `.lrSectionTitle`):

- **Details and prerequisites**: the description, then facts in label and value pairs (`.lrFacts`, a `dl`): *In* (its curricula), *Length* ("2 modules · 2 lessons · 3 articles") and *Requires* (each required course, complete or not; "Nothing: it can be started at once.").
- **Progress and Continue**: for a course enrolled in, what is done of each part (*Articles* done, *Quizzes* and *Tests* passed, *Practice* met, *Done* as a share), then the **next step** on the level's wash (`.lrNext`: "Next: **Collisions › When they collide**" and the Continue button). Not enrolled: Enrol, or what it still needs ("Locked: needs Story basics complete.", Enrol turned off). The course's mark-complete button is on Home's head.

- **To review** (when there is any): the articles, lessons and modules wrong answers point to, each opening its place, with a chip (*To review*, or *Refresh* for an article the pre-test found partly known), the check that flagged it, when, and how many answers were wrong ("From Quiz: Wants and needs, Dec 4, 10:20 (2 wrong)").
- **Exam, project and certificate**: the *Pre-test* ("Dec 4, 10:20: 7 articles tested out, 4 to refresh (2 refreshed since)", *Skipped*, or that it is due), the *Post-test* ("Opens when the rest is complete: 18 articles, 7 quizzes, 3 tests and 7 practice to go.", or how it went), the *Project* ("Lighthouse Exercises: 5 of 12 practice met") and the *Certificate* ("When the course is complete", or "Earned Dec 5, 15:00" with **Save as PDF**, `PrintIcon`, which prints the [Portfolio](../AppShell/README.md)'s certificate sheet alone).

The *Articles* and *Quizzes* facts count what the pre-test tested out of ("14 of 32 done (7 tested out)", "4 of 11 passed (2 lessons tested out)"). The time spent joins Home in L6.

## The exam: the pre-test and the post-test

The Exam tab (`ExamPanel`) is two rows: **The pre-test** and **The post-test**, one exam taken both ways, each sitting drawn from the test bank with **at least one question an article** (for each article, one of the questions that cover it, at random; and every question that covers no article), so no two sittings need be the same exam.

- **The pre-test** is due before the first article (Continue's first step, "Next: the pre-test"): **Take the pre-test** (`PlayIcon`) or **Skip the pre-test** (`ForwardIcon`); it is taken once, and the server refuses it once an article is done. An article whose questions are all answered right is **tested out of** (done, *Tested out*); one with some right and some wrong is flagged to **refresh** (on To review, until its exercises are answered right); one all wrong is learnt as usual. A lesson or module whose articles are all tested out of is complete (*Tested out*). It keeps no attempt, and says what it did ("You tested out of 2 articles; 1 to refresh").
- **The post-test** opens once the rest of the course is complete (every article done or tested out, every quiz and test passed or its lesson or module complete, every practice met; the server holds it until then): its row says what is left, then how it went; **Take the post-test** is turned off until it opens and during a wait after a failed try. Once it has been taken everything is open (no locks), to review what it points to. Passing it completes the course and earns its **certificate**.

A course with no exam is complete once the rest of it is.

## Checks

A quiz, test or exam is taken in its tab (`LearningCheck`, in place of the list, with Back). Its row says its pass mark, how much of its bank a sitting draws ("Draws 6 of 14"), how the learner did, and, for a test or exam failed last time, when it opens again ("The next try opens Dec 6, 09:00": the course's wait after that attempt; **Take** is turned off until then, and the server refuses it). Quizzes open again at once.

- **A sitting** is drawn from the bank each time: the bank's own questions and those it pulls in, shuffled, the first *draw* of them (0, or a bank no bigger than the draw: all of it). It says so above the questions ("6 questions drawn from a bank of 14 · pass mark 70%").
- **Each question** (`.lrCheckQ`) is headed by its number and kind (`.lrCheckKind`: *1 · Choice*, *Fill in*, *Short answer*, *Longer answer*, *Free writing*), once submitted how it did in a framed chip (*Right*, *Wrong*, *Half*, *60%*, *Kept*) and what it covers (`.lrCheckCovers`: its tags, else its home: an exercise's article, a quiz's lesson, a test's module; a pulled-in question keeps its own). The **score reasoning** is the question revealed ([the markup's review](../Markup/README.md#knowledge-checks)): the chosen option's explanation, the accepted answers with their credit and why they count, or the keyword check's terms used and not used.
- **Submit** keeps the score and every answer (`POST /api/training/attempts/{id}` with its answers). Then the status (*Score 58% · not passed (pass mark 70%)*), **what to review** ("To review: The need (2 wrong). It is flagged on the course's Home and on the Desk.") and **Take it again** (a new draw; a test or exam failed waits for its course's wait).
- **To review**: the server flags what a wrong answer covers (its tags or its home) and clears what a check covered with only right answers, so an article flagged by a quiz clears once its exercises are answered right again.

**An article's exercises** (`LearningExercises`, the Exercises tab) are all its questions, unshuffled: "1 of 3 answered" above them; **Check my answers** keeps the ones with an answer (`POST /api/training/exercises/{id}`), a question answered right (or, for free writing, written) stays answered and shows as such, and **Try again** opens the ones not right. **Free writing** is kept and can be revised (the pencil on it). Once every question is answered the article is done.


## Staff courses and recertification (L8)

A course can be needed for staff roles (the Instructor sets them). Its **Catalog** row says so (*Needed for the Helper and Admin roles · recertify every 12 months*), and its Home's details add **For staff** with the same words. Past its recertification time, a complete role course asks to be recertified: the Catalog chip is **Recertify**, the Continue row *Complete · recertify: retake the post-test* with **Continue** to the course's Exam, and the Home's certificate *· recertification due: retake the post-test* (before that, *· recertify by Dec 5, 15:00*). Passing the post-test again recertifies it (its completion moves to then).

## Disputes (L7)

Under a checked question whose typed answer was marked wrong or earned only part (a fill-in or short answer; not a choice, check boxes, a keyword check or free writing, and not in the pre-test), a learner enrolled in the course can **dispute** it (`DisputeBox.tsx`): **Dispute question 2** (`FlagIcon`) opens *Why “overcome” should count* (a text box) with **Send to the instructors** (`OutboxIcon`, enabled once there is a reason) and **Cancel**. Sent, the question says *Disputed: waiting for an instructor.*; decided, *Your dispute was accepted: “overcome” now earns half credit.* (with the rationale) or *Your dispute was declined:* and why (`.lrDisputeState`, a rule in the level's line, the ink once decided). It is judged in the Office Inbox's Disputes ([Feedback](../Feedback/README.md)).

## Time (L6)

Learning time is counted in **10-minute blocks** with activity on a course enrolled in: a click, key, wheel, scroll or typing on its pages (not the panels over them), a check being taken (every minute), and the Writer while its project is open. The server keeps the blocks by course and day (`progress.time`); a block counts once.

- **Time this week** (a Desk tab, `ClockIcon`; `TimePanel.tsx`): "**1 h 10 min** learned" (`.lrTimeBig`, the title size) and, beside it in the soft ink, "of 4 h planned in study sessions" (or "No study sessions planned this week"); a bar for each day (`.lrWeek`: the bar is the level's ink on a track of `level-wash-lo`, 88px high, scaled to the longest day or plan and at least an hour; that day's study sessions are a 2px dashed rule in the ink; today's name is bold and underlined; the whole is one image whose label lists each day's minutes against its plan), each course's time this week (`LearningFacts`: "Scenes that turn · 1 h 10 min (30 min of it in the Writer, on its project)", or "No learning time this week yet."), and how it is counted.
- **Continue** rows add the course's time once there is some ("Next: Wants and needs › The need · 14% · 50 min"); a course's **Home** has a *Time* fact under *Done*.
- Nothing counts on the Desk itself, or for a course not enrolled in.

## The course project and its practice (L5)

A writing course's **project** is a Writer project made when the learner enrols (`progress.projects`); it takes no shelf until the course is complete, when [Portfolio](../AppShell/README.md) shelves it (the Writer's shelf meta says "Course project, on no shelf until the course is complete"). A reading course's practice is on a book of the learner's Reader, chosen on the Project.

- **Where the practice is** (`Workplace` in `ProjectPanel.tsx`, on the level's wash, `.lrNext`): "**Lighthouse Exercises**: a Writer project made when you enrolled; it takes a shelf when the course is complete." with **Open Lighthouse Exercises in the Writer** (`TypewriterIcon`, the Writer's own icon: the app switches to the Writer, which opens the project); for a reading course, a select, "The book your practice is on" (`.lrSelect`, the level's input tokens: "No book in your Reader yet" when there is none), and **Open the Reader** (`BookOpenIcon`). Not enrolled: "Enrol to get the course project: its practice is checked on it."
- **The Project tab** (`ProjectPanel`): the project's description, where the practice is, then every practice as a row (`LearningList`: the article's title, the task, "Wants and needs · 1 of 1 check met", and a badge, **Met** or **Not yet**), and under them the check bar (`.lrCheckBar`): **Check the practice again** (`RestoreIcon`) and "Checked on the project as you work; a practice whose checks are all met is done."
- **An article's Practice tab** (`PracticeChecks`): each check in words ("A character with Goal filled", "At least 2 highlights in chapter 3") with "0 of 2 on the project" and its badge, where the practice is, and the check bar ("Every check is met: the practice is done." once it is).
- **When it is checked**: on the server (`POST /api/training/practice/{courseId}`), each time the Project or a Practice opens and on Check again. A practice whose checks are all met is marked complete; one with no checks keeps its mark-complete button.

## Locks and the next step

A **module** that requires something not complete yet, and a **lesson** that does or whose module does, is **locked**: its row shows a lock in place of its icon and does not open (`.lrRowOpen--locked`), its second line says what it needs ("Needs: Goals and stakes complete"), its chip says *Locked*, and it has no mark-complete button. A page the path reaches while it is locked (a requirement added later) shows the lock and what it needs at its top (`.lrLocked`, `role="note"`) and nothing to take or mark. A **course** that requires others not complete is locked the same way in the Catalog and on its Home; the server refuses to enrol in it.

The **next step** (`nextStep`) is the first thing not done in reading order, past what is locked: each lesson's articles (the article's Reading), then its quiz (the lesson's Quiz tab), each module's test after its lessons (the module's Test tab), then the practice not met (the article's Practice tab), then the exam (the course's Exam tab). Continue opens that level and tab (`levelNav.requestTab`). A course was **worked on last** by the latest of its enrolment, what in it was marked complete and the attempts at its checks.

The levels shown are the ones **on the open path**: opening a course from the Desk shows Desk and Course; a module adds Module; a lesson adds Lesson; an article adds Article. A **practice opened from the course's Project** goes straight to its article (Desk, Course, Module, Lesson, Article).

## Sizes

The deepest level is **Max**, the one above it **Mid**, the others **Min**. A level's chevron toggles it between Min and Mid; the **title** brings the focus back to that level and closes everything below it. At Max a level's tabs are tiles on the split grid; at Mid one tab at a time, in one column; at Min a level is its header and a line of what it is and what is in it ("2 modules and 3 articles; 1 of 2 lessons complete."). 

## The panels

A level is a `LevelPanel`: a flat fill of its colour (`--wr-level-fill`), a header and a body, always in white text (`--on-accent`, set once by the panel).

- **Header** `.wrLevelHeader`: at least 40px tall. The **title** (`.wrLevelTitle`, 14px bold capitals, 1.5px apart) brings the level to the focus; the **chevron** at its right end folds it to Min. Then the **tabs** (`.wrTabBar`: 30 x 30 buttons, icons 18; the one open is filled with the user's accent), the search and Save, and **Help and Settings** in a container of their own. In a narrow header the tabs drop under the title.
- **Tabs**: at Mid one shows at a time; at Max each opens or closes a tile of the [split grid](../SplitTiles/README.md). Help and Settings are not tabs: each opens as a column along the level's right side (`components/SideColumn.tsx`), one at a time, and Escape closes it.
- **Body** `.wrLevelBody`: `level-fill-1`, padding 8 / 12 / 12; each thing in it a step deeper, to `level-fill-4`.
- **The side column** (`.wrLevelsSide`): 280 to 460 wide (32%), dragged from its right edge between 200 and 60% of the page; a double click puts it back. Kept on this machine (`scriblr.writer.sidebar`).

## Colours

The Desk is the theme's own hue. Every level below it is a **course's colour**: its own hue or its curriculum's (the Writer's `BookScope` re-tints the tokens), with the zone's own saturation and lightness and white text on the fill, so text stays readable for every hue (the audited level pairs in [Contrast](../../contrast.md)). Nothing here is a literal colour: the panel and the rows use `--wr-fill`, `--level-wash*` and `--on-accent`.

## Lists

A list of things to open (`.lrList`) is a row each (`.lrRow`, a faint wash of the level's ink): an **open button** with the icon, the title (bold) and a second line, then its state in a framed chip (`.lrBadge`: the row's own ink on its own wash, framed by `--level-line`, so no new colour pair), and at the right end its **icon buttons** (18px icon in a 32px box, `aria-label` and `title`): **Continue …** (`PlayIcon`), **Enrol in …** and **Leave …** (pressed) on a course. A button turned off (Enrol on a locked course) is dimmed, with what it needs in its tooltip. A row that opens nothing (a practice's check) is `.lrRow--static`; a locked row is `.lrRow--locked`. The curriculum in the Catalog is a group (`.lrGroup`) with its name in capitals, what it is, and its courses.

## What is kept

On this machine (`scriblr.training.*`: the keys keep Learning's old name, `LEARNING_KEY_PREFIX`, so nothing saved before the rename is lost): where you are (the open course, module, lesson and article), the courses enrolled in, and the Min/Mid toggles. A stored path that names something that is gone is cut to what is (a path kept before articles is cut at its lesson).

## Data

The courses and one learner's progress come from the backend (`/api/training`; `training.json` and `training-progress.json`: the backend keeps the old name), through `learning/learningStore.ts`; the levels are not drawn until they have loaded (a **loading line** `.lrStatus`, or the error and a **try again** icon button). A **curriculum is a collection of courses** (a course may be in several, or none: those are listed under **Other courses** in the Catalog). A course has modules, one project and one exam; a module has lessons and one test; a lesson has an introduction, articles and one quiz; an article has its reading, its exercises and at most one practice. Everything written is [markup](../Markup/README.md). A course's colour is its own hue, else its first curriculum's.

- **Progress on the Desk**: an enrolled course's row in Continue says its next step and how far along it is, or "Complete"; the Course level folded to Min says "2 modules and 3 articles; 1 of 2 lessons complete."
- **Completion buttons**: a course, module, lesson or article (its first tab's page head) and a practice with no checks (its Practice tab: "No checks: mark it complete when it is done.") has a button that marks it complete, `aria-pressed` when it is (a 32px box, the 18px checkbox icon, `aria-label` "Mark X complete" / "Mark X not complete").
- **Assessments**: the Exams, Test and Quiz tabs list each with its description, **pass mark** and how the learner did ("Not tried yet", "Best 85.5%, passed"), and a **Take** button (`PlayIcon`, *Take Quiz 1*). Taking one opens it in the tab (`.lrQuiz`, a region named by its title): **Back** (`ChevronLeftIcon`), its title, its About, then the questions on one page ([the quiz taker](../Markup/README.md#quiz-texts): Hint, never Show the answer, **Submit**, the review and **Take it again**). Submit keeps the score as a result through the API, and a pass marks the lesson, module or course it checks complete; Back shows the list with the new result.
- **Reading**: a lesson's introduction, an article's reading, its exercises and a practice's task are markup, formatted in the level's ink (`.lrMaterial`), with **Copy as plain text** above it; a knowledge check sits on the level's own wash. An About paragraph shows a description in full, a row's second line only its first line (`MarkupInline`).
- A failed change shows its message (`role="alert"`) on the Desk and leaves things as they were.

## Don't

- Don't open a level the path does not reach (a module with no course, an article with no lesson).
- Don't let a locked module or lesson open from its row, or show checks to take on a locked page.
- Don't make a state chip a filled block of a new colour: frame it, in the row's ink.
- Don't show Show the answer in a check, or score free writing.
- Don't let a test or exam be taken again before its wait is over.
- Don't offer the pre-test after the first article, or twice; don't open the post-test before the rest is complete.
- Don't colour a level with a literal: take the level's tokens.
- Don't put Learning in the User panel again: it is an interface of its own.
