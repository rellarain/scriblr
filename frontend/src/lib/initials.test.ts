import { describe, expect, it } from 'vitest'
import { initialsOf } from './initials'

describe('initialsOf', () => {
  it('takes the first and last words, in capitals, skipping marks before a letter', () => {
    expect(initialsOf('Jordan Ellis')).toBe('JE')
    expect(initialsOf('  mara  de la quill ')).toBe('MQ')
    expect(initialsOf('J. E. Harrow')).toBe('JH')
    expect(initialsOf('"Wren"')).toBe('W')
    expect(initialsOf('Éowyn ångström')).toBe('ÉÅ')
    expect(initialsOf('   ')).toBe('?')
  })
})
