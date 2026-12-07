import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AuiResize from './AuiResize'
import { snapAui, auiWidth, type AuiSize } from '../lib/auiSize'

beforeEach(() => {
  for (const name of ['setPointerCapture', 'hasPointerCapture', 'releasePointerCapture'] as const) {
    if (!(name in Element.prototype)) Object.defineProperty(Element.prototype, name, { value: vi.fn(() => true), configurable: true })
  }
})

const handle = () => screen.getByRole('separator', { name: 'Resize Admin panel' })
const move = (dx: number) => fireEvent(handle(), Object.assign(new Event('pointermove', { bubbles: true }), { pointerId: 1, movementX: dx }))
const handleProps = { width: 800, label: 'Medium, 2 columns', onWidthChange: vi.fn(), onStep: vi.fn(), onReset: vi.fn() }

describe("AUI's resize handle", () => {
  it('drags wider toward the left when AUI’s rail is on the right (its panel opens leftward)', () => {
    const onWidthChange = vi.fn()
    render(<AuiResize side="right" {...handleProps} onWidthChange={onWidthChange} />)
    fireEvent.pointerDown(handle(), { pointerId: 1 })
    move(-30)
    expect(onWidthChange).toHaveBeenCalledWith(830)
    expect(handle()).toHaveAttribute('aria-valuetext', 'Medium, 2 columns')
  })

  it('drags wider toward the right when AUI’s rail is on the left', () => {
    const onWidthChange = vi.fn()
    render(<AuiResize side="left" {...handleProps} onWidthChange={onWidthChange} />)
    fireEvent.pointerDown(handle(), { pointerId: 1 })
    move(30)
    expect(onWidthChange).toHaveBeenCalledWith(830)
  })

  it('a real slow drag snaps through the sizes: medium, then max', () => {
    // Wraps the handle in real state with App.tsx's snapping (lib/auiSize.ts), so each committed size feeds back into the next event, the way it
    // does in the live app; no single small movement crosses a column alone.
    function Harness() {
      const [size, setSize] = useState<AuiSize>({ mode: 'medium', columns: 2 })
      return (
        <div data-testid="size" data-mode={size.mode} data-columns={size.columns}>
          <AuiResize side="right" {...handleProps} width={auiWidth(size, 1700)} onWidthChange={raw => setSize(snapAui(raw, 1700))} />
        </div>
      )
    }
    render(<Harness />)
    const at = () => [screen.getByTestId('size').dataset.mode, screen.getByTestId('size').dataset.columns]
    fireEvent.pointerDown(handle(), { pointerId: 1 })
    for (let i = 0; i < 8; i++) move(-30)
    expect(at()).toEqual(['medium', '3'])
    for (let i = 0; i < 20; i++) move(-30)
    expect(at()).toEqual(['max', '4'])
  })

  it('steps with the arrow keys, wider toward the panel side, and goes back to small on a double-click', () => {
    const onStep = vi.fn(), onReset = vi.fn()
    render(<AuiResize side="right" {...handleProps} onStep={onStep} onReset={onReset} />)
    handle().focus()
    fireEvent.keyDown(handle(), { key: 'ArrowLeft' })
    fireEvent.keyDown(handle(), { key: 'ArrowRight' })
    expect(onStep.mock.calls).toEqual([[1], [-1]])
    fireEvent.doubleClick(handle())
    expect(onReset).toHaveBeenCalledTimes(1)
  })
})
