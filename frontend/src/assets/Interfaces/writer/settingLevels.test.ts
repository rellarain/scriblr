import { describe, expect, it } from 'vitest'
import type { PlotNode } from '../../../api/types'
import { plotNode } from '../../../test/workspaceBackend'
import { mayMoveTo, movePlot } from './bookcase/plot/plotMove'
import { takes, type OutlineIndex } from './bookcase/plot/assigning'
import { plotColors } from './plotColors'
import { elementOf, plotlinesByElement } from './plotElements'
import { chainOf, deleteValue, fieldGroups, syncReferences } from './plotFields'
import { plotTrail, plotlinesUnder } from './plotTree'
import {
  LEVEL_PLAIN, NEW_PROJECT_LEVELS, SETTING_LEVEL_HUES, firstLevelUnder, isLine, levelPlain, levelSays, levelsHeld, levelsInUse, levelsUnder, placeChain, settingLevelHue, shownPlaceHue,
  worldLevel, worldOf,
} from './settingLevels'

// Setting as a tree of places (ST3): a place is the Setting element's plotline, at a map level, with places in it.

const place = (id: string, parent: string | null, level: PlotNode['level'], extra: Partial<PlotNode> = {}) =>
  plotNode(id, 'place', parent, id, { level, element: 'setting', mapId: `map-${id}`, ...extra })
const PLOT: PlotNode[] = [
  plotNode('el-setting', 'element', null, 'Setting', { element: 'setting', customFieldDefs: [{ id: 'fClimate', name: 'Climate' }] }),
  place('kesh', null, 'continental', { hue: 170, customFieldDefs: [{ id: 'fRuler', name: 'Ruler' }] }),
  place('vale', 'kesh', 'regional'),
  place('bren', 'vale', 'local', { customFieldDefs: [{ id: 'fInns', name: 'Inns' }] }),
  plotNode('pRuler', 'plotpoint', 'kesh', 'The salt queen', { fieldId: 'fRuler' }),
  plotNode('cat', 'category', null, 'Mine'),
  plotNode('line', 'plotline', 'cat', 'A plot'),
]
const byId = new Map(PLOT.map(n => [n.id, n]))

