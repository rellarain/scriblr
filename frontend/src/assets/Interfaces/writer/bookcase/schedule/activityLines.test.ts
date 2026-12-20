import { describe, expect, it } from 'vitest'
import type { ActivityEvent, FacetActivityData } from '../../../../../lib/facets'
import { activityLines, whenText } from './activityLines'

let n = 0
const event = (action: ActivityEvent['action'], over: Partial<ActivityEvent> = {}): ActivityEvent => { n += 1; return { ts: `${n}`, date: '2026-12-20', slot: n, facet: 'draft', action, nodeId: `node${n}`, kind: 'moment', label: null, amount: 1, ...over } }
const data = (events: ActivityEvent[]): FacetActivityData => ({ today: '2026-12-20', events, daily: {}, monthly: {} })
const said = (events: ActivityEvent[], limit = 20) => activityLines([{ projectId: 'p', data: data(events) }], limit).map(l => l.text)

describe('the activity, as it is said', () => {
  it('adds up the words written in one place on a day, and says what was cut', () => {
    expect(said([event('words', { nodeId: 'v', label: 'The vault', amount: 300 }), event('words', { nodeId: 'v', label: 'The vault', amount: 340 })])).toEqual(['Wrote 640 words in The vault'])
    expect(said([event('words', { nodeId: 'v', label: 'The vault', amount: -1 })])).toEqual(['Cut 1 word from The vault'])
    expect(said([event('words', { nodeId: 'v', amount: 5 }), event('words', { nodeId: 'v', amount: -5 })])).toEqual([])
  })

  it('puts things of one kind added on a day on one line, the newest first', () => {
    expect(said([
      event('create', { facet: 'plot', kind: 'plotpoint', label: 'One' }), event('create', { facet: 'plot', kind: 'plotpoint', label: 'Two' }), event('create', { facet: 'outline', kind: 'scene', label: 'The roof' }),
      event('tick', { facet: 'project', kind: 'item', label: 'Name the ferry' }), event('create', { facet: 'project', kind: 'exercise', label: 'A room', amount: 212 }),
    ])).toEqual(['Exercise, 212 words: A room', 'Ticked off Name the ferry', 'Added the scene The roof', 'Added 2 plotpoints'])
  })

  it('keeps projects and days apart and stops at the limit', () => {
    const one = event('create', { kind: 'scene' }), two = event('create', { kind: 'scene', date: '2026-12-19' })
    expect(activityLines([{ projectId: 'a', data: data([one, two]) }, { projectId: 'b', data: data([one]) }], 20)).toHaveLength(3)
    expect(activityLines([{ projectId: 'a', data: data([one, two]) }], 1).map(l => l.date)).toEqual(['2026-12-20'])
  })

  it('says when', () => {
    expect(whenText('2026-12-20', 86, '2026-12-20', '2026-12-19')).toBe('Today, 2:20 PM')
    expect(whenText('2026-12-19', 86, '2026-12-20', '2026-12-19')).toBe('Yesterday, 2:20 PM')
    expect(whenText('2026-12-17', 86, '2026-12-20', '2026-12-19')).toBe('Thu, Dec 17')
  })
})
