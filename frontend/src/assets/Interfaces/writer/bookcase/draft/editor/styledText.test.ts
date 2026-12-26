// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../../../../deskSwitch', () => ({ DESK: true }))

import { createEditor, type EditorHandle, type EditorHost, type NodeKey } from './createEditor'
import { bodyOf, layoutOf, offsetOf, parseBody, posOf, shownBlocks } from './text'

// The desk's editor (D4): bold and italic kept in the saved text as markup, every character still at the same place in both, and the keys on a text's node.

const BODY = 'She **knew** it, and *turned* it over.\n\n# The *gate*\n\n***No**, she thought.*\n\n5 * 3, and \\*stars\\*.'

describe('bold and italic in the saved text', () => {
  it('comes back as it was', () => {
    for (const body of [BODY, 'One.', '', '**All of it.**', '> *Quoted* words', 'A line\n**and the next**']) expect(bodyOf(parseBody(body).doc)).toBe(body)
    // The same places, read from the text or worked out from what the editor has.
    const { doc, layout } = parseBody(BODY)
    expect(layoutOf(doc)).toEqual(layout)
  })

  it('has every word at the same place in both, markup or not', () => {
    const { doc, layout } = parseBody(BODY)
    for (const word of ['knew', 'turned', 'it, and', 'gate', 'No', ', she thought.', '5 * 3', 'stars']) {
      const at = BODY.indexOf(word), from = posOf(layout, at), to = posOf(layout, at + word.length, 'end')
      expect(doc.textBetween(from, to, '\n\n', '\n')).toBe(word)
      expect([offsetOf(layout, from), offsetOf(layout, to, 'end')]).toEqual([at, at + word.length])
    }
    // A place in the markup is the words beside it.
    const stars = BODY.indexOf('**knew')
    expect(posOf(layout, stars + 1)).toBe(posOf(layout, stars))
    expect(doc.textBetween(1, doc.content.size, '\n\n', '\n').startsWith('She knew it, and turned it over.')).toBe(true)
  })

  it('shows the words set as they are where there is no editor', () => {
    expect(shownBlocks('She **knew** *it*.\n\n***')).toEqual([
      { style: 'body', runs: [{ text: 'She ', bold: false, italic: false }, { text: 'knew', bold: true, italic: false }, { text: ' ', bold: false, italic: false }, { text: 'it', bold: false, italic: true }, { text: '.', bold: false, italic: false }] },
      null,
    ])
  })
})

let open: EditorHandle | null = null
afterEach(() => { open?.destroy(); open = null; document.body.innerHTML = '' })
function editor(body: string, host: Partial<EditorHost> = {}) {
  const place = document.body.appendChild(document.createElement('div'))
  const onChange = vi.fn()
  open = createEditor(place, body, { onChange, ...host }, 'Scene 1')
  const e = open
  const type = (text: string) => { for (const ch of text) { const { from, to } = e.view.state.selection; if (!e.view.someProp('handleTextInput', f => f(e.view, from, to, ch, () => e.view.state.tr.insertText(ch, from, to)))) e.view.dispatch(e.view.state.tr.insertText(ch, from, to)) } }
  const press = (key: string, init: KeyboardEventInit = {}) => { const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }); return !!e.view.someProp('handleKeyDown', f => f(e.view, event)) }
  return { e, type, press, onChange }
}

describe('bold and italic in the editor', () => {
  it('makes the words chosen bold or italic, and plain again', () => {
    const { e, press, onChange } = editor('She knew it.')
    e.select(4, 8)
    expect(e.inline()).toEqual({ bold: false, italic: false })
    press('b', { ctrlKey: true })
    expect(onChange).toHaveBeenLastCalledWith('She **knew** it.')
    expect(e.inline()).toEqual({ bold: true, italic: false })
    // (What is chosen is still the word, counted in the text as it is saved now.)
    expect(e.selection()).toEqual({ start: 6, end: 10 })
    e.toggle('italic')
    expect(e.body()).toBe('She ***knew*** it.')
    e.toggle('bold')
    expect(e.body()).toBe('She *knew* it.')
    press('i', { ctrlKey: true })
    expect(e.body()).toBe('She knew it.')
  })

  it('types on in the style the caret is in, and keeps what is drawn on its words', () => {
    const { e, type } = editor('She **knew** it.')
    e.draw('marks', [{ start: 6, end: 10, className: 'bkNoted', id: 'n1' }])
    e.focus(10)
    type('!')
    expect(e.body()).toBe('She **knew!** it.')
    expect(e.drawn('marks')).toEqual([{ start: 6, end: 10, id: 'n1' }])
    // An asterisk typed is an asterisk: it is said outright only where it would be read as a switch.
    e.focus('end')
    type(' *so*')
    expect(e.body()).toBe('She **knew!** it. \\*so\\*')
  })
})

describe('the keys on the node a text is of', () => {
  const keys = () => { const seen: Array<[NodeKey, number]> = []; return { seen, onKey: (key: NodeKey, offset: number) => { seen.push([key, offset]); return true } } }

  it('tells the page, with where the caret is', () => {
    const { seen, onKey } = keys()
    const { e, press } = editor('One.\n\nTwo.', { onKey })
    e.focus(6)
    for (const [key, init] of [['Enter', { shiftKey: true }], ['Enter', { ctrlKey: true }], ['Enter', { ctrlKey: true, shiftKey: true }], ['ArrowUp', { altKey: true }], ['ArrowDown', { altKey: true }], ['ArrowLeft', { altKey: true }], ['ArrowRight', { altKey: true }], ['F2', {}]] as Array<[string, KeyboardEventInit]>) expect(press(key, init)).toBe(true)
    expect(seen).toEqual([['after', 6], ['parent', 6], ['break', 6], ['up', 6], ['down', 6], ['out', 6], ['in', 6], ['head', 6]])
    expect(e.body()).toBe('One.\n\nTwo.')
  })

  it('joins to the node above only from the very start, and leaves a blank node only when it is blank', () => {
    const { seen, onKey } = keys()
    const { e, press } = editor('One.\n\nTwo.', { onKey })
    e.focus(6)
    press('Backspace')
    expect(e.body()).toBe('One.Two.')
    press('Enter')
    expect(seen).toEqual([])
    e.focus('start')
    press('Backspace')
    expect(seen).toEqual([['join', 0]])
    const blank = (open?.destroy(), editor('', { onKey }))
    blank.e.focus('start')
    blank.press('Enter')
    expect(seen[1]).toEqual(['blank', 0])
    expect(blank.e.body()).toBe('')
  })

  it('does what the key does in any text when the page does not take it', () => {
    const { e, type, press } = editor('One.', { onKey: () => false })
    e.focus('end')
    press('Enter', { shiftKey: true })
    type('Still one.')
    expect(e.body()).toBe('One.\nStill one.')
  })
})
