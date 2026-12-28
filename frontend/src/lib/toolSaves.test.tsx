// @vitest-environment jsdom
import { useRef } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { SaveStatus } from './useAutosave'
import { ToolSavesContext, createToolSaves, useToolSave, useToolSaves, type ToolSave } from './toolSaves'

// One Save and one Undo on the desk (R0 FX5): what the tools inside a desk tell it, and what its buttons ask of them.

const status = (over: Partial<SaveStatus> = {}): SaveStatus => ({ state: 'saved', dirty: false, saving: false, error: undefined, lastSavedAt: null, ...over })
const tool = (over: Partial<ToolSave> = {}): ToolSave => ({ status: status(), countdown: { nextSaveAt: null, wait: null }, save: vi.fn(), ...over })
const unsaved = status({ state: 'unsaved', dirty: true })

describe('the registry of a desk\u2019s tools', () => {
  it('tells the desk when what it shows of a tool changes, and only then', () => {
    const store = createToolSaves(), told = vi.fn()
    store.subscribe(told)
    expect(store.shown()).toEqual({ views: [], inUse: null })
    store.put('a', tool())
    expect(told).toHaveBeenCalledTimes(1)
    const first = store.shown()
    expect(first.views).toEqual([{ key: 'a', status: status(), countdown: { nextSaveAt: null, wait: null }, canUndo: false, canRedo: false }])
    // The same standing again (a tool tells every time it is drawn): nothing is told, and what is shown is the same object.
    store.put('a', tool())
    expect(told).toHaveBeenCalledTimes(1)
    expect(store.shown()).toBe(first)
    // An edit waits, with something to undo.
    store.put('a', tool({ status: unsaved, history: { canUndo: true, canRedo: false, onUndo: vi.fn(), onRedo: vi.fn() } }))
    expect(told).toHaveBeenCalledTimes(2)
    expect(store.shown().views[0]).toMatchObject({ status: { state: 'unsaved', dirty: true }, canUndo: true, canRedo: false })
    store.put('b', tool({ countdown: { nextSaveAt: 5000, wait: 60000 } }))
    expect(store.shown().views.map(v => v.key)).toEqual(['a', 'b'])
    // A tool that closes is gone; one that was never there changes nothing.
    store.put('a', null)
    expect(store.shown().views.map(v => v.key)).toEqual(['b'])
    const calls = told.mock.calls.length
    store.put('a', null)
    expect(told).toHaveBeenCalledTimes(calls)
  })

  it('saves every tool, and undoes and redoes in the one asked, with its latest callbacks', async () => {
    const store = createToolSaves()
    const saveA = vi.fn(), saveB = vi.fn(async () => {}), stale = vi.fn(), undo = vi.fn(), redo = vi.fn()
    store.put('a', tool({ save: stale, history: { canUndo: true, canRedo: false, onUndo: stale, onRedo: stale } }))
    // Drawn again with the same standing: the desk is not told, but the callbacks kept are the new ones.
    store.put('a', tool({ save: saveA, history: { canUndo: true, canRedo: false, onUndo: undo, onRedo: redo } }))
    store.put('b', tool({ save: saveB }))
    await store.saveAll()
    expect([saveA.mock.calls.length, saveB.mock.calls.length, stale.mock.calls.length]).toEqual([1, 1, 0])
    store.undo('a'); store.redo('a'); store.undo('b'); store.undo('nobody')
    // (Nothing to redo in it: Redo is not asked.)
    expect([undo.mock.calls.length, redo.mock.calls.length]).toEqual([1, 0])
  })

  it('knows the tool in use, and forgets it when that tool closes', () => {
    const store = createToolSaves()
    store.put('a', tool())
    store.use('nobody')
    expect(store.shown().inUse).toBeNull()
    store.use('a')
    expect(store.shown().inUse).toBe('a')
    store.put('a', null)
    expect(store.shown()).toEqual({ views: [], inUse: null })
  })
})

function Tool({ over, name }: { over?: Partial<ToolSave>; name: string }) {
  const root = useRef<HTMLDivElement>(null)
  const hosted = useToolSave(tool(over), root)
  return <div ref={root} data-testid={name}><button type="button">{name}</button>{!hosted && <button type="button">Save of {name}</button>}</div>
}
function Desk({ store }: { store: ReturnType<typeof createToolSaves> }) {
  const shown = useToolSaves(store)
  return <p role="status">{shown.views.length} open, {shown.views.filter(v => v.status.dirty).length} waiting, in use: {shown.inUse ? 'one' : 'none'}</p>
}

describe('a tool on a desk', () => {
  it('keeps its own Save where there is no desk above it', () => {
    render(<Tool name="Ada" />)
    expect(screen.getByRole('button', { name: 'Save of Ada' })).toBeTruthy()
  })

  it('tells the desk, leaves its own Save out, and is the tool in use while the pointer or the focus was last in it', () => {
    const store = createToolSaves()
    const view = render(
      <ToolSavesContext.Provider value={store}>
        <Desk store={store} />
        <Tool name="Ada" over={{ status: unsaved }} />
        <Tool name="The lantern" />
        <span className="saveCluster"><button type="button">Undo</button></span>
        <button type="button">Elsewhere</button>
      </ToolSavesContext.Provider>,
    )
    expect(screen.queryByRole('button', { name: 'Save of Ada' })).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('2 open, 1 waiting, in use: none')
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Ada' }))
    expect(screen.getByRole('status').textContent).toBe('2 open, 1 waiting, in use: one')
    const ada = store.shown().inUse
    // The desk's own Undo acts on the tool: pressing it does not end the tool's turn. Another tool takes it; anywhere else ends it.
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Undo' }))
    expect(store.shown().inUse).toBe(ada)
    act(() => { screen.getByRole('button', { name: 'The lantern' }).focus() })
    expect(store.shown().inUse).not.toBe(ada)
    expect(store.shown().inUse).not.toBeNull()
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Elsewhere' }))
    expect(store.shown().inUse).toBeNull()
    // Closed: the desk no longer waits for it.
    view.unmount()
    expect(store.shown()).toEqual({ views: [], inUse: null })
  })
})
