import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlotNode } from '../../../api/types'
import { __resetSettingsForTests } from '../../../settings/settingsStore'
import { wrapHue } from '../../../theme/bookColors'
import { outlineNode, placing, plotNode, projectIndex, standInBackend } from '../../../test/workspaceBackend'
import { useWriterWorkspace } from './useWriterWorkspace'

// The plot's editing actions through the workspace hook: the tree of categories, plotlines and plotpoints, the fields and values on it,
// where plotpoints are placed in the outline, and what a deletion keeps.

const OUTLINE = [
  outlineNode('b1', 'book', null, 'Book'),
  outlineNode('c1', 'chapter', 'b1', 'Chapter'),
  outlineNode('s1', 'scene', 'c1', 'Scene'),
  outlineNode('m1', 'moment', 'c1', 'Moment'),
]
// A plot already in the current shape (its plotpoints sit in fields), so opening it changes nothing.
const PLOT = [
  plotNode('cat', 'category', null, 'Category'),
  plotNode('sub', 'subcategory', 'cat', 'Subcategory'),
  plotNode('line', 'plotline', 'sub', 'Plotline', { customFieldDefs: [{ id: 'f1', name: 'Beats' }] }),
  plotNode('line2', 'plotline', 'sub', 'Another', { order: 1 }),
  plotNode('free', 'plotpoint', 'line', 'Free point', { fieldId: 'f1' }),
  plotNode('placed', 'plotpoint', 'line', 'Placed point', { fieldId: 'f1', order: 1, placements: [placing('m1', 'front')] }),
]

beforeEach(() => {
  window.localStorage.clear()
  __resetSettingsForTests()
})
afterEach(() => { vi.useRealTimers() })

async function opened() {
  const backend = standInBackend({ p1: { index: projectIndex('p1', 'First'), outline: OUTLINE, plot: PLOT } })
  const hook = renderHook(() => useWriterWorkspace())
  await waitFor(() => expect(hook.result.current.projects).toHaveLength(1))
  await act(async () => { await hook.result.current.openProject('p1') })
  await waitFor(() => expect(hook.result.current.plotStatus).toBe('idle'))
  const get = (id: string) => hook.result.current.plotNodes.find(n => n.id === id)
  const childIds = (parentId: string | null) => (hook.result.current.plotChildrenByParentId.get(parentId) ?? []).map(n => n.id)
  return { ...hook, backend, get, childIds }
}

describe('useWriterWorkspace: opening a plot', () => {
  it('keeps a plot that is already in the current shape as it is, and indexes it', async () => {
    const { result, backend, childIds } = await opened()
    expect(result.current.plotNodes.map(n => n.id)).toEqual(PLOT.map(n => n.id))
    expect(backend.saved.plot).toHaveLength(0)
    expect(childIds('sub')).toEqual(['line', 'line2'])
    expect(result.current.plotNodeById.get('line')?.title).toBe('Plotline')
  })
})

describe('useWriterWorkspace: adding and changing plot nodes', () => {
  it('adds a node last under its parent and returns its id', async () => {
    const { result, childIds, get } = await opened()
    let id = ''
    act(() => { id = result.current.addPlotNode('cat', 'subcategory', 'Second') })
    expect(childIds('cat')).toEqual(['sub', id])
    expect(get(id)).toMatchObject({ kind: 'subcategory', parentId: 'cat', title: 'Second', body: '', keywords: [] })
  })

  it('puts a node right after a sibling when asked', async () => {
    const { result, childIds } = await opened()
    let id = ''
    act(() => { id = result.current.addPlotNode('sub', 'plotline', 'Middle', 'line') })
    expect(childIds('sub')).toEqual(['line', id, 'line2'])
  })

  it('edits a title and a description, and edits made in the same tick compose', async () => {
    const { result, get } = await opened()
    act(() => {
      result.current.updatePlotNodeField('line', 'title', 'Renamed')
      result.current.updatePlotNodeField('line', 'body', 'What happens.')
      result.current.updatePlotNodeField('line2', 'title', 'Other')
    })
    expect(get('line')).toMatchObject({ title: 'Renamed', body: 'What happens.' })
    expect(get('line2')?.title).toBe('Other')
  })

  it('keeps a keyword once, trimmed, and drops a blank one', async () => {
    const { result, get } = await opened()
    act(() => { result.current.addPlotKeyword('line', '  storm ') })
    act(() => { result.current.addPlotKeyword('line', 'storm') })
    act(() => { result.current.addPlotKeyword('line', '   ') })
    expect(get('line')?.keywords).toEqual(['storm'])
    act(() => { result.current.removePlotKeyword('line', 'storm') })
    expect(get('line')?.keywords).toEqual([])
    act(() => { result.current.addPlotKeyword('line', '@storm') }) // @ starts a link in the keyword box: never a keyword
    expect(get('line')?.keywords).toEqual([])
  })

  it('renames a keyword in its place, merges it into one already there, and ignores a blank or @ edit', async () => {
    const { result, get } = await opened()
    for (const k of ['rain', 'train', 'coat']) act(() => { result.current.addPlotKeyword('line', k) })
    act(() => { result.current.renamePlotKeyword('line', 'train', '  storm ') })
    expect(get('line')?.keywords).toEqual(['rain', 'storm', 'coat'])
    act(() => { result.current.renamePlotKeyword('line', 'storm', '   ') })
    act(() => { result.current.renamePlotKeyword('line', 'storm', '@heist') })
    expect(get('line')?.keywords).toEqual(['rain', 'storm', 'coat'])
    act(() => { result.current.renamePlotKeyword('line', 'coat', 'rain') })
    expect(get('line')?.keywords).toEqual(['rain', 'storm'])
  })

  it('sets a category\'s colour, and does not colour a plotline', async () => {
    const { result, get } = await opened()
    act(() => { result.current.setPlotHue('cat', 100.4) })
    expect(get('cat')?.hue).toBe(100)
    act(() => { result.current.setPlotHue('sub', 130) })
    expect(typeof get('sub')?.hue).toBe('number')
    const before = result.current.plotNodes
    act(() => { result.current.setPlotHue('line', 200) })
    expect(result.current.plotNodes).toBe(before)
  })
})

