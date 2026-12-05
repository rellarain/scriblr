import { describe, expect, it } from 'vitest'
import type { CharacterDoc, CharacterRelationship, CharacterState, OutlineNode } from '../../../../api/types'
import { newCharacter } from '../../../../designSystem/mockCharacters'
import { defaultPortrait } from './portrait/defaults'
import { portraitDiff } from './portrait/diff'
import { choose, defaultLook, lookOfPortrait } from './creator/look'
import { starterLibrary } from './creator/starterSet'
import { appearanceGaps, familyTree, lookAtPoint, nextId, relationshipAt, stateAt, stateLook, statesInOrder, storyPoints, webLinks, withLookAt } from './story'

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, order: number, title = id): OutlineNode => ({
  id, kind, parentId, order, title, synopsis: '', draftRef: null, flag: null, color: null, chapterCountTarget: null, plotlineIds: [], wordCountGoal: null,
})
const NODES = [
  node('b1', 'book', null, 0, 'Book One'), node('c2', 'chapter', 'b1', 1, 'Second'), node('c1', 'chapter', 'b1', 0, 'First'),
  node('s1', 'scene', 'c1', 0, 'Arrival'), node('s2', 'scene', 'c1', 1, ''), node('s3', 'scene', 'c2', 0, 'Storm'), node('m1', 'moment', 's1', 0),
]
const POINTS = storyPoints(NODES)

const state = (id: string, at: string, over: Partial<CharacterState> = {}): CharacterState => ({ id, at, storyTime: '', mood: '', goal: '', where: '', note: '', inventory: [], portrait: null, ...over })
const rel = (id: string, targetId: string, over: Partial<CharacterRelationship> = {}): CharacterRelationship => ({ id, targetId, kind: 'friend', family: null, label: '', description: '', changes: [], ...over })
const person = (id: string, name: string, relationships: CharacterRelationship[] = []): CharacterDoc => ({ ...newCharacter(id, { name }, 0), relationships })

describe('the story points', () => {
  it('are the chapters and scenes in book order, with where they are', () => {
    expect(POINTS.map(p => p.id)).toEqual(['c1', 's1', 's2', 'c2', 's3'])
    expect(POINTS[1].label).toBe('Book One > First > Arrival')
    expect(POINTS[2].title).toBe('Untitled scene')
    expect(POINTS.every((p, i) => p.index === i)).toBe(true)
  })
  it('are empty for an empty outline', () => expect(storyPoints([])).toEqual([]))
  it('gives the next id of a kind', () => {
    expect(nextId([], 'r')).toBe('r1')
    expect(nextId([{ id: 'r1' }, { id: 'r3' }], 'r')).toBe('r2')
  })
})

describe('states carry forward', () => {
  const states = [state('b', 's3', { mood: 'grim' }), state('a', 'c1', { mood: 'calm' }), state('x', 'gone', { mood: 'lost' })]
  it('are in book order, the ones whose point is gone last', () => expect(statesInOrder(states, POINTS).map(s => s.id)).toEqual(['a', 'b', 'x']))
  it('are what is true until the next state', () => {
    expect(stateAt(states, POINTS, 's1')?.mood).toBe('calm')
    expect(stateAt(states, POINTS, 'c2')?.mood).toBe('calm')
    expect(stateAt(states, POINTS, 's3')?.mood).toBe('grim')
  })
  it('are nothing before the first state, or at a point that is not there', () => {
    expect(stateAt([state('b', 's3')], POINTS, 's1')).toBeNull()
    expect(stateAt(states, POINTS, 'nope')).toBeNull()
  })
})

describe('a relationship over the story', () => {
  const r = rel('r1', 'b', { label: 'friend', description: 'close', changes: [{ id: 'c1', at: 's3', label: 'rival', note: 'betrayed' }, { id: 'c2', at: 'gone', label: 'x', note: 'y' }] })
  it('reads as its own before any change, and after the last change at or before the point', () => {
    expect(relationshipAt(r, POINTS, null)).toEqual({ label: 'friend', note: 'close' })
    expect(relationshipAt(r, POINTS, 's1')).toEqual({ label: 'friend', note: 'close' })
    expect(relationshipAt(r, POINTS, 's3')).toEqual({ label: 'rival', note: 'betrayed' })
  })
})

describe('how a portrait differs', () => {
  it('lists the parts, colours and sliders that changed', () => {
    const a = defaultPortrait()
    const b = { ...a, hairStyle: 'twobraids', hairLength: 'chest', hairColor: '#ff0000', eyeSize: 1.2, expression: 'sad', top: 'vneck', browColor: '#111111', tileColor: '#000000' }
    const lines = portraitDiff(a, b)
    expect(lines).toContain('Hair length: Short > Chest')
    expect(lines).toContain('Hair style: Plain > 2 braids')
    expect(lines).toContain('Hair colour: dark brown > red')
    expect(lines).toContain('Eye size: 100% > 120%')
    expect(lines).toContain('Expression: Neutral > Sad')
    expect(lines).toContain('Top: Crew neck > V-neck')
    expect(lines.find(l => l.startsWith('Brow colour'))).toMatch(/like the hair > black/)
    // The tile is the card's colour, not a difference of the person.
    expect(lines.some(l => /tile/i.test(l))).toBe(false)
    expect(portraitDiff(a, a)).toEqual([])
  })
  it('says a slider only when it moved by a tenth, and the tilt of the eyes by three degrees', () => {
    const a = defaultPortrait()
    expect(portraitDiff(a, { ...a, noseSize: 1.05, eyeTilt: 2 })).toEqual([])
    expect(portraitDiff(a, { ...a, eyeTilt: 4 })).toEqual(['Eye tilt: 0° > 4°'])
  })
})

