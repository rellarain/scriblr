import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import HuiRail from './HuiRail'

// The Outbox's count: two pieces of feedback waiting to be sent. No helper time today, so the work meters stay off the rail.
vi.mock('../feedback/staffStore', () => ({ useStaff: () => ({ bundle: { outbox: [{ id: 'fb-1' }, { id: 'fb-2' }] }, status: 'ready', error: null }) }))
vi.mock('../support/supportStores', () => ({ useQueues: () => ({ view: null, status: 'ready', error: null }), loadQueues: vi.fn(async () => {}), setOnBreak: vi.fn() }))

const props = {
  conversations: [{ id: 'c1', label: 'Ada Lane' }, { id: 'c2', label: 'Ben' }],
  selectedChatId: null,
  onActivateChats: vi.fn(),
  onCreateChat: vi.fn(),
  open: [] as Array<'settings' | 'chat' | 'queue' | 'outbox'>,
  onToggle: vi.fn(),
  activeAdminCount: 1,
  activeStandardCount: 2,
  pendingAdminCount: 0,
  pendingStandardCount: 3,
}

describe("HuiRail, HUI's rail (the shell round)", () => {
  it('runs Settings, the chats, New chat, the queue meter and the Outbox down the rail, in that order (the Schedule is the Clock’s)', () => {
    render(<HuiRail {...props} />)
    expect(screen.getByRole('navigation', { name: 'Helper' })).toBeInTheDocument()
    expect(screen.getAllByRole('button').map(b => b.getAttribute('aria-label'))).toEqual([
      'Settings', 'Ada Lane', 'Ben', 'New chat', 'Queue console: 3 chats in progress (1 escalated), 3 waiting for you (0 escalated)', 'Outbox, 2 to send',
    ])
    expect(screen.getByRole('button', { name: 'Ada Lane' })).toHaveTextContent('AL')
  })

  it('opens a console, a chat, or a new chat', () => {
    const onToggle = vi.fn(), onActivateChats = vi.fn(), onCreateChat = vi.fn()
    render(<HuiRail {...props} onToggle={onToggle} onActivateChats={onActivateChats} onCreateChat={onCreateChat} />)
    fireEvent.click(screen.getByRole('button', { name: /^Queue console/ }))
    fireEvent.click(screen.getByRole('button', { name: /^Outbox/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ben' }))
    fireEvent.click(screen.getByRole('button', { name: 'New chat' }))
    expect(onToggle.mock.calls).toEqual([['queue'], ['outbox'], ['settings']])
    expect(onActivateChats).toHaveBeenCalledWith('c2')
    expect(onCreateChat).toHaveBeenCalledTimes(1)
  })

  it('marks every console open in the panel (several side by side), and nothing while the panel is folded to the rail', () => {
    const pressed = () => screen.getAllByRole('button').filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.getAttribute('aria-label'))
    const { rerender } = render(<HuiRail {...props} />)
    expect(pressed()).toEqual([])
    rerender(<HuiRail {...props} open={['queue']} />)
    expect(screen.getByRole('button', { name: /^Queue console/ })).toHaveAttribute('aria-pressed', 'true')
    rerender(<HuiRail {...props} open={['queue', 'chat', 'outbox']} selectedChatId="c1" />)
    expect(pressed()).toEqual(['Ada Lane', expect.stringMatching(/^Queue console/), 'Outbox, 2 to send'])
    expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('gives each chat a 5px block of the meter below 20 chats, and shares the height out from 20 on', () => {
    const { container, rerender } = render(<HuiRail {...props} />)
    const heights = () => [...container.querySelectorAll<HTMLElement>('.queueMeterSegment')].map(s => s.style.height)
    expect(heights()).toEqual(['15px', '5px', '10px'])
    rerender(<HuiRail {...props} pendingStandardCount={30} />)
    expect(heights()).toEqual(['auto', 'auto', 'auto'])
    rerender(<HuiRail {...props} pendingStandardCount={17} />) // 20 in all
    expect(heights()).toEqual(['auto', 'auto', 'auto'])
  })

  it('leaves out the chats when there are none', () => {
    render(<HuiRail {...props} conversations={[]} />)
    expect(screen.queryByRole('group', { name: 'Active chats' })).toBeNull()
  })
})