describe('useWriterWorkspace: choosing plotlines', () => {
  it('ticks and unticks one, or a group at once', async () => {
    const { result } = await opened()
    act(() => { result.current.togglePlotSelection('line') })
    expect(result.current.plotSelection).toEqual(['line'])
    act(() => { result.current.togglePlotSelection(['line', 'line2']) })
    expect(result.current.plotSelection.sort()).toEqual(['line', 'line2'])
    act(() => { result.current.togglePlotSelection(['line', 'line2']) })
    expect(result.current.plotSelection).toEqual([])
    act(() => { result.current.togglePlotSelection(['line', 'line2'], false) })
    expect(result.current.plotSelection).toEqual([])
    act(() => { result.current.togglePlotSelection(['line', 'line2'], true) })
    expect(result.current.plotSelection.sort()).toEqual(['line', 'line2'])
  })

  it('focuses a node and lets go of it', async () => {
    const { result } = await opened()
    act(() => { result.current.focusPlotNode('line') })
    expect(result.current.focusedPlotNode?.id).toBe('line')
    act(() => { result.current.focusPlotNode(null) })
    expect(result.current.focusedPlotNode).toBeUndefined()
  })

  it('forgets the focus and the selection when a project is closed', async () => {
    const { result } = await opened()
    act(() => { result.current.focusPlotNode('line'); result.current.togglePlotSelection('line') })
    act(() => { result.current.backToShelves() })
    expect(result.current.focusedPlotNodeId).toBeNull()
    expect(result.current.plotSelection).toEqual([])
    expect(result.current.plotNodes).toEqual([])
  })
})

describe('useWriterWorkspace: deleting from the plot', () => {
  it('deletes a plotpoint that is not placed, and refuses one that is', async () => {
    const { result, get } = await opened()
    act(() => { result.current.deletePlotNode('placed') })
    expect(get('placed')).toBeDefined()
    act(() => { result.current.deletePlotNode('free') })
    expect(get('free')).toBeUndefined()
  })

  it('refuses to delete a plotline that holds a placed plotpoint, until its placements are taken away', async () => {
    const { result, get } = await opened()
    act(() => { result.current.deletePlotNode('line') })
    expect(get('line')).toBeDefined()
    act(() => { result.current.unplacePlotpoint('placed', 'at-m1') })
    act(() => { result.current.deletePlotNode('line') })
    expect(get('line')).toBeUndefined()
    expect(get('free')).toBeUndefined()
    expect(get('placed')).toBeUndefined()
  })

  it('moves the plotlines of a deleted subcategory into an "Unassigned" one, made once', async () => {
    const { result, get } = await opened()
    act(() => { result.current.deletePlotNode('sub') })
    expect(get('sub')).toBeUndefined()
    const bucket = result.current.plotNodes.find(n => n.kind === 'subcategory' && n.title === 'Unassigned')
    expect(bucket).toBeDefined()
    expect(get('line')?.parentId).toBe(bucket?.id)
    expect(get('line2')?.parentId).toBe(bucket?.id)
    expect(result.current.plotNodes.find(n => n.id === bucket?.parentId)).toMatchObject({ kind: 'category', title: 'Unassigned' })
    // Its plotpoints went with their plotline.
    expect(get('placed')?.parentId).toBe('line')

    act(() => { result.current.deletePlotNode('cat') })
    expect(result.current.plotNodes.filter(n => n.title === 'Unassigned')).toHaveLength(2)
  })

  it('lets go of the focus and the selection of what was deleted', async () => {
    const { result } = await opened()
    act(() => { result.current.focusPlotNode('line2'); result.current.togglePlotSelection(['line', 'line2']) })
    act(() => { result.current.deletePlotNode('line2') })
    expect(result.current.focusedPlotNodeId).toBeNull()
    expect(result.current.plotSelection).toEqual(['line'])
  })
})

