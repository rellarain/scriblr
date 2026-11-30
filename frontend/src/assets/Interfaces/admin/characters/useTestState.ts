import { useCallback, useMemo, useState } from 'react'
import type { ModelContent, ModelFallSide, ModelPreset, ModelSwatch } from '../../../../api/types'
import { chosenCount, paletteOf, type Colouring, type Scheme, type SlotChoice, type SlotChoices } from './engine/colour'
import { formKey, type Amounts, type Choices } from './engine/forms'
import { applyPreset, awayCount, clearedBy, type TestState } from './engine/presets'
import { activeLocks } from './engine/locks'
import { rollLook } from './engine/roll'
import type { Values } from './engine/rig'
import { seededRng, type Rng } from './engine/previews'

// What the admin has set up to look at the model, besides drawing it: the Try it sliders, the form each axis shows, the things switched off with the eye, and the
// colours of the test character (a palette of its own, the colour chosen for each slot, the genre the colours are drawn from) with the locks that keep things as
// they are when the look is rolled. It lives with the open model and is never saved (a preset is how a set of the first three is kept; the starter palette is how
// the palette is). `away` counts what is not at rest, for the toolbar.
export interface TestControls {
  state: TestState
  values: Values
  forms: Choices
  hidden: string[]
  // the side hanging things fall to (down, the picture's left or right, behind)
  fall: ModelFallSide
  setFall: (side: ModelFallSide) => void
  // the grip point a hand pose holds with now (marked on the canvas); a pose names it
  grip: string | null
  setGrip: (id: string | null) => void
  setValues: (change: Values | ((v: Values) => Values)) => void
  setForm: (objectId: string, axisId: string, formId: string) => void
  // a choice by its key: "objectId.axisId" (a form) or "class:classId" (the member of a family that is shown)
  setChoice: (key: string, option: string) => void
  toggleHidden: (id: string) => void
  // colour: the choice for each slot (none = gray), the test palette (null = the model's own), the genre colours are drawn from, the locks
  colours: SlotChoices
  palette: ModelSwatch[] | null
  genre: string | null
  locks: string[]
  setColour: (slotId: string, choice: SlotChoice | null) => void
  setPalette: (palette: ModelSwatch[] | null, choices?: SlotChoices) => void
  setGenre: (genreId: string | null) => void
  toggleLock: (id: string) => void
  // slice 9f-4: how the clothes' accent is rolled with them (none: any scheme)
  scheme: Scheme | null
  setScheme: (scheme: Scheme | null) => void
  // the colours as the canvas draws them
  colouring: (content: ModelContent) => Colouring
  // a new look: colours, a form on every axis and the member of every family, except for what is locked; from a seed (kept, so the look can be told apart), a new one when none
  // is given, or a random source of a test's own
  roll: (content: ModelContent, rng?: Rng | number) => void
  // slice 9f-3: how much of each blend axis's chosen form shows (by its form-choice key, 100 when not set); the seed of the last roll; and the look before it, put back
  amounts: Amounts
  setAmount: (key: string, amount: number) => void
  seed: number | null
  canRollBack: boolean
  rollBack: () => void
  resetAll: () => void
  apply: (content: ModelContent, preset: ModelPreset) => void
  // turn a preset off: what its kind controls goes back to rest
  clear: (content: ModelContent, preset: ModelPreset) => void
  // the whole look replaced (what choosing an option of a group state comes to)
  set: (next: TestState) => void
  // switch several things off or on together (the groups of a model)
  setHidden: (ids: string[], hide: boolean) => void
  // the order a style draws an object's shapes in (back to front), per object; an object with none is drawn in the tree's order
  order: Record<string, string[]>
  setOrder: (objectId: string, ids: string[] | null) => void
  away: (content: ModelContent) => number
}

