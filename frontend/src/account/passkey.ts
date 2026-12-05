import type { NewPasskey, PasskeyChallenge } from '../api/types'

// Making a passkey in the browser (WebAuthn) for a challenge the backend gave out (UUI U2). The key itself stays with the device (Windows Hello,
// a phone, a security key); the backend keeps its id, public key and algorithm, and checks that the client data names its challenge.

export const toB64url = (bytes: ArrayBuffer | Uint8Array): string => {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let s = ''
  for (const x of b) s += String.fromCharCode(x)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export const fromB64url = (text: string): Uint8Array<ArrayBuffer> => {
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4))
  const out = new Uint8Array(new ArrayBuffer(s.length))
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

// Why this window can't make a passkey, or null when it can: the browser has no WebAuthn, or the page runs at an IP address (127.0.0.1), which
// passkeys don't accept as a site (they need a name, such as localhost).
export function passkeyBlocker(): string | null {
  if (typeof window === 'undefined' || typeof window.PublicKeyCredential === 'undefined' || !navigator.credentials) {
    return 'This window has no passkeys (WebAuthn).'
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$|^\[?[0-9a-f:]+\]?$/i.test(window.location.hostname)) {
    return `Passkeys need a site name, and this window runs at ${window.location.hostname}.`
  }
  return null
}

export async function makePasskey(challenge: PasskeyChallenge): Promise<Omit<NewPasskey, 'name'>> {
  const blocked = passkeyBlocker()
  if (blocked) throw new Error(blocked)
  const credential = await navigator.credentials.create({
    publicKey: {
      challenge: fromB64url(challenge.challenge),
      rp: { name: challenge.rpName },
      user: { id: fromB64url(challenge.userId), name: challenge.userName, displayName: challenge.userDisplayName },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      excludeCredentials: challenge.excludeCredentialIds.map(id => ({ type: 'public-key' as const, id: fromB64url(id) })),
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' },
      timeout: 120_000,
      attestation: 'none',
    },
  }) as PublicKeyCredential | null
  if (!credential) throw new Error('No passkey was made.')
  const response = credential.response as AuthenticatorAttestationResponse
  const publicKey = response.getPublicKey?.()
  if (!publicKey) throw new Error('This browser does not give a passkey\'s public key.')
  return {
    credentialId: toB64url(credential.rawId),
    publicKey: toB64url(publicKey),
    algorithm: response.getPublicKeyAlgorithm?.() ?? -7,
    clientDataJSON: toB64url(response.clientDataJSON),
  }
}
