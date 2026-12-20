// The dictionary (US English) in a thread of its own: reading it takes a moment, and so does finding what a word may have been meant to be.
import nspell from 'nspell'
import aff from '../../../../../../../node_modules/dictionary-en/index.aff?raw'
import dic from '../../../../../../../node_modules/dictionary-en/index.dic?raw'

export type Ask = { id: number; check: string[] } | { id: number; suggest: string }
export interface Answer { id: number; words: string[] }

const spell = nspell({ aff, dic })
const thread = self as unknown as { onmessage: ((e: MessageEvent<Ask>) => void) | null; postMessage: (answer: Answer) => void }
thread.onmessage = ({ data }) => thread.postMessage({ id: data.id, words: 'check' in data ? data.check.filter(word => !spell.correct(word)) : spell.suggest(data.suggest).slice(0, 6) })
