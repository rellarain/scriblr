import type { AccountInterface, AccountPlan, AccountProfile, AccountRole, AccountService, AccountView } from '../api/types'

// The pretend local account (UUI U1), worked out as the backend's account_store.py does: a plan's limits, roles, the interfaces it opens and the
// Learning services it holds. The design system and tests read it; `roles` stands for the Office's roster (helper and admin).

const name = (base: string, step: number) => base + '+'.repeat(step)
export function mockPlanName(plan: AccountPlan): string {
  if (plan.kind === 'free') return 'Free'
  if (plan.kind === 'reader') return name('Reader', plan.readerStep)
  if (plan.kind === 'writer') return name('Writer', plan.writerStep)
  return `Both: ${name('Writer', plan.writerStep)} and ${name('Reader', plan.readerStep)}`
}

export function mockAccount(
  plan: AccountPlan = { kind: 'both', writerStep: 1, readerStep: 0 },
  staffRoles: Array<'helper' | 'admin'> = ['helper', 'admin'],
): AccountView {
  const writer = plan.kind === 'writer' || plan.kind === 'both'
  const reader = plan.kind === 'reader' || plan.kind === 'both'
  const w = writer ? plan.writerStep + 1 : 0
  const r = reader ? plan.readerStep + 1 : 0
  const roles: AccountRole[] = [...(writer ? ['writer' as const] : []), ...(reader ? ['reader' as const] : []), ...staffRoles]
  const opens: AccountInterface[] = ['uui', 'vui', 'lui', ...(writer ? ['wui' as const] : []), ...(reader ? ['rui' as const] : []),
    ...(roles.includes('helper') ? ['hui' as const] : []), ...(roles.includes('admin') ? ['aui' as const] : [])]
  const learning: AccountService[] = ['user', ...(writer ? ['writer' as const] : []), ...(reader ? ['reader' as const] : [])]
  return {
    name: 'Jordan Ellis', email: '', picture: null, orgId: 'ORG-4471', displayName: 'Jordan Ellis', penName: '', bio: '', links: [],
    hasPassword: false, passwordChangedAt: null, passkeys: [],
    plan, planName: mockPlanName(plan), roles, opens, learning,
    limits: { shelves: 3 * w, maps: 5 * w, characters: 30 * w, items: 100 * w, creditsPerMonth: 10 * r, creditsKept: 30 * r },
    usage: { projects: 0, perProject: [] },
  }
}

// The profile part of an account (name, email and the author profile), kept across a change of plan.
export const profileOf = (a: AccountView): AccountProfile & { displayName: string } => ({
  name: a.name, email: a.email, penName: a.penName, bio: a.bio, links: a.links, displayName: a.displayName,
})
