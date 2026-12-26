import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { __resetSittingForTests, isSitting, setSitting, useSitting } from './sittingStore'

afterEach(() => __resetSittingForTests())

function Shell() {
  return <p>{useSitting() ? 'stepped back' : 'in full'}</p>
}

describe('a sitting', () => {
  it('is off until the Writer says so, and whoever listens is told', () => {
    render(<Shell />)
    expect(isSitting()).toBe(false)
    expect(screen.getByText('in full')).toBeTruthy()
    act(() => setSitting(true))
    expect(screen.getByText('stepped back')).toBeTruthy()
    act(() => setSitting(false))
    expect(screen.getByText('in full')).toBeTruthy()
  })
})
