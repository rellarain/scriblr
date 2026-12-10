import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { HelpIcon, PagesIcon, SlidersIcon } from '../../icons'
import type { ConsoleStates } from './consoleStates'
import { ReaderPanel, type ConsoleDef } from './ReaderPanel'

// A Reader page's Help and Settings as a column along its right side (the shell's round 3, SC3).

const consoles: ConsoleDef[] = [
  { id: 'body', label: 'Body', Icon: PagesIcon, render: () => <p>The page</p> },
  { id: 'help', label: 'Help', Icon: HelpIcon, band: true, render: () => <p>Guides</p> },
  { id: 'settings', label: 'Settings', Icon: SlidersIcon, band: true, render: () => <label>Text size <input /></label> },
]

function Page() {
  const [states, setStates] = useState<ConsoleStates>({ body: 'tile' })
  return <ReaderPanel gridId="test.pages" title="Pages" Icon={PagesIcon} color="#2f5f8a" consoles={consoles} states={states} onStates={setStates} />
}

describe('a Reader page\'s Settings and Help (SC3)', () => {
  it('open as a column beside the consoles, one at a time, and fold from the button, Close or Escape', () => {
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    const col = screen.getByRole('region', { name: 'Pages: Settings' })
    expect(col).toHaveClass('sideCol', 'rdSideCol')
    expect(col.parentElement).toHaveClass('sideSplit', 'sideSplit--open')
    expect(col.parentElement?.querySelector('.sideSplitMain')).toHaveTextContent('The page') // the consoles stay, beside it
    expect(within(col).getByLabelText('Text size')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Help' })) // one at a time
    expect(screen.queryByRole('region', { name: 'Pages: Settings' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Pages: Help' })).toHaveTextContent('Guides')
    fireEvent.click(screen.getByRole('button', { name: 'Close Help' }))
    expect(screen.queryByRole('region', { name: 'Pages: Help' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.keyDown(screen.getByLabelText('Text size'), { key: 'Escape' })
    expect(screen.queryByRole('region', { name: 'Pages: Settings' })).toBeNull()
  })
})
