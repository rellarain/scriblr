import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountPlan, AccountView } from '../../../api/types'
import { mockAccount } from '../../../designSystem/mockAccount'
import SubscriptionConsole from './SubscriptionConsole'

// UUI Account › Subscription (U3), against a pretend backend that changes the plan as the real one does, refusing a step down below what is kept.

let account: AccountView
let puts: AccountPlan[]
const reply = (status: number, body: unknown) => ({ ok: status < 400, status, statusText: '', json: async () => body })
const reader = { balance: 14, creditsPerMonth: 10, creditsKept: 30, plan: { extraCredits: 0 }, ledger: [], holdings: [], toRead: [], wishlist: [], progress: {}, activity: {}, flagClasses: {}, notifications: [], levels: {}, criteriaNames: [], reviews: [], notes: [], following: [], joinedClubs: [], reports: [], blocked: [] }

beforeEach(() => {
  account = {
    ...mockAccount(),
    usage: { projects: 4, perProject: [{ projectId: 'a', title: 'Harbour Lights', maps: 6, characters: 41, items: 128 }, { projectId: 'b', title: 'Salt', maps: 0, characters: 0, items: 0 }] },
  }
  puts = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/account/plan') {
      const plan = JSON.parse(String(init?.body)) as AccountPlan
      puts.push(plan)
      account = { ...mockAccount(plan), usage: account.usage }
      return reply(200, account)
    }
    if (url === '/api/account') return reply(200, account)
    if (url === '/api/reader') return reply(200, reader)
    if (url.startsWith('/api/library/books')) return reply(200, { total: 0, books: [] })
    return reply(200, [])
  }))
})

describe('Account › Subscription', () => {
  it('shows the four plans with yours marked, the steps, and what you use', async () => {
    render(<SubscriptionConsole />)
    const plans = await screen.findByRole('radiogroup', { name: 'Plans' })
    expect(within(plans).getAllByRole('radio').map(r => r.getAttribute('aria-label'))).toEqual(['Free', 'Reader', 'Writer', 'Both (your plan)'])
    expect(within(plans).getByRole('radio', { name: 'Both (your plan)' }).getAttribute('aria-checked')).toBe('true')
    const writer = screen.getByRole('radiogroup', { name: 'Writer step' })
    expect(within(writer).getByRole('radio', { name: 'Writer+ (yours)' }).getAttribute('aria-checked')).toBe('true')
    expect(within(writer).getByRole('row', { name: /Writer\+\+ 9 15 90 300/ })).toBeTruthy()
    expect(within(screen.getByRole('radiogroup', { name: 'Reader step' })).getByRole('radio', { name: 'Reader (yours)' })).toBeTruthy()
    const use = screen.getByRole('region', { name: 'What you use' })
    expect(within(use).getByRole('progressbar', { name: 'Project shelves' }).getAttribute('aria-valuenow')).toBe('4')
    expect(within(use).getByText('41 of 60')).toBeTruthy() // Harbour Lights: characters
    expect(await within(use).findByText('14 of 30')).toBeTruthy() // borrowing credits
    expect((screen.getByRole('button', { name: 'Change to this plan' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('changes to a bigger Writer step, and the header follows', async () => {
    render(<SubscriptionConsole />)
    fireEvent.click(await screen.findByRole('radio', { name: 'Writer++' }))
    const change = screen.getByRole('region', { name: 'Change it' })
    expect(within(change).getByText('Both: Writer++ and Reader')).toBeTruthy()
    fireEvent.click(within(change).getByRole('button', { name: 'Change to this plan' }))
    expect(await within(change).findByText('Your plan is now Both: Writer++ and Reader.')).toBeTruthy()
    expect(puts).toEqual([{ kind: 'both', writerStep: 2, readerStep: 0 }])
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Writer++ (yours)' })).toBeTruthy())
  })

  it('will not step down below what you keep, and says what to clear', async () => {
    render(<SubscriptionConsole />)
    fireEvent.click(within(await screen.findByRole('radiogroup', { name: 'Plans' })).getByRole('radio', { name: 'Writer' })) // Writer alone keeps your Writer+ step: it holds what you keep
    const change = screen.getByRole('region', { name: 'Change it' })
    expect(within(change).getByText('Reader is hidden from the header. Learning, Helper and Admin don’t change.', { exact: false })).toBeTruthy()
    expect(within(change).queryByRole('note')).toBeNull()
    const steps = screen.getByRole('radiogroup', { name: 'Writer step' })
    fireEvent.click(within(steps).getByRole('radio', { name: 'Writer' }))
    expect(within(change).getByRole('note').textContent).toBe(
      'Writer holds less than you keep (4 projects on 3 shelves; Harbour Lights: 6 maps of 5, 41 characters of 30, 128 items of 100). Clear some first, or choose a bigger step.',
    )
    expect((within(change).getByRole('button', { name: 'Change to this plan' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(within(change).getByRole('button', { name: 'Keep mine' }))
    expect(screen.getByRole('radio', { name: 'Both (your plan)' }).getAttribute('aria-checked')).toBe('true')
    expect(puts).toEqual([])
  })

  it('on Free, has no steps, and says the Writer and the Reader are hidden', async () => {
    account = { ...account, usage: { projects: 0, perProject: [] } }
    render(<SubscriptionConsole />)
    fireEvent.click(await screen.findByRole('radio', { name: 'Free' }))
    expect(screen.queryByRole('radiogroup', { name: 'Writer step' })).toBeNull()
    const change = screen.getByRole('region', { name: 'Change it' })
    expect(within(change).getByText('Writer and Reader are hidden from the header. Learning, Helper and Admin don’t change.', { exact: false })).toBeTruthy()
    fireEvent.click(within(change).getByRole('button', { name: 'Change to this plan' }))
    await within(change).findByText('Your plan is now Free.')
    expect(puts).toEqual([{ kind: 'free', writerStep: 1, readerStep: 0 }])
  })
})
