import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { SideColumn, SideSplit } from './SideColumn'

// A level's Settings or Help as a column (the shell's round 3, SC1).

describe('the column', () => {
  it('is a region with a title bar (its icon, what it is, Close) over what it holds', () => {
    const onClose = vi.fn()
    render(<SideColumn kind="settings" label="Chapter settings" title="Settings" onClose={onClose} className="mine" bodyClassName="inside"><p>The fields</p></SideColumn>)
    const col = screen.getByRole('region', { name: 'Chapter settings' })
    expect(col).toHaveClass('sideCol', 'mine')
    expect(col.querySelector('.sideColTitle')?.textContent).toBe('Settings')
    expect(screen.getByText('The fields').parentElement).toHaveClass('sideColBody', 'inside')
    fireEvent.click(screen.getByRole('button', { name: 'Close Settings' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('folds on Escape from inside it', () => {
    const onClose = vi.fn()
    render(<SideColumn kind="help" label="Help" onClose={onClose}><input aria-label="Search the guides" /></SideColumn>)
    fireEvent.keyDown(screen.getByLabelText('Search the guides'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('beside the body', () => {
  function Harness() {
    const [open, setOpen] = useState(false)
    return (
      <>
        <button type="button" onClick={() => setOpen(o => !o)}>Gear</button>
        <SideSplit side={open && <SideColumn kind="settings" label="Settings" onClose={() => setOpen(false)}>Fields</SideColumn>}>
          <input aria-label="Typed in the body" />
        </SideSplit>
      </>
    )
  }

  it('puts the column after the body, and never remounts the body when it opens or folds', () => {
    const { container } = render(<Harness />)
    const typed = screen.getByLabelText('Typed in the body') as HTMLInputElement
    fireEvent.change(typed, { target: { value: 'kept' } })
    const split = container.querySelector('.sideSplit')!
    expect(split).not.toHaveClass('sideSplit--open')
    fireEvent.click(screen.getByRole('button', { name: 'Gear' }))
    expect(split).toHaveClass('sideSplit--open')
    expect([...split.children].map(c => c.className)).toEqual(['sideSplitMain', 'sideCol'])
    expect(screen.getByLabelText('Typed in the body')).toBe(typed) // the same element, its text kept
    fireEvent.click(screen.getByRole('button', { name: 'Close Settings' }))
    expect(screen.queryByRole('region', { name: 'Settings' })).toBeNull()
    expect((screen.getByLabelText('Typed in the body') as HTMLInputElement).value).toBe('kept')
  })
})
