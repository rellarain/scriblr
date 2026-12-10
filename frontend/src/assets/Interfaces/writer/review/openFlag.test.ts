// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import type { RevisionFlag } from '../schedule/scheduleApi'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import { outlineNode } from '../plotTestWorkspace'
import * as levelNav from '../levels/levelNav'
import { canOpen, openFlag } from './openFlag'

// Opening what a flag is on, where it is (the four consoles, R8).

const OUTLINE = [outlineNode('b', 'book', null), outlineNode('a', 'arc', 'b'), outlineNode('c', 'chapter', 'a'), outlineNode('sc', 'scene', 'c')]
const flag = (over: Partial<RevisionFlag>): RevisionFlag => ({
  id: 'f', scope: 'node', type: 'review', note: '', chapterId: null, momentId: null, start: 0, end: 0, snippet: '', stale: false, mergeWith: null,
  createdAt: '', resolvedAt: null, outcome: '', ...over,
})
const setup = () => makeWorkspace({ activeProjectId: 'p1', outlineNodes: OUTLINE, focusPlotNode: vi.fn(), selectChapter: vi.fn(), openBook: vi.fn() })

describe('openFlag', () => {
  it('a plot node: focused in the Plot console', () => {
    const tab = vi.spyOn(levelNav, 'requestTab')
    const w = setup()
    openFlag(w, flag({ tree: 'plot', nodeId: 'pp' }))
    expect(w.focusPlotNode).toHaveBeenCalledWith('pp')
    expect(tab).toHaveBeenLastCalledWith('scriblr.writer.project', 'plot')
  })

  it('an outline node: its chapter chosen in the Outline console, or its book opened', () => {
    const tab = vi.spyOn(levelNav, 'requestTab')
    const w = setup()
    openFlag(w, flag({ tree: 'outline', nodeId: 'sc' }))
    expect(w.selectChapter).toHaveBeenCalledWith('c')
    expect(tab).toHaveBeenLastCalledWith('scriblr.writer.project', 'outline')
    openFlag(w, flag({ tree: 'outline', nodeId: 'a' }))
    expect(w.openBook).toHaveBeenCalledWith('b')
  })

  it('has nowhere to open a project flag, a gone passage or a flag on no node', () => {
    expect(canOpen(flag({ scope: 'project' }))).toBe(false)
    expect(canOpen(flag({ scope: 'passage', chapterId: 'c', momentId: 'm', stale: true }))).toBe(false)
    expect(canOpen(flag({ scope: 'passage', chapterId: 'c', momentId: 'm' }))).toBe(true)
    expect(canOpen(flag({ nodeId: null }))).toBe(false)
  })
})