describe('useWriterWorkspace: placing plotpoints in the outline', () => {
  const placements = (get: (id: string) => PlotNode | undefined, id: string) => (get(id)?.placements ?? []).map(p => [p.targetId, p.awareness])

  it('places a plotpoint on a scene, on a moment (front-stage), and many times at once, and takes one placement away at a time', async () => {
    const { result, get } = await opened()
    act(() => { result.current.placePlotpoint('free', 's1') })
    expect(placements(get, 'free')).toEqual([['s1', null]])
    act(() => { result.current.placePlotpoint('free', 'm1') })
    expect(placements(get, 'free')).toEqual([['s1', null], ['m1', 'front']])
    act(() => { result.current.placePlotpoint('free', 'm1') }) // not twice on the same node
    expect(placements(get, 'free')).toHaveLength(2)
    const first = get('free')!.placements![0].id
    act(() => { result.current.unplacePlotpoint('free', first) })
    expect(placements(get, 'free')).toEqual([['m1', 'front']])
  })

  it('moves a placement to another node, and undoes each step', async () => {
    const { result, get } = await opened()
    act(() => { result.current.placePlotpoint('free', 'm1') })
    const id = get('free')!.placements![0].id
    act(() => { result.current.movePlotpointPlacement('free', id, 's1') })
    expect(placements(get, 'free')).toEqual([['s1', null]])
    act(() => { result.current.history.undo('plot') })
    expect(placements(get, 'free')).toEqual([['m1', 'front']])
    act(() => { result.current.history.undo('plot') })
    expect(placements(get, 'free')).toEqual([])
  })

  it('refuses a book, a chapter (only scenes and moments take plotpoints, R4), and a node that is not in the outline', async () => {
    const { result } = await opened()
    const before = result.current.plotNodes
    act(() => { result.current.placePlotpoint('free', 'b1') })
    act(() => { result.current.placePlotpoint('free', 'c1') })
    act(() => { result.current.placePlotpoint('placed', 'c1') })
    act(() => { result.current.placePlotpoint('free', 'nowhere') })
    expect(result.current.plotNodes).toBe(before)
  })

  it('pins a plotpoint to a sentence, placing it on the moment first when it is not there yet (R5)', async () => {
    const { result, get } = await opened()
    act(() => { result.current.pinPlotpointSentence('free', null, 'm1', 2, 1) })
    expect(get('free')?.placements).toHaveLength(1)
    expect(get('free')?.placements?.[0]).toMatchObject({ targetId: 'm1', paragraphIndex: 2, sentenceIndex: 1 })
    act(() => { result.current.pinPlotpointSentence('free', null, 'm1', 0, 3) }) // pinned again: moved, not placed twice
    expect(get('free')?.placements).toHaveLength(1)
    expect(get('free')?.placements?.[0]).toMatchObject({ paragraphIndex: 0, sentenceIndex: 3 })
    act(() => { result.current.history.undo('plot') })
    expect(get('free')?.placements?.[0]).toMatchObject({ paragraphIndex: 2, sentenceIndex: 1 })
  })

  it('moves a dragged placement onto the sentence it is let go on, and refuses a sentence that is not in a moment', async () => {
    const { result, get } = await opened()
    act(() => { result.current.placePlotpoint('free', 's1') })
    const id = get('free')!.placements![0].id
    act(() => { result.current.pinPlotpointSentence('free', id, 'm1', 1, 0) })
    expect(get('free')?.placements).toHaveLength(1)
    expect(get('free')?.placements?.[0]).toMatchObject({ id, targetId: 'm1', paragraphIndex: 1, sentenceIndex: 0 })
    const before = result.current.plotNodes
    act(() => { result.current.pinPlotpointSentence('free', null, 's1', 0, 0) })
    expect(result.current.plotNodes).toBe(before)
  })

  it('drops a pin\'s sentence when its placement is moved to another box', async () => {
    const { result, get } = await opened()
    act(() => { result.current.pinPlotpointSentence('free', null, 'm1', 0, 2) })
    const id = get('free')!.placements![0].id
    act(() => { result.current.movePlotpointPlacement('free', id, 's1') })
    expect(get('free')?.placements?.[0]).toMatchObject({ targetId: 's1', paragraphIndex: null, sentenceIndex: null })
  })

  it('steps one placement through the four awareness states and round again, and leaves the others', async () => {
    const { result, get } = await opened()
    act(() => { result.current.placePlotpoint('placed', 's1') })
    const seen: Array<string | null | undefined> = []
    for (let i = 0; i < 4; i += 1) {
      act(() => { result.current.cyclePlotAwareness('placed', 'at-m1') })
      seen.push(get('placed')?.placements?.[0].awareness)
    }
    expect(seen).toEqual(['back', 'mid', 'off', 'front'])
    expect(get('placed')?.placements?.[1]).toMatchObject({ targetId: 's1', awareness: null })
  })

  it('leaves a plotpoint that is not placed, and a placement with no awareness, alone', async () => {
    const { result, get } = await opened()
    const before = result.current.plotNodes
    act(() => { result.current.cyclePlotAwareness('free', 'nothing') })
    act(() => { result.current.placePlotpoint('free', 's1') })
    act(() => { result.current.cyclePlotAwareness('free', get('free')!.placements![0].id) }) // on a scene
    expect(get('free')?.placements?.[0].awareness).toBeNull()
    expect(result.current.plotNodes).not.toBe(before)
  })

  it('points the Draft level at a plotpoint for a few seconds', async () => {
    const { result } = await opened()
    vi.useFakeTimers()
    act(() => { result.current.highlightPlotpoint('placed') })
    expect(result.current.highlightedPointId).toBe('placed')
    act(() => { vi.advanceTimersByTime(3900) })
    expect(result.current.highlightedPointId).toBe('placed')
    act(() => { vi.advanceTimersByTime(200) })
    expect(result.current.highlightedPointId).toBeNull()
  })

  it('does not clear a newer highlight when an older one runs out', async () => {
    const { result } = await opened()
    vi.useFakeTimers()
    act(() => { result.current.highlightPlotpoint('free') })
    act(() => { vi.advanceTimersByTime(2000) })
    act(() => { result.current.highlightPlotpoint('placed') })
    act(() => { vi.advanceTimersByTime(2500) })
    expect(result.current.highlightedPointId).toBe('placed')
  })
})

describe('useWriterWorkspace: fields and values', () => {
  it('adds, renames and removes a field on a category', async () => {
    const { result, get } = await opened()
    let field: string | null = null
    act(() => { field = result.current.addPlotField('cat', 'Mood') })
    expect(field).toBeTruthy()
    expect(get('cat')?.customFieldDefs).toEqual([{ id: field, name: 'Mood' }])
    act(() => { result.current.renamePlotField('cat', field!, 'Feeling') })
    expect(get('cat')?.customFieldDefs[0].name).toBe('Feeling')
    act(() => { result.current.removePlotField('cat', field!) })
    expect(get('cat')?.customFieldDefs).toEqual([])
  })

  it('refuses a field on a plotpoint', async () => {
    const { result } = await opened()
    let field: string | null = 'unset'
    act(() => { field = result.current.addPlotField('free', 'Nope') })
    expect(field).toBeNull()
  })

  it('gives every plotline below a reference to a value defined on its category, and takes it back with the value', async () => {
    const { result, get } = await opened()
    let field: string | null = null
    let value: string | null = null
    act(() => { field = result.current.addPlotField('cat', 'Mood') })
    act(() => { value = result.current.addPlotValue('cat', field!) })
    expect(value).toBeTruthy()
    const referencesTo = (plotline: string) => result.current.plotNodes.filter(n => n.parentId === plotline && n.refId === value)
    expect(referencesTo('line')).toHaveLength(1)
    expect(referencesTo('line2')).toHaveLength(1)

    act(() => { result.current.updatePlotValue(value!, { title: 'Dread', body: 'Low and constant.' }) })
    expect(get(value!)).toMatchObject({ title: 'Dread', body: 'Low and constant.' })

    act(() => { result.current.removePlotValue(value!) })
    expect(get(value!)).toBeUndefined()
    expect(referencesTo('line')).toHaveLength(0)
    expect(referencesTo('line2')).toHaveLength(0)
  })

  it('moves a plotline\'s own value into another of its fields, unless it is placed', async () => {
    const { result, get } = await opened()
    let second: string | null = null
    act(() => { second = result.current.addPlotField('line', 'Twists') })
    act(() => { result.current.movePlotValue('free', second!) })
    expect(get('free')?.fieldId).toBe(second)
    act(() => { result.current.movePlotValue('placed', second!) })
    expect(get('placed')?.fieldId).toBe('f1')
  })
})

