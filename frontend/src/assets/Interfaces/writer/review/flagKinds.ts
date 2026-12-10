import { FLAG_KINDS, type FlagType } from '../../../../api/types'

// The seven kinds of revision flag, as Review names them (the formatted copy's flag pane, the notes tabs), and what each asks of the writer.

const LABEL: Record<FlagType, string> = {
  review: 'Review', add: 'Add', remove: 'Remove', merge: 'Merge', change: 'Change', simplify: 'Simplify', expand: 'Expand',
}
export const FLAG_HINT: Record<FlagType, string> = {
  review: 'Read it again later.',
  add: 'Something is missing here.',
  remove: 'Cut this.',
  merge: 'Join this with another passage.',
  change: 'Rewrite this.',
  simplify: 'Say it more plainly.',
  expand: 'Say more here.',
}
export const FLAG_TYPES: Array<{ key: FlagType; label: string }> = FLAG_KINDS.map(key => ({ key, label: LABEL[key] }))
export const flagLabel = (type: FlagType): string => LABEL[type] ?? type
