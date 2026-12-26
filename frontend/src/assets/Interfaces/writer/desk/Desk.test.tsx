import { useState } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { OutlineIcon } from '../../../icons'
import Desk, { type DeskTab } from './Desk'
import type { Side, Wide } from './deskFrame'

const tab = (id: string, title: string): DeskTab => ({ id, title, Icon: OutlineIcon, body: () => <p>{title} is here</p> })
const used = vi.fn()

function Harness({ width = 1308, fold = false }: { width?: number; fold?: boolean }) {
  const [active, setActive] = useState<Record<Side, string>>({ left: 'outline', right: 'plot' })
  const [widths, setWidths] = useState<Record<Side, number>>({ left: 292, right: 332 })
  const [wide, setWide] = useState<Record<Side, Wide>>({ left: null, right: null })
  const [drawer, setDrawer] = useState<Side | null>(null)
  return (
    <Desk
      width={width} height={800} fold={fold} active={active} lw={widths.left} rw={widths.right} wide={wide} drawer={drawer}
      tabs={{ left: [tab('project', 'Project'), tab('outline', 'Outline')], right: [tab('plot', 'Plot'), tab('notes', 'Notes')] }}
      draft={() => <textarea aria-label="The page" />}
      onTab={(side, id) => setActive(a => ({ ...a, [side]: id }))} onWidth={(side, w) => setWidths(a => ({ ...a, [side]: w }))}
      onWide={(side, to) => setWide(a => ({ ...a, [side]: to }))} onDrawer={setDrawer} onUse={used}
    />
  )
}

const section = (name: string) => screen.getByRole('region', { name })
const px = (el: HTMLElement, what: 'left' | 'width') => parseFloat(el.style[what])

beforeEach(() => used.mockClear())

