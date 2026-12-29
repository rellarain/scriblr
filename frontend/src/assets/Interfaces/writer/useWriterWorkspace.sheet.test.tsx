import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import type { CharacterCreate, CharacterDoc, CreatorLook, PlotNode } from '../../../api/types'
import { newCharacter } from '../../../designSystem/mockCharacters'
import { __resetSettingsForTests } from '../../../settings/settingsStore'
import { outlineNode, placing, plotNode, projectIndex, standInBackend } from '../../../test/workspaceBackend'
import { characterLibraryNow, reloadCharacterLibrary } from './characters/creator/libraryStore'
import { defaultLook } from './characters/creator/look'
import { starterLibrary } from './characters/creator/starterSet'
import { fieldId, setId } from './characters/sheet/areas'
import { madePoints, syncSheet, wantedPoints } from './characters/sheet/sync'
import { storyPoints } from './characters/story'
import { useWriterWorkspace } from './useWriterWorkspace'

// The character's sheet through the workspace hook (R3): a character's plotline following its look, what a plotpoint of the sheet says of itself, a plotpoint
// written in an area for a form, the areas a project does not use, and a new character made with a look.

const OUTLINE = [
  outlineNode('b1', 'book', null, 'Book'),
  outlineNode('c1', 'chapter', 'b1', 'Chapter one'),
  outlineNode('c2', 'chapter', 'b1', 'Chapter two', 1),
]
// The Character element with two of its areas as fields, Ada's plotline under it, a plotpoint of her look (her eyes), one she is placed with (her hair's
// colour) and one the writer wrote (her role).
const PLOT: PlotNode[] = [
  plotNode('el-character', 'element', null, 'Character', {
    element: 'character',
    customFieldSets: [{ id: setId('face'), name: 'Face', locked: true }, { id: setId('identity'), name: 'Identity', locked: true }],
    customFieldDefs: [
      { id: fieldId('eyes'), name: 'Eyes', setId: setId('face'), locked: true }, { id: fieldId('hair-colour'), name: 'Hair colour', locked: true },
      { id: fieldId('role'), name: 'Role', setId: setId('identity'), locked: true },
    ],
  }),
  plotNode('cat', 'category', 'el-character', 'Crew', { element: 'character' }),
  plotNode('line', 'plotline', 'cat', 'Ada Marsh', { characterId: 'chr_ada' }),
  plotNode('eyes', 'plotpoint', 'line', 'Green almond eyes', { fieldId: fieldId('eyes'), body: 'Almond eyes, green.', trait: { form: '', made: true } }),
  plotNode('hair', 'plotpoint', 'line', 'Auburn hair', { fieldId: fieldId('hair-colour'), order: 1, trait: { form: '', made: true }, placements: [placing('c1')] }),
  plotNode('role', 'plotpoint', 'line', 'Navigator', { fieldId: fieldId('role'), order: 2 }),
]
const LOOK: CreatorLook = { ...defaultLook(), parts: { ...defaultLook().parts, hair: ['hair.shoulderwavy'] }, colours: { skin: '#e3b792', hair: '#8a3b1e', eyes: '#4f7a4a' } }
const ADA: CharacterDoc = { ...newCharacter('chr_ada', { name: 'Ada Marsh' }, 0), creatorLook: LOOK }

beforeEach(() => {
  window.localStorage.clear()
  __resetSettingsForTests()
})

type Answer = Parameters<typeof standInBackend>[1]

async function opened(answer?: Answer) {
  const backend = standInBackend({ p1: { index: projectIndex('p1', 'First'), outline: OUTLINE, plot: PLOT } }, answer)
  const hook = renderHook(() => useWriterWorkspace())
  await waitFor(() => expect(hook.result.current.projects).toHaveLength(1))
  await act(async () => { await hook.result.current.openProject('p1') })
  await waitFor(() => expect(hook.result.current.plotStatus).toBe('idle'))
  const get = (id: string) => hook.result.current.plotNodes.find(n => n.id === id)
  return { ...hook, backend, get }
}

describe('useWriterWorkspace: opening a plot with a character\'s sheet', () => {
  it('keeps the plotpoints of a sheet as they are, with what each says of itself', async () => {
    const { result, backend, get } = await opened()
    expect(result.current.plotNodes.map(n => n.id)).toEqual(PLOT.map(n => n.id))
    expect(get('eyes')?.trait).toEqual({ form: '', made: true })
    expect(get('role')?.trait).toBeUndefined()
    expect(backend.saved.plot).toHaveLength(0)
  })
})

