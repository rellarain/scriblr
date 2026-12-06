# LUI version 1: requirements

What the Learning UI must do to be complete (see the [roadmap](../roadmap.md)). LUI, at `/learn`, is where users, writers, readers and staff take courses. The courses are written in AUI's Instructor console.

**Interview**: the LUI round (seven rounds of questions, 2026-12-05) settled what Learning is; its decisions are below. LUI was phase 2 on the roadmap. The user brought its round forward and moved its version 1 into phase 1, built after UUI and before VUI. Its mockup comes next, approved before any code.

## Rules it follows

- **No placeholders**: every console and tile works end to end, or is moved to a later version here, by name.
- **The courses start over**: the placeholder courses are cleared; the user writes the new ones in the Instructor, in the shape below.
- **Learning follows the plan** (UUI U1): user courses on every plan, writer courses with Writer or Both, reader courses with Reader or Both; staff curricula for the staff roles (below).

## What a course is

| Part | What it is | Its check |
|---|---|---|
| **Home** | The course's details and the learner's progress in it | |
| **Module** | A general skillset, for one user type | its **Test** checks the module |
| **Lesson** | A general topic within its module's skillset: an **introduction** (in the markup), its articles in order, and its quiz | its **Quiz** checks the lesson |
| **Article** | A specific concept within its lesson's topic | its **Exercises** check the article; its **Practice** applies the article to the learner's course project |
| **Project** | Every article's practice in one course, gathered in one place | its practice checks |
| **Exam** | The whole course, drawn from its **test bank** | taken as the **pre-test** and the **post-test** |

**Practice** is what the round first called "applications": an exercise where the learner applies the article to their ongoing course project.

## The levels

Learning keeps its stacked levels, one a depth, as the Writer has them: the deepest open has the focus (Max), the one above it Mid, the rest Min.

