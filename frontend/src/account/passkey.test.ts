// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { fromB64url, makePasskey, passkeyBlocker, toB64url } from './passkey'
import { squareCrop } from './picture'

describe('passkeys (UUI U2)', () => {
  it('writes bytes as base64url and reads them back', () => {
    const bytes = Uint8Array.from([0, 1, 250, 251, 252, 253, 254, 255, 62, 63])
    const text = toB64url(bytes)
    expect(text).not.toMatch(/[+/=]/)
    expect([...fromB64url(text)]).toEqual([...bytes])
    expect(toB64url(new TextEncoder().encode('{"type":"webauthn.create"}'))).toBe('eyJ0eXBlIjoid2ViYXV0aG4uY3JlYXRlIn0')
  })

  it('says why a window cannot make one: no WebAuthn, or a page at an IP address', async () => {
    expect(passkeyBlocker()).toBe('This window has no passkeys (WebAuthn).')
    const challenge = { challenge: 'AA', rpName: 'Scriblr', userId: 'AA', userName: 'j', userDisplayName: 'J', excludeCredentialIds: [] }
    await expect(makePasskey(challenge)).rejects.toThrow('no passkeys')
    vi.stubGlobal('PublicKeyCredential', function PublicKeyCredential() {})
    vi.stubGlobal('navigator', { ...navigator, credentials: { create: vi.fn() } })
    expect(passkeyBlocker()).toBeNull() // jsdom's page is at localhost
  })
})

describe('the picture', () => {
  it('cuts the middle square of an image', () => {
    expect(squareCrop(400, 300)).toEqual({ sx: 50, sy: 0, side: 300 })
    expect(squareCrop(300, 500)).toEqual({ sx: 0, sy: 100, side: 300 })
    expect(squareCrop(64, 64)).toEqual({ sx: 0, sy: 0, side: 64 })
  })
})
