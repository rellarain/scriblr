import { describe, expect, it } from 'vitest'
import { hasHeadings, splitAtHeadings } from './makeChapters'

describe('splitAtHeadings', () => {
  it('makes a chapter of each heading, its text the chapter\'s free draft', () => {
    const text = '# The orchard keeper\nThe frost came early.\n\nIt came for the apples.\n\n## Glass in the frost\nThe cellar smelled of iron.\n'
    expect(splitAtHeadings(text)).toEqual([
      { title: 'The orchard keeper', body: 'The frost came early.\n\nIt came for the apples.' },
      { title: 'Glass in the frost', body: 'The cellar smelled of iron.' },
    ])
  })

  it('keeps text before the first heading as an untitled chapter, and leaves blank parts out', () => {
    expect(splitAtHeadings('A prologue.\n\n# One\n\n# Two\nText')).toEqual([
      { title: '', body: 'A prologue.' },
      { title: 'One', body: '' },
      { title: 'Two', body: 'Text' },
    ])
    expect(splitAtHeadings('\n\n')).toEqual([])
  })

  it('takes trailing #s off a heading, and does not take a # without a space for one', () => {
    expect(splitAtHeadings('# Ash on the ice ##\n#hashtag stays\nmore')).toEqual([{ title: 'Ash on the ice', body: '#hashtag stays\nmore' }])
  })

  it('says whether there is a heading to split at', () => {
    expect(hasHeadings('No heading here.')).toBe(false)
    expect(hasHeadings('Text\n### A heading')).toBe(true)
  })
})
