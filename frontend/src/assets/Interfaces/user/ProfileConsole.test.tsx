import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountView } from '../../../api/types'
import { mockAccount } from '../../../designSystem/mockAccount'
import AuthorProfile from './AuthorProfile'
import ProfileConsole from './ProfileConsole'

// UUI Account › Profile and Author profile (U2), against a pretend backend that takes each change as the real one does.

let account: AccountView
let sent: Array<{ url: string; body: unknown }>
const reply = (status: number, body: unknown) => ({ ok: status < 400, status, statusText: '', json: async () => body })

beforeEach(() => {
  account = { ...mockAccount(), email: 'jordan@example.org' }
  sent = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : null
    if (init?.method && init.method !== 'GET') sent.push({ url, body })
    if (url === '/api/account/profile') account = { ...account, ...body, displayName: body.penName.trim() || body.name }
    if (url === '/api/account/password') {
      if (account.hasPassword && body.current !== 'harbour-lights') return reply(422, { detail: "The current password isn't right." })
      account = { ...account, hasPassword: true, passwordChangedAt: '2026-11-26T10:00:00Z' }
    }
    if (url === '/api/account/picture') account = { ...account, picture: body.picture }
    if (url.startsWith('/api/account/passkeys/')) account = { ...account, passkeys: account.passkeys.filter(k => !url.endsWith(k.id)) }
    return reply(200, account)
  }))
})

describe('Account › Profile', () => {
  it('saves the name and email, and keeps the author profile as it is', async () => {
    account = { ...account, penName: 'J. E. Harrow', bio: 'Harbours.' }
    render(<ProfileConsole />)
    const name = await screen.findByLabelText('Name')
    const save = screen.getByRole('button', { name: 'Save' })
    expect((save as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(name, { target: { value: 'Jordan M. Ellis' } })
    fireEvent.click(save)
    await screen.findByText('Saved.')
    expect(sent.at(-1)).toEqual({ url: '/api/account/profile', body: { name: 'Jordan M. Ellis', email: 'jordan@example.org', penName: 'J. E. Harrow', bio: 'Harbours.', links: [] } })
  })

  it('sets a password, then changes it only with the current one', async () => {
    render(<ProfileConsole />)
    fireEvent.click(await screen.findByRole('button', { name: 'Set a password' }))
    const save = () => screen.getByRole('button', { name: 'Save the password' }) as HTMLButtonElement
    fireEvent.change(screen.getByLabelText('New'), { target: { value: 'harbour-lights' } })
    fireEvent.change(screen.getByLabelText('Again'), { target: { value: 'harbour-light' } })
    expect(screen.getByText('The two don’t match.')).toBeTruthy()
    expect(save().disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Again'), { target: { value: 'harbour-lights' } })
    fireEvent.click(save())
    await screen.findByText('The password is set.')
    expect(screen.getByText(/changed .*2026/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    fireEvent.change(screen.getByLabelText('Current'), { target: { value: 'wrong one' } })
    fireEvent.change(screen.getByLabelText('New'), { target: { value: 'salt-and-ledger' } })
    fireEvent.change(screen.getByLabelText('Again'), { target: { value: 'salt-and-ledger' } })
    fireEvent.click(save())
    expect((await screen.findByRole('alert')).textContent).toBe("The current password isn't right.")
    expect(sent.at(-1)).toEqual({ url: '/api/account/password', body: { current: 'wrong one', new: 'salt-and-ledger' } })
  })

  it('lists and removes passkeys, and says why this window cannot add one', async () => {
    account = { ...account, passkeys: [{ id: 'key-1', name: 'This laptop', addedAt: '2026-11-26T10:00:00Z' }] }
    render(<ProfileConsole />)
    const list = await screen.findByRole('list', { name: 'Passkeys' })
    expect(within(list).getByText(/This laptop · added/)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Add a passkey' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('This window has no passkeys (WebAuthn).')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Remove the passkey This laptop' }))
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Passkeys' })).toBeNull())
    expect(sent.at(-1)?.url).toBe('/api/account/passkeys/key-1')
  })

  it('shows the picture or the initials, removes the picture, and the plan and roles read-only', async () => {
    account = { ...account, picture: 'data:image/png;base64,AA==' }
    const { container } = render(<ProfileConsole />)
    await screen.findByLabelText('Name')
    expect(container.querySelector('.uProfilePic img')?.getAttribute('src')).toBe('data:image/png;base64,AA==')
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(container.querySelector('.uProfilePic')?.textContent).toBe('JE'))
    expect(sent.at(-1)).toEqual({ url: '/api/account/picture', body: { picture: null } })
    const plan = screen.getByRole('region', { name: 'Plan and roles' })
    expect(within(plan).getByText('Both: Writer+ and Reader')).toBeTruthy()
    expect(within(plan).getAllByText(/^(Writer|Reader|Helper|Admin)$/).map(e => e.textContent)).toEqual(['Writer', 'Reader', 'Helper', 'Admin'])
  })
})

describe('Account › Author profile', () => {
  it('saves the pen name, the bio and the links, and shows where they show', async () => {
    render(<AuthorProfile />)
    const pen = await screen.findByLabelText('Pen name')
    fireEvent.change(pen, { target: { value: 'J. E. Harrow' } })
    fireEvent.change(screen.getByLabelText('Bio'), { target: { value: 'Writes about harbours.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add a link' }))
    fireEvent.change(screen.getByLabelText('Link 1: its name'), { target: { value: 'Site' } })
    fireEvent.change(screen.getByLabelText('Link 1: its address'), { target: { value: 'example.org' } })
    const shows = screen.getByRole('region', { name: 'Where it shows' })
    expect(within(shows).getByText('J. E. Harrow (Jordan Ellis)')).toBeTruthy()
    expect(within(shows).getByText('About the author: Writes about harbours.')).toBeTruthy()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save' })) })
    await screen.findByText('Saved.')
    expect(sent.at(-1)).toEqual({
      url: '/api/account/profile',
      body: { name: 'Jordan Ellis', email: 'jordan@example.org', penName: 'J. E. Harrow', bio: 'Writes about harbours.', links: [{ name: 'Site', url: 'example.org' }] },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Remove link 1' }))
    expect(screen.queryByLabelText('Link 1: its name')).toBeNull()
  })
})
