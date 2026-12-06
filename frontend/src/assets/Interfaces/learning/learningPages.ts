// The pages of the Learning interface (LUI) and what each is, in the words shown on it (the first line of its tab, and under a level folded to
// Min). The definitions are the LUI round's (lui-v1.md).
export type LearningPageKey =
  | 'desk' | 'continue' | 'review' | 'time' | 'catalog' | 'course' | 'home' | 'curriculum' | 'module' | 'lesson' | 'article' | 'exercises' | 'practice' | 'quizzes' | 'tests' | 'exams' | 'project'

export const LEARNING_PAGES: Record<LearningPageKey, { label: string; definition: string }> = {
  desk: { label: 'Desk', definition: 'Your learning desk, with all the courses you are enrolled in.' },
  continue: { label: 'Continue', definition: 'Each course’s next step, the one you worked on last first.' },
  review: { label: 'To review', definition: 'What your wrong answers point back to, by course. Each opens its place.' },
  time: { label: 'Time this week', definition: 'Your learning time this week, against the study sessions on your Schedule.' },
  catalog: { label: 'Catalog', definition: 'All the courses, grouped in the curricula they belong to: what each needs, and what to take next.' },
  course: { label: 'Course', definition: 'One course: its modules, its project and its exam.' },
  home: { label: 'Home', definition: 'The course and how far you are in it.' },
  curriculum: { label: 'Curriculum', definition: 'A collection of courses.' },
  module: { label: 'Module', definition: 'A general skillset, for one kind of user.' },
  lesson: { label: 'Lesson', definition: 'A general topic within its module’s skillset: an introduction, its articles and its quiz.' },
  article: { label: 'Article', definition: 'A specific concept within its lesson’s topic.' },
  exercises: { label: 'Exercises', definition: 'Checks of your understanding of the article.' },
  practice: { label: 'Practice', definition: 'Applying the article to your course project.' },
  quizzes: { label: 'Quiz', definition: 'A check of your understanding of the lesson.' },
  tests: { label: 'Test', definition: 'A check of your understanding of the module.' },
  exams: { label: 'Exam', definition: 'A check of your understanding of the whole course, drawn from its test bank.' },
  project: { label: 'Project', definition: 'Every article’s practice in this course, gathered in one place.' },
}
