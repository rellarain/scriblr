import { api } from './client'
import type { AccountPlan, AccountProfile, AccountView, NewPasskey, PasskeyChallenge } from './types'

// The local account (UUI U1): who is signed in on this machine, the plan, its limits and roles. The first read makes it (the owner, on Both).
export const getAccount = () => api.get<AccountView>('/account')

// Change the plan (no charge in phase 1). Refused (409) while more is kept than the new plan holds.
export const putAccountPlan = (plan: AccountPlan) => api.put<AccountView>('/account/plan', plan)

// U2: the name and email and the author profile (pen name, bio, links); the picture (a data URL, or none); the password (the current one once
// there is one); and passkeys (a challenge, then the key the browser made for it). A refusal is a 422 with the reason.
export const putAccountProfile = (profile: AccountProfile) => api.put<AccountView>('/account/profile', profile)
export const putAccountPicture = (picture: string | null) => api.put<AccountView>('/account/picture', { picture })
export const putAccountPassword = (current: string | null, next: string) => api.put<AccountView>('/account/password', { current, new: next })
export const postPasskeyChallenge = () => api.post<PasskeyChallenge>('/account/passkeys/challenge', {})
export const postPasskey = (key: NewPasskey) => api.post<AccountView>('/account/passkeys', key)
export const deletePasskey = (id: string) => api.delete<AccountView>(`/account/passkeys/${encodeURIComponent(id)}`)