describe('useWriterWorkspace: fieldsets', () => {
  it('makes, names, fills, orders and deletes a set; a deleted set leaves its fields loose', async () => {
    const { result, get } = await opened()
    let set: string | null = null
    let other: string | null = null
    let field: string | null = null
    act(() => { set = result.current.addPlotFieldset('line') })
    act(() => { other = result.current.addPlotFieldset('line', 'Second') })
    expect(get('line')?.customFieldSets).toEqual([{ id: set, name: '' }, { id: other, name: 'Second' }])
    act(() => { result.current.renamePlotFieldset('line', set!, 'First') })
    act(() => { field = result.current.addPlotField('line', 'Beat', undefined, set!) })
    expect(get('line')?.customFieldDefs).toEqual([{ id: 'f1', name: 'Beats' }, { id: field, name: 'Beat', setId: set }])

    act(() => { result.current.setPlotFieldSet('line', 'f1', other!) })
    expect(get('line')?.customFieldDefs.find(d => d.id === 'f1')?.setId).toBe(other)
    act(() => { result.current.movePlotFieldset('line', other!, set!) })
    expect(get('line')?.customFieldSets?.map(s => s.name)).toEqual(['Second', 'First'])

    act(() => { result.current.removePlotFieldset('line', set!) })
    expect(get('line')?.customFieldSets).toEqual([{ id: other, name: 'Second' }])
    expect(get('line')?.customFieldDefs.find(d => d.id === field)).toEqual({ id: field, name: 'Beat' })
  })

  it('refuses a set on a plotpoint, and a field put in a set the node does not have', async () => {
    const { result, get } = await opened()
    let set: string | null = 'unset'
    act(() => { set = result.current.addPlotFieldset('free') })
    expect(set).toBeNull()
    act(() => { result.current.setPlotFieldSet('line', 'f1', 'nope') })
    expect(get('line')?.customFieldDefs).toEqual([{ id: 'f1', name: 'Beats' }])
  })

  it('keeps a field dropped where it already stands out of the history, and puts it last when dropped after the last', async () => {
    const { result, get } = await opened()
    let set: string | null = null
    let eyes: string | null = null
    act(() => { set = result.current.addPlotFieldset('line', 'Looks') })
    act(() => { eyes = result.current.addPlotField('line', 'Eyes', undefined, set!) })
    // Beats goes into the set, last in it
    act(() => { result.current.setPlotFieldSet('line', 'f1', set!) })
    expect(get('line')?.customFieldDefs.map(d => d.id)).toEqual([eyes, 'f1'])
    // dropped last when it is last: nothing changes, so the one Undo goes back past the move to the way it was
    act(() => { result.current.setPlotFieldSet('line', 'f1', set!, null, true) })
    act(() => { result.current.history.undo('plot') })
    expect(get('line')?.customFieldDefs.find(d => d.id === 'f1')?.setId ?? null).toBeNull()
    // Eyes dropped last in its set puts it after Beats
    act(() => { result.current.history.redo('plot') })
    act(() => { result.current.setPlotFieldSet('line', eyes!, set!, null, true) })
    expect(get('line')?.customFieldDefs.map(d => d.id)).toEqual(['f1', eyes])
  })

  it('is undone as one step, and saved with the plot', async () => {
    const { result, get, backend } = await opened()
    act(() => { result.current.addPlotFieldset('cat', 'Setting') })
    expect(get('cat')?.customFieldSets).toHaveLength(1)
    act(() => { result.current.history.undo('plot') })
    expect(get('cat')?.customFieldSets ?? []).toHaveLength(0)
    act(() => { result.current.history.redo('plot') })
    expect(get('cat')?.customFieldSets).toHaveLength(1)
    await act(async () => { await result.current.saveNow() })
    expect(backend.saved.plot).toHaveLength(1)
    expect(backend.saved.plot[0].find(n => n.id === 'cat')?.customFieldSets).toEqual([{ id: expect.any(String), name: 'Setting' }])
  })
})

describe('useWriterWorkspace: saving the plot', () => {
  it('holds edits until Save, then sends the plot once, and the outline not at all', async () => {
    const { result, backend } = await opened()
    act(() => { result.current.addPlotNode('cat', 'subcategory', 'Second') })
    act(() => { result.current.updatePlotNodeField('line', 'title', 'Renamed') })
    expect(backend.saved.plot).toHaveLength(0)

    await act(async () => { await result.current.saveNow() })
    expect(backend.saved.plot).toHaveLength(1)
    expect(backend.saved.plot[0].find(n => n.id === 'line')?.title).toBe('Renamed')
    expect(backend.saved.plot[0].some(n => n.title === 'Second')).toBe(true)
    expect(backend.saved.outline).toHaveLength(0)
  })

  it('adopts the plot the backend answers with', async () => {
    const backend = standInBackend(
      { p1: { index: projectIndex('p1', 'First'), outline: OUTLINE, plot: PLOT } },
      (path, method, init) => {
        if (method === 'PUT' && path.endsWith('/plot')) {
          const body = JSON.parse(String(init?.body))
          return { ...body, nodes: body.nodes.map((n: { id: string; title: string }) => (n.id === 'line' ? { ...n, title: 'Set by the backend' } : n)) }
        }
        return undefined
      },
    )
    const { result } = renderHook(() => useWriterWorkspace())
    await waitFor(() => expect(result.current.projects).toHaveLength(1))
    await act(async () => { await result.current.openProject('p1') })
    act(() => { result.current.updatePlotNodeField('line2', 'title', 'Edited') })
    await act(async () => { await result.current.saveNow() })
    expect(backend.count('PUT /projects/p1/plot')).toBe(1)
    expect(result.current.plotNodes.find(n => n.id === 'line')?.title).toBe('Set by the backend')
    expect(result.current.plotNodes.find(n => n.id === 'line2')?.title).toBe('Edited')
  })
})