describe('places', () => {
  it('are lines of Setting, with the places above them as their trail and their element node at the top of their chain', () => {
    expect([isLine(byId.get('bren')!), isLine(byId.get('line')!), isLine(byId.get('cat')!)]).toEqual([true, true, false])
    expect(elementOf(byId.get('bren')!, byId)).toBe('setting')
    expect(plotTrail(byId.get('bren')!, byId).map(n => n.id)).toEqual(['kesh', 'vale'])
    expect(chainOf(byId.get('bren')!, byId).map(n => n.id)).toEqual(['bren', 'vale', 'kesh', 'el-setting'])
    expect(plotlinesUnder(byId.get('kesh')!, new Map([['kesh', [byId.get('vale')!]], ['vale', [byId.get('bren')!]]])).map(n => n.id)).toEqual(['kesh', 'vale', 'bren'])
    expect(plotlinesByElement(PLOT)).toMatchObject({ setting: 3, custom: 1 })
    expect(placeChain(byId.get('bren')!, byId).map(n => n.id)).toEqual(['kesh', 'vale', 'bren'])
  })

  it('have their own fields, the fields of the places above them and their element\u2019s', () => {
    const groups = fieldGroups(byId.get('bren')!, byId)
    expect([groups.plotline, groups.place, groups.element].map(g => g.map(f => f.def.id))).toEqual([['fInns'], ['fRuler'], ['fClimate']])
  })

  it('take the fields of the places above them but not their values, and Setting\u2019s values as every plotline does', () => {
    const withSetting = [...PLOT, plotNode('pDry', 'plotpoint', 'el-setting', 'Dry', { fieldId: 'fClimate' })]
    const synced = syncReferences(withSetting)
    const refsOf = (id: string) => synced.filter(n => n.parentId === id && n.refId).map(n => n.refId)
    expect([refsOf('kesh'), refsOf('vale'), refsOf('bren')]).toEqual([['pDry'], ['pDry'], ['pDry']])
    expect(syncReferences(synced)).toBe(synced)
    // A place's own value goes when it is not placed.
    expect(deleteValue(synced, 'pRuler', new Map()).some(n => n.id === 'pRuler')).toBe(false)
  })

  it('show their own hue, else their parent\u2019s, else their level\u2019s, louder deeper down', () => {
    expect([shownPlaceHue(byId.get('kesh')!, byId), shownPlaceHue(byId.get('bren')!, byId)]).toEqual([170, 170])
    const top = place('top', null, 'planetary')
    expect(shownPlaceHue(top, new Map([['top', top]]))).toBe(SETTING_LEVEL_HUES.planetary)
    const [a, b] = [plotColors(byId.get('kesh')!, byId), plotColors(byId.get('bren')!, byId)]
    expect(a.categoryFill).not.toBe(b.categoryFill)
    expect(b.edgeWidth).toBe('12px')
  })

  it('are offered the levels in use below their parent\u2019s', () => {
    expect(levelsInUse({ settingLevels: [] })).toHaveLength(10)
    const inUse = levelsInUse({ settingLevels: ['planetary', 'national', 'local', 'interior'] })
    expect(levelsUnder(byId.get('kesh')!, inUse)).toEqual(['national', 'local', 'interior'])
    expect(levelsUnder(null, inUse)).toEqual(inUse)
    expect(firstLevelUnder(byId.get('bren')!, inUse)).toBe('interior')
    // At the deepest level in use, the levels below it are still offered.
    expect(levelsUnder(place('room', null, 'interior'), inUse)).toEqual([])
    expect(levelsUnder(place('hall', null, 'architectural'), ['planetary', 'architectural'])).toEqual(['interior'])
    expect([...levelsHeld(PLOT)].sort()).toEqual(['continental', 'local', 'regional'])
    expect([settingLevelHue({ settingLevelHues: { local: 3 } }, 'local'), settingLevelHue(undefined, 'local')]).toEqual([3, SETTING_LEVEL_HUES.local])
  })

  it('start from the world down: a first place is a world, and a level is said in a plain word (R0 FX3)', () => {
    // A new project's five levels, each with its plain word.
    expect(NEW_PROJECT_LEVELS.map(levelPlain)).toEqual(['World', 'Region', 'Town', 'Building', 'Room'])
    expect(Object.keys(LEVEL_PLAIN)).toHaveLength(10)
    expect(levelSays('local')).toBe('Local: one biome or municipality and its buildings')
    // At the top of Setting a new place is a world, not the largest level there is (which made a town a map of stars).
    const every = levelsInUse({ settingLevels: [] })
    expect([every[0], worldLevel(every), firstLevelUnder(null, every)]).toEqual(['dimensional', 'planetary', 'planetary'])
    expect(firstLevelUnder(null, NEW_PROJECT_LEVELS)).toBe('planetary')
    // (A project that does not use the planetary level: its largest one.)
    expect(firstLevelUnder(undefined, ['galactic', 'local'])).toBe('galactic')
    expect(firstLevelUnder(byId.get('cat'), ['galactic', 'local'])).toBe('galactic')
    // Under a place: the next level down in use, as before.
    expect(firstLevelUnder(place('aster', null, 'planetary'), NEW_PROJECT_LEVELS)).toBe('regional')
    expect(firstLevelUnder(place('town', null, 'local'), NEW_PROJECT_LEVELS)).toBe('architectural')
    // The world is the first place at the top of Setting.
    expect(worldOf(PLOT)?.id).toBe('kesh')
    expect(worldOf([{ ...place('b', null, 'planetary'), order: 2 }, { ...place('a', null, 'planetary'), order: 1 }, place('c', 'a', 'local')])?.id).toBe('a')
    expect(worldOf(PLOT.filter(n => n.kind !== 'place'))).toBeUndefined()
  })

  it('move under a place of a larger level, or to the top of Setting, and nowhere else', () => {
    const bren = byId.get('bren')!
    expect([mayMoveTo(byId, bren, byId.get('kesh')!), mayMoveTo(byId, bren, null), mayMoveTo(byId, byId.get('kesh')!, bren)]).toEqual([true, true, false])
    expect([mayMoveTo(byId, bren, byId.get('cat')!), mayMoveTo(byId, byId.get('line')!, byId.get('kesh')!)]).toEqual([false, false])
    const moved = movePlot(PLOT, 'bren', 'kesh', null)
    expect(moved.find(n => n.id === 'bren')?.parentId).toBe('kesh')
  })

  it('are assigned to books, arcs and chapters as a plotline is', () => {
    const ix = { byId: new Map([['b', { id: 'b', kind: 'book' }], ['s', { id: 's', kind: 'scene' }]]) } as unknown as OutlineIndex
    expect([takes(ix, byId.get('kesh'), 'b'), takes(ix, byId.get('kesh'), 's')]).toEqual([true, false])
  })
})
