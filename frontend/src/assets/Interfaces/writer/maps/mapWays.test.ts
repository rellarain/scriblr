import { describe, expect, it } from 'vitest'
import type { MapSummary } from '../../../../api/types'
import { newMap } from '../../../../designSystem/mockMaps'
import { addWay } from './mapItems'
import { draftOf } from './mapModel'
import { defaultWayTarget, wayOf, wayPoints, waysOn } from './mapWays'

// ST6: stairs, hatches and entrances, shapes that lead to another map.
type Row = Pick<MapSummary, 'id' | 'parentId' | 'level' | 'floor'>
const row = (id: string, parentId: string | null, level: MapSummary['level'], order?: number): Row => ({ id, parentId, level, floor: order === undefined ? null : { order, name: '' } })
const maps: Row[] = [
  row('inn', null, 'architectural'), row('cellar', 'inn', 'architectural', -1), row('ground', 'inn', 'architectural', 0), row('first', 'inn', 'architectural', 1),
  row('vale', null, 'regional'), row('under', 'vale', 'regional', -1),
  row('hut', null, 'architectural'),
]

describe('ways between maps', () => {
  it('are shapes of a kind, offered on a building\u2019s plan and (entrances) on land', () => {
    expect(wayOf({ type: 'region', kind: 'way:stairs' })).toBe('stairs')
    expect(wayOf({ type: 'region', kind: 'way:lift' })).toBeNull()
    expect(wayOf({ type: 'line', kind: 'way:stairs' })).toBeNull()
    expect(waysOn('architectural')).toEqual(['stairs', 'hatch', 'entrance'])
    expect(waysOn('regional')).toEqual(['entrance'])
    expect(waysOn('galactic')).toEqual([])
  })

  it('lead up, down, below and back up by default', () => {
    expect(defaultWayTarget(maps, 'ground', 'stairs')).toBe('first')
    expect(defaultWayTarget(maps, 'ground', 'hatch')).toBe('cellar')
    expect(defaultWayTarget(maps, 'first', 'hatch')).toBe('ground')
    expect(defaultWayTarget(maps, 'first', 'stairs')).toBeNull()
    // A building's plan counts as its ground floor; from the cellar, stairs lead up to the ground floor.
    expect(defaultWayTarget(maps, 'inn', 'stairs')).toBe('first')
    expect(defaultWayTarget(maps, 'cellar', 'stairs')).toBe('ground')
    // With no ground floor of its own, stairs up from a basement reach the plan.
    expect(defaultWayTarget([...maps.filter(m => m.id !== 'ground')], 'cellar', 'stairs')).toBe('inn')
    expect(defaultWayTarget(maps, 'vale', 'entrance')).toBe('under')
    expect(defaultWayTarget(maps, 'under', 'entrance')).toBe('vale')
    expect(defaultWayTarget(maps, 'hut', 'entrance')).toBeNull()
  })

  it('are placed in a box: stairs fill it, a hatch is square, an entrance is a mouth rounded at the top', () => {
    const box = { x0: 2, y0: 2, x1: 4, y1: 5 }
    expect(wayPoints('stairs', box).map(p => [p.x, p.y])).toEqual([[2, 2], [4, 2], [4, 5], [2, 5]])
    expect(wayPoints('hatch', box).map(p => [p.x, p.y])).toEqual([[2, 2.5], [4, 2.5], [4, 4.5], [2, 4.5]])
    const mouth = wayPoints('entrance', box)
    expect(mouth).toHaveLength(5)
    expect(mouth[2]).toMatchObject({ x: 3, y: 2, smooth: true })
    const d = draftOf({ ...newMap('ground', { title: 'Ground', level: 'architectural', width: 8, height: 6 }, 0) })
    const r = addWay(d, 'stairs', box, 'first', () => 'up')!
    expect(r.change.draft.shapes.find(s => s.id === r.id)).toMatchObject({ type: 'region', kind: 'way:stairs', mapIds: ['first'], layerId: 'shapes' })
  })
})
