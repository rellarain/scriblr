import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlotElement, PlotNode } from '../../../../api/types'
import { __resetSettingsForTests } from '../../../../settings/settingsStore'
import PlotView from '../PlotView'
import { OUTLINE, placing, plotNode, startingPlot, useFakeWorkspace } from '../plotTestWorkspace'
import { syncReferences } from '../plotFields'
import { ComparePane } from './ComparePane'

// Review's Compare (out of the Plot console since R3): its own picker, the plot tree with a tick box on each row, beside the ticked plotlines
// compared. Drawn beside the Plot console, as the two consoles sit side by side, so a card can open its plotline there.

const asked = vi.hoisted(() => [] as string[])
vi.mock('../levels/levelNav', async importOriginal => {
  const real = await importOriginal<typeof import('../levels/levelNav')>()
  return { ...real, requestTab: (level: string, tab: string) => { asked.push(`${level}:${tab}`); real.requestTab(level, tab) } }
})

function Consoles({ start, focused = 'line' }: { start: PlotNode[]; focused?: string }) {
  const { w } = useFakeWorkspace(start, focused)
  return <><ComparePane w={w} /><PlotView w={w} /></>
}

// Two plotlines under the same subcategory, with values placed in different chapters.
const twoLines = () => syncReferences([
  ...startingPlot().map(n => (n.id === 'own' ? { ...n, placements: [placing('ch2')] } : n)),
  plotNode('line2', 'plotline', 'sub', { title: 'Second thread', order: 1, customFieldDefs: [{ id: 'fTwist', name: 'Twist' }] }),
  plotNode('twist', 'plotpoint', 'line2', { title: 'Betrayal reveal', fieldId: 'fTwist', placements: [placing('ch1'), placing('ch2')] }),
  plotNode('loose', 'plotpoint', 'line2', { title: 'Loose end', fieldId: 'fTwist', order: 1 }),
], new Map(OUTLINE.map(n => [n.id, n])))
const described = (nodes: PlotNode[]) => nodes.map(n => (n.id === 'cat' ? { ...n, body: 'Two people, slowly.' } : n.id === 'sub' ? { ...n, body: 'It takes a whole winter.' } : n))

const picker = () => within(screen.getByRole('region', { name: 'Plotlines to compare' }))
const compare = () => within(screen.getByRole('region', { name: 'Compare' }))
const tick = (name: string) => fireEvent.click(picker().getByLabelText(`Select ${name}`))
const comparing = () => screen.queryByRole('group', { name: 'Plotlines being compared' })
const cardTitles = () => [...document.querySelectorAll('.wrCompareList .wrPointTileTitle')].map(e => e.textContent)
// A card in the compare list (a title also shows on the chapters' chips).
const listCard = (title: string) => [...document.querySelectorAll<HTMLElement>('.wrCompareList .wrPointTile')].find(t => t.textContent?.includes(title))!
// A narrow pane: the compare measures itself through a ResizeObserver.
function narrow(width: number) {
  vi.stubGlobal('ResizeObserver', class {
    constructor(private cb: (entries: unknown[]) => void) {}
    observe() { this.cb([{ contentRect: { width } }]) }
    disconnect() {}
  })
}

beforeEach(() => { window.localStorage.clear(); __resetSettingsForTests(); asked.length = 0 })
afterEach(() => { vi.unstubAllGlobals() })

