import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { makeWorkspace } from '../../../test/makeWorkspace'
import ProjectEditor from './ProjectEditor'

// The time systems have their own tests. The name, the description and the colour are the Project console's Summary tile (shelf/ShelfConsoles.test.tsx).
vi.mock('./TimeSystemEditor', () => ({ default: () => <div>time systems</div> }))

describe('ProjectEditor (the Shelf level\'s Settings): the time systems and the one place to delete the project', () => {
  function deletable() {
    const deleteProject = vi.fn(async () => {})
    render(<ProjectEditor w={makeWorkspace({ activeProjectId: 'p1', activeProject: { projectId: 'p1', title: 'First' }, deleteProject })} />)
    return deleteProject
  }

  it('holds the time systems and Delete project, and no longer the name or the colour', () => {
    deletable()
    expect(screen.getByText('time systems')).toBeInTheDocument()
    expect(screen.getByText('Delete project')).toBeInTheDocument()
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