| Level | Its tiles |
|---|---|
| **Desk** | **Continue** (each enrolled course with its next step, the one worked on last first), **To review** (everything flagged by wrong answers, by course), **Time this week** (learning time against the study sessions on the Schedule), the **Catalog** (each course's prerequisites and role gates; a locked course shows what it still needs; what to take next is suggested), Schedule, Settings, Help |
| **Course** | **Home**, Modules, Project, Exam |
| **Module** | Lessons, Test |
| **Lesson** | the introduction and its Articles, Quiz |
| **Article** | the reading, Exercises, Practice |

**A course's Home** shows:
- its **details and prerequisites**: what it is, its curricula, its length (modules, lessons, articles), and what it requires, with what is still missing;
- its **progress and Continue**: what is done or tested out of, the next step, and the time spent;
- **To review**: the articles, lessons and modules flagged by wrong answers (a failed check, the pre-test or the post-test), each opening its place;
- the **exam, project and certificate**: the pre-test and post-test results, the course project with its practice done, and the certificate once the course is complete.

## Checks

- **Banks everywhere**: a quiz, a test and the exam each draw a number of questions from their bank at each sitting (a bank no bigger than the draw is shuffled).
- **What an answer can be**:
  - **auto-checked questions** in the quiz markup (choice, fill-in), scored at once;
  - **typed answers matched to accepted answers** (ignoring case and spacing), with full or partial credit;
  - **keyword checks**: a longer answer passes when it uses the terms the Instructor lists;
  - **free writing**: kept, revisable and shown in Portfolio; it counts as done when submitted, has no score and can't be disputed.
- **Practice checks** on the course project: **outline** (counts of a kind, optionally under a named node), **plot** (plotlines, plotpoints, plotpoints placed on a moment, keywords), **draft** (words in a moment, a chapter or in all; a manual revision) and **worldbuilding** (characters, maps, items, and fields filled on them). A reading course's practice is checked on a book in the learner's Reader (its notes and highlights).
- **What a question covers**: where it was written (its exercise's article, its quiz's lesson, its test's module), unless the Instructor tags it with the articles, lessons or modules it covers. A question pulled into a bank keeps its home.
- **To review**: after a failed check, the articles, lessons and modules tied to the wrong answers are highlighted for the learner.
- **Prerequisites**: a module or lesson can require earlier items of the same course; a course can require other courses.
- **Attempts**: after a failed test or exam, the next attempt opens after a **wait** the Instructor sets. There is no limit on the number of attempts.

## The exam: pre-test and post-test

- **One exam, both ways.** Each sitting is drawn at random from the test bank, at least one question **per article**, so the pre-test and the post-test are never the same exam.
- **The pre-test** tests out **article by article**: an article is tested out of when its questions are answered right. A lesson or module whose articles are all tested out is complete. The articles answered wrong are flagged as needing a refresh.
- **The post-test** is taken once the rest of the course is complete. Everything is unlocked, and what wrong answers point to is flagged for review.

## Completion

A course is complete, and earns its **certificate**, when all of these hold:
- every article is done (its exercises answered, or the article tested out of);
- every quiz and test is passed (or its lesson or module tested out of);
- every practice check is met on the course project;
- the post-test is passed.

## The course project

- A **writing course's project is a Writer project made at enrolment**. It uses no shelf until the course is complete, and then takes one (UUI U7's rule: with no shelf free, clear a shelf, clear the course project or buy another shelf, or decide later).
- A **reading course's practice applies to a book in the learner's Reader** (notes and highlights); Portfolio shows it as the annotated copy.
- The **Project** console gathers every article's practice with its checks, and opens the project in the Writer (or the book in the Reader).

## Time

Learning time is counted in **10-minute intervals** of activity:
- on a Learning page (scrolling, answering checks, moving between articles);
- in the Writer, on a course's project (for that course);
- while taking a check.

It shows on the course's Home, the Desk (this week, against the study sessions planned), Portfolio's time learning (UUI U7) and the Activity Log.

## Disputes

- A learner can **dispute** an answer marked wrong, with a **rationale**.
- A dispute is **feedback to the instructors**, through the feedback pipeline: a message on the question's channel, checked in the Office Inbox, answered like other feedback; the learner sees the answer in Notifications.
- An instructor **approves or denies** it, with an explanation:
  - **denied**: the explanation is added to the **score reasoning** shown after that response is marked wrong;
  - **approved**: the answer becomes an **accepted alternative** (full or partial credit, with an optional rationale), and that attempt, and every past attempt with the same answer, is **re-scored**.

## Who Learning is for

- **Users, writers and readers**, by the plan (above).
- **Staff training**: curricula for the staff roles.
- **Courses gate roles**: applying for (or being made) **Helper, Admin, Instructor, Designer, Organizer** (an admin with bookclubs), **Manager, Director** or **Planner** requires that role's courses complete.
- **Recertify**: a role's courses expire after a time the admins set; the holder retakes the post-test to keep the role.
- **Visitors** (VUI's Writer and Reader Services pages) see each course's **outline**: its modules, lessons and articles by title, its description and its length. Nothing more in v1.
- **Translator training** waits for TUI (phase 3).

## The Instructor (AUI)

- **Instructor is a staff role** on the Office roster: only instructors write courses and judge disputes.
- The Instructor console writes the new shape: modules and tests, lessons (an introduction) and quizzes, articles with exercises and practice, the project, the exam and the test bank; each bank's draw; what a question covers; accepted answers with their credit, keywords, free writing; practice checks; prerequisites; the wait between attempts; a role course's recertification time.
- **A course's console** in the Instructor also shows:
  - **question statistics**: how often each question is answered wrong, the wrong answers given most, its disputes;
  - **course progress**: learners enrolled, how far along, tested out, where they stop, time spent;
  - **qualified helpers, live**: the helpers who completed the course, with their status (active, idle, inactive).

## Later

- Helper review of answers (the round chose disputes to instructors instead).
- A limit on the number of attempts (a wait between them instead).
- Visitors reading a first lesson or trying a sample quiz (the outline only in v1).
