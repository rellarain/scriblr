import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { __setAccountForTests } from '../../../../account/accountStore'
import type { AccountView } from '../../../../api/types'
import { mockFetchBy } from '../../../../test/mockFetch'
import { useTemplates } from './useTemplates'
import WriterSettings from './WriterSettings'

const account = { name: 'Jordan Ellis', email: 'j@example.com', penName: 'M. E. Quillon', displayName: 'M. E. Quillon', bio: '', links: [] } as unknown as AccountView
let calls: Array<[string, string, unknown]> = []
let list: Array<Record<string, unknown>> = []
beforeEach(() => {
  calls = []
  list = [{ id: 't1', name: 'Novel in three acts', source: 'x', createdAt: '2026-01-01', parts: ['plan', 'plot'] }]
  __setAccountForTests(account)
  mockFetchBy((url, init) => {
    const method = init?.method ?? 'GET', body = init?.body ? JSON.parse(String(init.body)) : null
    if (method !== 'GET') calls.push([method, url, body])
    if (url === '/api/account/profile') return { ...account, ...body }
    if (method === 'GET') return list
    if (method === 'POST') return { id: 't2', name: body.name, source: '', createdAt: '2026-01-02', parts: body.parts }
    if (method === 'PATCH') return { ...list[0], ...(body.name ? { name: body.name } : {}), ...(body.parts ? { parts: body.parts } : {}) }
    return {}
  })
})
const PROJECTS = [{ id: 'glass', title: 'The Glass Harbor' }, { id: 'salt', title: 'Saltmarsh' }]
const Harness = ({ open = null }: { open?: string | null }) => <WriterSettings tool={useTemplates()} projects={PROJECTS} open={open} />

describe('the writer\u2019s settings', () => {
  it('changes the pen name of the User panel', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const pen = screen.getByLabelText('Pen name')
    expect(pen).toHaveValue('M. E. Quillon')
    await user.clear(pen)
    await user.type(pen, 'Nora Vance{Enter}')
    await waitFor(() => expect(calls).toEqual([['PUT', '/api/account/profile', { name: 'Jordan Ellis', email: 'j@example.com', penName: 'Nora Vance', bio: '', links: [] }]]))
  })

  it('saves a project as a template, with the parts chosen', async () => {
    const user = userEvent.setup()
    render(<Harness open="salt" />)
    await user.click(screen.getByRole('button', { name: 'Save a project as a template' }))
    const form = within(screen.getByRole('form', { name: 'New template' }))
    expect(form.getByLabelText('Project')).toHaveValue('salt')
    await user.click(form.getByRole('checkbox', { name: 'Outline shape' }))
    await user.click(form.getByRole('button', { name: 'Save' }))
    expect(calls).toEqual([['POST', '/api/project-templates', { projectId: 'salt', name: 'Saltmarsh', parts: ['plan', 'plot', 'format', 'settings'] }]])
    expect(await screen.findByText('Saltmarsh', { selector: 'b' })).toBeTruthy()
    expect(screen.queryByRole('form')).toBeNull()
  })

  it('renames a template, makes it again from a project, and deletes it once sure', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(await screen.findByRole('button', { name: 'Change the template Novel in three acts' }))
    await user.type(screen.getByLabelText('Name'), ', long{Enter}')
    await user.selectOptions(screen.getByLabelText('Make it again from'), 'glass')
    await user.click(screen.getByRole('button', { name: 'Make the template again from this project' }))
    expect(calls.map(c => c[2])).toEqual([{ name: 'Novel in three acts, long' }, { projectId: 'glass' }])
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(calls).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Delete the template' }))
    await waitFor(() => expect(screen.getByText(/None yet/)).toBeTruthy())
  })
})
