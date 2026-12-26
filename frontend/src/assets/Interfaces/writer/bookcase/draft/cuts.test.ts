import { describe, expect, it } from 'vitest'
import { headingCuts, partsOf, suggestedCuts } from './cuts'

const TEXT = '# One\n\nThe rain had not stopped.\n\n***\n\nShe went in.\n\n# Two\n\nMorning.'

describe('where a text is cut', () => {
  it('suggests a cut at each heading and after each scene break', () => {
    expect(suggestedCuts(TEXT)).toEqual([3, 4])
  })

  it('cuts a text brought in at its headings alone, so that a scene break does not start a chapter', () => {
    expect(headingCuts(TEXT)).toEqual([4])
    expect(partsOf(TEXT, headingCuts(TEXT)).map(p => [p.title, TEXT.slice(p.start, p.end)])).toEqual([['One', 'The rain had not stopped.\n\n***\n\nShe went in.'], ['Two', 'Morning.']])
  })

  it('falls back to what is suggested when the text has no heading', () => {
    const plain = 'The rain.\n\n***\n\nShe went in.'
    expect(headingCuts(plain)).toEqual(suggestedCuts(plain))
  })
})