describe('the picker', () => {
  it('ticks a plotline, and a group ticks every plotline under it (the group shows some, then all)', () => {
    render(<Consoles start={twoLines()} />)
    tick('Meet cute')
    expect(picker().getByText('1 selected')).toBeInTheDocument()
    expect((picker().getByLabelText('Select Slow burn') as HTMLInputElement).indeterminate).toBe(true)
    tick('Slow burn')
    expect((picker().getByLabelText('Select Slow burn') as HTMLInputElement).checked).toBe(true)
    expect((picker().getByLabelText('Select Second thread') as HTMLInputElement).checked).toBe(true)
    tick('Slow burn') // all ticked: unticks them all
    expect((picker().getByLabelText('Select Meet cute') as HTMLInputElement).checked).toBe(false)
  })

  it('ticks every plotline of an element at once', () => {
    const start = [...startingPlot(), plotNode('cast', 'category', null, { title: 'Main cast', element: 'character' }), plotNode('wren', 'plotline', 'cast', { title: 'Wren Ashby' })]
    render(<Consoles start={start} focused="cat" />)
    const all = picker().getByRole('checkbox', { name: 'Select every plotline of Character' })
    fireEvent.click(all)
    expect(all).toBeChecked()
  })

  it('compares from two ticked plotlines, and asks for two until then', () => {
    render(<Consoles start={twoLines()} />)
    expect(compare().getByText(/Tick two or more plotlines/)).toBeInTheDocument()
    tick('Meet cute')
    expect(comparing()).toBeNull()
    tick('Second thread')
    expect(comparing()).toBeInTheDocument()
  })

  it('has no + Category or + Preset: it only picks', () => {
    render(<Consoles start={twoLines()} />)
    expect(picker().queryByRole('button', { name: /Category/ })).toBeNull()
  })

  it('opens a row\'s plotline in the Plot console from its name, and the comparison stays', () => {
    render(<Consoles start={twoLines()} />)
    tick('Meet cute'); tick('Second thread')
    fireEvent.click(picker().getByRole('button', { name: 'Second thread' }))
    expect(screen.getByDisplayValue('Second thread')).toBeInTheDocument() // its editor, in the Plot tree
    expect(asked).toContain('scriblr.writer.project:plot')
    expect(comparing()).toBeInTheDocument()
  })

  it('keeps the ticks while browsing, and unticking down to one leaves the compare empty', () => {
    render(<Consoles start={twoLines()} />)
    tick('Meet cute'); tick('Second thread')
    fireEvent.click(picker().getByRole('button', { name: 'Romance' }))
    expect((picker().getByLabelText('Select Meet cute') as HTMLInputElement).checked).toBe(true)
    tick('Second thread')
    expect(comparing()).toBeNull()
  })

  it('clears the ticks', () => {
    render(<Consoles start={twoLines()} />)
    tick('Meet cute'); tick('Second thread')
    fireEvent.click(picker().getByRole('button', { name: 'Clear' }))
    expect((picker().getByLabelText('Select Meet cute') as HTMLInputElement).checked).toBe(false)
    expect(comparing()).toBeNull()
  })

  it('keeps its own folds of the elements', () => {
    render(<Consoles start={twoLines()} />)
    fireEvent.click(picker().getByRole('button', { name: 'Unfold Items' }))
    expect(JSON.parse(window.localStorage.getItem('scriblr.writer.review.compare.elements') ?? '[]') as PlotElement[]).toEqual(['custom', 'items'])
  })
})

