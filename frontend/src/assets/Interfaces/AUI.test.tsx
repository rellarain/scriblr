import { render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetSettingsForTests, getKv } from '../../settings/settingsStore'
import AUI from './AUI'
import { mockFetch } from '../../test/mockFetch'

// The Office's tiles (covered by OfficeTiles.test.tsx): each shows its name, and puts its tabs in the slot it is given.
vi.mock('./admin/office/OfficeTiles', async () => {
  const { createPortal } = await import('react-dom')
  const make = (name: string) => function Tile({ host }: { host: HTMLElement | null }) {
    return <>{host && createPortal(<span>{name} tabs</span>, host)}<div>{name} tile</div></>
  }
  return { SiteTile: make('site'), DepartmentTile: make('department'), TeamTile: make('team'), ChannelTile: make('channel'), DeskTile: make('desk'), StaffTile: make('staff'), UserTile: make('user') }
})
vi.mock('./admin/plan/PlanPages', () => ({
  NodePlanPage: () => <div>plan page</div>, TimelinePage: () => <div>timeline page</div>, BoardPage: () => <div>board page</div>,
  OutboxPage: () => <div>outbox page</div>, ClaimPage: () => <div>claim page</div>, DonePage: () => <div>done page</div>,
}))
// The Inbox's feedback page (the Desk's Inbox before SH4) is covered by OfficeTiles.test.tsx and its views' tests.
vi.mock('./admin/office/inbox/InboxSection', () => ({ default: () => <div>feedback inbox</div> }))
// Resources' own internals (its tree, backend calls) are covered by
// useResources.test.ts and its own component tests -- mocked here so this
// file only exercises AUI's own section/page tile layout.
vi.mock('./admin/resources/ResourcesConsole', () => ({ default: () => <div>resources console</div> }))
// The plot presets page (covered by its own tests) is mocked for the same reason.
vi.mock('./admin/instructor/InstructorConsole', () => ({ default: () => <div>instructor console</div> }))
vi.mock('./admin/plot/PlotPresetsConsole', () => ({ default: () => <div>plot presets console</div> }))
vi.mock('./admin/channels/ChannelsConsole', () => ({ default: () => <div>channels console</div> }))
vi.mock('./admin/dictionary/DictionaryConsole', () => ({ default: () => <div>dictionary console</div> }))
vi.mock('./admin/maps/MapsConfigConsole', () => ({ default: () => <div>maps console</div> }))
// The Designer is covered by admin/creator/CreatorEditor.test.tsx and PosesEditor.test.tsx.
vi.mock('./admin/creator/DesignerConsole', () => ({ default: () => <div>creator editor</div> }))

beforeEach(() => {
  window.localStorage.clear()
  __resetSettingsForTests()
  mockFetch()
})
afterEach(() => { vi.unstubAllGlobals() })

const tile = (id: string) => document.querySelector(`[data-tile-id="${id}"]`) as HTMLElement
// AUI's rail, in its first order (SH4): the Organizer is hidden until Settings shows it; Settings is the panel header's (SR5).
const RAIL = ['outbox', 'inbox', 'office', 'projectPlan', 'designer', 'instructor', 'configuration']
// The panel header's Settings band (SR5).
async function openSettings(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Admin: settings' }))
  return within(screen.getByRole('region', { name: 'Admin settings' }))
}
const CONSOLES = [...RAIL, 'organizer']
const rail = () => screen.getByRole('toolbar', { name: 'Admin panel consoles tabs' })

