import type { AccountLimits, AccountPlan, AccountView, PlanKind } from '../api/types'

// The plans, worked out as the backend's account_store.py does (UUI U1, U3): Free, Reader, Writer and Both, a Writer step (3 project shelves and,
// for each project, 5 maps, 30 characters and 100 items a step) and a Reader step (10 borrowing credits a month a step, kept up to three months'
// worth). The Subscription tile shows them, and what a plan would not hold of what is kept (a change to it is refused).

export const PLAN_KINDS: PlanKind[] = ['free', 'reader', 'writer', 'both']
export const PLAN_LABEL: Record<PlanKind, string> = { free: 'Free', reader: 'Reader', writer: 'Writer', both: 'Both' }
export const MAX_STEP = 50
export const A_STEP = { shelves: 3, maps: 5, characters: 30, items: 100, credits: 10, monthsKept: 3 }

export const opensWriter = (plan: Pick<AccountPlan, 'kind'>) => plan.kind === 'writer' || plan.kind === 'both'
export const opensReader = (plan: Pick<AccountPlan, 'kind'>) => plan.kind === 'reader' || plan.kind === 'both'

export const stepName = (base: 'Writer' | 'Reader', step: number) => base + '+'.repeat(step)

export function planName(plan: AccountPlan): string {
  if (plan.kind === 'free') return 'Free'
  if (plan.kind === 'reader') return stepName('Reader', plan.readerStep)
  if (plan.kind === 'writer') return stepName('Writer', plan.writerStep)
  return `Both: ${stepName('Writer', plan.writerStep)} and ${stepName('Reader', plan.readerStep)}`
}

export function limitsOf(plan: AccountPlan): AccountLimits {
  const w = opensWriter(plan) ? plan.writerStep + 1 : 0
  const r = opensReader(plan) ? plan.readerStep + 1 : 0
  return {
    shelves: A_STEP.shelves * w, maps: A_STEP.maps * w, characters: A_STEP.characters * w, items: A_STEP.items * w,
    creditsPerMonth: A_STEP.credits * r, creditsKept: A_STEP.credits * A_STEP.monthsKept * r,
  }
}

export const samePlan = (a: AccountPlan, b: AccountPlan) =>
  a.kind === b.kind && (!opensWriter(a) || a.writerStep === b.writerStep) && (!opensReader(a) || a.readerStep === b.readerStep)

// The pages in the header a plan shows (the Writer and the Reader); Learning, Helper and Admin don't follow the plan.
const PAGES = (plan: Pick<AccountPlan, 'kind'>) => [...(opensWriter(plan) ? ['Writer'] : []), ...(opensReader(plan) ? ['Reader'] : [])]

// What changing from one plan to another opens and hides in the header.
export function headerChanges(from: AccountPlan, to: AccountPlan): { opens: string[]; hides: string[] } {
  const was = PAGES(from)
  const will = PAGES(to)
  return { opens: will.filter(p => !was.includes(p)), hides: was.filter(p => !will.includes(p)) }
}

// What is kept that a plan would not hold, as the backend says it ("4 projects on 3 shelves", "Harbour Lights: 41 characters of 30"): a change to
// a plan with any is refused.
export function overLimits(usage: AccountView['usage'], limits: AccountLimits): string[] {
  const out: string[] = []
  if (usage.projects > limits.shelves) out.push(`${usage.projects} projects on ${limits.shelves} shelves`)
  if (limits.shelves === 0) return out
  for (const p of usage.perProject) {
    const parts = ([[p.maps, limits.maps, 'maps'], [p.characters, limits.characters, 'characters'], [p.items, limits.items, 'items']] as const)
      .filter(([n, cap]) => n > cap).map(([n, cap, what]) => `${n} ${what} of ${cap}`)
    if (parts.length) out.push(`${p.title}: ${parts.join(', ')}`)
  }
  return out
}

// The project that uses the most of maps, characters or items (ties go to the first), for "What you use".
export function busiest(usage: AccountView['usage'], what: 'maps' | 'characters' | 'items'): { title: string; n: number } | null {
  let best: { title: string; n: number } | null = null
  for (const p of usage.perProject) if (!best || p[what] > best.n) best = { title: p.title, n: p[what] }
  return best
}
