import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { __setAccountForTests } from '../../../../account/accountStore'
import type { AccountView } from '../../../../api/types'
import { SCHEDULE_SHOW } from '../../../../schedule/global/openRequest'
import { mockFetchBy } from '../../../../test/mockFetch'
import { __resetGuidesForTests } from '../desk/guides/useGuides'
import { useTemplates } from './useTemplates'
import WriterSettings from './WriterSettings'

// The writer's settings as a desk (D10, D11): the pledge and the library are the Schedule's, in the top bar, and the writer's own structure
// guides are here.
vi.mock('../../../../deskSwitch', () => ({ DESK: true }))

const account = { name: 'Jordan Ellis', email: 'j@example.com', penName: '', displayName: 'Jordan Ellis', bio: '', links: [] } as unknown as AccountView
let puts: Array<{ guides: Array<{ name: string; beats: unknown[] }> }> = []
beforeEach(() => {
  __resetGuidesForTests()
  __setAccountForTests(account)
  puts = []
  mockFetchBy((url, init) => {
    if (url === '/api/guides/writer' && init?.method === 'PUT') { const body = JSON.parse(String(init.body)); puts.push(body); return { writer: body.guides, admin: [] } }
    if (url === '/api/guides') return { writer: [], admin: [] }
    return []
  })
})
const Harness = () => <WriterSettings tool={useTemplates()} projects={[{ id: 'glass', title: 'The Glass Harbor' }]} open={null} />

describe('the writer\u2019s settings, with the desk on', () => {
  it('says where the pledge and the library went, and opens the Schedule', async () => {
    const user = userEvent.setup(), heard = vi.fn()
    window.addEventListener(SCHEDULE_SHOW, heard)
    render(<Harness />)
    const card = within(screen.getByRole('region', { name: 'Your pledge and library' }))
    expect(card.getByText(/in the Schedule\u2019s settings now/)).toBeTruthy()
    await user.click(card.getByRole('button', { name: 'Open the Schedule' }))
    expect(heard).toHaveBeenCalledTimes(1)
    window.removeEventListener(SCHEDULE_SHOW, heard)
  })

  it('keeps the writer\u2019s own structure guides', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const mine = within(screen.getByRole('region', { name: 'Your structure guides' }))
    expect(await mine.findByText(/None of your own yet/)).toBeTruthy()
    await user.selectOptions(mine.getByRole('combobox', { name: 'Start a guide as a copy of' }), 'seven-points')
    await user.click(mine.getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].guides.map(g => [g.name, g.beats.length])).toEqual([['Seven points, changed', 7]])
    expect(await mine.findByRole('group', { name: 'Seven points, changed' })).toBeTruthy()
  })
})