describe('AUI (the Admin panel as tiles)', () => {
  it("shows its consoles in the rail's order, each with its own Help button: no Dashboard, no Help console, Resources inside the Instructor", async () => {
    const user = userEvent.setup()
    render(<AUI />)
    expect(CONSOLES.filter(id => tile(id))).toEqual(RAIL)
    for (const gone of ['dashboard', 'help', 'resources', 'organizer']) expect(tile(gone)).toBeNull()
    expect(within(tile('office')).getByText('Desk')).toBeTruthy()
    expect(within(tile('office')).queryByText(/The Office has seven tiles/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Office: help' }))
    const officeHelp = screen.getByRole('region', { name: 'Office help' })
    expect(await within(officeHelp).findByText(/The Office has seven tiles/)).toBeTruthy()
    expect(officeHelp).toHaveClass('shellPanelCol') // in the panel's column, not under the Office's title bar (PC3)
    expect(tile('office').contains(officeHelp)).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Project Plan: help' }))
    expect(screen.queryByRole('region', { name: 'Office help' })).toBeNull() // one at a time
    expect(screen.getByRole('button', { name: 'Office: help' })).toHaveAttribute('aria-expanded', 'false')
    expect(await within(screen.getByRole('region', { name: 'Project Plan help' })).findByText(/using the Project Plan console/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Close Project Plan help' }))
    expect(screen.queryByRole('region', { name: 'Project Plan help' })).toBeNull()
  })

  it("has the rail of the 12/6 drawing: the Outbox and Inbox meters at the top; Settings and Help are the panel header's (SR5)", () => {
    render(<AUI />)
    const buttons = within(rail()).getAllByRole('button')
    expect(buttons.map(b => b.dataset.tabId)).toEqual(RAIL)
    // the meters are tall and named with their counts
    expect(buttons[0]).toHaveAccessibleName('Outbox, your work: 0')
    expect(buttons[1]).toHaveAccessibleName('Inbox: 0 not claimed')
    expect(buttons[0].classList.contains('tileTabBtn--tall')).toBe(true)
    expect(buttons[0].querySelector('.railMeterN')).toHaveTextContent('0')
    // the meter is the rail's, not the console's title bar
    expect(tile('outbox').querySelector('.gtTitle .railMeter')).toBeNull()
    expect(buttons.map(b => b.getAttribute('aria-label'))).not.toContain('Settings')
    expect(screen.getByRole('heading', { name: 'Admin' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Admin: settings' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('button', { name: 'Admin: help' })).toBeTruthy()
  })

  it('holds the Outbox (your work), the Inbox (feedback to check, work to claim, your finished work) and the Plan without My work', () => {
    render(<AUI />)
    expect(within(tile('outbox')).getByText('outbox page')).toBeTruthy()
    for (const page of ['feedback inbox', 'claim page', 'done page']) expect(within(tile('inbox')).getByText(page)).toBeTruthy()
    for (const page of ['plan page', 'timeline page', 'board page']) expect(within(tile('projectPlan')).getByText(page)).toBeTruthy()
    expect(within(tile('projectPlan')).queryByText('my work page')).toBeNull()
  })

  it('has the seven Office tiles and a Project Plan in place of the Processor', () => {
    render(<AUI />)
    for (const gone of ['processor', 'manager', 'director']) expect(tile(gone)).toBeNull()
    const tabs = (id: string, name: string) =>
      within(within(tile(id).querySelector('.gtTitle') as HTMLElement).getByRole('toolbar', { name: `${name} tiles tabs` }))
        .getAllByRole('button').map(b => b.getAttribute('aria-label'))
    expect(tabs('office', 'Office')).toEqual(['Site', 'Department', 'Team', 'Channel', 'Desk', 'Admin/Helper', 'User'])
    for (const name of ['site', 'department', 'team', 'channel', 'desk', 'staff', 'user']) expect(within(tile('office')).getByText(`${name} tile`)).toBeTruthy()
    expect(within(tile('projectPlan')).getByRole('heading', { name: /Project Plan/ })).toBeTruthy()
    // the Project Plan bars on a graph
    expect(within(rail()).getByRole('button', { name: 'Project Plan' }).querySelectorAll('rect')).toHaveLength(3)
  })

  it('sets the tiles of a console 10px apart and 10px from its edge, in a frame of the title bar colour, each tile one colour', () => {
    render(<AUI />)
    const office = tile('office'), body = office.querySelector(':scope > .gtBody') as HTMLElement
    expect(body.classList.contains('gtBody--framed')).toBe(true)
    const pages = [...office.querySelectorAll<HTMLElement>('.gtBody [data-tile-id]')]
    expect(pages.length).toBeGreaterThan(1)
    expect(pages.every(p => p.classList.contains('gtTile--even'))).toBe(true)
    // the first tile starts 10px in from the console's edge, and the stage leaves 10px past the last one
    expect(pages[0].style.left).toBe('10px')
    expect(pages[0].style.top).toBe('10px')
    const stage = office.querySelector('.gtStage') as HTMLElement, last = pages[pages.length - 1]
    expect(parseFloat(stage.style.height) - (parseFloat(last.style.top) + parseFloat(last.style.height))).toBe(10)
    // the Outbox and Settings are not consoles of tiles
    expect(tile('outbox').querySelector('.gtBody--framed')).toBeNull()
  })

  it("puts each Office tile's tabs in its own title bar", () => {
    render(<AUI />)
    const ids: Array<[string, string]> = [['officeSite', 'site'], ['officeDepartment', 'department'], ['officeTeam', 'team'], ['officeChannel', 'channel'], ['officeDesk', 'desk'], ['officeStaff', 'staff'], ['officeUser', 'user']]
    for (const [id, name] of ids) {
      const title = tile(id).querySelector('.gtTitle') as HTMLElement
      expect(within(title).getByText(`${name} tabs`)).toBeTruthy()
      expect(within(tile(id).querySelector('.gtBody') as HTMLElement).queryByText(`${name} tabs`)).toBeNull()
    }
  })

  it('shows Configuration > Plot as the plot presets page, without a second heading above it', async () => {
    render(<AUI />)
    expect(within(tile('configuration')).getByText('Overview')).toBeTruthy()
    const plot = within(tile('configuration')).getByRole('region', { name: 'Plot' })
    expect(await within(plot).findByText('plot presets console')).toBeTruthy()
    expect(plot.querySelector('h2')).toBeNull()
  })

  it('shows Configuration > Channels as the channel list editor', async () => {
    render(<AUI />)
    const channels = within(tile('configuration')).getByRole('region', { name: 'Channels' })
    expect(await within(channels).findByText('channels console')).toBeTruthy()
  })

  it('shows Configuration > Dictionary as the dictionary editor (the four consoles, R7)', async () => {
    render(<AUI />)
    const dictionary = within(tile('configuration')).getByRole('region', { name: 'Dictionary' })
    expect(await within(dictionary).findByText('dictionary console')).toBeTruthy()
  })

  it("shows the Designer with the character creator's parts editor and its help (C4)", async () => {
    render(<AUI />)
    const parts = within(tile('designer')).getByRole('region', { name: 'Library' })
    expect(await within(parts).findByText('creator editor')).toBeTruthy()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Designer: help' }))
    expect(await within(screen.getByRole('region', { name: 'Designer help' })).findByText(/The Designer keeps the character creator's library/)).toBeTruthy()
  })

  it('shows the Instructor as the Learning builder, with Resources (the article and quiz builder) beside it', async () => {
    render(<AUI />)
    expect(await within(tile('instructorCourses')).findByText('instructor console')).toBeTruthy()
    expect(await within(tile('instructorResources')).findByText('resources console')).toBeTruthy()
  })

  it('has a rail of tiles in each console title bar, to turn a tile off and on, and closes a console from the rail', async () => {
    const user = userEvent.setup()
    render(<AUI />)
    const pages = within(tile('office').querySelector('.gtTitle') as HTMLElement).getByRole('toolbar', { name: 'Office tiles tabs' })
    await user.click(within(pages).getByRole('button', { name: 'Desk' }))
    expect(tile('officeDesk')).toBeNull()
    await user.click(within(rail()).getByRole('button', { name: 'Office' }))
    expect(tile('office')).toBeNull()
  })
})

describe("AUI's Settings console (SH4)", () => {
  it('shows a hidden console in the rail, hides one, and moves one, from the panel header\'s Settings', async () => {
    const user = userEvent.setup()
    render(<AUI />)
    const settings = await openSettings(user)
    await user.click(settings.getByRole('checkbox', { name: 'Organizer' }))
    expect(within(rail()).getByRole('button', { name: 'Organizer' })).toBeTruthy()
    await user.click(settings.getByRole('checkbox', { name: 'Designer' }))
    expect(within(rail()).queryByRole('button', { name: 'Designer' })).toBeNull()
    await user.click(settings.getByRole('button', { name: 'Move Office up' }))
    const order = within(rail()).getAllByRole('button').map(b => b.dataset.tabId)
    expect(order.slice(0, 3)).toEqual(['outbox', 'office', 'inbox'])
    expect(getKv('scriblr.aui.rail')).toMatchObject({ hidden: ['designer'] })
  })

  it("sets the panel's width and the Inbox's pages", async () => {
    const user = userEvent.setup()
    render(<AUI />)
    const settings = await openSettings(user)
    await user.click(settings.getByRole('radio', { name: /^Small/ }))
    expect(getKv('scriblr.admin.size')).toEqual({ mode: 'small', columns: 1 })
    await user.click(settings.getByRole('checkbox', { name: /^Your finished work/ }))
    await waitFor(() => expect(within(tile('inbox')).queryByText('done page')).toBeNull())
    expect(within(tile('inbox')).getByText('claim page')).toBeTruthy()
  })
})

// AUI with its consoles kept outside it, as App.tsx keeps them (shell/panelConsoles.ts): at most `room`, the latest opened.
function Kept({ room, single = false, start }: { room: number; single?: boolean; start: string[] }) {
  const [open, setOpen] = useState<string[]>(start)
  const set = (id: string, on: boolean) => setOpen(prev => (on ? [...prev.filter(x => x !== id), id].slice(-room) : prev.filter(x => x !== id)))
  return <AUI consoles={{ open, set }} single={single} />
}

describe("AUI's consoles in the panel's columns (the shell round, SH3)", () => {
  it('shows only the consoles open, and opens one from the rail beside the others while there is a column for it', async () => {
    const user = userEvent.setup()
    render(<Kept room={2} start={['office']} />)
    expect(CONSOLES.filter(id => tile(id))).toEqual(['office'])
    expect(within(rail()).getByRole('button', { name: 'Office' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(rail()).getByRole('button', { name: /^Inbox/ }))
    expect(CONSOLES.filter(id => tile(id))).toEqual(['inbox', 'office'])
    // a third replaces the one opened longest ago
    await user.click(within(rail()).getByRole('button', { name: 'Instructor' }))
    expect(CONSOLES.filter(id => tile(id))).toEqual(['inbox', 'instructor'])
    // a console's Close button closes it, as its rail button does
    await user.click(screen.getByRole('button', { name: 'Close Inbox' }))
    expect(CONSOLES.filter(id => tile(id))).toEqual(['instructor'])
    await user.click(within(rail()).getByRole('button', { name: 'Instructor' }))
    expect(CONSOLES.filter(id => tile(id))).toEqual([])
  })

  it('holds each console to one of its tiles when it has less than two columns, and shows them all when it has more', () => {
    const { unmount } = render(<Kept room={1} single start={['inbox']} />)
    expect(tile('inboxFeedback')).toBeTruthy()
    expect(tile('inboxClaim')).toBeNull()
    unmount()
    render(<Kept room={1} start={['office']} />)
    for (const id of ['officeSite', 'officeDepartment', 'officeTeam', 'officeChannel', 'officeDesk', 'officeStaff', 'officeUser']) expect(tile(id)).toBeTruthy()
  })
})
