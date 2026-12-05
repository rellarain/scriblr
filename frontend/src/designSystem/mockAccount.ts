import type { AccountInterface, AccountPlan, AccountProfile, AccountRole, AccountService, AccountView } from '../api/types'
import { limitsOf, opensReader, opensWriter, planName } from '../lib/plans'

// The pretend local account (UUI U1), worked out as the backend's account_store.py does: a plan's limits, roles, the interfaces it opens and the
// Learning services it holds. The design system and tests read it; `roles` stands for the Office's roster (helper and admin).

export const mockPlanName = planName

export function mockAccount(
  plan: AccountPlan = { kind: 'both', writerStep: 1, readerStep: 0 },
  staffRoles: Array<'helper' | 'admin'> = ['helper', 'admin'],
): AccountView {
  const writer = opensWriter(plan)
  const reader = opensReader(plan)
  const roles: AccountRole[] = [...(writer ? ['writer' as const] : []), ...(reader ? ['reader' as const] : []), ...staffRoles]
  const opens: AccountInterface[] = ['uui', 'vui', 'lui', ...(writer ? ['wui' as const] : []), ...(reader ? ['rui' as const] : []),
    ...(roles.includes('helper') ? ['hui' as const] : []), ...(roles.includes('admin') ? ['aui' as const] : [])]
  const learning: AccountService[] = ['user', ...(writer ? ['writer' as const] : []), ...(reader ? ['reader' as const] : [])]
  return {
    name: 'Jordan Ellis', email: '', picture: null, orgId: 'ORG-4471', displayName: 'Jordan Ellis', penName: '', bio: '', links: [],
    hasPassword: false, passwordChangedAt: null, passkeys: [],
    plan, planName: mockPlanName(plan), roles, opens, learning,
    limits: limitsOf(plan),
    usage: { projects: 0, perProject: [] },
  }
}

// The profile part of an account (name, email and the author profile), kept across a change of plan.
export const profileOf = (a: AccountView): AccountProfile & { displayName: string } => ({
  name: a.name, email: a.email, penName: a.penName, bio: a.bio, links: a.links, displayName: a.displayName,
})
