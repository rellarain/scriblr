import { useSyncExternalStore } from 'react'
import {
  deletePasskey, getAccount, postPasskey, postPasskeyChallenge, putAccountPassword, putAccountPicture, putAccountPlan, putAccountProfile,
} from '../api/accountApi'
import type { AccountPlan, AccountProfile, AccountService, AccountView, TrainingContent } from '../api/types'
import { CURRENT_USER } from '../userSeed'
import { makePasskey } from './passkey'

// The local account (UUI U1), read once as the app starts and shared by every interface: its name and picture (the header card), its roles
// (Admin and Helper), what its plan opens (an interface it does not open is hidden) and which Learning curricula it shows. While it loads, or when
// it cannot be read (an older backend, a test without it), everything stays open as before, so nothing is hidden by mistake.

export interface AccountData {
  status: 'idle' | 'loading' | 'ready' | 'error'
  account: AccountView | null
  error: string | null
}

const EMPTY: AccountData = { status: 'idle', account: null, error: null }
let data: AccountData = EMPTY
const listeners = new Set<() => void>()
const set = (next: Partial<AccountData>) => {
  data = { ...data, ...next }
  for (const l of listeners) l()
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => { listeners.delete(l) }
}
const message = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)

export function useAccount(): AccountData {
  return useSyncExternalStore(subscribe, () => data, () => data)
}

export const accountSnapshot = (): AccountData => data

// Read the account (once; `force` reads it again, as after a change elsewhere).
export async function loadAccount(force = false): Promise<void> {
  if (!force && data.status !== 'idle') return
  set({ status: 'loading' })
  try {
    set({ status: 'ready', account: await getAccount(), error: null })
  } catch (err) {
    set({ status: data.account ? 'ready' : 'error', error: message(err, 'The account could not be read.') })
  }
}

// Change the plan. Null when it was changed, else why not (a step down while more is kept than it holds).
export async function setAccountPlan(plan: AccountPlan): Promise<string | null> {
  try {
    set({ account: await putAccountPlan(plan), status: 'ready', error: null })
    return null
  } catch (err) {
    return message(err, 'The plan could not be changed.')
  }
}

// A change the account takes back whole (U2): the new account is kept; null when it was made, else why not (the backend's reason).
async function change(put: () => Promise<AccountView>, fallback: string): Promise<string | null> {
  try {
    set({ account: await put(), status: 'ready', error: null })
    return null
  } catch (err) {
    return message(err, fallback)
  }
}

export const setAccountProfile = (profile: AccountProfile) => change(() => putAccountProfile(profile), 'The profile could not be saved.')
export const setAccountPicture = (picture: string | null) => change(() => putAccountPicture(picture), 'The picture could not be saved.')
export const setAccountPassword = (current: string | null, next: string) => change(() => putAccountPassword(current, next), 'The password could not be changed.')
export const removeAccountPasskey = (id: string) => change(() => deletePasskey(id), 'The passkey could not be removed.')

// Add a passkey: the backend gives a challenge, the browser (Windows Hello, a phone, a security key) makes a key for it, and the backend keeps it.
export const addAccountPasskey = (name: string) => change(async () => {
  const challenge = await postPasskeyChallenge()
  return postPasskey({ name, ...(await makePasskey(challenge)) })
}, 'The passkey could not be added.')

// The name the account goes by: the pen name, else the name (the header card, the name a helper sees on a chat, a feedback's author); before
// the account is read, the seeded user's.
export const accountDisplayName = (): string => data.account?.displayName || data.account?.name || CURRENT_USER.displayName

// For tests: take this account as read.
export function __setAccountForTests(account: AccountView | null): void {
  set({ status: account ? 'ready' : 'idle', account, error: null })
}

// For tests: forget the account (test/setup.ts calls it after each test).
export function __resetAccountForTests(): void {
  data = EMPTY
  for (const l of listeners) l()
}

// The pages the plan opens, in the header's order. Learning is on every plan (its user training); with no account read, all of them.
export type MainPage = 'writer' | 'reader' | 'learning'
export function openPages(account: AccountView | null): MainPage[] {
  if (!account) return ['writer', 'reader', 'learning']
  const out: MainPage[] = []
  if (account.opens.includes('wui')) out.push('writer')
  if (account.opens.includes('rui')) out.push('reader')
  out.push('learning')
  return out
}

// Whether the Helper interface is open to the account (a person with helper time on the Office's roster); with no account read, it is.
export const opensHelper = (account: AccountView | null): boolean => !account || account.opens.includes('hui')

// The admin role (AUI); with no account read, the seeded user's.
export const isAdminAccount = (account: AccountView | null, seeded: boolean): boolean => (account ? account.roles.includes('admin') : seeded)

// Learning follows the plan: the curricula of the services it holds, and the courses in one of them or in none.
export function learningFor(content: TrainingContent, services: AccountService[]): TrainingContent {
  const curricula = content.curricula.filter(c => services.includes(c.service ?? 'user'))
  const named = new Set(content.curricula.flatMap(c => c.courseIds))
  const shown = new Set(curricula.flatMap(c => c.courseIds))
  const courses = content.courses.filter(c => shown.has(c.id) || !named.has(c.id))
  if (curricula.length === content.curricula.length && courses.length === content.courses.length) return content
  return { ...content, curricula, courses }
}
