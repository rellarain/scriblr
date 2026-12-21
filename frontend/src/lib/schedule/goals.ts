// Measured goals (docs/requirements/schedule-v1.md, Deadlines, estimates and progress): counted from the project itself. A preset (complete
// plotlines, characters, items and places; outlined, drafted and revised chapters; words written) names what is counted and the rules a thing
// meets to be complete; the writer changes the rules, and a category can have rules of its own. A thing partly there counts for the share it has
// (10 of 20 plotpoints counts half for that rule), unless the goal counts only what is whole.

import type { GoalPreset, GoalRule, MeasuredGoal } from '../../api/scheduleApi'

/** What a measured goal reads off the project, gathered by the caller from the plot, the outline, the drafts and the cast. */
export interface Thing {
  id: string
  title: string
  /** For plotlines: its category and element; for chapters: its book. */
  categoryId?: string | null
  elementId?: string | null
  bookId?: string | null
  /** The parts a rule names, as counts (a yes is 1): description, keywords, plotpoints, picture, chapters, assigned, place, words, status,
   * revisions (open ones), read ... */
  values: Record<string, number>
  /** A chapter's word goal, for a rule on words with no number of its own. */
  wordGoal?: number | null
}

export interface GoalFacts {
  plotlines: Thing[]
  characters: Thing[]
  items: Thing[]
  places: Thing[]
  chapters: Thing[]
  /** Words written in the project, and in each book. */
  words: number
  wordsByBook?: Record<string, number>
}

const r = (key: string, op: GoalRule['op'], min: number | null = null, max: number | null = null): GoalRule => ({ key, op, min, max })

/** The rules a preset starts with. */
export const PRESET_RULES: Record<GoalPreset, GoalRule[]> = {
  plotline: [r('title', 'required'), r('description', 'optional'), r('keywords', 'between', 1, 3), r('plotpoints', 'atLeast', 20)],
  character: [r('title', 'required'), r('description', 'required'), r('picture', 'optional'), r('chapters', 'atLeast', 3)],
  item: [r('title', 'required'), r('description', 'required'), r('chapters', 'atLeast', 1)],
  place: [r('title', 'required'), r('description', 'required'), r('chapters', 'atLeast', 1)],
  outlined: [r('description', 'required'), r('plotpoints', 'atLeast', 2), r('place', 'required')],
  drafted: [r('words', 'atLeast'), r('status', 'atLeast', 2)],
  revised: [r('revisions', 'between', 0, 0), r('read', 'required')],
  words: [],
}

export const PRESET_LABELS: Record<GoalPreset, [string, string]> = {
  plotline: ['Complete plotline', 'plotlines complete'],
  character: ['Complete character', 'characters complete'],
  item: ['Complete item', 'items complete'],
  place: ['Complete place', 'places complete'],
  outlined: ['Outlined chapter', 'chapters outlined'],
  drafted: ['Drafted chapter', 'chapters drafted'],
  revised: ['Revised chapter', 'chapters revised'],
  words: ['Words written', 'words written'],
}

/** A goal as the preset starts it. */
export const presetGoal = (preset: GoalPreset): MeasuredGoal => ({
  preset, part: 'all', partIds: [], rules: PRESET_RULES[preset].map(x => ({ ...x })), categoryRules: {}, words: null, partial: true,
})

/** One rule's share met by a thing, 0 to 1; null for an optional rule (it counts for nothing either way). */
export function ruleShare(rule: GoalRule, thing: Thing): number | null {
  const v = thing.values[rule.key] ?? (rule.key === 'title' ? (thing.title.trim() ? 1 : 0) : 0)
  if (rule.op === 'optional') return null
  if (rule.op === 'required') return v > 0 ? 1 : 0
  const min = rule.min ?? (rule.key === 'words' ? thing.wordGoal ?? null : null)
  if (rule.op === 'atLeast') return !min ? 1 : Math.min(1, v / min)
  const lo = rule.min ?? 0
  const hi = rule.max ?? Infinity
  if (v < lo) return lo ? v / lo : 1
  if (v > hi) return hi === 0 ? 0 : hi / v
  return 1
}

/** A thing's rules: the goal's, with its category's own in place of those they name. */
function rulesFor(goal: MeasuredGoal, thing: Thing): GoalRule[] {
  const own = thing.categoryId ? goal.categoryRules[thing.categoryId] : undefined
  if (!own?.length) return goal.rules
  const named = new Set(own.map(x => x.key))
  return [...goal.rules.filter(x => !named.has(x.key)), ...own]
}

export interface ThingShare { id: string; title: string; share: number; missing: string[] }
export interface Measured { have: number; of: number; share: number; rows: ThingShare[] }

/** A thing's share of complete, and the rules it falls short of. */
export function thingShare(goal: MeasuredGoal, thing: Thing): ThingShare {
  const shares: number[] = []
  const missing: string[] = []
  for (const rule of rulesFor(goal, thing)) {
    const s = ruleShare(rule, thing)
    if (s === null) continue
    shares.push(s)
    if (s < 1) missing.push(rule.key)
  }
  const whole = shares.length ? shares.reduce((a, b) => a + b, 0) / shares.length : 1
  return { id: thing.id, title: thing.title, share: goal.partial ? whole : missing.length ? 0 : 1, missing }
}

function thingsOf(goal: MeasuredGoal, facts: GoalFacts): Thing[] {
  const pick: Record<GoalPreset, Thing[]> = {
    plotline: facts.plotlines, character: facts.characters, item: facts.items, place: facts.places,
    outlined: facts.chapters, drafted: facts.chapters, revised: facts.chapters, words: [],
  }
  const all = pick[goal.preset]
  if (goal.part === 'all' || !goal.partIds.length) return all
  const ids = new Set(goal.partIds)
  if (goal.part === 'category') return all.filter(t => t.categoryId && ids.has(t.categoryId))
  if (goal.part === 'element') return all.filter(t => t.elementId && ids.has(t.elementId))
  return all.filter(t => t.bookId && ids.has(t.bookId))
}

/** How far a measured goal has come: the things it counts, each for its share, and the total. */
export function measure(goal: MeasuredGoal, facts: GoalFacts): Measured {
  if (goal.preset === 'words') {
    const have = goal.part === 'book' && goal.partIds.length
      ? goal.partIds.reduce((n, id) => n + (facts.wordsByBook?.[id] ?? 0), 0)
      : facts.words
    const of = goal.words ?? 0
    return { have, of, share: of ? Math.min(1, have / of) : 0, rows: [] }
  }
  const rows = thingsOf(goal, facts).map(t => thingShare(goal, t))
  const have = rows.reduce((n, x) => n + x.share, 0)
  return { have, of: rows.length, share: rows.length ? have / rows.length : 0, rows }
}
