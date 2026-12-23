import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyPlanner } from '../../../../lib/facets'
import { mockFetchBy } from '../../../../test/mockFetch'
import { planStore } from '../schedule/planStore'
import Exercise from './Exercise'

const sent: Array<{ url: string; body: Record<string, unknown> }> = []
const onClose = vi.fn()
beforeEach(() => {
  vi.useFakeTimers()
  sent.length = 0
  onClose.mockClear()
  mockFetchBy((url, init) => { sent.push({ url, body: JSON.parse(String(init?.body ?? '{}')) }); return { note: { id: 'n' }, planner: { ...emptyPlanner(), timelineStart: '2026-01-01' } } })
})
afterEach(() => { vi.useRealTimers() })

const show = (minutes = 1) => render(<Exercise start={{ projectId: 'glass', itemId: 'x1', prompt: 'A room', minutes }} prompts={['A room', 'An argument']} onClose={onClose} />)
const write = (text: string) => fireEvent.change(screen.getByLabelText('Your exercise'), { target: { value: text } })
const pass = (seconds: number) => act(async () => { await vi.advanceTimersByTimeAsync(seconds * 1000) })

describe('a timed writing exercise', () => {
  it('counts down and counts the words, and keeps what was written when the time is up', async () => {
    show()
    expect(document.activeElement).toBe(screen.getByLabelText('Your exercise'))
    write('The chair was gone.')
    expect(screen.getByText('4 words')).toBeTruthy()
    await pass(30)
    expect(screen.getByRole('timer')).toHaveTextContent('0:30')
    await pass(31)
    expect(sent).toEqual([{ url: '/api/projects/glass/exercises', body: { prompt: 'A room', body: 'The chair was gone.', itemId: 'x1' } }])
    expect(onClose).toHaveBeenCalledWith('Kept as a note in the Scratchpad.', true)
    expect(planStore.get('glass')?.timelineStart).toBe('2026-01-01')
  })

  it('stops the clock while paused', async () => {
    show()
    await pass(10)
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    await pass(40)
    expect(screen.getByRole('timer')).toHaveTextContent('0:50')
    fireEvent.click(screen.getByRole('button', { name: 'Go on' }))
    await pass(10)
    expect(screen.getByRole('timer')).toHaveTextContent('0:40')
  })

  it('keeps nothing when nothing was written', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(sent).toEqual([])
    expect(onClose).toHaveBeenCalledWith('Nothing was written, so nothing was kept.')
  })

  it('takes another prompt, which is not the list\u2019s exercise', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Another prompt' }))
    expect(screen.getByRole('heading', { name: 'An argument' })).toBeTruthy()
    write('No.')
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Stop and keep it' })) })
    expect(sent[0].body).toEqual({ prompt: 'An argument', body: 'No.', itemId: null })
  })

  it('keeps the words on the page when they cannot be saved', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('No answer from the app.') }))
    show()
    write('Still here.')
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Stop and keep it' })) })
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(screen.getByLabelText('Your exercise')).toHaveValue('Still here.')
    expect(onClose).not.toHaveBeenCalled()
  })
})