describe('the compare view', () => {
  const open = () => { render(<Consoles start={twoLines()} />); tick('Meet cute'); tick('Second thread') }

  it('lists the plotpoints of both plotlines in one list, unassigned first and the placed ones in story order', () => {
    open()
    fireEvent.click(compare().getByRole('button', { name: 'In story' }))
    const titles = cardTitles()
    expect(titles.indexOf('Betrayal reveal')).toBeLessThan(titles.indexOf('Missed train')) // chapter 1 before chapter 2
    expect(titles.indexOf('Loose end')).toBeLessThan(titles.indexOf('Betrayal reveal')) // unassigned before placed
    expect(titles).toContain('Trust') // a reference shows its original's text
  })

  it('tags each card with its plotline and says where it is placed', () => {
    open()
    const card = listCard('Betrayal reveal')
    expect(card).toHaveTextContent('Romance › Slow burn')
    expect(card).toHaveTextContent('Second thread · Twist')
    expect(card).toHaveTextContent('1 · Arrival and 1 more') // its first place in story order, and how many more it has
    expect(listCard('Missed train')).toHaveTextContent('2 · Storm')
    expect(listCard('Missed train')).not.toHaveTextContent('more')
    expect(listCard('Loose end')).toHaveTextContent('Not placed yet')
    expect(within(card).getByLabelText('Placed 2 times')).toBeInTheDocument()
  })

  it('hides a plotline\'s cards from its chip, and takes it out with the x', () => {
    open()
    const chip = within(comparing()!)
    fireEvent.click(chip.getByRole('button', { name: 'Romance › Slow burn › Second thread' }))
    expect(cardTitles()).not.toContain('Betrayal reveal')
    expect(cardTitles()).toContain('Missed train')
    fireEvent.click(chip.getByRole('button', { name: 'Deselect Second thread' }))
    expect(comparing()).toBeNull() // one left: it asks for another
    expect(compare().getByText(/Tick two or more plotlines/)).toBeInTheDocument()
  })

  it('opens the plotline\'s editor in the Plot console from a card, and the comparison stays', () => {
    open()
    fireEvent.click(listCard('Betrayal reveal'))
    expect(screen.getByDisplayValue('Second thread')).toBeInTheDocument()
    expect(asked).toContain('scriblr.writer.project:plot')
    expect(comparing()).toBeInTheDocument()
  })

  it('opens the field of the plotpoint it jumps to, so it can be seen', () => {
    open()
    fireEvent.click(listCard('Betrayal reveal'))
    expect(screen.getAllByLabelText('Twist value title')).toHaveLength(2) // the Twist field is open, not collapsed
  })

  it('is read-only: no unassign button, and cards do not drag', () => {
    open()
    expect(compare().queryByRole('button', { name: /^Unassign/ })).toBeNull()
    expect(document.querySelectorAll('.wrCompareList [draggable="true"]')).toHaveLength(0)
  })

  it('groups by plotline: a header and the plotline\'s own cards, side by side where there is room', () => {
    open()
    fireEvent.click(screen.getByRole('switch', { name: 'Group by plotline' }))
    expect(document.querySelector('.wrCompareGroups--columns')).not.toBeNull()
    const group = screen.getByRole('region', { name: 'Romance › Slow burn › Second thread' })
    expect(group).toHaveTextContent('Betrayal reveal')
    expect(group).not.toHaveTextContent('Missed train')
  })

  it('shows the chapters of every plotline beside the list', () => {
    open()
    const chips = [...screen.getByRole('region', { name: 'Compare' }).querySelectorAll('.wrPlotChip')].map(c => c.textContent)
    expect(chips.join(' ')).toContain('Betrayal reveal')
    expect(chips.join(' ')).toContain('Missed train')
  })

  it('heads each plotline\'s group with its parents, and a title there opens that parent in the Plot console', () => {
    render(<Consoles start={described(twoLines())} />)
    tick('Meet cute'); tick('Second thread')
    fireEvent.click(screen.getByRole('switch', { name: 'Group by plotline' }))
    const group = screen.getByRole('region', { name: 'Romance › Slow burn › Second thread' })
    const parents = within(within(group).getByRole('group', { name: 'Parents' }))
    expect(parents.getByRole('button', { name: /Romance/ })).toBeInTheDocument()
    fireEvent.click(parents.getByRole('button', { name: /Slow burn/ }))
    expect(parents.getByText('It takes a whole winter.')).toBeInTheDocument() // expanded: the description
    expect(parents.queryByRole('button', { name: /^Edit / })).toBeNull() // and no editor in Compare
    fireEvent.click(parents.getByRole('button', { name: 'Open Slow burn' }))
    expect(screen.getByPlaceholderText('Subcategory title')).toHaveValue('Slow burn')
  })
})

describe('on a narrow pane', () => {
  it('compares in one column, with plotline sections that fold and the chapters folded away', () => {
    narrow(500)
    render(<Consoles start={twoLines()} />)
    tick('Meet cute'); tick('Second thread')
    fireEvent.click(compare().getByRole('switch', { name: 'Group by plotline' }))
    const section = compare().getByRole('button', { name: /Second thread/, expanded: true })
    fireEvent.click(section)
    expect(compare().queryByText('Betrayal reveal')).toBeNull()
    expect(compare().getByRole('button', { name: 'Chapters', expanded: false })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Compare' }).querySelector('.wrPlotChip')).toBeNull()
  })
})