describe('the desk', () => {
  it('has three sections that do not move: a side on each hand, the Draft between', () => {
    render(<Harness />)
    const left = section('Project and Outline'), draft = section('Draft'), right = section('Plot and Notes')
    expect([px(left, 'left'), px(left, 'width')]).toEqual([4, 292])
    expect([px(draft, 'left'), px(draft, 'width')]).toEqual([300, 668])
    expect([px(right, 'left'), px(right, 'width')]).toEqual([972, 332])
    expect(within(left).getAllByRole('tab').map(t => [t.textContent, t.getAttribute('aria-selected')])).toEqual([['Project', 'false'], ['Outline', 'true']])
    expect(within(right).getAllByRole('tab').map(t => [t.textContent, t.getAttribute('aria-selected')])).toEqual([['Plot', 'true'], ['Notes', 'false']])
    expect(within(draft).getByRole('textbox', { name: 'The page' })).toBeTruthy()
  })

  it('shows a side’s chosen tab, and keeps the one left behind as it was', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    expect(screen.getByText('Outline is here')).toBeVisible()
    // What has not been looked at yet is not made.
    expect(screen.queryByText('Project is here')).toBeNull()
    await user.click(screen.getByRole('tab', { name: 'Project' }))
    expect(screen.getByRole('tabpanel', { name: 'Project' })).toHaveTextContent('Project is here')
    expect(screen.getByText('Outline is here').closest('[hidden]')).not.toBeNull()
    expect(screen.getByRole('tab', { name: 'Project' })).toHaveAttribute('aria-selected', 'true')
  })

  it('goes from tab to tab with the arrow keys', () => {
    render(<Harness />)
    const plot = screen.getByRole('tab', { name: 'Plot' })
    plot.focus()
    fireEvent.keyDown(plot, { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: 'Notes' })).toHaveAttribute('aria-selected', 'true')
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Notes' }))
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Notes' }), { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: 'Plot' })).toHaveAttribute('aria-selected', 'true')
  })

  it('widens a side over the Draft and brings it back, the Draft staying where it is', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Widen Outline over the Draft' }))
    expect(px(section('Project and Outline'), 'width')).toBe(964)
    expect(section('Project and Outline')).toHaveClass('dkSide--wide')
    expect([px(section('Draft'), 'left'), px(section('Draft'), 'width')]).toEqual([300, 668])
    // (Nothing is dragged while a side lies over the Draft.)
    expect(screen.queryByRole('separator')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Outline: back to its column' }))
    expect(px(section('Project and Outline'), 'width')).toBe(292)
    expect(screen.getAllByRole('separator')).toHaveLength(2)
  })

  it('makes a side wider or narrower from its inner edge', () => {
    render(<Harness />)
    const edge = screen.getByRole('separator', { name: /^Width of Project and Outline/ })
    fireEvent.keyDown(edge, { key: 'ArrowRight' })
    expect(px(section('Project and Outline'), 'width')).toBe(316)
    expect(px(section('Draft'), 'left')).toBe(324)
    fireEvent.keyDown(screen.getByRole('separator', { name: /^Width of Plot and Notes/ }), { key: 'ArrowLeft' })
    expect(px(section('Plot and Notes'), 'width')).toBe(356)
  })

  it('folds the sides to their tabs in a narrow window, and slides one back over the Draft', async () => {
    const user = userEvent.setup()
    render(<Harness width={892} />)
    // Folded away, a side is out of reach.
    expect(screen.queryByRole('region', { name: 'Plot and Notes' })).toBeNull()
    expect(screen.queryByRole('tab')).toBeNull()
    const strip = within(screen.getByRole('group', { name: 'Plot and Notes' }))
    expect(strip.getAllByRole('button').map(b => [b.getAttribute('aria-label'), b.getAttribute('aria-expanded')])).toEqual([['Plot', 'false'], ['Notes', 'false']])
    expect([px(section('Draft'), 'left'), px(section('Draft'), 'width')]).toEqual([40, 812])

    await user.click(strip.getByRole('button', { name: 'Notes' }))
    const drawer = section('Plot and Notes')
    expect(drawer).toHaveClass('dkSide--drawer')
    expect([px(drawer, 'left'), px(drawer, 'width')]).toEqual([520, 332])
    expect(screen.getByRole('tabpanel', { name: 'Notes' })).toHaveTextContent('Notes is here')
    expect(strip.getByRole('button', { name: 'Notes' })).toHaveAttribute('aria-expanded', 'true')
    // The Draft has not moved.
    expect(px(section('Draft'), 'width')).toBe(812)

    // Escape (in it, on its tab, or in the page), its own Close, its tab again, or a press on the Draft: each slides it back.
    within(drawer).getByRole('tab', { name: 'Notes' }).focus()
    fireEvent.keyDown(within(drawer).getByRole('tab', { name: 'Notes' }), { key: 'Escape' })
    expect(screen.queryByRole('region', { name: 'Plot and Notes' })).toBeNull()
    // (The keyboard was in it: it is on the tab it came from.)
    expect(document.activeElement).toBe(strip.getByRole('button', { name: 'Notes' }))
    await user.click(strip.getByRole('button', { name: 'Notes' }))
    fireEvent.keyDown(strip.getByRole('button', { name: 'Notes' }), { key: 'Escape' })
    expect(screen.queryByRole('region', { name: 'Plot and Notes' })).toBeNull()
    await user.click(strip.getByRole('button', { name: 'Notes' }))
    screen.getByRole('textbox', { name: 'The page' }).focus()
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'The page' }), { key: 'Escape' })
    expect(screen.queryByRole('region', { name: 'Plot and Notes' })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'The page' }))
    await user.click(strip.getByRole('button', { name: 'Plot' }))
    await user.click(screen.getByRole('button', { name: 'Close Plot' }))
    expect(screen.queryByRole('region', { name: 'Plot and Notes' })).toBeNull()
    await user.click(strip.getByRole('button', { name: 'Plot' }))
    await user.click(strip.getByRole('button', { name: 'Plot' }))
    expect(screen.queryByRole('region', { name: 'Plot and Notes' })).toBeNull()
    await user.click(strip.getByRole('button', { name: 'Plot' }))
    fireEvent.pointerDown(screen.getByRole('textbox', { name: 'The page' }))
    expect(screen.queryByRole('region', { name: 'Plot and Notes' })).toBeNull()
  })

  it('folds for only the page whatever the width', () => {
    render(<Harness fold />)
    expect(screen.getByRole('group', { name: 'Project and Outline' })).toBeTruthy()
    expect(px(section('Draft'), 'width')).toBe(1228)
  })

  it('says which part was last worked in', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByText('Outline is here'))
    expect(used).toHaveBeenLastCalledWith('outline')
    await user.click(screen.getByRole('textbox', { name: 'The page' }))
    expect(used).toHaveBeenLastCalledWith('draft')
  })
})