describe('useWriterWorkspace: a character\'s plotline follows its look', () => {
  const lib = starterLibrary()
  const wanted = wantedPoints(lib, ADA, storyPoints(OUTLINE))
  const follow = (nodes: PlotNode[]) => syncSheet(nodes, 'line', wanted)

  it('changes the plot as it is told to: the look\'s plotpoints are made and renamed', async () => {
    const { result, get } = await opened()
    act(() => { result.current.followSheet(follow) })
    const made = madePoints(result.current.plotNodes, 'line')
    expect(made).toHaveLength(wanted.length)
    expect(made.every(p => p.trait?.made && p.trait.form === '')).toBe(true)
    // The ones that were there are kept (the eyes are the same plotpoint), the writer's own is not touched.
    expect(get('eyes')).toMatchObject({ title: 'Green almond eyes', trait: { form: '', made: true } })
    expect(get('hair')?.placements).toEqual([placing('c1')])
    expect(get('role')).toMatchObject({ title: 'Navigator' })
    expect(get('role')?.trait).toBeUndefined()
    // They are indexed like any other node.
    expect((result.current.plotChildrenByParentId.get('line') ?? []).filter(n => n.kind === 'plotpoint')).toHaveLength(wanted.length + 1)
  })

  it('waits to be saved with the plot, and a Save sends it', async () => {
    const { result, backend } = await opened()
    expect(result.current.saveStatus.state).toBe('saved')
    act(() => { result.current.followSheet(follow) })
    expect(result.current.saveStatus.state).toBe('unsaved')
    expect(backend.saved.plot).toHaveLength(0)
    await act(async () => { await result.current.saveNow() })
    expect(backend.saved.plot).toHaveLength(1)
    expect(madePoints(backend.saved.plot[0], 'line')).toHaveLength(wanted.length)
    await waitFor(() => expect(result.current.saveStatus.state).toBe('saved'))
  })

  it('adds no step to undo', async () => {
    const { result } = await opened()
    act(() => { result.current.followSheet(follow) })
    expect(result.current.history.canUndo('plot')).toBe(false)
    expect(result.current.history.canRedo('plot')).toBe(false)
    const after = result.current.plotNodes
    act(() => { result.current.history.undo('plot') })
    expect(result.current.plotNodes).toBe(after)
  })

  it('does nothing when the plot already says what the look does', async () => {
    const { result, backend } = await opened()
    act(() => { result.current.followSheet(follow) })
    await act(async () => { await result.current.saveNow() })
    await waitFor(() => expect(result.current.saveStatus.state).toBe('saved'))
    const before = result.current.plotNodes
    act(() => { result.current.followSheet(follow) })
    expect(result.current.plotNodes).toBe(before)
    expect(result.current.saveStatus.state).toBe('saved')
    await act(async () => { await result.current.saveNow() })
    expect(backend.saved.plot).toHaveLength(1)
  })

  it('reads the plot as it is now, so two follows in one tick compose', async () => {
    const { result } = await opened()
    const extra = (id: string) => (nodes: PlotNode[]) => [...nodes, plotNode(id, 'plotpoint', 'line', id, { fieldId: fieldId('eyes'), trait: { form: 's1', made: true } })]
    act(() => { result.current.followSheet(extra('one')); result.current.followSheet(extra('two')) })
    expect(result.current.plotNodes.map(n => n.id).slice(-2)).toEqual(['one', 'two'])
  })
})

describe('useWriterWorkspace: what a plotpoint of a sheet says of itself', () => {
  it('patches the trait and keeps the rest of it', async () => {
    const { result, get } = await opened()
    act(() => { result.current.setPlotTrait('eyes', { stated: ['colour'] }) })
    expect(get('eyes')?.trait).toEqual({ form: '', made: true, stated: ['colour'] })
    act(() => { result.current.setPlotTrait('eyes', { lock: true, holds: 'here' }) })
    expect(get('eyes')?.trait).toEqual({ form: '', made: true, stated: ['colour'], lock: true, holds: 'here' })
    act(() => { result.current.setPlotTrait('eyes', { stated: null, lock: false, holds: null }) })
    expect(get('eyes')?.trait).toEqual({ form: '', made: true, stated: null, lock: false, holds: null })
    expect(get('eyes')).toMatchObject({ title: 'Green almond eyes', body: 'Almond eyes, green.', fieldId: fieldId('eyes') })
  })

  it('gives a plotpoint with none a trait of the first form', async () => {
    const { result, get } = await opened()
    act(() => { result.current.setPlotTrait('role', { lock: true }) })
    expect(get('role')?.trait).toEqual({ form: '', lock: true })
  })

  it('can be undone and redone', async () => {
    const { result, get } = await opened()
    act(() => { result.current.setPlotTrait('eyes', { lock: true }) })
    expect(result.current.history.canUndo('plot')).toBe(true)
    act(() => { result.current.history.undo('plot') })
    expect(get('eyes')?.trait).toEqual({ form: '', made: true })
    act(() => { result.current.history.redo('plot') })
    expect(get('eyes')?.trait).toEqual({ form: '', made: true, lock: true })
  })

  it('is saved with the plot', async () => {
    const { result, backend } = await opened()
    act(() => { result.current.setPlotTrait('eyes', { stated: ['shape'] }) })
    await act(async () => { await result.current.saveNow() })
    expect(backend.saved.plot.at(-1)?.find(n => n.id === 'eyes')?.trait).toEqual({ form: '', made: true, stated: ['shape'] })
  })

  it('leaves alone what is not a plotpoint, and an id the plot does not have', async () => {
    const { result } = await opened()
    const before = result.current.plotNodes
    act(() => { result.current.setPlotTrait('line', { lock: true }) })
    act(() => { result.current.setPlotTrait('nowhere', { lock: true }) })
    expect(result.current.plotNodes).toBe(before)
    expect(result.current.history.canUndo('plot')).toBe(false)
  })
})

