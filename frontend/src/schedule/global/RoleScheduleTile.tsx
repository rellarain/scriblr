import { useEffect, useState } from 'react'
import { PROJECTS_CHANGED } from '../../api/projectsApi'
import type { RoleKey } from '../roleCalendar'
import ScheduleTile from './ScheduleTile'
import { useProjectRefs, useRolePlans } from './useEverySchedule'

// The User UI's Schedule console and drawer on the global Schedule (docs/requirements/schedule-v1.md: lanes, one per role in the UUI; roadmap
// GS10): every project's plan and the writer's own items (writing), and a lane for each other role the account holds. The reading, learning and
// admin blocks are made here with the creator and kept where they were (calendar.json); helper time and what falls due are shown, not changed.
export default function RoleScheduleTile({ roles, label = 'Every role' }: { roles: RoleKey[]; label?: string }) {
  const [version, setVersion] = useState(0)
  useEffect(() => {
    const again = () => setVersion(v => v + 1)
    window.addEventListener(PROJECTS_CHANGED, again)
    return () => window.removeEventListener(PROJECTS_CHANGED, again)
  }, [])
  const projects = useProjectRefs(version, roles.includes('writing'))
  const extra = useRolePlans(roles)
  return (
    <div className="sgRoles">
      <ScheduleTile projects={projects} extra={extra} label={label} />
    </div>
  )
}
