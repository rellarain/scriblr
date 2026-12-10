import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { makeWorkspace } from '../../../test/makeWorkspace'
import ProjectEditor from './ProjectEditor'

// The time systems have their own tests, and so do the Project console's sections (Summary, Plan, Analytics: shelf/ShelfConsoles.test.tsx).
vi.mock('./TimeSystemEditor', () => ({ default: () => <div>time systems</div> }))
vi.mock('./shelf/ShelfConsoles', () => ({ ShelfProjectSections: () => <div>project sections</div> }))
vi.mock('./draft/DraftSettings', () => ({ DraftSettings: () => <div>draft settings</div> }))

describe('ProjectEditor (the Shelf level\'s Settings): the time systems, the Project console\'s sections and the one place to delete the project', () => {
  function deletable() {
    const deleteProject = vi.fn(async () => {})
    render(<ProjectEditor w={makeWorkspace({ activeProjectId: 'p1', activeProject: { projectId: 'p1', title: 'First' }, deleteProject })} />)
    return deleteProject
  }

  it('stacks the time systems, the Draft\'s settings (R5), then the Project console\'s sections, then Delete project last (SC2)', () => {
    deletable()
    const order = ['time systems', 'draft settings', 'project sections', 'Delete project'].map(text => screen.getByText(text))
    order.slice(1).forEach((el, i) => expect(order[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy())
    expect(screen.getByRole('region', { name: 'Time systems' })).toHaveClass('wrTabPane--surface') // an editor made for a light surface
    expect(screen.queryByRole('textbox', { name: 'Project name' })).toBeNull()
    expect(screen.queryByText('Name')).toBeNull()
  })

  it('asks first, then deletes the open project', () => {
    const deleteProject = deletable()
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByText('Delete First?')).toBeInTheDocument()
    expect(deleteProject).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(deleteProject).toHaveBeenCalledWith('p1')
  })

  it('does nothing when the question is cancelled', () => {
    const deleteProject = deletable()
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(deleteProject).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
  })
})
