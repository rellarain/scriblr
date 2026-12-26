import { describe, expect, it } from 'vitest'
import { plain, runs } from './inlineMarks'

// The backend's cases (backend/tests/test_inline_marks.py): the two readers must agree.
const CASES: Array<[string, Array<[string, boolean, boolean]>]> = [
  ['She knew it.', [['She knew it.', false, false]]],
  ['She *knew* it.', [['She ', false, false], ['knew', false, true], [' it.', false, false]]],
  ['She **knew** it.', [['She ', false, false], ['knew', true, false], [' it.', false, false]]],
  ['***Both*** at once', [['Both', true, true], [' at once', false, false]]],
  ['**bold *and both* bold**', [['bold ', true, false], ['and both', true, true], [' bold', true, false]]],
  ['*a **b***', [['a ', false, true], ['b', true, true]]],
  // a stray asterisk is an asterisk
  ['5 * 3 * 2', [['5 * 3 * 2', false, false]]],
  ['a note* here', [['a note* here', false, false]]],
  ['*never closed', [['*never closed', false, false]]],
  ['**never *closed', [['**never *closed', false, false]]],
  ['*closed* and *not', [['closed', false, true], [' and *not', false, false]]],
  // an asterisk said outright
  ['\\*not italic\\*', [['*not italic*', false, false]]],
  ['a \\* b *c*', [['a * b ', false, false], ['c', false, true]]],
  // four or more are text
  ['****', [['****', false, false]]],
  ['', []],
]

describe('bold and italic in plain text', () => {
  it.each(CASES)('reads %j as its runs', (text, expected) => {
    expect(runs(text)).toEqual(expected.map(([t, bold, italic]) => ({ text: t, bold, italic })))
  })

  it('gives the words without their markup', () => {
    expect(plain('She **knew** it, and *turned* it over \\* anyway.')).toBe('She knew it, and turned it over * anyway.')
    expect(plain('5 * 3 * 2')).toBe('5 * 3 * 2')
  })
})
