// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createEditor, type EditorHandle, type EditorHost } from './createEditor'

// The draft's editor: what typing does, and that what is drawn on the text stays on its words.

let open: EditorHandle | null = null
afterEach(() => { open?.destroy(); open = null; document.body.innerHTML = '' })
function editor(body: string, host: Partial<EditorHost> = {}) {
  const place = document.body.appendChild(document.createElement('div'))
  const onChange = vi.fn()
  open = createEditor(place, body, { onChange, ...host }, 'Chapter 1')
  const e = open
  // Typed as from the keyboard: letter by letter, so the typing rules see it.
  const type = (text: string) => { for (const ch of text) { const { from, to } = e.view.state.selection; if (!e.view.someProp('handleTextInput', f => f(e.view, from, to, ch, () => e.view.state.tr.insertText(ch, from, to)))) e.view.dispatch(e.view.state.tr.insertText(ch, from, to)) } }
  const press = (key: string, init: KeyboardEventInit = {}) => { const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }); e.view.someProp('handleKeyDown', f => f(e.view, event)) }
  return { e, type, press, onChange }
}

describe('typing', () => {
  it('starts paragraphs with Enter, and says what the text is', () => {
    const { e, type, press, onChange } = editor('One.')
    e.focus('end')
    press('Enter')
    type('Two.')
    expect(onChange).toHaveBeenLastCalledWith('One.\n\nTwo.')
    press('Enter', { shiftKey: true })
    type('Still two.')
    expect(e.body()).toBe('One.\n\nTwo.\nStill two.')
    // At the start of a paragraph Backspace joins it to the one before.
    e.focus(6)
    press('Backspace')
    expect(e.body()).toBe('One.Two.\nStill two.')
  })

  it('has headings, quotations and scene breaks, plain again after them', () => {
    const { e, type, press } = editor('')
    type('# The gate')
    expect(e.style()).toBe('heading')
    press('Enter')
    type('> Come home.')
    expect(e.style()).toBe('quote')
    press('Enter')
    press('Enter')
    type('***')
    type('After.')
    expect(e.body()).toBe('# The gate\n\n> Come home.\n\n***\n\nAfter.')
    e.focus(2)
    press('Backspace')
    expect(e.body().startsWith('The gate\n\n')).toBe(true)
  })

  it('curls quotes and joins dashes and dots, unless that is off; Backspace takes it back', () => {
    const { e, type, press } = editor('')
    type('"Wait--no..."')
    expect(e.body()).toBe('\u201cWait\u2014no\u2026\u201d')
    press('Backspace')
    expect(e.body()).toBe('\u201cWait\u2014no\u2026"')
    let smart = true
    const plain = (open?.destroy(), editor('', { smart: () => smart }))
    smart = false
    plain.type('"No--"')
    expect(plain.e.body()).toBe('"No--"')
  })

  it('goes to the next text with Tab, and is undone', () => {
    const onLeave = vi.fn()
    const { e, type, press } = editor('One.', { onLeave })
    press('Tab')
    press('Tab', { shiftKey: true })
    expect(onLeave.mock.calls).toEqual([[1], [-1]])
    e.focus('end')
    type(' More')
    expect(e.canUndo()).toBe(true)
    e.undo()
    expect(e.body()).toBe('One.')
    e.redo()
    expect(e.body()).toBe('One. More')
  })
})

describe('what is drawn on the text', () => {
  it('stays on its words as they move, and is drawn anew only on the text it was measured in', () => {
    const { e, type } = editor('The gate stood open.\n\nNobody came.')
    const at = e.body().indexOf('Nobody')
    e.draw('marks', [{ start: at, end: at + 6, className: 'bkMark', id: 'm1' }])
    e.focus('start')
    type('Once, ')
    expect(e.drawn('marks')).toEqual([{ start: at + 6, end: at + 12, id: 'm1' }])
    e.draw('marks', [], 'an older text')
    expect(e.drawn('marks')).toHaveLength(1)
    e.draw('marks', [{ start: 0, end: 4, className: 'bkMark', id: 'm2', after: '1' }], e.body())
    expect(document.querySelector('.bkFootMark')?.textContent).toBe('1')
  })

  it('keeps its place when the text is changed from outside, and says nothing of it', () => {
    const { e, onChange } = editor('One. Two. Three.')
    e.focus(16)
    e.setBody('One. 2. Three.')
    expect(e.body()).toBe('One. 2. Three.')
    expect(e.selection()).toEqual({ start: 14, end: 14 })
    expect(onChange).not.toHaveBeenCalled()
    e.replace(5, 6, 'Two')
    expect(onChange).toHaveBeenLastCalledWith('One. Two. Three.')
  })
})
