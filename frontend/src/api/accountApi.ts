import { api } from './client'
import type { AccountPlan, AccountView } from './types'

// The local account (UUI U1): who is signed in on this machine, the plan, its limits and roles. The first read makes it (the owner, on Both).
export const getAccount = () => api.get<AccountView>('/account')

// Change the plan (no charge in phase 1). Refused (409) while more is kept than the new plan holds.
export const putAccountPlan = (plan: AccountPlan) => api.put<AccountView>('/account/plan', plan)
