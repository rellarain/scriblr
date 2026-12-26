import { describe, expect, it } from 'vitest'
import { intendedOnly, passDone, placeholdersLeft, unpaidSetups, whatIsLeft } from './whatIsLeft'

const mark = (id: string, kind: 'pin' | 'note' | 'footnote' | 'reaction' | 'placeholder' | 'setup' | 'payoff', over: object = {}) =>
  ({ id, kind, stale: false, resolvedAt: null, pairId: null, ...over })

describe('what is left to do', () => {
  it('lists a placeholder until it is filled or its words are gone', () => {
    const marks = [mark('a', 'placeholder'), mark('b', 'placeholder', { resolvedAt: '2026-01-02T00:00:00Z' }), mark('c', 'placeholder', { stale: true }), mark('d', 'pin')]
    expect(placeholdersLeft(marks)).toEqual(['a'])
  })

  it('lists a set-up until it is paired with a payoff still in the text', () => {
    const marks = [
      mark('paid', 'setup', { pairId: 'pay' }), mark('pay', 'payoff', { pairId: 'paid' }),
      mark('alone', 'setup'),
      mark('lost', 'setup', { pairId: 'cut' }), mark('cut', 'payoff', { pairId: 'lost', stale: true }),
      mark('removed', 'setup', { pairId: 'nowhere' }),
      mark('gone', 'setup', { stale: true }),
    ]
    expect(unpaidSetups(marks)).toEqual(['alone', 'lost', 'removed'])
  })

  it('lists where a plotline is intended and has no plotpoint yet, each once', () => {
    const at = (plotlineId: string, chapterId: string) => ({ plotlineId, chapterId })
    expect(intendedOnly([at('theft', 'ch1'), at('theft', 'ch2'), at('mara', 'ch1'), at('theft', 'ch2')], [at('theft', 'ch1')])).toEqual([at('theft', 'ch2'), at('mara', 'ch1')])
  })

  it('gathers it all, and counts it', () => {
    const left = whatIsLeft({
      units: [{ id: 's1', status: 'drafted' }, { id: 's2', status: 'empty' }, { id: 's3', status: 'sketched', loose: true }, { id: 's4', status: 'done' }],
      marks: [mark('tk', 'placeholder'), mark('plant', 'setup')],
      notes: [{ id: 'n1', resolvedAt: null }, { id: 'n2', resolvedAt: '2026-01-02T00:00:00Z' }],
      intended: [{ plotlineId: 'theft', chapterId: 'ch2' }],
      placed: [],
    })
    expect(left).toEqual({
      placeholders: ['tk'], loose: ['s3'], intended: [{ plotlineId: 'theft', chapterId: 'ch2' }],
      byStatus: { empty: 1, sketched: 1, drafted: 1, revised: 0, done: 1 }, openNotes: ['n1'], unpaid: ['plant'],
      count: 7,
    })
  })

  it('is nothing for a project with nothing in it', () => {
    expect(whatIsLeft({ units: [], marks: [], notes: [], intended: [], placed: [] }).count).toBe(0)
  })

  it('says how far a pass has come through the scenes', () => {
    expect(passDone({ doneIds: ['s1', 's3', 'old'] }, ['s1', 's2', 's3'])).toEqual({ done: 2, of: 3 })
    expect(passDone({}, ['s1'])).toEqual({ done: 0, of: 1 })
  })
})