describe('useWriterWorkspace: adding a plot preset', () => {
  const PRESET = {
    name: 'Characters', description: 'The cast', keywords: ['cast'], fields: ['Name', 'Role'],
    subcategories: [{
      id: 'x', name: 'Heroes', description: 'Those we follow', keywords: [], fields: ['Want'],
      clusters: [{ id: 'y', name: 'Core', description: '', keywords: [], fields: [] }],
    }],
  }

  it('adds the category with its subcategories and clusters, last, and returns the category\'s id', async () => {
    const { result, get, childIds } = await opened()
    let id = ''
    act(() => { id = result.current.addPlotPreset(PRESET) })
    expect(get(id)).toMatchObject({ kind: 'category', parentId: null, title: 'Characters', body: 'The cast', keywords: ['cast'], order: 1 })
    expect(get(id)?.customFieldDefs.map(f => f.name)).toEqual(['Name', 'Role'])
    const [sub] = childIds(id)
    expect(get(sub)).toMatchObject({ kind: 'subcategory', title: 'Heroes', body: 'Those we follow' })
    const [cluster] = childIds(sub)
    expect(get(cluster)).toMatchObject({ kind: 'cluster', title: 'Core' })
    expect(childIds(null)).toEqual(['cat', id])
    expect(result.current.plotNodes).toHaveLength(PLOT.length + 3)
  })

  it('is one step: a single Undo takes the whole preset back, and Redo brings it back', async () => {
    const { result } = await opened()
    act(() => { result.current.addPlotPreset(PRESET) })
    expect(result.current.history.canUndo('plot')).toBe(true)
    act(() => { result.current.history.undo('plot') })
    expect(result.current.plotNodes.map(n => n.id)).toEqual(PLOT.map(n => n.id))
    expect(result.current.history.canUndo('plot')).toBe(false)
    act(() => { result.current.history.redo('plot') })
    expect(result.current.plotNodes.filter(n => n.kind === 'category').map(n => n.title)).toEqual(['Category', 'Characters'])
    expect(result.current.plotNodes).toHaveLength(PLOT.length + 3)
  })

  it('is saved with the plot, and a preset added twice makes two separate categories', async () => {
    const { result, backend } = await opened()
    act(() => { result.current.addPlotPreset(PRESET); result.current.addPlotPreset(PRESET) })
    await act(async () => { await result.current.saveNow() })
    expect(backend.saved.plot).toHaveLength(1)
    const saved = backend.saved.plot[0]
    expect(saved.filter(n => n.title === 'Characters')).toHaveLength(2)
    expect(new Set(saved.map(n => n.id)).size).toBe(saved.length)
  })
})

describe('useWriterWorkspace: plot colour ranges', () => {
  it('starts a new category at the project\'s hue, and a subcategory or cluster with none (it shows its parent\'s)', async () => {
    const { result, get } = await opened()
    let category = ''
    let subcategory = ''
    let cluster = ''
    act(() => { category = result.current.addPlotNode(null, 'category') })
    act(() => { subcategory = result.current.addPlotNode(category, 'subcategory') })
    act(() => { cluster = result.current.addPlotNode(subcategory, 'cluster') })
    expect(get(category)?.hue).toBe(result.current.projectHue)
    expect(get(subcategory)?.hue).toBeUndefined()
    expect(get(cluster)?.hue).toBeUndefined()
  })

  it('holds a category within 90 degrees of the project, a subcategory within 60 of its category and a cluster within 30 of its subcategory', async () => {
    const { result, get } = await opened()
    const project = result.current.projectHue
    let cluster = ''
    act(() => { cluster = result.current.addPlotNode('sub', 'cluster') })
    act(() => { result.current.setPlotHue('cat', project + 180) })
    expect(get('cat')?.hue).toBe(wrapHue(project + 90))
    act(() => { result.current.setPlotHue('sub', project + 90 + 100, project + 90) })
    expect(get('sub')?.hue).toBe(wrapHue(project + 90 + 60))
    act(() => { result.current.setPlotHue(cluster, project + 90 + 60 + 100, project + 90 + 60) })
    expect(get(cluster)?.hue).toBe(wrapHue(project + 90 + 60 + 30))
  })

  it('pulls the subcategories and clusters under a category back inside their ranges when it moves, and nothing outside it', async () => {
    const { result, get } = await opened()
    const project = result.current.projectHue
    let cluster = ''
    let other = ''
    act(() => { cluster = result.current.addPlotNode('sub', 'cluster') })
    act(() => { other = result.current.addPlotNode(null, 'category') })
    act(() => { result.current.setPlotHue('cat', project) })
    act(() => { result.current.setPlotHue('sub', project + 60, project) })
    act(() => { result.current.setPlotHue(cluster, project + 90, project + 60) })
    expect([get('sub')?.hue, get(cluster)?.hue]).toEqual([wrapHue(project + 60), wrapHue(project + 90)])
    // The category moves 90 degrees back: its subcategory (150 away now) comes to within 60, then its cluster to within 30 of that.
    act(() => { result.current.setPlotHue('cat', project - 90) })
    expect(get('cat')?.hue).toBe(wrapHue(project - 90))
    expect(get('sub')?.hue).toBe(wrapHue(project - 30))
    expect(get(cluster)?.hue).toBe(wrapHue(project))
    expect(get(other)?.hue).toBe(project)
  })

  it("measures a child from the hue its parent shows, and leaves a parent that has no colour of its own inheriting", async () => {
    const { result, get } = await opened()
    const project = result.current.projectHue
    act(() => { result.current.setPlotHue('sub', project + 20, 120) })
    expect(get('cat')?.hue).toBeUndefined() // it still inherits the project's
    expect(get('sub')?.hue).toBe(wrapHue(project + 20))
  })
})

