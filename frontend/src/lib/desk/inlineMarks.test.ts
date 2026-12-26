import { describe, expect, it } from 'vitest'
import { markup, plain, runs, spans, type Run } from './inlineMarks'

// The backend's cases (backend/tests/test_inline_marks.py): the two readers must agree.
const CASES: Array<[string, Array<[string, boolean, boolean]>]> = [
  ['She knew it.', [['She knew it.', false, false]]],
  ['She *knew* it.', [['She ', false, false], ['knew', false, true], [' it.', false, false]]],
  ['She **knew** it.', [['She ', false, false], ['knew', true, false], [' it.', false, false]]],
  ['***Both*** at once', [['Both', true, true], [' at once', false, false]]],
  ['**bold *and both* bold**', [['bold ', true, false], ['and both', true, true], [' bold', true, false]]],
  ['*a **b***', [['a ', false, true], ['b', true, true]]],
  // each style on its own: bold may end inside italic, and one may follow the other at once
  ['***No**, she thought.*', [['No', true, true], [', she thought.', false, true]]],
  ['**b***i*', [['b', true, false], ['i', false, true]]],
  ['*a **b* c**', [['a ', false, true], ['b', true, true], [' c', true, false]]],
  ['**a*** b', [['a', true, false], ['* b', false, false]]],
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

  it('says where the words are in the paragraph', () => {
    expect(spans('She **knew** it.')).toEqual([{ start: 0, end: 4, bold: false, italic: false }, { start: 6, end: 10, bold: true, italic: false }, { start: 12, end: 16, bold: false, italic: false }])
    // (The backslash of an asterisk said outright is not a word; a switch that is text is where it was.)
    expect(spans('a \\* b')).toEqual([{ start: 0, end: 2, bold: false, italic: false }, { start: 3, end: 6, bold: false, italic: false }])
    expect(spans('*not')).toEqual([{ start: 0, end: 4, bold: false, italic: false }])
  })

  it('writes runs as a paragraph that reads back as them', () => {
    const r = (text: string, bold = false, italic = false): Run => ({ text, bold, italic })
    const all: Run[][] = [
      [r('She '), r('knew', true), r(' it.')],
      [r('No', true, true), r(', she thought.', false, true)],
      [r('b', true), r('i', false, true)],
      [r('a', false, true), r('b', true, true), r('c', true)],
      [r('a', true), r('b', true, true), r('c', false, true)],
      [r('5 * 3 * 2')],
      [r('a*', true), r(' b')],
      [r('*stars*')],
      [r('a'), r('*', true), r('b')],
    ]
    for (const list of all) expect(runs(markup(list))).toEqual(list)
    expect(markup([r('She '), r('knew', true), r(' it.')])).toBe('She **knew** it.')
    expect(markup([r('No', true, true), r(', she thought.', false, true)])).toBe('***No**, she thought.*')
    // An asterisk of the words is left alone where it reads back right, and said outright where it would not.
    expect(markup([r('5 * 3 * 2')])).toBe('5 * 3 * 2')
    expect(markup([r('*stars*')])).toBe('\\*stars\\*')
    // The space at the ends of a styled run is not styled.
    expect(markup([r('a'), r(' b ', true), r('c')])).toBe('a **b** c')
    expect(markup([r('  ', true)])).toBe('  ')
    expect(markup([])).toBe('')
  })

  it('gives the words without their markup', () => {
    expect(plain('She **knew** it, and *turned* it over \\* anyway.')).toBe('She knew it, and turned it over * anyway.')
    expect(plain('5 * 3 * 2')).toBe('5 * 3 * 2')
  })
})
