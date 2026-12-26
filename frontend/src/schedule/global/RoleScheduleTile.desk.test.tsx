import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockFetchBy } from '../../test/mockFetch'
import { SCHEDULE_EXERCISE, takeExercise } from './openRequest'
import RoleScheduleTile from './RoleScheduleTile'

// The Schedule in the User UI as a desk (D10): the Writer has no Schedule of its own, so the writer's pledge and library are in this one's
// settings, and a writing exercise started here is asked of the Writer.
vi.mock('../../deskSwitch', () => ({ DESK: true }))
vi.mock('../../assets/Interfaces/writer/bookcase/WriterSchedule', () => ({ default: () => <p>The pledge and the library</p> }))
const ITEM = { id: 'ex1', title: 'A cold morning', kind: 'exercise' }
vi.mock('./ScheduleTile', () => ({
  default: ({ settings, onExercise }: { settings?: ReactNode; onExercise?: (projectId: string, item: unknown, mark: { projectId: string; due: string }) => void }) => (
    <div>
      <section aria-label="The Schedule's settings">{settings}</section>
      {onExercise && <button type="button" onClick={() => onExercise('p1', ITEM, { projectId: 'p1', due: '2026-12-26' })}>Start</button>}
    </div>
  ),
}))

beforeEach(() => { takeExercise(); mockFetchBy(url => (url === '/api/projects' ? [{ projectId: 'p1', title: 'Orchard' }] : {})) })

describe('the User UI’s Schedule, with the desk on', () => {
  it('has the writer’s pledge and library in its settings, for a writer', () => {
    const { unmount } = render(<RoleScheduleTile roles={['writing', 'reading']} />)
    expect(screen.getByText('The pledge and the library')).toBeTruthy()
    unmount()
    render(<RoleScheduleTile roles={['reading']} label="Reading" />)
    expect(screen.queryByText('The pledge and the library')).toBeNull()
  })

  it('asks the Writer for a writing exercise started here', async () => {
    const user = userEvent.setup()
    const heard = vi.fn()
    window.addEventListener(SCHEDULE_EXERCISE, heard)
    render(<RoleScheduleTile roles={['writing']} />)
    await user.click(screen.getByRole('button', { name: 'Start' }))
    expect(heard).toHaveBeenCalledTimes(1)
    expect(takeExercise()).toEqual({ projectId: 'p1', item: ITEM, mark: { projectId: 'p1', due: '2026-12-26' } })
    expect(takeExercise()).toBeNull()
    window.removeEventListener(SCHEDULE_EXERCISE, heard)
  })
})
