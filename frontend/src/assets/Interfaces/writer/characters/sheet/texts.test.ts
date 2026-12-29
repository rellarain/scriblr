import { describe, expect, it } from 'vitest'
import type { CharacterDoc, CreatorLook, PlotNode } from '../../../../../api/types'
import { plotNode } from '../../../../../test/workspaceBackend'
import { defaultLook } from '../creator/look'
import { starterLibrary } from '../creator/starterSet'
import { describeLook } from '../creator/words'
import { sheetSvg } from '../sheet'
import { emptyStory } from '../story'
import { fieldId } from './areas'
import { sheetWords, writtenTexts } from './texts'

// What a character's sheet says in words (R3): the writer's plotpoints joined by field, and the words of the sheet saved as a picture.

const lib = starterLibrary()
const look: CreatorLook = { ...defaultLook(), parts: { ...defaultLook().parts, hair: ['hair.shoulderwavy'] }, colours: { skin: '#e3b792', hair: '#8a3b1e', eyes: '#4f7a4a' } }
const ada = (over: Partial<CharacterDoc> = {}): CharacterDoc => ({ schemaVersion: 2, id: 'chr_ada', name: 'Ada Marsh', order: 0, updatedAt: '', creatorLook: look, ...emptyStory(), ...over })
const line = (over: Partial<PlotNode> = {}): PlotNode => plotNode('pl', 'plotline', null, 'Ada Marsh', { characterId: 'chr_ada', ...over })
// A plotpoint of the character's plotline in an area's field (or a field of the writer's own, by its id).
let made = 0
const point = (field: string, title: string, body = '', over: Partial<PlotNode> = {}): PlotNode =>
  plotNode(`p${(made += 1)}`, 'plotpoint', 'pl', title, { fieldId: field.startsWith('own-') ? field : fieldId(field), body, order: made, ...over })

describe('what is written of a character, by field', () => {
  it('is each field\'s plotpoints joined, one to a line', () => {
    const texts = writtenTexts([line(), point('history', 'Born in Port Veyra'), point('history', 'Went to sea at twelve'), point('voice', 'Low and dry')], 'pl')
    expect([...texts]).toEqual([[fieldId('history'), 'Born in Port Veyra\nWent to sea at twelve'], [fieldId('voice'), 'Low and dry']])
  })

  it('joins them in the plotpoints\' own order, not the order they are stored in', () => {
    const nodes = [line(), point('history', 'Third', '', { order: 30 }), point('history', 'First', '', { order: 10 }), point('history', 'Second', '', { order: 20 })]
    expect(writtenTexts(nodes, 'pl').get(fieldId('history'))).toBe('First\nSecond\nThird')
  })

  it('says a title and its description as "title: description"', () => {
    const texts = writtenTexts([line(), point('what-they-fear', 'Open water', 'Since the wreck she will not swim.')], 'pl')
    expect(texts.get(fieldId('what-they-fear'))).toBe('Open water: Since the wreck she will not swim.')
  })

  it('does not repeat a title that is the start of its description', () => {
    const texts = writtenTexts([line(), point('history', 'She was born in Port Veyra', 'She was born in Port Veyra, the third of five.')], 'pl')
    expect(texts.get(fieldId('history'))).toBe('She was born in Port Veyra, the third of five.')
  })

  it('does not repeat a title cut short with an ellipsis', () => {
    const texts = writtenTexts([line(), point('history', 'She was born in Port\u2026', 'She was born in Port Veyra, the third of five.')], 'pl')
    expect(texts.get(fieldId('history'))).toBe('She was born in Port Veyra, the third of five.')
  })

  it('takes a description alone, and a title alone, as they are, trimmed', () => {
    const texts = writtenTexts([line(), point('role', '  Navigator '), point('occupation', '', '  Ship\u2019s cartographer ')], 'pl')
    expect([texts.get(fieldId('role')), texts.get(fieldId('occupation'))]).toEqual(['Navigator', 'Ship\u2019s cartographer'])
  })

  it('leaves out a plotpoint written from the look', () => {
    const nodes = [
      line(), point('eyes', 'Green almond eyes', 'Almond eyes, green.', { trait: { form: '', made: true } }),
      point('eyes', 'A sailor\u2019s squint', '', { trait: { form: '' } }), point('hair-colour', 'Auburn hair', '', { trait: { form: '', made: true } }),
    ]
    expect([...writtenTexts(nodes, 'pl')]).toEqual([[fieldId('eyes'), 'A sailor\u2019s squint']])
  })

  it('keeps a plotpoint that no longer follows the look (it is the writer\'s own now)', () => {
    const nodes = [line(), point('marks', 'A scar', '', { trait: { form: 's1', made: false } })]
    expect(writtenTexts(nodes, 'pl').get(fieldId('marks'))).toBe('A scar')
  })

  it('leaves out an empty plotpoint, a reference, one in no field and another plotline\'s', () => {
    const nodes = [
      line(), plotNode('other', 'plotline', null, 'Bram'),
      point('history', '   ', '  '), point('history', 'A reference', '', { refId: 'elsewhere' }), point('history', 'In no field', '', { fieldId: null }),
      point('history', 'Bram\u2019s', '', { parentId: 'other' }), point('history', 'Hers'),
      plotNode('sub', 'subcategory', 'pl', 'Not a plotpoint', { fieldId: fieldId('history') }),
    ]
    expect([...writtenTexts(nodes, 'pl')]).toEqual([[fieldId('history'), 'Hers']])
  })

  it('is empty for a plotline with nothing written', () => {
    expect(writtenTexts([line()], 'pl').size).toBe(0)
  })
})

