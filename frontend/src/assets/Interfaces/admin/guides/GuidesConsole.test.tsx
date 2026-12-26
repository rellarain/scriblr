import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { mockFetchBy } from '../../../../test/mockFetch'
import { __resetGuidesForTests } from '../../writer/desk/guides/useGuides'
import GuidesConsole from './GuidesConsole'

// Configuration > Guides (D11): the structure guides the admin offers every writer, each a draft until it is published.
const HOUSE = { id: 'house', name: 'The house shape', about: '', published: false, beats: [{ id: 'h1', name: 'A start', at: 0, to: 0.3, about: '' }] }
let kept: Array<typeof HOUSE>
let puts: Array<{ guides: Array<typeof HOUSE> }>
beforeEach(() => {
  __resetGuidesForTests()
  kept = [HOUSE]
  puts = []
  mockFetchBy((url, init) => {
    if (url === '/api/guides/admin' && init?.method === 'PUT') { const body = JSON.parse(String(init.body)); puts.push(body); kept = body.guides; return kept }
    if (url === '/api/guides/admin') return kept
    return {}
  })
})

describe('the admin\u2019s structure guides', () => {
  it('lists them, each a draft until it is published', async () => {
    const user = userEvent.setup()
    render(<GuidesConsole />)
    const page = within(await screen.findByRole('region', { name: 'Structure guides' }))
    expect(page.getByText(/None is published yet/)).toBeTruthy()
    expect(within(page.getByRole('group', { name: 'The house shape' })).getByText(/1 beat \u00b7 A draft/)).toBeTruthy()
    await user.click(page.getByRole('button', { name: 'Change The house shape' }))
    await user.click(page.getByRole('checkbox', { name: 'Published: writers can choose it' }))
    await user.click(page.getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].guides).toEqual([{ ...HOUSE, published: true }])
    expect(await page.findByText(/1 is published/)).toBeTruthy()
    expect(within(page.getByRole('group', { name: 'The house shape' })).getByText(/Published/)).toBeTruthy()
  })

  it('starts one from a built-in guide, a draft', async () => {
    const user = userEvent.setup()
    render(<GuidesConsole />)
    const page = within(await screen.findByRole('region', { name: 'Structure guides' }))
    await user.selectOptions(page.getByRole('combobox', { name: 'Start a guide as a copy of' }), 'three-acts')
    await user.click(page.getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].guides.map(g => [g.name, g.published, g.beats.length])).toEqual([['The house shape', false, 1], ['Three acts, changed', false, 8]])
  })
})
