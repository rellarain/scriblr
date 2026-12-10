import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { makeWorkspace } from '../../../../test/makeWorkspace'
import { ShelfProjectSections, SummaryTile } from './ShelfConsoles'
import { PROJECT_DESCRIPTION_MAX, PROJECT_NAME_MAX } from '../useWriterWorkspace'
import type { OutlineNode } from '../../../../api/types'

// The colour slider has its own tests.
vi.mock('../HueSlider', () => ({ default: () => <div>colour slider</div> }))
vi.mock('../plan/ProjectConsole', () => ({ default: () => <div>plan console</div> }))
vi.mock('../schedule/ScheduleConsole', () => ({ default: () => <div>schedule console</div> }))
vi.mock('../history/HistoryTab', () => ({ default: () => <div>activity log</div> }))
vi.mock('./ShelfAnalytics', () => ({ default: () => <div>analytics</div> }))

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null) => ({ id, kind, parentId, order: 0, title: id, synopsis: '', draftRef: null } as OutlineNode)

function summary(description = 'A frost-bitten orchard.') {
  const renameProject = vi.fn(), describeProject = vi.fn()
  render(<SummaryTile w={makeWorkspace({
    activeProject: { projectId: 'p1', title: 'First', settings: { description } },
    outlineNodes: [node('s1', 'series', null), node('b1', 'book', 's1'), node('b2', 'book', 's1'), node('c1', 'chapter', 'b1')],
    projectHueSlider: () => ({ hue: 200, centre: null, range: 360, onChange: vi.fn() }), renameProject, describeProject,
  })} />)
  return {
    renameProject, describeProject,
    title: screen.getByRole('textbox', { name: 'Title' }) as HTMLInputElement,
    description: screen.getByRole('textbox', { name: 'Description' }) as HTMLTextAreaElement,
  }
}

describe('the Project console\'s Summary tile (SL1)', () => {
  it('shows the title, the description, the colour and what the project holds', () => {
    const { title, description } = summary()
    expect(title.value).toBe('First')
    expect(title.maxLength).toBe(PROJECT_NAME_MAX)
    expect(description.value).toBe('A frost-bitten orchard.')
    expect(description.maxLength).toBe(PROJECT_DESCRIPTION_MAX)
    expect(screen.getByText('colour slider')).toBeInTheDocument()
    expect(screen.getByText('1 series · 2 books · 1 chapter')).toBeInTheDocument()
  })

  it('describes the project as it is typed, and may be blank', () => {
    const { description, describeProject } = summary('')
    expect(description.value).toBe('')
    expect(description.placeholder).toBe('What the project is about')
    fireEvent.change(description, { target: { value: 'Glass apples.' } })
    expect(describeProject).toHaveBeenLastCalledWith('Glass apples.')
  })

  it('renames the project as a name is typed', () => {
    const { title, renameProject } = summary()
    fireEvent.change(title, { target: { value: 'Second' } })
    expect(renameProject).toHaveBeenLastCalledWith('Second')
    expect(title.value).toBe('Second')
  })

  it('lets the title be cleared on the way to another name, says the project keeps its name, and puts the name back on leaving', () => {
    const { title } = summary()
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.change(title, { target: { value: '   ' } })
    expect(title.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('status').textContent).toMatch(/needs a name.*“First”/)
    fireEvent.blur(title)
    expect(title.value).toBe('First')
    expect(screen.queryByRole('status')).toBeNull()
  })
})

describe("the Project console's sections in the Shelf level's Settings (SC2)", () => {
  it('stacks Summary, Plan and Analytics under a Project heading, the plan first, the schedule and the activity log from the Plan\'s head', () => {
    render(<ShelfProjectSections w={makeWorkspace({
      activeProjectId: 'p1', activeProject: { projectId: 'p1', title: 'Orchard', settings: { description: 'A frost-bitten orchard.' } },
      outlineNodes: [], projectHueSlider: () => ({ hue: 200, centre: null, range: 360, onChange: vi.fn() }), renameProject: vi.fn(), describeProject: vi.fn(),
    })} />)
    expect(screen.getByRole('heading', { name: 'Project' })).toBeInTheDocument()
    const sections = ['Summary', 'Plan', 'Analytics'].map(name => screen.getByRole('region', { name }))
    sections.slice(1).forEach((el, i) => expect(sections[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy())
    expect(within(sections[0]).getByRole('textbox', { name: 'Title' })).toHaveValue('Orchard')
    expect(within(sections[1]).getByText('plan console')).toBeInTheDocument()
    expect(within(sections[2]).getByText('analytics')).toBeInTheDocument()
    const choice = within(sections[1]).getByRole('group', { name: 'What the plan shows' })
    fireEvent.click(within(choice).getByRole('button', { name: /^Schedule/ }))
    expect(within(sections[1]).getByText('schedule console')).toBeInTheDocument()
    fireEvent.click(within(choice).getByRole('button', { name: 'Activity log' }))
    expect(within(sections[1]).getByText('activity log')).toBeInTheDocument()
  })
})
