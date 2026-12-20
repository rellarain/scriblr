import { describe, expect, it } from 'vitest'
import { bodyOf, layoutOf, offsetOf, parseBody, pastedBlocks, posOf } from './text'

const BODY = '# The gate\n\nIt stood open.\nNobody came.\n\n***\n\n> Come home.\n\nShe did.'

describe('the saved text in the editor', () => {
  it('comes back as it was', () => {
    for (const body of [BODY, '', 'One.', 'One.\n\nTwo.']) expect(bodyOf(parseBody(body).doc)).toBe(body)
    // Blank space between paragraphs is tidied, and a scene break written with spaces.
    expect(bodyOf(parseBody('\n One. \n\n\n\n * * * \n\nTwo.\n').doc)).toBe('One.\n\n***\n\nTwo.')
  })

  it('has every character at the same place in both', () => {
    const { doc, layout } = parseBody(BODY)
    expect(layout).toEqual(layoutOf(doc))
    for (const word of ['The gate', 'stood', 'Nobody', 'Come home.', 'She did.']) {
      const at = BODY.indexOf(word), from = posOf(layout, at), to = posOf(layout, at + word.length, 'end')
      expect(doc.textBetween(from, to, '\n\n', '\n')).toBe(word)
      expect([offsetOf(layout, from), offsetOf(layout, to)]).toEqual([at, at + word.length])
    }
  })

  it('has it also where the saved text is not tidy', () => {
    const untidy = '  One here.\n \n\n\nTwo there.  '
    const { doc, layout } = parseBody(untidy)
    const at = untidy.indexOf('there')
    expect(doc.textBetween(posOf(layout, at), posOf(layout, at + 5, 'end'))).toBe('there')
    // (In the gap, the nearest words.)
    expect(posOf(layout, untidy.indexOf('Two') - 1)).toBe(posOf(layout, untidy.indexOf('Two')))
  })

  it('takes pasted text by its paragraphs, or by its lines', () => {
    expect(pastedBlocks('One\r\nmore.\r\n\r\nTwo.').map(n => n.textContent)).toEqual(['One\nmore.', 'Two.'])
    expect(pastedBlocks('One.\nTwo.\n').map(n => n.textContent)).toEqual(['One.', 'Two.'])
  })
})