describe('useWriterWorkspace: choice fields and their answers', () => {
  const GENRE = { id: 'fg', name: 'Genre', kind: 'multi' as const, options: [{ id: 'o1', label: 'Fantasy' }, { id: 'o2', label: 'Crime' }] }
  const TONE = { id: 'ft', name: 'Tone', kind: 'dropdown' as const, options: [{ id: 't1', label: 'Dark' }] }
  const NOTE = { id: 'fn', name: 'Note', kind: 'text' as const }
  const CHOICES = [
    plotNode('cat', 'category', null, 'Category', { customFieldDefs: [GENRE, TONE, NOTE, { id: 'fp', name: 'Beats' }] }),
    plotNode('sub', 'subcategory', 'cat', 'Subcategory'),
    plotNode('line', 'plotline', 'sub', 'Plotline'),
  ]

  async function openedWith(plot: PlotNode[]) {
    const backend = standInBackend({ p1: { index: projectIndex('p1', 'First'), outline: OUTLINE, plot } })
    const hook = renderHook(() => useWriterWorkspace())
    await waitFor(() => expect(hook.result.current.projects).toHaveLength(1))
    await act(async () => { await hook.result.current.openProject('p1') })
    await waitFor(() => expect(hook.result.current.plotStatus).toBe('idle'))
    const of = (holder: string, field: string) => hook.result.current.plotNodes.filter(n => n.kind === 'plotpoint' && n.parentId === holder && n.fieldId === field)
    const get = (id: string) => hook.result.current.plotNodes.find(n => n.id === id)
    return { ...hook, backend, of, get }
  }

  it('ticks, picks and writes answers for a plotline, and takes them away with Undo', async () => {
    const { result, of } = await openedWith(CHOICES)
    act(() => { result.current.togglePlotOption('line', 'fg', 'o1', true) })
    act(() => { result.current.togglePlotOption('line', 'fg', 'o2', true) })
    act(() => { result.current.choosePlotOption('line', 'ft', 't1') })
    act(() => { result.current.setPlotTextAnswer('line', 'fn', 'Never again') })
    expect(of('line', 'fg').map(a => a.title)).toEqual(['Fantasy', 'Crime'])
    expect(of('line', 'ft').map(a => [a.title, a.optionId])).toEqual([['Dark', 't1']])
    expect(of('line', 'fn').map(a => a.title)).toEqual(['Never again'])
    act(() => { result.current.history.undo('plot') })
    expect(of('line', 'fn')).toEqual([])
    act(() => { result.current.removePlotAnswer(of('line', 'fg')[0].id) })
    expect(of('line', 'fg').map(a => a.title)).toEqual(['Crime'])
  })

  it('places an answer like any plotpoint, and unticking it takes its places along', async () => {
    const { result, of } = await openedWith(CHOICES)
    act(() => { result.current.togglePlotOption('line', 'fg', 'o1', true) })
    const id = of('line', 'fg')[0].id
    act(() => { result.current.placePlotpoint(id, 's1') })
    act(() => { result.current.placePlotpoint(id, 'm1') })
    expect(of('line', 'fg')[0].placements!.map(p => p.targetId)).toEqual(['s1', 'm1'])
    act(() => { result.current.togglePlotOption('line', 'fg', 'o1', false) })
    expect(of('line', 'fg')).toEqual([])
  })

  it('sets a new field\'s kind and its options, renames one in the answers, and removes one with them', async () => {
    const { result, of, get } = await openedWith(CHOICES)
    act(() => { result.current.setPlotFieldKind('cat', 'fp', 'multi') })
    let added: string | null = null
    act(() => { added = result.current.addPlotOption('cat', 'fp', 'Slow') })
    expect(added).not.toBeNull()
    act(() => { result.current.togglePlotOption('line', 'fp', added!, true) })
    act(() => { result.current.renamePlotOption('cat', 'fp', added!, 'Slower') })
    expect(of('line', 'fp').map(a => a.title)).toEqual(['Slower'])
    // the field keeps its kind once it has answers
    act(() => { result.current.setPlotFieldKind('cat', 'fp', 'text') })
    expect(get('cat')!.customFieldDefs.find(d => d.id === 'fp')!.kind).toBe('multi')
    act(() => { result.current.removePlotOption('cat', 'fp', added!) })
    expect(of('line', 'fp')).toEqual([])
    expect(get('cat')!.customFieldDefs.find(d => d.id === 'fp')!.options).toEqual([])
  })

  it('moves an option, and writes no free value into a choice field', async () => {
    const { result, get } = await openedWith(CHOICES)
    act(() => { result.current.movePlotOption('cat', 'fg', 'o2', 'o1') })
    expect(get('cat')!.customFieldDefs[0].options!.map(o => o.id)).toEqual(['o2', 'o1'])
    // let go where it already stands: no step in the history
    act(() => { result.current.movePlotOption('cat', 'fg', 'o2', 'o1') })
    act(() => { result.current.history.undo('plot') })
    expect(get('cat')!.customFieldDefs[0].options!.map(o => o.id)).toEqual(['o1', 'o2'])
    let made: string | null = 'x'
    act(() => { made = result.current.addPlotValue('line', 'fg') })
    expect(made).toBeNull()
  })

  it('repairs a stored plot on opening: an answer to an option that is gone is dropped, and the repair is saved once', async () => {
    const stale = [...CHOICES, plotNode('lost', 'plotpoint', 'line', 'Gone', { fieldId: 'fg', optionId: 'gone' }), plotNode('ok', 'plotpoint', 'line', 'Old title', { fieldId: 'fg', optionId: 'o1' })]
    const { result, of } = await openedWith(stale)
    expect(of('line', 'fg').map(a => [a.id, a.title])).toEqual([['ok', 'Fantasy']])
    expect(result.current.plotNodes.some(n => n.id === 'lost')).toBe(false)
  })

  it('leaves a sound plot with choice fields as it is, so opening it saves nothing', async () => {
    const sound = [...CHOICES, plotNode('a1', 'plotpoint', 'line', 'Fantasy', { fieldId: 'fg', optionId: 'o1' })]
    const { backend } = await openedWith(sound)
    expect(backend.saved.plot).toHaveLength(0)
  })
})

