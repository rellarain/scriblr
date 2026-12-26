import { describe, expect, it } from 'vitest'
import { DEFAULT_PAGE, fitOf, flowLeft, isRight, leafLeft, leafOf, marginsOf, matterOf, pageFurniture, pageNumber, pageOf, shownPages, stepOf, textHeight, textWidth, turned, windowOf } from './readPages'

describe('a page', () => {
  it('is the size that is set up, with the margins it gives when none is said', () => {
    expect(leafOf('book', null)).toEqual({ width: 528, height: 816, inside: 77, outside: 58, top: 67, bottom: 77, bound: true })
    expect(leafOf('book', { ...DEFAULT_PAGE, size: '6x9', marginInside: 1, marginOutside: 0.5 })).toMatchObject({ width: 576, height: 864, inside: 96, outside: 48 })
    // A sheet of paper has an inch all round.
    expect(marginsOf(pageOf({ ...DEFAULT_PAGE, size: 'a4' }))).toEqual({ inside: 1, outside: 1, top: 1, bottom: 1 })
    const leaf = leafOf('book', null)
    expect([textWidth(leaf), textHeight(leaf)]).toEqual([393, 672])
  })

  it('is a letter page for a manuscript and a narrow screen for an e-reader, whatever is set up', () => {
    expect(leafOf('manuscript', { ...DEFAULT_PAGE, size: '5x8' })).toMatchObject({ width: 816, height: 1056, inside: 96, outside: 96, bound: false })
    expect(leafOf('ereader', null)).toMatchObject({ width: 422, height: 614, bound: false })
  })

  it('reads a set-up that says only some of it', () => {
    expect(pageOf({ size: 'a5' } as never)).toMatchObject({ size: 'a5', chapterNewPage: true, pageNumber: 'foot-centre' })
    expect(matterOf(null)).toMatchObject({ titlePage: false, contents: false, aboutText: '' })
  })
})

describe('the pages side by side', () => {
  const leaf = leafOf('book', null)

  it('puts each page round its column of the text, the spine at the left of a right-hand page', () => {
    expect([0, 1, 2, 3].map(isRight)).toEqual([true, false, true, false])
    // The text's columns are evenly spaced.
    const column = (i: number) => leafLeft(leaf, i) + (isRight(i) ? leaf.inside : leaf.outside)
    expect([0, 1, 2].map(column)).toEqual([flowLeft(leaf), flowLeft(leaf) + stepOf(leaf), flowLeft(leaf) + 2 * stepOf(leaf)])
    // A left-hand page and the right-hand page after it do not overlap.
    expect(leafLeft(leaf, 2) - (leafLeft(leaf, 1) + leaf.width)).toBe(16)
    expect(leafLeft(leaf, 0)).toBeGreaterThan(0)
  })

  it('shows one page, or two as an open book: the first page alone on the right', () => {
    expect(shownPages(0, 1, 10)).toEqual([0])
    expect(shownPages(0, 2, 10)).toEqual([0])
    expect(shownPages(1, 2, 10)).toEqual([1, 2])
    expect(shownPages(2, 2, 10)).toEqual([1, 2])
    expect(shownPages(9, 2, 10)).toEqual([9])
    expect(shownPages(40, 1, 10)).toEqual([9])
    // The window on the strip: the open book is as wide whichever pair shows, the first page on its right half.
    expect(windowOf(leaf, 1, 2, 10).width).toBe(2 * leaf.width + 16)
    expect(windowOf(leaf, 0, 2, 10).width).toBe(windowOf(leaf, 1, 2, 10).width)
    expect(windowOf(leaf, 0, 2, 10).left + windowOf(leaf, 0, 2, 10).width).toBe(leafLeft(leaf, 0) + leaf.width)
    expect(windowOf(leaf, 3, 1, 10)).toEqual({ left: leafLeft(leaf, 3), width: leaf.width })
  })

  it('turns by what is on show, and stops at the ends', () => {
    expect(turned(0, 1, 1, 10)).toBe(1)
    expect(turned(0, 2, 1, 10)).toBe(1)
    expect(turned(1, 2, 1, 10)).toBe(3)
    expect(turned(2, 2, 1, 10)).toBe(3)
    expect(turned(3, 2, -1, 10)).toBe(2)
    expect(turned(1, 2, -1, 10)).toBe(0)
    expect(turned(0, 2, -1, 10)).toBe(0)
    expect(turned(9, 1, 1, 10)).toBe(9)
  })
})