export function useTestState(): TestControls {
  const [values, setValues] = useState<Values>({})
  const [forms, setForms] = useState<Choices>({})
  const [hidden, setHidden] = useState<string[]>([])
  const [fall, setFall] = useState<ModelFallSide>('down')
  const [grip, setGrip] = useState<string | null>(null)
  const [colours, setColours] = useState<SlotChoices>({})
  const [palette, setPaletteState] = useState<ModelSwatch[] | null>(null)
  const [genre, setGenre] = useState<string | null>(null)
  const [locks, setLocks] = useState<string[]>([])
  const [scheme, setScheme] = useState<Scheme | null>(null)
  const [order, setOrders] = useState<Record<string, string[]>>({})
  const [marked, setMarked] = useState<string[]>([])
  const [amounts, setAmounts] = useState<Amounts>({})
  const [seed, setSeed] = useState<number | null>(null)
  const [last, setLast] = useState<{ forms: Choices; colours: SlotChoices; fall: ModelFallSide; amounts: Amounts; seed: number | null; hidden: string[] } | null>(null)
  const state = useMemo<TestState>(() => ({ values, forms, amounts, hidden, fall, grip, colours, order, on: marked }), [values, forms, amounts, hidden, fall, grip, colours, order, marked])
  const setAmount = useCallback((key: string, amount: number) => setAmounts(a => ({ ...a, [key]: Math.round(Math.min(100, Math.max(0, amount))) })), [])
  const setForm = useCallback((objectId: string, axisId: string, formId: string) => setForms(f => ({ ...f, [formKey(objectId, axisId)]: formId })), [])
  const setChoice = useCallback((key: string, option: string) => setForms(f => ({ ...f, [key]: option })), [])
  const toggleHidden = useCallback((id: string) => setHidden(h => (h.includes(id) ? h.filter(x => x !== id) : [...h, id])), [])
  const setColour = useCallback((slotId: string, choice: SlotChoice | null) => setColours(cs => {
    if (choice) return { ...cs, [slotId]: choice }
    const { [slotId]: _gone, ...rest } = cs
    return rest
  }), [])
  const setPalette = useCallback((next: ModelSwatch[] | null, choices?: SlotChoices) => { setPaletteState(next); if (choices) setColours(choices) }, [])
  const toggleLock = useCallback((id: string) => setLocks(l => (l.includes(id) ? l.filter(x => x !== id) : [...l, id])), [])
  const resetAll = useCallback(() => { setValues({}); setForms({}); setAmounts({}); setHidden([]); setFall('down'); setGrip(null); setColours({}); setPaletteState(null); setOrders({}); setMarked([]); setSeed(null); setLast(null) }, [])
  const setOrder = useCallback((objectId: string, ids: string[] | null) => setOrders(o => {
    if (ids && ids.length > 0) return { ...o, [objectId]: ids }
    const { [objectId]: _gone, ...rest } = o
    return rest
  }), [])
  // what applying or clearing a preset leaves: the sliders, forms, hidden things, side and grip, the default colours variants pick and the order styles set
  const take = useCallback((next: TestState) => {
    setValues(next.values); setForms(next.forms); setAmounts(next.amounts ?? {}); setHidden(next.hidden); setFall(next.fall ?? 'down'); setGrip(next.grip ?? null); setColours(next.colours ?? {}); setOrders(next.order ?? {}); setMarked(next.on ?? [])
  }, [])
  const apply = useCallback((content: ModelContent, preset: ModelPreset) => {
    take(applyPreset(content, state, preset))
  }, [state, take])
  const clear = useCallback((content: ModelContent, preset: ModelPreset) => {
    take(clearedBy(content, state, preset))
  }, [state, take])
  const setHiddenIds = useCallback((ids: string[], hide: boolean) => setHidden(h => (hide ? [...new Set([...h, ...ids])] : h.filter(x => !ids.includes(x)))), [])
  const away = useCallback((content: ModelContent) => awayCount(content, state) + chosenCount(content, colours) + (palette ? 1 : 0), [state, colours, palette])
  const colouring = useCallback((content: ModelContent): Colouring => ({ palette: palette ?? paletteOf(content), choices: colours, forms, locks: activeLocks(content, state), values: state.values }), [palette, colours, forms, state])
  const roll = useCallback((content: ModelContent, from?: Rng | number) => {
    const used = typeof from === 'function' ? null : from ?? 1 + Math.floor(Math.random() * 9999)
    const rng = typeof from === 'function' ? from : seededRng(used as number)
    const next = rollLook(content, rng, { genre, locks, forms, choices: colours, palette: palette ?? paletteOf(content), fall, amounts, scheme, hidden })
    setLast({ forms, colours, fall, amounts, seed, hidden })
    setForms(next.forms); setColours(next.choices); setFall(next.fall); setAmounts(next.amounts); setSeed(used)
    if (next.hidden) setHidden(next.hidden)
  }, [genre, locks, forms, colours, palette, fall, amounts, seed, scheme, hidden])
  const rollBack = useCallback(() => {
    if (!last) return
    setForms(last.forms); setColours(last.colours); setFall(last.fall); setAmounts(last.amounts); setSeed(last.seed); setHidden(last.hidden); setLast(null)
  }, [last])
  return { state, values, forms, hidden, fall, setFall, grip, setGrip, setValues, setForm, setChoice, toggleHidden, colours, palette, genre, locks, setColour, setPalette, setGenre, toggleLock, scheme, setScheme, colouring, roll, resetAll, apply, clear, setHidden: setHiddenIds, order, setOrder, set: take, away, amounts, setAmount, seed, canRollBack: !!last, rollBack }
}
