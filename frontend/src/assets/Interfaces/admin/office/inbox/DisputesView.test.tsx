import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import type { TrainingDispute } from '../../../../../api/types'
import { createMockLearning, emptyProgress } from '../../../../../designSystem/mockLearning'
import { __resetStaffForTests } from '../../../../../feedback/staffStore'
import { feedbackBackend } from '../../../../../test/feedbackBackend'
import InboxSection from './InboxSection'

// The Office Inbox's Disputes (LUI L7): a learner's dispute waits here; an instructor approves it (for a share of credit) or declines it (with why).

const waiting = (over: Partial<TrainingDispute> = {}): TrainingDispute => ({
  id: 'dsp-1', key: 'scenes-a2-ex#qn01', checkId: 'scenes-a2-ex', answer: 'overcome', credit: 0, rationale: 'The reading says the hero overcomes it.',
  at: '2026-12-05T10:00:00.000Z', status: 'waiting', decidedBy: null, decidedByName: '', decidedAt: null, awarded: null, explanation: '', rescored: 0, ...over,
})

let learning: ReturnType<typeof createMockLearning>
beforeEach(() => {
  learning = createMockLearning(undefined, { ...emptyProgress(), enrolled: { scenes: 'a' }, disputes: [waiting()] })
  feedbackBackend({ learning })
})

const openDisputes = async () => {
  render(<InboxSection />)
  fireEvent.click(await screen.findByRole('button', { name: 'Disputes, 1' }))
  return screen.findByRole('article', { name: 'Dispute of “overcome”' })
}

describe('Office > Inbox > Disputes', () => {
  it('shows where the question is, the question, the answer and why it should count', async () => {
    __resetStaffForTests('owner')
    const card = within(await openDisputes())
    expect(card.getByText('Scenes that turn › Wants and needs › The need · Exercises')).toBeInTheDocument()
    expect(card.getByText('A need is what the character must ____ to change.')).toBeInTheDocument()
    expect(card.getByText('“overcome”')).toBeInTheDocument()
    expect(card.getByText('Why it should count: The reading says the hero overcomes it.')).toBeInTheDocument()
  })

  it('approves it for half credit: the answer is written under the question and the dispute is decided', async () => {
    __resetStaffForTests('owner')
    const card = within(await openDisputes())
    fireEvent.change(card.getByRole('combobox', { name: 'Credit it earns' }), { target: { value: '0.5' } })
    fireEvent.change(card.getByRole('textbox', { name: 'Rationale (optional)' }), { target: { value: 'Close to face.' } })
    fireEvent.click(card.getByRole('button', { name: 'Decide the dispute of “overcome”' }))
    expect(await screen.findByText('No dispute is waiting.')).toBeInTheDocument()
    const decided = within(screen.getByRole('region', { name: 'Decided disputes' }))
    expect(decided.getByText(/Approved for half credit by Owner/)).toBeInTheDocument()
    expect(learning.state.content.courses[0].modules[0].lessons[0].articles[1].exercises.text).toContain('! overcome {50%}\n!! Close to face.')
    expect(screen.getByRole('button', { name: 'Disputes' })).toBeInTheDocument() // the count is gone
  })

  it('declines it only with why', async () => {
    __resetStaffForTests('owner')
    const card = within(await openDisputes())
    fireEvent.click(card.getByRole('radio', { name: 'Decline' }))
    const decide = card.getByRole('button', { name: 'Decide the dispute of “overcome”' })
    expect(decide).toBeDisabled()
    fireEvent.change(card.getByRole('textbox', { name: 'Why it is declined' }), { target: { value: 'Overcoming makes the need an obstacle.' } })
    fireEvent.click(decide)
    await waitFor(() => expect(learning.state.progress.disputes[0].status).toBe('declined'))
    expect(learning.state.content.courses[0].modules[0].lessons[0].articles[1].exercises.text).toContain('! overcome {0%}\n!! Overcoming makes the need an obstacle.')
  })

  it('leaves it to an instructor: someone who is not one cannot decide', async () => {
    __resetStaffForTests('hlp-ari')
    const card = within(await openDisputes())
    expect(await screen.findByText(/Only an instructor judges disputes/)).toBeInTheDocument()
    expect(card.getByRole('button', { name: 'Decide the dispute of “overcome”' })).toBeDisabled()
  })
})
