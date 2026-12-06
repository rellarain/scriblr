# Instructor (the Learning builder)

The **Instructor** console is where the Learning courses are written. It is a console of the Admin panel (the AUI), beside Resources, with the graduation-cap icon; Learning (LUI, `/learn`) shows whatever is saved here.

Code: `admin/instructor/` (`InstructorConsole.tsx`, `InstructorTree.tsx`, `InstructorEditor.tsx`, `useInstructor.ts`, `instructorModel.ts`, `instructor.scss`); a practice check in words is `learning/practiceChecks.ts`.

## Anatomy

`.instPage` holds a bar (the title and the **Save cluster**) and `.instSplit`: the **tree** (`.instTree`, 300px) and the **open item** (`.instEditor`). Below 640px of its own width the tree stacks above the editor. The page keeps the Admin's accent.

- **Tree**: a curriculum with its courses under it (a course in two curricula appears under both), then **Other courses** (in none). Under a course: its modules (each with its lessons, then its **test**), its **project** and its **exam**. Under a lesson: its **articles**, then its **quiz**. Under an article: its **Exercises** and, when it has one, its **Practice** (rows with no grip and no title of their own: they go where the article goes). A row is a **grip**, a fold caret (when something is under it), the kind's icon and the title. The two buttons in the head add a **curriculum** and a **course** (a course joins the curriculum that is selected).
- **Editor**: the kind of the open item in a chip, the buttons that add what it holds (icons with a "+"), **delete**, then the fields: **Title** (1-200 characters, required) and **Description** (in the [markup](../Markup/README.md) editor) for everything that has a title, and by kind:
  - *curriculum*: **colour** (the hue slider; a button takes the colour away), its **service** (a select: *User training: every plan*, *Writer: the Writer and Both plans*, *Reader: the Reader and Both plans*; Learning follows the plan, UUI U1), and **its courses** in order (reorder, take out, an Add course select);
  - *course*: **colour** (a course follows its curriculum's unless it is given one: the *inherit* button), **In curricula** check boxes, **Requires** (other courses, in order; a course that requires this one, directly or not, is never offered: no loops) and the **wait after a failed test or exam** (`.instNumberRow`, 0-720 hours; 0: the next try opens at once; quizzes always open again at once);
  - *module*: **Requires**, only what comes before it in its course (earlier modules, and lessons of earlier modules: "Module: Acts", "Acts › The middle");
  - *lesson*: the **Introduction** (markup: Write, Read-only, Side by side, its checks and cheat sheet) and **Requires** (earlier modules and lessons, never its own module);
  - *article*: the **Reading** (markup);
  - *exercises*: the **Questions** that check the article (markup), and what each covers. An article's exercises come with it and go with it: they have no delete button;
  - *practice*: **The task** (markup) and the **Checks on the course project** (`.instChecksList`): each check is a row of selects and fields (the area: Outline, Plot, Draft, Worldbuilding, Reader book; *at least* a number; what it counts, by area; where, when the area has a place: *Under the node titled*, *On the plotline titled*, *In the node titled*, *In the chapter titled*; the fields filled, for Worldbuilding, or the keywords) with the check in words under it ("At least 2 scenes under “Chapter 3”", "300 words", "A character with Goal filled"). At most 20 checks. An article has **one practice**;
  - *quiz, test, exam*: the **pass mark** (a stepper, `.instStep`: 1 a click, 10 with Shift, 0-100), **Questions a sitting draws** (quiz and test: a number, "of 12 in the bank"; 0: every question, shuffled), the **Question bank** (the exam's is the **Test bank**: it is taken as the pre-test and the post-test, each sitting drawing at least one question an article), written in the markup editor (on a `?????` line its picker lists the questions of every bank and every article's exercises to pull in), and what each question covers. Each question gets its **permanent id** when the course is saved (`????#q7f3a`), and the field shows it; a pasted copy of an id gets a fresh one. A lesson holds **one quiz**, a module **one test**, a course **one exam** and **one project**: the add button is turned off with the reason (*A lesson has one quiz: write more questions in it.*);
  - *project*: a note (the project gathers every article's practice; a writing course's project is a Writer project of its title, made when a learner enrols).
- **What each question covers** (`.instCovers`, under a bank or exercises): a row a saved question, its prompt, a chip of where it covers (its **home**: the article, lesson or module it was written in, the whole course for the exam) and a **Tag…** select of the course's modules, lessons and articles. A tag (`.instChip`, with a button to take it off) replaces the home: a wrong answer flags what the question covers for review.
- **Move to** (module, lesson, article, quiz, test, project, exam): a select of the places it can go ("Course › Module › Lesson"). An article takes its exercises and practice with it. It says what else changes: what required the item, and question tags naming it, stop naming it once it leaves its course.

## Ordering

Every list orders by the **grip** (drag) or **Alt + Up / Down** on the grip, inside its own list only: an item dropped on another list is ignored (use **Move to**). A curriculum's course list and an item's Requires list order the *references*, not the items. Requires that no longer come before their item (after a reorder) are dropped.

## Saving

The Save cluster behaves as in the Writer: **autosave is off by default**, so the Save button is the norm, and the toggle is in the cluster. The whole document goes in one request and the answer is handed to Learning, so an open Learning page shows it at once. A save the server would refuse (a blank title) is **held**: the item shows the reason beside it (`.instFault`, with the red edge) and the Save button says "Cannot save yet". What the server refuses is shown as readable text.

## Deleting

A delete asks first, in place (`.instConfirm`: *Confirm* / *Cancel*), except for an item nothing has been written in. It takes what is inside it (an article its exercises and practice; a practice its checks), and the **references to it**: a deleted course leaves its curricula and the courses that required it; a deleted module, lesson or article leaves what required it and the question tags naming it. Progress is kept by id; the server drops the progress of an id that is gone.

## Ids

Ids are made once (`writer-xxxxxx`) and never shown or edited: they are what progress is kept by, so renaming, reordering and moving keep a learner's progress. A question's id is unique only within its text, so what it covers is kept by its owner and id (`<bank id>#q7f3a`).

## Tokens

Surfaces `surface-raised`, `ov-sink-1`, `ov-sink-2`, `hairline`; text `ink`, `ink-muted`; `accent` for the open row; `alert` for a fault. Space and type from the scales. No literal colours.

## Don't

- Don't let a title be saved blank: the server refuses it.
- Don't offer a requirement that comes later in the course, its own module, or a course that would make a loop: the server refuses them.
- Don't tag a question with something of another course: the server refuses it.
- Don't delete an article's exercises on their own: they belong to the article.
- Don't show ids to the author, or make them editable.
- Don't re-copy the courses from Learning while the author is typing: the draft is copied once.