describe('the words of the sheet saved as a picture', () => {
  const written = (): PlotNode[] => [
    line({ keywords: ['The Navigator', 'Marsh'], customFieldDefs: [{ id: 'own-motto', name: 'Motto' }] }),
    point('role', 'Navigator'), point('occupation', 'Ship\u2019s cartographer'), point('in-a-sentence', 'Charts coasts nobody else will sail.'),
    point('in-words', 'A weathered woman with a sailor\u2019s squint.'), point('personality', 'Dry', 'Says little, means all of it.'), point('history', 'Born in Port Veyra'),
    point('what-they-want', 'To finish the chart of the Glass Sea'), point('why-they-want-it', 'Her mother began it'), point('what-they-fear', 'Open water at night'),
    point('their-flaw', 'Trusts no one with the helm'), point('their-strength', 'Never lost'), point('voice', 'Low and dry'), point('bearing', 'Feet apart, as on a deck'),
    point('belongings', 'A brass sextant'), point('own-motto', 'Measure twice'),
    point('eyes', 'Green almond eyes', 'Almond eyes, green.', { trait: { form: '', made: true } }),
  ]

  it('says who they are under the name: the role, the age, the occupation', () => {
    const doc = ada({ profile: { ...emptyStory().profile, age: '29' } })
    expect(sheetWords(lib, doc, written(), written()[0]).sub).toBe('Navigator \u00b7 age 29 \u00b7 Ship\u2019s cartographer')
  })

  it('leaves out of that line what is not written', () => {
    expect(sheetWords(lib, ada(), [line(), point('occupation', 'Ship\u2019s cartographer')], line()).sub).toBe('Ship\u2019s cartographer')
    expect(sheetWords(lib, ada(), [line()], line()).sub).toBe('')
  })

  it('takes only the first of several roles for that line', () => {
    expect(sheetWords(lib, ada(), [line(), point('role', 'Navigator'), point('role', 'Mutineer')], line()).sub).toBe('Navigator')
  })

  it('puts who they are in the left column, in the sheet\'s order', () => {
    const nodes = written()
    expect(sheetWords(lib, ada(), nodes, nodes[0]).left).toEqual([
      ['In a sentence', 'Charts coasts nobody else will sail.'], ['Appearance', 'A weathered woman with a sailor\u2019s squint.'],
      ['Personality', 'Dry: Says little, means all of it.'], ['History', 'Born in Port Veyra'],
    ])
  })

  it('puts what drives them, their manner, their own fields, their belongings and their other names in the right column', () => {
    const nodes = written()
    expect(sheetWords(lib, ada(), nodes, nodes[0]).right).toEqual([
      ['Wants', 'To finish the chart of the Glass Sea'], ['Because', 'Her mother began it'], ['Fears', 'Open water at night'], ['Flaw', 'Trusts no one with the helm'],
      ['Strength', 'Never lost'], ['Voice', 'Low and dry'], ['Bearing', 'Feet apart, as on a deck'], ['Motto', 'Measure twice'], ['Belongings', 'A brass sextant'],
      ['Other names', 'The Navigator, Marsh'],
    ])
  })

  it('describes the look where nothing is written of how they look', () => {
    const words = sheetWords(lib, ada(), [line()], line())
    const appearance = describeLook(lib, look, 'Ada Marsh').appearance
    expect(appearance).not.toBe('')
    expect(words.left[1]).toEqual(['Appearance', appearance])
    // What is written wins over the look's own words.
    const own = sheetWords(lib, ada(), [line(), point('in-words', 'Salt-stained and squinting.')], line())
    expect(own.left[1]).toEqual(['Appearance', 'Salt-stained and squinting.'])
  })

  it('leaves the appearance empty with nothing written and no library', () => {
    expect(sheetWords(null, ada(), [line()], line()).left[1]).toEqual(['Appearance', ''])
  })

  it('names a field of the writer\'s own by its name, wherever it is defined, and Note when it is not known', () => {
    const above = plotNode('cat', 'category', null, 'Crew', { customFieldDefs: [{ id: 'own-rank', name: 'Rank' }] })
    const theirs = line({ parentId: 'cat' })
    const nodes = [above, theirs, point('own-rank', 'First mate'), point('own-lost', 'Something kept')]
    const own = sheetWords(lib, ada(), nodes, theirs).right.filter(([name]) => name === 'Rank' || name === 'Note')
    expect(own).toEqual([['Rank', 'First mate'], ['Note', 'Something kept']])
  })

  it('has every heading and no text for a character with no plotline', () => {
    const words = sheetWords(null, ada(), [], undefined)
    expect(words.sub).toBe('')
    expect(words.left.map(([name]) => name)).toEqual(['In a sentence', 'Appearance', 'Personality', 'History'])
    expect(words.right.map(([name]) => name)).toEqual(['Wants', 'Because', 'Fears', 'Flaw', 'Strength', 'Voice', 'Bearing', 'Belongings', 'Other names'])
    expect([...words.left, ...words.right].every(([, text]) => text === '')).toBe(true)
  })
})