describe('useWriterWorkspace: the range and inherit of a plot colour', () => {
  it('records a range held to the parent\'s and lowers the ranges under a node that is narrowed', async () => {
    const { result, get } = await opened()
    const project = result.current.projectHue
    let cluster = ''
    act(() => { cluster = result.current.addPlotNode('sub', 'cluster') })
    act(() => { result.current.setPlotHueRange('cat', 180) })
    act(() => { result.current.setPlotHueRange('sub', 120) })
    act(() => { result.current.setPlotHueRange(cluster, 90) })
    expect([get('cat')?.hueRange, get('sub')?.hueRange, get(cluster)?.hueRange]).toEqual([180, 120, 90])
    act(() => { result.current.setPlotHue('cat', project) })
    act(() => { result.current.setPlotHue('sub', project + 110, project) })
    expect(get('sub')?.hue).toBe(wrapHue(project + 110))
    act(() => { result.current.setPlotHueRange('cat', 60) })
    expect(get('sub')?.hueRange).toBe(60)
    expect(get(cluster)?.hueRange).toBe(60)
    expect(get('sub')?.hue).toBe(wrapHue(project + 60))
  })

  it('has a category inherit the project\'s colour: none of its own, shown as the project\'s', async () => {
    const { result, get } = await opened()
    act(() => { result.current.setPlotHue('cat', result.current.projectHue + 40) })
    expect(result.current.plotHueSliderOf(get('cat')!).inherit).toBe(false)
    act(() => { result.current.setPlotInherit('cat', true) })
    expect(get('cat')?.hue).toBeNull()
    expect(result.current.plotHueSliderOf(get('cat')!)).toMatchObject({ inherit: true, hue: result.current.projectHue, centre: result.current.projectHue })
    act(() => { result.current.setPlotInherit('cat', false) })
    expect(get('cat')?.hue).toBe(result.current.projectHue)
  })

  it('has a subcategory follow its category, and lose Inherit at a range of 360', async () => {
    const { result, get } = await opened()
    const project = result.current.projectHue
    act(() => { result.current.setPlotHue('cat', project + 30) })
    act(() => { result.current.setPlotInherit('sub', true) })
    expect(result.current.plotHueSliderOf(get('sub')!).hue).toBe(wrapHue(project + 30))
    act(() => { result.current.setPlotHueRange('sub', 360) })
    expect(get('sub')?.hueRange).toBe(90) // held to the category's 90: still inheriting
    expect(get('sub')?.hue).toBeNull()
    act(() => { result.current.setPlotHueRange('cat', 360) })
    act(() => { result.current.setPlotHueRange('sub', 360) })
    expect(get('sub')?.hue).toBe(wrapHue(project + 30)) // keeps the hue it showed as its own
    expect(get('sub')?.hueRange).toBe(360)
    act(() => { result.current.setPlotInherit('sub', true) })
    expect(get('sub')?.hue).toBe(wrapHue(project + 30)) // no Inherit at 360
  })

  it('offers a node the ranges up to its parent\'s', async () => {
    const { result, get } = await opened()
    act(() => { result.current.setPlotHueRange('cat', 120) })
    expect(result.current.plotHueSliderOf(get('sub')!).maxRange).toBe(120)
    expect(result.current.plotHueSliderOf(get('cat')!).maxRange).toBe(360)
  })

  it('holds the categories to the project\'s range when it is narrowed', async () => {
    const { result, get } = await opened()
    const project = result.current.projectHue
    act(() => { result.current.setPlotHueRange('cat', 90) })
    act(() => { result.current.setPlotHue('cat', project + 90) })
    act(() => { result.current.setProjectHueRange(30) })
    expect(get('cat')?.hueRange).toBe(30)
    expect(get('cat')?.hue).toBe(wrapHue(result.current.projectHue + 30))
  })
})

describe('useWriterWorkspace: a plot range is the range of every sibling', () => {
  it('sets the range of a category on the other categories, and of a cluster on the clusters of its subcategory only', async () => {
    const { result, get } = await opened()
    let other = ''
    let c1 = ''
    let c2 = ''
    let c3 = ''
    act(() => { other = result.current.addPlotNode(null, 'category') })
    act(() => { c1 = result.current.addPlotNode('sub', 'cluster') })
    act(() => { c2 = result.current.addPlotNode('sub', 'cluster') })
    act(() => { c3 = result.current.addPlotNode(other, 'cluster') })
    act(() => { result.current.setPlotHueRange('cat', 120) })
    expect([get('cat')?.hueRange, get(other)?.hueRange]).toEqual([120, 120])
    act(() => { result.current.setPlotHueRange(c1, 30) })
    expect([get(c1)?.hueRange, get(c2)?.hueRange]).toEqual([30, 30])
    expect(get(c3)?.hueRange).toBeUndefined() // under another category
    expect(get('sub')?.hueRange).toBeUndefined() // a subcategory is not a cluster's sibling
  })

  it('pulls each sibling\'s own hue into the narrower window', async () => {
    const { result, get } = await opened()
    const project = result.current.projectHue
    let other = ''
    act(() => { other = result.current.addPlotNode(null, 'category') })
    act(() => { result.current.setPlotHueRange('cat', 90) })
    act(() => { result.current.setPlotHue('cat', project + 90) })
    act(() => { result.current.setPlotHue(other, project - 90) })
    act(() => { result.current.setPlotHueRange(other, 30) })
    expect(get('cat')?.hue).toBe(wrapHue(project + 30))
    expect(get(other)?.hue).toBe(wrapHue(project - 30))
  })
})