describe('looks through the story', () => {
  const lib = starterLibrary()
  const base = defaultLook()
  const bun = choose(base, 'hair', 'hair.topbun')
  const doc = (states: CharacterState[]): CharacterDoc => ({ ...newCharacter('c', { name: 'Ada' }, 0), creatorLook: base, states })

  it('is found between states that hold a look, in book order: a captured look, or the look an older captured portrait becomes', () => {
    const a = defaultPortrait()
    const gaps = appearanceGaps([state('b', 's3', { creatorLook: bun }), state('n', 's2'), state('a', 'c1', { portrait: a })], POINTS, lib)
    expect(gaps).toHaveLength(1)
    expect(gaps[0].from.id).toBe('a')
    expect(gaps[0].changes).toContain('Hair: Short crop > Top bun')
    expect(stateLook(state('a', 'c1', { portrait: a }))).toEqual(lookOfPortrait(a))
  })
  it('ignores a state that only has the old look captured', () => {
    const gaps = appearanceGaps([state('a', 'c1', { creatorLook: base }), state('b', 's3', { snapshot: { hair: 'bun' } })], POINTS, lib)
    expect(gaps).toEqual([])
  })
  it('reads the look at a point: the last captured at or before it, else the look from the start', () => {
    const d = doc([state('b', 's3', { creatorLook: bun }), state('n', 's1')])
    expect(lookAtPoint(d, POINTS, '')).toEqual({ look: base, from: null })
    expect(lookAtPoint(d, POINTS, 's2')).toEqual({ look: base, from: null })
    expect(lookAtPoint(d, POINTS, 's3').look).toEqual(bun)
    expect(lookAtPoint(d, POINTS, 'c2')).toEqual({ look: base, from: null })
    expect(lookAtPoint(d, POINTS, 'gone').from).toBeNull()
  })
  it("changes the look at a point: from the start the character's own, else the state there, or a new state there", () => {
    const d = doc([state('b', 's3', { creatorLook: bun }), state('n', 's1')])
    const crop = (id: string) => (l: typeof base) => choose(l, 'hair', id)
    // from the start: the character's own look
    expect(withLookAt(d, POINTS, '', crop('hair.afro')).creatorLook?.parts.hair).toEqual(['hair.afro'])
    // at a point whose state holds the look shown: that state's
    const there = withLookAt(d, POINTS, 's3', crop('hair.afro'))
    expect(there.states.find(s => s.id === 'b')?.creatorLook?.parts.hair).toEqual(['hair.afro'])
    expect(there.creatorLook).toBe(base)
    // at a point with a state that holds none: that state, starting from the look shown there
    const s1 = withLookAt(d, POINTS, 's1', l => ({ ...l, pose: 'walking' }))
    expect(s1.states.find(s => s.id === 'n')?.creatorLook).toEqual({ ...base, pose: 'walking' })
    // at a point with no state: a new one, with the look from the earlier state
    const late = doc([state('b', 'c2', { creatorLook: bun })])
    const made = withLookAt(late, POINTS, 's3', l => l)
    expect(made.states).toHaveLength(2)
    expect(made.states[1]).toMatchObject({ at: 's3', creatorLook: bun, id: 's1' })
  })
})

describe('the web and the family tree', () => {
  it('has one link for a pair and kind that both characters have', () => {
    const cast = [person('a', 'Ada', [rel('r', 'b')]), person('b', 'Bram', [rel('r', 'a'), rel('q', 'a', { kind: 'rival' })])]
    expect(webLinks(cast).map(l => l.kind)).toEqual(['friend', 'rival'])
  })

  const family = [
    person('gran', 'Gran'), person('mum', 'Mum', [rel('r', 'gran', { kind: 'family', family: 'parent' }), rel('s', 'dad', { kind: 'family', family: 'spouse' })]),
    person('dad', 'Dad'), person('me', 'Me', [rel('r', 'mum', { kind: 'family', family: 'parent' })]), person('bro', 'Bro', [rel('r', 'mum', { kind: 'family', family: 'parent' })]),
    person('kid', 'Kid', [rel('r', 'me', { kind: 'family', family: 'parent' })]), person('pal', 'Pal', [rel('r', 'me')]),
  ]
  it('puts parents above, children below, and siblings and spouses beside', () => {
    const rows = familyTree(family, 'me')
    expect(rows.map(r => [r.generation, r.people.map(p => p.name)])).toEqual([[-2, ['Gran']], [-1, ['Dad', 'Mum']], [0, ['Bro', 'Me']], [1, ['Kid']]])
    expect(rows[1].people.find(p => p.id === 'mum')?.partner).toBe('dad')
  })
  it('follows a link made from either side, and leaves out friends', () => {
    const rows = familyTree(family, 'gran')
    expect(rows.flatMap(r => r.people.map(p => p.name))).toContain('Kid')
    expect(rows.flatMap(r => r.people.map(p => p.name))).not.toContain('Pal')
  })
  it('is one row with one person for a character with no family', () => {
    expect(familyTree(family, 'pal')).toEqual([{ generation: 0, people: [{ id: 'pal', name: 'Pal', partner: null }] }])
  })
})