describe('the sheet as a picture', () => {
  // A character from before the sheet, with a profile that says other things than the plotpoints do.
  const doc = ada({ profile: { ...emptyStory().profile, role: 'Stowaway', age: '41', occupation: 'Cook', summary: 'An old summary.', goal: 'An old goal.', fear: 'An old fear.' } })
  const words = { sub: 'Navigator \u00b7 age 29', left: [['In a sentence', 'Charts coasts nobody else will sail.'], ['History', '']] as Array<[string, string]>, right: [['Wants', 'The Glass Sea, charted'], ['Other names', 'The Navigator']] as Array<[string, string]> }

  it('says the words it is given, under the name', () => {
    const svg = sheetSvg(doc, words)
    expect(svg).toContain('>Ada Marsh</text>')
    expect(svg).toContain('>Navigator \u00b7 age 29</text>')
    for (const text of ['IN A SENTENCE', 'Charts coasts nobody else will sail.', 'WANTS', 'The Glass Sea, charted', 'OTHER NAMES', 'The Navigator']) expect(svg).toContain(`>${text}</text>`)
  })

  it('says nothing of the old profile when it is given words', () => {
    const svg = sheetSvg(doc, words)
    for (const old of ['Stowaway', 'age 41', 'Cook', 'An old summary.', 'An old goal.', 'An old fear.', 'FEARS']) expect(svg).not.toContain(old)
  })

  it('leaves out a heading with nothing under it', () => {
    expect(sheetSvg(doc, words)).not.toContain('HISTORY')
  })

  it('has no line under the name when the words have none', () => {
    const svg = sheetSvg(doc, { ...words, sub: '' })
    expect(svg).not.toContain('font-size="20"')
  })

  it('still says the profile of a character from before, when it is given no words', () => {
    const svg = sheetSvg(doc)
    expect(svg).toContain('>Stowaway \u00b7 age 41 \u00b7 Cook</text>')
    expect(svg).toContain('>An old goal.</text>')
  })

  it('writes the words it is given safely into the picture', () => {
    const svg = sheetSvg(doc, { sub: 'Fish & <chips>', left: [['In a sentence', 'She said "no" & left.']], right: [] })
    expect(svg).toContain('>Fish &amp; &lt;chips&gt;</text>')
    expect(svg).toContain('She said &quot;no&quot; &amp; left.')
  })
})
