import { describe, expect, it } from 'vitest'
import { AWARENESS_ORDER, awarenessNext, awarenessTitle } from './awareness'

describe('awareness', () => {
  it('starts front-stage and cycles through the four states', () => {
    expect(awarenessNext(null)).toBe('back')
    expect(AWARENESS_ORDER.map((_, i) => awarenessNext(AWARENESS_ORDER[i]))).toEqual(['back', 'mid', 'off', 'front'])
  })

  it('names each state and who knows', () => {
    expect(awarenessTitle('back')).toMatch(/^Back-stage: known to the audience, unknown to the characters/)
    expect(awarenessTitle('off')).toMatch(/unknown to the audience and the characters/)
  })

})
