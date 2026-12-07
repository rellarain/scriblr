import { describe, expect, it } from 'vitest'
import { redirectOf, viewOf } from './routes'

describe('viewOf: what the centre shows for an address', () => {
  it('is All Interfaces at / (and for an address the app does not know), the Welcome at /welcome, and an interface at its own', () => {
    expect(viewOf('/')).toBe('home')
    expect(viewOf('/welcome')).toBe('welcome')
    expect(viewOf('/write')).toBe('writer')
    expect(viewOf('/write/anything')).toBe('writer')
    expect(viewOf('/read')).toBe('reader')
    expect(viewOf('/read/nook/stack')).toBe('reader')
    expect(viewOf('/learn')).toBe('learning')
    expect(viewOf('/learn/anything')).toBe('learning')
    expect(viewOf('/translate')).toBe('home') // the Translator is gone
    expect(viewOf('/learner')).toBe('home')
  })

  it("takes Learning's old address, /train, as Learning's (so nothing else shows before it moves)", () => {
    expect(viewOf('/train')).toBe('learning')
    expect(viewOf('/train/anything')).toBe('learning')
    expect(viewOf('/trainer')).toBe('home')
  })
})

describe('redirectOf', () => {
  it("leaves All Interfaces, the Welcome and an interface's own address alone", () => {
    expect(redirectOf('/')).toBeNull()
    expect(redirectOf('/welcome')).toBeNull()
    expect(redirectOf('/learn')).toBeNull()
    expect(redirectOf('/write')).toBeNull()
    expect(redirectOf('/read')).toBeNull()
  })

  it("sends Learning's old address to its new one, and an address the app does not know to All Interfaces", () => {
    expect(redirectOf('/train')).toBe('/learn')
    expect(redirectOf('/train/anything')).toBe('/learn/anything')
    expect(redirectOf('/trainer')).toBe('/')
  })

  it('sends an interface the plan does not open to All Interfaces (UUI U1)', () => {
    expect(redirectOf('/write', ['reader', 'learning'])).toBe('/')
    expect(redirectOf('/write/anything', ['learning'])).toBe('/')
    expect(redirectOf('/read', ['writer', 'learning'])).toBe('/')
    expect(redirectOf('/read', ['reader', 'learning'])).toBeNull()
    expect(redirectOf('/welcome', ['learning'])).toBeNull()
  })
})