describe('useWriterWorkspace: links between plot nodes', () => {
  const links = (get: (id: string) => PlotNode | undefined, id: string) => get(id)?.links ?? []

  it('links two nodes on both ends, and takes the link away from both', async () => {
    const { result, get } = await opened()
    act(() => { result.current.addPlotLink('line', 'line2') })
    expect(links(get, 'line')).toEqual(['line2'])
    expect(links(get, 'line2')).toEqual(['line'])
    act(() => { result.current.removePlotLink('line2', 'line') })
    expect(links(get, 'line')).toEqual([])
    expect(links(get, 'line2')).toEqual([])
  })

  it('turns a keyword into a link on both ends as one step, which one Undo takes back', async () => {
    const { result, get } = await opened()
    act(() => { result.current.addPlotKeyword('line', 'rival') })
    act(() => { result.current.keywordToLink('line', 'rival', 'line2') })
    expect(get('line')?.keywords).toEqual([])
    expect(links(get, 'line')).toEqual(['line2'])
    expect(links(get, 'line2')).toEqual(['line'])
    act(() => { result.current.history.undo('plot') })
    expect(get('line')?.keywords).toEqual(['rival'])
    expect(links(get, 'line')).toEqual([])
  })

  it('links a plotline to a category, and never a plotpoint', async () => {
    const { result, get } = await opened()
    act(() => { result.current.addPlotLink('line', 'cat') })
    expect(links(get, 'cat')).toEqual(['line'])
    act(() => { result.current.addPlotLink('line', 'free') })
    expect(links(get, 'line')).toEqual(['cat'])
    expect(links(get, 'free')).toEqual([])
  })

  it('leaves the other end clean when a linked node is deleted, and undoes each step', async () => {
    const { result, get } = await opened()
    act(() => { result.current.addPlotLink('line', 'line2') })
    act(() => { result.current.deletePlotNode('line2') })
    expect(links(get, 'line')).toEqual([])
    act(() => { result.current.history.undo('plot') })
    expect(get('line2')).toBeDefined()
    expect(links(get, 'line')).toEqual(['line2'])
    act(() => { result.current.history.undo('plot') })
    expect(links(get, 'line')).toEqual([])
    expect(links(get, 'line2')).toEqual([])
  })

  it('mends a plot saved with a link on one end only, and with a link to nothing, when it opens', async () => {
    standInBackend({ p1: { index: projectIndex('p1', 'First'), outline: OUTLINE, plot: PLOT.map(n => (n.id === 'line' ? { ...n, links: ['line2', 'gone'] } : n)) } })
    const hook = renderHook(() => useWriterWorkspace())
    await waitFor(() => expect(hook.result.current.projects).toHaveLength(1))
    await act(async () => { await hook.result.current.openProject('p1') })
    await waitFor(() => expect(hook.result.current.plotStatus).toBe('idle'))
    const get = (id: string) => hook.result.current.plotNodes.find(n => n.id === id)
    expect(links(get, 'line')).toEqual(['line2'])
    expect(links(get, 'line2')).toEqual(['line'])
  })
})

describe("useWriterWorkspace: the admin's fields on an element (PE3)", () => {
  const ELEMENT = plotNode('el-character', 'element', null, 'Character', {
    element: 'character',
    customFieldDefs: [
      { id: 'el-character-f-role', name: 'Role', kind: 'dropdown', options: [{ id: 'o1', label: 'Lead' }], locked: true },
      { id: 'el-character-f-speech', name: 'Speech', setId: 'el-character-s-voice', locked: true },
      { id: 'mine', name: 'Mine' },
    ],
    customFieldSets: [{ id: 'el-character-s-voice', name: 'Voice', locked: true }],
  })

  it("never renames, removes, regroups or re-kinds them or their fieldset; the writer's own change as ever", async () => {
    standInBackend({ p1: { index: projectIndex('p1', 'First'), outline: OUTLINE, plot: [...PLOT, ELEMENT] } })
    const hook = renderHook(() => useWriterWorkspace())
    await waitFor(() => expect(hook.result.current.projects).toHaveLength(1))
    await act(async () => { await hook.result.current.openProject('p1') })
    await waitFor(() => expect(hook.result.current.plotStatus).toBe('idle'))
    const el = () => hook.result.current.plotNodes.find(n => n.id === 'el-character')!
    const before = { defs: el().customFieldDefs, sets: el().customFieldSets }
    const w = () => hook.result.current
    act(() => { w().renamePlotField('el-character', 'el-character-f-role', 'Renamed') })
    act(() => { w().removePlotField('el-character', 'el-character-f-role') })
    act(() => { w().setPlotFieldKind('el-character', 'el-character-f-role', 'text') })
    act(() => { expect(w().addPlotOption('el-character', 'el-character-f-role', 'Extra')).toBeNull() })
    act(() => { w().renamePlotOption('el-character', 'el-character-f-role', 'o1', 'Main') })
    act(() => { w().removePlotOption('el-character', 'el-character-f-role', 'o1') })
    act(() => { w().setPlotFieldSet('el-character', 'el-character-f-speech', null) })
    act(() => { w().setPlotFieldSet('el-character', 'mine', 'el-character-s-voice') })
    act(() => { w().renamePlotFieldset('el-character', 'el-character-s-voice', 'Renamed') })
    act(() => { w().removePlotFieldset('el-character', 'el-character-s-voice') })
    expect({ defs: el().customFieldDefs, sets: el().customFieldSets }).toEqual(before)
    act(() => { w().renamePlotField('el-character', 'mine', 'Still mine') })
    expect(el().customFieldDefs.find(d => d.id === 'mine')?.name).toBe('Still mine')
  })
})
