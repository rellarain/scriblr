import type { PracticeArea, PracticeCheck } from '../../../api/types'

// A practice check in words, and what each area can count (mirrors training_schema.py's PRACTICE_WHAT). Learning shows the words beside each
// check; the Instructor builds checks from these lists. Pure.

export const PRACTICE_AREAS: PracticeArea[] = ['outline', 'plot', 'draft', 'world', 'reader']
export const AREA_LABEL: Record<PracticeArea, string> = { outline: 'Outline', plot: 'Plot', draft: 'Draft', world: 'Worldbuilding', reader: 'Reader book' }

export const PRACTICE_WHAT: Record<PracticeArea, string[]> = {
  outline: ['book', 'arc', 'chapter', 'act', 'scene', 'moment'],
  plot: ['plotline', 'plotpoint', 'placed', 'keyword'],
  draft: ['words', 'revision'],
  world: ['character', 'map', 'item'],
  reader: ['note', 'highlight'],
}

// One and many of each thing a check counts.
const NOUN: Record<string, [string, string]> = {
  book: ['book', 'books'], arc: ['arc', 'arcs'], chapter: ['chapter', 'chapters'], act: ['act', 'acts'], scene: ['scene', 'scenes'], moment: ['moment', 'moments'],
  plotline: ['plotline', 'plotlines'], plotpoint: ['plotpoint', 'plotpoints'], placed: ['plotpoint placed on a moment', 'plotpoints placed on a moment'],
  keyword: ['plot node with the keywords', 'plot nodes with the keywords'],
  words: ['word', 'words'], revision: ['manual revision', 'manual revisions'],
  character: ['character', 'characters'], map: ['map', 'maps'], item: ['item', 'items'],
  note: ['note', 'notes'], highlight: ['highlight', 'highlights'],
}

export const whatLabel = (what: string): string => NOUN[what]?.[1] ?? what

// Where `within` points, by area: a node of the outline, a plotline, the node the words or the revision are in, a chapter of the book (by number).
export const WITHIN_LABEL: Record<PracticeArea, string> = {
  outline: 'Under the node titled', plot: 'On the plotline titled', draft: 'In the node titled', world: '', reader: 'In chapter (a number)',
}

const list = (words: string[]) => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`)

// "At least 2 scenes under “Chapter 3”", "300 words in “The lamp room”", "A character with Goal and Need filled".
export function describeCheck(c: PracticeCheck): string {
  const [one, many] = NOUN[c.what] ?? [c.what, c.what]
  const amount = c.what === 'words' ? `${c.count.toLocaleString()} ${c.count === 1 ? one : many}` : c.count === 1 ? `${/^[aeiou]/.test(one) ? 'An' : 'A'} ${one}` : `At least ${c.count} ${many}`
  const keywords = c.what === 'keyword' && c.fields.length ? ` ${list(c.fields.map(f => `“${f}”`))}` : ''
  const fields = c.area === 'world' && c.fields.length ? ` with ${list(c.fields)} filled` : ''
  const within = c.within.trim() === '' ? '' : c.area === 'outline' ? ` under “${c.within}”` : c.area === 'plot' ? ` on “${c.within}”` : c.area === 'draft' ? ` in “${c.within}”` : c.area === 'reader' ? ` in chapter ${c.within.replace(/^\D*/, '')}` : ''
  return `${amount}${keywords}${fields}${within}`
}