describe('useWriterWorkspace: a plotpoint written in an area of a character', () => {
  it('adds a plotpoint under the plotline, in the field, for the form, and returns its id', async () => {
    const { result, get } = await opened()
    let id: string | null = null
    act(() => { id = result.current.addSheetPoint('line', fieldId('role'), 's1') })
    expect(id).toBeTruthy()
    expect(get(id!)).toMatchObject({ kind: 'plotpoint', parentId: 'line', fieldId: fieldId('role'), title: '', body: '', refId: null, placements: [], trait: { form: 's1' } })
    // It is the writer's own: it does not follow the look.
    expect(get(id!)?.trait?.made).toBeUndefined()
    expect((result.current.plotChildrenByParentId.get('line') ?? []).map(n => n.id)).toEqual(['eyes', 'hair', 'role', id])
  })

  it('writes it for the first form with an empty form id', async () => {
    const { result, get } = await opened()
    let id: string | null = null
    act(() => { id = result.current.addSheetPoint('line', fieldId('role'), '') })
    expect(get(id!)?.trait).toEqual({ form: '' })
  })

  it('takes the words it is given', async () => {
    const { result, get } = await opened()
    let id: string | null = null
    act(() => { id = result.current.addSheetPoint('line', fieldId('role'), 's2', { title: 'Captain', body: 'After the mutiny.' }) })
    expect(get(id!)).toMatchObject({ title: 'Captain', body: 'After the mutiny.', trait: { form: 's2' } })
  })

  it('is one step to undo, and is saved with the plot', async () => {
    const { result, backend, get } = await opened()
    let id: string | null = null
    act(() => { id = result.current.addSheetPoint('line', fieldId('role'), 's1', { title: 'Captain' }) })
    await act(async () => { await result.current.saveNow() })
    expect(backend.saved.plot.at(-1)?.find(n => n.id === id)).toMatchObject({ title: 'Captain', trait: { form: 's1' } })
    act(() => { result.current.history.undo('plot') })
    expect(get(id!)).toBeUndefined()
    expect(result.current.plotNodes.map(n => n.id)).toEqual(PLOT.map(n => n.id))
  })

  it('adds nothing under a plotline the plot does not have', async () => {
    const { result } = await opened()
    const before = result.current.plotNodes
    let id: string | null = 'x'
    act(() => { id = result.current.addSheetPoint('nowhere', fieldId('role'), '') })
    expect(id).toBeNull()
    expect(result.current.plotNodes).toBe(before)
  })
})