describe('how the pages fit the room', () => {
  const leaf = leafOf('book', null)

  it('shows two when both stay readable, else one, never larger than life', () => {
    expect(fitOf({ width: 1400, height: 900 }, leaf)).toEqual({ per: 2, scale: 1, scrolls: false })
    expect(fitOf({ width: 1000, height: 700 }, leaf)).toMatchObject({ per: 2, scrolls: false })
    expect(fitOf({ width: 1000, height: 700 }, leaf).scale).toBeCloseTo(700 / 816)
    expect(fitOf({ width: 700, height: 700 }, leaf)).toMatchObject({ per: 1, scrolls: false })
  })

  it('lets a page too tall for the room scroll, at the width it fits', () => {
    expect(fitOf({ width: 760, height: 420 }, leaf)).toEqual({ per: 1, scale: 1, scrolls: true })
    expect(fitOf({ width: 400, height: 300 }, leaf).scale).toBeCloseTo(400 / 528)
    // Nothing measured yet (or no browser to measure with): one page, as it is.
    expect(fitOf({ width: 0, height: 0 }, leaf)).toEqual({ per: 1, scale: 1, scrolls: false })
  })
})

describe('what stands on a page', () => {
  const facts = { author: 'Jordan Ellis', title: 'The Salt Road', chapter: 'The Lantern Inn' }

  it('numbers from the first page of the text', () => {
    expect([0, 1, 2, 3].map(i => pageNumber(i, 2))).toEqual([null, null, 1, 2])
  })

  it('has the running head of its side and the number where it is set, and neither head on a page a chapter opens on', () => {
    // Page 2 of the text (index 3) is a left-hand page: the author; page 3 a right-hand page: the title.
    expect(pageFurniture(3, DEFAULT_PAGE, facts, 2, false)).toEqual({ head: 'Jordan Ellis', headNumber: '', foot: '2', footAt: 'centre' })
    expect(pageFurniture(4, DEFAULT_PAGE, facts, 2, false)).toMatchObject({ head: 'The Salt Road', foot: '3' })
    expect(pageFurniture(4, { ...DEFAULT_PAGE, runningRight: 'chapter', pageNumber: 'head-outside' }, facts, 2, false)).toEqual({ head: 'The Lantern Inn', headNumber: '3', foot: '', footAt: 'centre' })
    // A chapter's first page: no running head; a number set at the head drops to the foot.
    expect(pageFurniture(2, DEFAULT_PAGE, facts, 2, true)).toMatchObject({ head: '', foot: '1' })
    expect(pageFurniture(2, { ...DEFAULT_PAGE, pageNumber: 'head-outside' }, facts, 2, true)).toMatchObject({ head: '', headNumber: '', foot: '1' })
    expect(pageFurniture(2, { ...DEFAULT_PAGE, pageNumber: 'foot-outside' }, facts, 2, false)).toMatchObject({ foot: '1', footAt: 'outside' })
    // The pages before the text: nothing.
    expect(pageFurniture(0, DEFAULT_PAGE, facts, 2, false)).toEqual({ head: '', headNumber: '', foot: '', footAt: 'centre' })
    expect(pageFurniture(3, { ...DEFAULT_PAGE, pageNumber: 'none', runningLeft: 'none' }, facts, 2, false)).toMatchObject({ head: '', foot: '' })
  })
})
