import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetSettingsForTests } from '../../settings/settingsStore'
import type { HelperChats } from './helper/useHelperChats'
import type { HuiConsole } from '../../interfaceShellTypes'
import HUI from './HUI'
import type { PanelHeadState } from '../../shell/PanelHead'
import { mockFetch } from '../../test/mockFetch'

vi.mock('./helper/QueueSection', () => ({ default: () => <div>queue console</div> }))
vi.mock('./helper/ChatsSection', () => ({ default: () => <div>chat console</div> }))
vi.mock('./helper/outbox/OutboxSection', () => ({ default: () => <div>outbox console</div> }))

beforeEach(() => {
  window.localStorage.clear()
  __resetSettingsForTests()
  mockFetch()
})
afterEach(() => { vi.unstubAllGlobals() })

const helper = (selectedChatId: string | null = null) => ({ selectedChatId } as unknown as HelperChats)
const tile = (id: string) => document.querySelector(`[data-tile-id="${id}"]`) as HTMLElement | null
let headState: PanelHeadState = { open: false, band: null }
const head = { get state() { return headState }, set: (next: PanelHeadState) => { headState = next } }
const view = (open: HuiConsole[], chat: string | null = null, onClose = vi.fn()) => <HUI side="right" helper={helper(chat)} open={open} onClose={onClose} head={head} />

describe('HUI (the Helper panel: its consoles in columns, the shell round, SH3)', () => {
  it('shows the consoles the rail opened, side by side, and the chat only while one is chosen', () => {
    const { rerender } = render(view([]))
    expect(tile('settings')).toBeNull() // Settings is the panel header's (SR5)
    expect(screen.getByText(/Open a console from the rail/)).toBeTruthy()
    expect(tile('queue')).toBeNull()
    rerender(view(['queue', 'outbox']))
    expect(screen.getByText('queue console')).toBeTruthy()
    expect(screen.getByText('outbox console')).toBeTruthy()
    expect(tile('settings')).toBeNull()
    rerender(view(['queue', 'chat']))
    expect(tile('chat')).toBeNull()
    rerender(view(['queue', 'chat'], 'chat-1'))
    expect(screen.getByRole('region', { name: 'Conversation' })).toBeTruthy()
    expect(screen.getByText('chat console')).toBeTruthy()
  })

  it('has no tab bar, no Help console and no Inbox (it is in the Office): each console has its own Help and Close', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    const { rerender } = render(view(['queue', 'outbox'], null, onClose))
    expect(screen.queryByRole('toolbar')).toBeNull()
    expect(tile('help')).toBeNull()
    expect(screen.queryByText(/Inbox/)).toBeNull()
    // A console's Help opens in the panel's column, not under its title bar (PC3).
    await user.click(screen.getByRole('button', { name: 'Queue: help' }))
    expect(headState).toEqual({ open: false, band: 'console', console: 'queue' })
    rerender(view(['queue', 'outbox'], null, onClose))
    expect(screen.getByRole('button', { name: 'Queue: help' })).toHaveAttribute('aria-expanded', 'true')
    const col = screen.getByRole('region', { name: 'Queue help' })
    expect(col).toHaveClass('sideCol', 'shellPanelCol')
    expect(tile('queue')!.contains(col)).toBe(false)
    expect(col.parentElement?.querySelector(':scope > .sideSplitMain')).toHaveTextContent('queue console') // the consoles stay, beside it
    // Another console's Help, or the panel's, swaps it out: one column.
    await user.click(screen.getByRole('button', { name: 'Outbox: help' }))
    rerender(view(['queue', 'outbox'], null, onClose))
    expect(screen.queryByRole('region', { name: 'Queue help' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Outbox help' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Helper: help' }))
    rerender(view(['queue', 'outbox'], null, onClose))
    expect(screen.queryByRole('region', { name: 'Outbox help' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Helper help' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Outbox: help' })).toHaveAttribute('aria-expanded', 'false')
    // Its own button again folds it; a closed console's help is not shown.
    await user.click(screen.getByRole('button', { name: 'Queue: help' }))
    rerender(view(['queue', 'outbox'], null, onClose))
    await user.click(screen.getByRole('button', { name: 'Queue: help' }))
    rerender(view(['queue', 'outbox'], null, onClose))
    expect(screen.queryByRole('region', { name: 'Queue help' })).toBeNull()
    expect(headState.band).toBeNull()
    headState = { open: false, band: 'console', console: 'queue' }
    rerender(view(['outbox'], null, onClose))
    expect(screen.queryByRole('region', { name: 'Queue help' })).toBeNull()
    headState = { open: false, band: null }
    rerender(view(['queue'], null, onClose))
    await user.click(screen.getByRole('button', { name: 'Close Queue' }))
    expect(onClose).toHaveBeenCalledWith('queue')
  })
})

describe("HUI's panel header (SR5)", () => {
  it('names the panel, and opens its settings or its help as a column inside the panel, on its right, one at a time (PC2)', async () => {
    headState = { open: true, band: null }
    const user = userEvent.setup()
    const { rerender } = render(view(['queue']))
    expect(screen.getByRole('heading', { name: 'Helper' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Helper: settings' }))
    expect(headState.band).toBe('settings')
    rerender(view(['queue']))
    const col = screen.getByRole('region', { name: 'Helper settings' })
    expect(col).toHaveClass('sideCol', 'shellPanelCol')
    expect(col.parentElement).toHaveClass('sideSplit', 'sideSplit--narrow', 'sideSplit--open')
    expect(col.parentElement?.querySelector(':scope > .sideSplitMain')).toHaveTextContent('queue console') // the console stays, beside it
    expect(col.previousElementSibling).toHaveClass('sideSplitMain') // on the right
    await user.click(screen.getByRole('button', { name: 'Helper: help' }))
    expect(headState.band).toBe('help')
    rerender(view(['queue']))
    await user.click(within(screen.getByRole('region', { name: 'Helper help' })).getByRole('button', { name: 'Close Help' }))
    expect(headState.band).toBeNull()
    headState = { open: false, band: null }
  })

  it('takes the panel with its column when no console is open', () => {
    headState = { open: true, band: 'settings' }
    render(view([]))
    expect(screen.getByRole('region', { name: 'Helper settings' }).parentElement).toHaveClass('shellPanelSplit--alone')
    expect(screen.queryByText(/Open a console from the rail/)).toBeNull()
    headState = { open: false, band: null }
  })
})