describe('useWriterWorkspace: the areas of a character a project does not use', () => {
  const OFF = [setId('manner'), fieldId('what-they-fear')]

  it('shows the list at once, before the server answers', async () => {
    let answer: (() => void) | undefined
    const held = new Promise<void>(resolve => { answer = resolve })
    const { result, backend } = await opened((path, method) => (path === '/projects/p1' && method === 'PATCH' ? held.then(() => ({ ...projectIndex('p1', 'First'), settings: { timeSystems: [], characterAreasOff: OFF } })) : undefined))
    expect(result.current.activeProject?.settings.characterAreasOff).toBeUndefined()
    let done: Promise<void> | undefined
    act(() => { done = result.current.setCharacterAreasOff(OFF) })
    expect(result.current.activeProject?.settings.characterAreasOff).toEqual(OFF)
    expect(result.current.projects.find(p => p.projectId === 'p1')?.settings.characterAreasOff).toEqual(OFF)
    // The project has been asked, and has not answered yet.
    await waitFor(() => expect(backend.count('PATCH /projects/p1')).toBe(1))
    let answered = false
    void done!.then(() => { answered = true })
    await act(async () => { await Promise.resolve() })
    expect(answered).toBe(false)
    expect(result.current.activeProject?.settings.characterAreasOff).toEqual(OFF)
    await act(async () => { answer!(); await done })
    expect(answered).toBe(true)
    expect(result.current.activeProject?.settings.characterAreasOff).toEqual(OFF)
  })

  it('sends the project the whole list, and nothing else', async () => {
    const { result, backend } = await opened()
    await act(async () => { await result.current.setCharacterAreasOff(OFF) })
    expect(backend.saved.settings).toEqual([{ characterAreasOff: OFF }])
    await act(async () => { await result.current.setCharacterAreasOff([]) })
    expect(backend.saved.settings.at(-1)).toEqual({ characterAreasOff: [] })
    expect(result.current.activeProject?.settings.characterAreasOff).toEqual([])
  })

  it('keeps what the server answers', async () => {
    const { result } = await opened()
    await act(async () => { await result.current.setCharacterAreasOff(OFF) })
    expect(result.current.activeProject?.settings.characterAreasOff).toEqual(OFF)
    expect(result.current.activeProject?.title).toBe('First')
    expect(result.current.projects.find(p => p.projectId === 'p1')?.settings.characterAreasOff).toEqual(OFF)
  })

  it('does nothing with no project open', async () => {
    const backend = standInBackend({ p1: { index: projectIndex('p1', 'First'), outline: OUTLINE, plot: PLOT } })
    const { result } = renderHook(() => useWriterWorkspace())
    await waitFor(() => expect(result.current.projects).toHaveLength(1))
    await act(async () => { await result.current.setCharacterAreasOff(OFF) })
    expect(backend.saved.settings).toEqual([])
  })
})

describe('useWriterWorkspace: a new character', () => {
  // The Characters API's answer to a new character, and what it was sent.
  function casting() {
    const sent: CharacterCreate[] = []
    const answer: Answer = (path, method, init) => {
      if (path === '/character-library') return starterLibrary()
      if (path !== '/projects/p1/characters' || method !== 'POST') return undefined
      const body = JSON.parse(String(init?.body)) as CharacterCreate
      sent.push(body)
      return newCharacter(`chr_new${sent.length}`, body, sent.length)
    }
    return { sent, answer }
  }

  it('is created with a look, and its plotline is made under the node it was added to', async () => {
    const { sent, answer } = casting()
    const { result, get } = await opened(answer)
    let id: string | null = null
    await act(async () => { id = await result.current.addCharacter('cat', 'Bram Quill') })
    expect(sent).toHaveLength(1)
    expect(sent[0].name).toBe('Bram Quill')
    const look = sent[0].creatorLook
    expect(look).toBeTruthy()
    expect(look).toMatchObject({ pose: 'standing', expression: 'neutral' })
    expect(typeof look?.body.age).toBe('string')
    expect(Object.keys(look?.parts ?? {})).toEqual(expect.arrayContaining(['head', 'eyes', 'nose', 'mouth']))
    expect(get(id!)).toMatchObject({ kind: 'plotline', parentId: 'cat', title: 'Bram Quill', characterId: 'chr_new1' })
  })

  it('is rolled from the library once it has come: a face, hair colour and clothes of the library\'s', async () => {
    const { sent, answer } = casting()
    const { result } = await opened(answer)
    await act(async () => { await reloadCharacterLibrary() })
    const lib = characterLibraryNow()
    expect(lib).not.toBeNull()
    await act(async () => { await result.current.addCharacter('cat', 'Bram Quill') })
    const look = sent[0].creatorLook!
    const known = new Set(lib!.parts.map(p => p.id))
    const chosen = Object.values(look.parts).flat()
    expect(chosen.length).toBeGreaterThan(5)
    expect(chosen.every(part => known.has(part))).toBe(true)
    const swatches = (slot: string) => lib!.palettes.find(p => p.slot === slot)?.swatches.map(s => s.color) ?? []
    expect(swatches('skin')).toContain(look.colours.skin)
    expect(swatches('hair')).toContain(look.colours.hair)
    // Something is worn: a top and bottoms, or a dress.
    expect((look.parts.dress ?? []).length + (look.parts.top ?? []).length).toBeGreaterThan(0)
  })

  it('is named New character when no name is given', async () => {
    const { sent, answer } = casting()
    const { result } = await opened(answer)
    await act(async () => { await result.current.addCharacter('cat', '   ') })
    expect(sent[0].name).toBe('New character')
    expect(sent[0].creatorLook).toBeTruthy()
  })

  it('is one step of the plot to undo', async () => {
    const { answer } = casting()
    const { result, get } = await opened(answer)
    let id: string | null = null
    await act(async () => { id = await result.current.addCharacter('cat', 'Bram Quill') })
    act(() => { result.current.history.undo('plot') })
    expect(get(id!)).toBeUndefined()
  })
})
