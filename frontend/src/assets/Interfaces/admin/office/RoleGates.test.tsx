import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockLearning, emptyProgress, sampleContent } from '../../../../designSystem/mockLearning'
import { getRosterState } from '../../../../staff/rosterStore'
import { feedbackBackend } from '../../../../test/feedbackBackend'
import { StaffTile } from './OfficeTiles'

vi.setConfig({ testTimeout: 30000 })

// Role gates on the roster (LUI L8): being made a role needs its courses complete and current; Monitor Training records them by hand.

let host: HTMLElement
beforeEach(() => {
  const content = sampleContent()
  const close = content.courses.find(c => c.id === 'close')!
  close.roles = ['instructor']
  close.recertifyMonths = 12
  feedbackBackend({ learning: createMockLearning(content, emptyProgress()) })
  host = document.createElement('div')
  document.body.appendChild(host)
})
afterEach(() => { host.remove() })

const openTab = (name: string) => fireEvent.click(within(within(host).getByRole('tablist')).getByRole('tab', { name }))
const person = (id: string) => getRosterState().view?.people.find(p => p.id === id)

describe('Admin/Helper: role gates (LUI L8)', () => {
  it('keeps a promotion off until the role’s courses are recorded, and Monitor Training records them', async () => {
    render(<StaffTile host={host} />)
    const picker = await screen.findByRole('combobox', { name: 'Staff member' })
    fireEvent.change(picker, { target: { value: 'hlp-noor' } })
    openTab('Promote')
    const make = await screen.findByRole('button', { name: 'Make Noor Haddad an instructor' })
    await waitFor(() => expect(make).toBeDisabled())
    expect(make).toHaveAttribute('title', 'Needs Close reading complete (the Instructor role’s courses)')
    openTab('Training')
    const courses = within(await screen.findByRole('table', { name: 'Learning courses of Noor Haddad' }))
    expect(courses.getAllByRole('row')[1].textContent).toContain('Close readingInstructorNot yet')
    fireEvent.click(courses.getByRole('button', { name: 'Record Noor Haddad finished Close reading' }))
    await waitFor(() => expect(person('hlp-noor')?.courses?.close).toBeTruthy())
    openTab('Promote')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Make Noor Haddad an instructor' })).toBeEnabled())
  })

  it('shows the owner’s courses as Learning’s, never recorded by hand', async () => {
    render(<StaffTile host={host} />)
    const picker = await screen.findByRole('combobox', { name: 'Staff member' })
    fireEvent.change(picker, { target: { value: 'owner' } })
    openTab('Training')
    const own = within(await screen.findByRole('table', { name: 'Learning courses of Owner' }))
    expect(own.getByText('From Learning')).toBeInTheDocument()
  })
})
