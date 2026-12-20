import { describe, expect, it } from 'vitest'
import { gradeLabel, readingGrade, syllables } from './styleAids'

describe('reading level', () => {
  it('counts syllables by vowel groups', () => {
    expect([syllables('cat'), syllables('water'), syllables('lantern'), syllables('make'), syllables('readability')]).toEqual([1, 2, 2, 1, 5])
  })

  it('gives a school grade for enough English text, and none for too little', () => {
    const plain = 'The dog ran. The cat sat. The sun was hot. We went home. It was a good day. The boat came in. We got on it.'
    const dense = 'Notwithstanding considerable institutional resistance, the administration systematically implemented comprehensive organisational restructuring initiatives throughout the subsequent fiscal period, fundamentally transforming operational methodologies.'
    expect(readingGrade(plain)).toBeLessThanOrEqual(3)
    expect(readingGrade(dense.repeat(2))).toBeGreaterThan(12)
    expect(readingGrade('Too short to judge.')).toBeNull()
    expect(readingGrade('日本語の文章です。'.repeat(20))).toBeNull()
    expect(gradeLabel(6)).toBe('grade 6')
    expect(gradeLabel(19)).toBe('grade 16+')
  })
})
