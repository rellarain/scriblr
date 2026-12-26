import { describe, expect, it } from 'vitest'
import { bringIn, titleOfFile } from './bringIn'

describe('a text brought in', () => {
  it('makes a line that names a chapter a heading, and a line of stars a scene break', () => {
    const got = bringIn('\ufeffChapter One\r\n\r\nThe rain had not stopped.\r\n\r\n* * *\r\n\r\nShe went in.\r\n\r\nCHAPTER 2: The Road\r\n\r\nMorning.\r\n\r\n---\r\n\r\nNoon.')
    expect(got.text).toBe('# Chapter One\n\nThe rain had not stopped.\n\n***\n\nShe went in.\n\n# CHAPTER 2: The Road\n\nMorning.\n\n***\n\nNoon.')
    expect([got.chapters, got.breaks, got.words]).toEqual([2, 2, 10])
  })

  it('keeps a heading that is one already, and reads a number alone as a chapter', () => {
    expect(bringIn('## The Letter ##\n\nIt came on a Tuesday.\n\nXIV\n\nNothing.\n\n3.\n\nMore.').text).toBe('# The Letter\n\nIt came on a Tuesday.\n\n# XIV\n\nNothing.\n\n# 3\n\nMore.')
  })

  it('does not take a sentence that starts with Chapter or Part for a heading', () => {
    const got = bringIn('Part of her wanted to stay. She did not.\n\nChapter and verse, he said.\n\nBook in hand, she left the room and did not look back at him at all, not once, not even at the door of the house.')
    expect(got.chapters).toBe(0)
  })

  it('takes every line for a paragraph when the text has no blank lines', () => {
    const got = bringIn('Chapter 1\nThe rain had not stopped for three days and the road was a river.\nShe went in.\n***\nLater, the letter came.\nPrologue\nBefore all of it.')
    expect(got.text).toBe('# Chapter 1\n\nThe rain had not stopped for three days and the road was a river.\n\nShe went in.\n\n***\n\nLater, the letter came.\n\n# Prologue\n\nBefore all of it.')
  })

  it('joins lines broken at a margin, and leaves short lines as they are', () => {
    const wrapped = [
      'CHAPTER I',
      '',
      'The rain had not stopped for three days and the road to the inn',
      'was a river by the time she reached the gate, where the lantern',
      'still burned though nobody had trimmed it since the morning.',
      '',
      'She knocked. Nobody came. She knocked again, harder, and heard',
      'a chair scrape somewhere behind the door, and then nothing more',
      'for a long while, long enough that she turned to go.',
      '',
      'Salt and ash,',
      'ash and salt.',
    ].join('\n')
    const got = bringIn(wrapped)
    expect(got.text.split('\n\n')).toEqual([
      '# CHAPTER I',
      'The rain had not stopped for three days and the road to the inn was a river by the time she reached the gate, where the lantern still burned though nobody had trimmed it since the morning.',
      'She knocked. Nobody came. She knocked again, harder, and heard a chair scrape somewhere behind the door, and then nothing more for a long while, long enough that she turned to go.',
      'Salt and ash,\nash and salt.',
    ])
  })

  it('takes a heading that sits straight on its text', () => {
    expect(bringIn('Chapter 4\nThe gate was shut.\nIt had been shut all week.\n\nShe waited.\n\nAnd waited.\n\nAnd left.').text).toBe('# Chapter 4\n\nThe gate was shut.\nIt had been shut all week.\n\nShe waited.\n\nAnd waited.\n\nAnd left.')
  })

  it('is nothing for nothing', () => {
    expect(bringIn('  \n\n ')).toEqual({ text: '', chapters: 0, breaks: 0, words: 0 })
  })

  it('names a project after its file', () => {
    expect(titleOfFile('the_salt-road.final.txt')).toBe('the salt road.final')
    expect(titleOfFile('Tarrow.md')).toBe('Tarrow')
  })
})
